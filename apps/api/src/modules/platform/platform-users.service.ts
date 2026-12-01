import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  UserRole,
  type CreatePlatformUserInput,
  type PlatformUserDto,
  type UpdatePlatformUserInput,
} from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import type { AuthenticatedUser } from '../auth/auth.types';

const PLATFORM_ROLES = [UserRole.SUPER_ADMIN, UserRole.PLATFORM_SUPPORT] as const;

/**
 * Super-admin management of platform administrator accounts.
 */
@Injectable()
export class PlatformUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async list(): Promise<PlatformUserDto[]> {
    const rows = await this.prisma.user.findMany({
      where: { role: { in: [...PLATFORM_ROLES] } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(this.toDto);
  }

  async create(
    input: CreatePlatformUserInput,
    actor: AuthenticatedUser,
  ): Promise<PlatformUserDto> {
    if (actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException({
        code: 'PLATFORM_USER_FORBIDDEN',
        message: 'Only SUPER_ADMIN can create platform administrators',
      });
    }
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_TAKEN',
        message: 'Email is already registered',
      });
    }
    const passwordHash = await this.passwords.hash(input.password);
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          fullName: input.fullName,
          passwordHash,
          role: input.role,
          isActive: true,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          action: 'PLATFORM_USER_CREATE',
          resourceType: 'user',
          resourceId: user.id,
          meta: { role: user.role },
        },
      });
      return user;
    });
    return this.toDto(created);
  }

  async update(
    userId: string,
    input: UpdatePlatformUserInput,
    actor: AuthenticatedUser,
  ): Promise<PlatformUserDto> {
    if (actor.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException({
        code: 'PLATFORM_USER_FORBIDDEN',
        message: 'Only SUPER_ADMIN can update platform administrators',
      });
    }
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, role: { in: [...PLATFORM_ROLES] } },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'PLATFORM_USER_NOT_FOUND',
        message: 'Platform user not found',
      });
    }
    if (existing.id === actor.id && input.isActive === false) {
      throw new BadSelfDeactivate();
    }

    const passwordHash = input.password
      ? await this.passwords.hash(input.password)
      : undefined;
    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: {
          fullName: input.fullName,
          role: input.role,
          isActive: input.isActive,
          passwordHash,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          action: 'PLATFORM_USER_UPDATE',
          resourceType: 'user',
          resourceId: user.id,
          meta: { isActive: user.isActive, role: user.role },
        },
      });
      return user;
    });
    return this.toDto(updated);
  }

  private toDto = (row: {
    id: string;
    email: string;
    fullName: string;
    role: string;
    isActive: boolean;
    lastLoginAt: Date | null;
    createdAt: Date;
  }): PlatformUserDto => ({
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role as PlatformUserDto['role'],
    isActive: row.isActive,
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  });
}

class BadSelfDeactivate extends ForbiddenException {
  constructor() {
    super({
      code: 'CANNOT_DEACTIVATE_SELF',
      message: 'You cannot deactivate your own platform account',
    });
  }
}
