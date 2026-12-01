import {
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthSessionResponse, AuthUser } from '@restaurant-saas/shared';
import { UserRole } from '@restaurant-saas/shared';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';

import { generateOpaqueToken, hashToken } from '../../common/utils/crypto.util';
import { loadEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { TenantAccessService } from '../tenancy/tenant-access.service';
import type { AuthenticatedUser } from './auth.types';
import { CookieService } from './cookie.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

/**
 * Authentication use-cases: login, refresh rotation, logout, and profile.
 */
@Injectable()
export class AuthService {
  private readonly env = loadEnv();
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly cookies: CookieService,
    private readonly tenantAccess: TenantAccessService,
  ) {}

  /**
   * Authenticates a user and issues cookie-based session tokens.
   */
  async login(
    email: string,
    password: string,
    res: Response,
    meta: RequestMeta,
  ): Promise<AuthSessionResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        memberships: {
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
    });

    const invalid = new UnauthorizedException({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    });

    if (!user?.passwordHash || !user.isActive) {
      this.logger.warn(`LOGIN_FAILURE email=${normalizedEmail}`);
      // Mitigate user enumeration via roughly constant work.
      await this.passwords.hash(password);
      throw invalid;
    }

    const passwordOk = await this.passwords.verify(user.passwordHash, password);
    if (!passwordOk) {
      this.logger.warn(`LOGIN_FAILURE email=${normalizedEmail}`);
      throw invalid;
    }

    const restaurantId = this.resolveRestaurantId(user.role, user.memberships[0]?.restaurantId);
    const session = await this.createSession(user.id, meta);
    const csrfToken = generateOpaqueToken(24);
    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      restaurantId,
      sid: session.id,
    });

    this.cookies.setAuthCookies(res, {
      accessToken,
      refreshToken: session.rawRefreshToken,
      csrfToken,
      accessMaxAgeSeconds: this.env.JWT_ACCESS_TTL_SECONDS,
      refreshMaxAgeSeconds: this.env.REFRESH_TOKEN_TTL_SECONDS,
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: user.id,
        restaurantId,
        action: 'LOGIN_SUCCESS',
        resourceType: 'user',
        resourceId: user.id,
        meta: {},
        ip: meta.ip,
      },
    });

    return {
      user: this.toAuthUser({
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        restaurantId,
      }),
      csrfToken,
    };
  }

  /**
   * Rotates the refresh token and issues a new access token.
   * Reuse of a revoked refresh token revokes the entire session family.
   */
  async refresh(
    refreshToken: string | undefined,
    res: Response,
    meta: RequestMeta,
  ): Promise<AuthSessionResponse> {
    if (!refreshToken) {
      throw new UnauthorizedException({
        code: 'REFRESH_REQUIRED',
        message: 'Refresh token missing',
      });
    }

    const tokenHash = hashToken(refreshToken);
    const existing = await this.prisma.authSession.findFirst({
      where: { refreshTokenHash: tokenHash },
      include: {
        user: {
          include: {
            memberships: {
              orderBy: { createdAt: 'asc' },
              take: 1,
            },
          },
        },
      },
    });

    if (!existing) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH',
        message: 'Refresh token is invalid',
      });
    }

    if (existing.revokedAt) {
      await this.revokeFamily(existing.familyId);
      this.logger.warn(`REFRESH_REUSE sessionFamily=${existing.familyId}`);
      this.cookies.clearAuthCookies(res);
      throw new UnauthorizedException({
        code: 'REFRESH_REUSE_DETECTED',
        message: 'Refresh token reuse detected; session family revoked',
      });
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      await this.prisma.authSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      this.cookies.clearAuthCookies(res);
      throw new UnauthorizedException({
        code: 'REFRESH_EXPIRED',
        message: 'Refresh token expired',
      });
    }

    if (!existing.user.isActive) {
      await this.revokeFamily(existing.familyId);
      this.cookies.clearAuthCookies(res);
      throw new ForbiddenException({
        code: 'USER_INACTIVE',
        message: 'User account is inactive',
      });
    }

    const rawRefreshToken = generateOpaqueToken(48);
    const next = await this.prisma.$transaction(async (tx) => {
      const created = await tx.authSession.create({
        data: {
          userId: existing.userId,
          refreshTokenHash: hashToken(rawRefreshToken),
          familyId: existing.familyId,
          expiresAt: new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_SECONDS * 1000),
          userAgent: meta.userAgent,
          ip: meta.ip,
        },
      });

      await tx.authSession.update({
        where: { id: existing.id },
        data: {
          revokedAt: new Date(),
          replacedById: created.id,
          lastUsedAt: new Date(),
        },
      });

      return created;
    });

    const restaurantId = this.resolveRestaurantId(
      existing.user.role,
      existing.user.memberships[0]?.restaurantId,
    );
    const csrfToken = generateOpaqueToken(24);
    const accessToken = await this.tokens.signAccessToken({
      sub: existing.user.id,
      email: existing.user.email,
      fullName: existing.user.fullName,
      role: existing.user.role,
      restaurantId,
      sid: next.id,
    });

    this.cookies.setAuthCookies(res, {
      accessToken,
      refreshToken: rawRefreshToken,
      csrfToken,
      accessMaxAgeSeconds: this.env.JWT_ACCESS_TTL_SECONDS,
      refreshMaxAgeSeconds: this.env.REFRESH_TOKEN_TTL_SECONDS,
    });

    return {
      user: this.toAuthUser({
        id: existing.user.id,
        email: existing.user.email,
        fullName: existing.user.fullName,
        role: existing.user.role,
        restaurantId,
      }),
      csrfToken,
    };
  }

  /**
   * Revokes the current refresh session and clears cookies.
   */
  async logout(refreshToken: string | undefined, res: Response): Promise<void> {
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      await this.prisma.authSession.updateMany({
        where: {
          refreshTokenHash: tokenHash,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    }

    this.cookies.clearAuthCookies(res);
  }

  /**
   * Returns the current authenticated user projection.
   */
  getMe(user: AuthenticatedUser): AuthUser {
    return this.toAuthUser(user);
  }

  /**
   * Switches the active restaurant claim after verifying membership.
   * The client-supplied restaurantId is never trusted without membership checks.
   */
  async switchRestaurant(
    user: AuthenticatedUser,
    restaurantId: string,
    res: Response,
  ): Promise<AuthSessionResponse> {
    const tenant = await this.tenantAccess.resolveTenantAccess(user, restaurantId);
    const csrfToken = generateOpaqueToken(24);
    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      restaurantId: tenant.restaurantId,
      sid: user.sessionId,
    });

    this.cookies.setAccessAndCsrfCookies(res, {
      accessToken,
      csrfToken,
      accessMaxAgeSeconds: this.env.JWT_ACCESS_TTL_SECONDS,
      refreshMaxAgeSeconds: this.env.REFRESH_TOKEN_TTL_SECONDS,
    });

    return {
      user: this.toAuthUser({
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        restaurantId: tenant.restaurantId,
      }),
      csrfToken,
    };
  }

  /**
   * Issues a fresh CSRF token cookie + body value for double-submit.
   */
  issueCsrf(res: Response): { csrfToken: string } {
    const csrfToken = generateOpaqueToken(24);
    this.cookies.setCsrfCookie(res, csrfToken);
    return { csrfToken };
  }

  /**
   * Builds request metadata used for session audit fields.
   */
  getRequestMeta(req: Request): RequestMeta {
    const forwarded = req.headers['x-forwarded-for'];
    const forwardedIp = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0];
    return {
      ip: forwardedIp?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    };
  }

  private async createSession(userId: string, meta: RequestMeta) {
    const rawRefreshToken = generateOpaqueToken(48);
    const session = await this.prisma.authSession.create({
      data: {
        userId,
        refreshTokenHash: hashToken(rawRefreshToken),
        familyId: randomUUID(),
        expiresAt: new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_SECONDS * 1000),
        userAgent: meta.userAgent,
        ip: meta.ip,
      },
    });

    return { ...session, rawRefreshToken };
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private resolveRestaurantId(
    role: UserRole,
    membershipRestaurantId: string | undefined,
  ): string | null {
    if (role === UserRole.SUPER_ADMIN || role === UserRole.PLATFORM_SUPPORT) {
      return null;
    }
    return membershipRestaurantId ?? null;
  }

  private toAuthUser(user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    restaurantId: string | null;
  }): AuthUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      restaurantId: user.restaurantId,
    };
  }
}
