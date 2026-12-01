import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MemberRole, UserRole } from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { TenantContext } from './tenant.types';

/**
 * Resolves and verifies restaurant access from authenticated membership.
 * Never trusts a client-supplied restaurantId without membership (or super-admin) checks.
 */
@Injectable()
export class TenantAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves tenant access for a restaurant user or platform operator.
   *
   * @param user - Authenticated principal
   * @param requestedRestaurantId - Candidate restaurant id from route/header/JWT (still verified)
   * @param allowedMemberRoles - Membership roles permitted for this operation
   */
  async resolveTenantAccess(
    user: AuthenticatedUser,
    requestedRestaurantId: string | null | undefined,
    allowedMemberRoles?: MemberRole[],
  ): Promise<TenantContext> {
    if (user.role === UserRole.SUPER_ADMIN || user.role === UserRole.PLATFORM_SUPPORT) {
      if (!requestedRestaurantId) {
        throw new ForbiddenException({
          code: 'RESTAURANT_ID_REQUIRED',
          message: 'Platform operators must specify a restaurant id',
        });
      }

      const restaurant = await this.prisma.restaurant.findFirst({
        where: { id: requestedRestaurantId, deletedAt: null },
        select: { id: true },
      });
      if (!restaurant) {
        throw new NotFoundException({
          code: 'RESTAURANT_NOT_FOUND',
          message: 'Restaurant not found',
        });
      }

      return {
        restaurantId: restaurant.id,
        memberRole: null,
        via: 'super_admin',
      };
    }

    const restaurantId = requestedRestaurantId ?? user.restaurantId;
    if (!restaurantId) {
      throw new ForbiddenException({
        code: 'TENANT_CONTEXT_MISSING',
        message: 'No restaurant membership is associated with this session',
      });
    }

    const membership = await this.prisma.restaurantMember.findUnique({
      where: {
        restaurantId_userId: {
          restaurantId,
          userId: user.id,
        },
      },
      include: {
        restaurant: {
          select: { id: true, isActive: true, deletedAt: true },
        },
      },
    });

    if (!membership || membership.restaurant.deletedAt) {
      throw new ForbiddenException({
        code: 'TENANT_ACCESS_DENIED',
        message: 'You do not have access to this restaurant',
      });
    }

    if (!membership.restaurant.isActive) {
      throw new ForbiddenException({
        code: 'RESTAURANT_INACTIVE',
        message: 'Restaurant is inactive',
      });
    }

    if (allowedMemberRoles && allowedMemberRoles.length > 0) {
      if (!allowedMemberRoles.includes(membership.memberRole)) {
        throw new ForbiddenException({
          code: 'MEMBER_ROLE_FORBIDDEN',
          message: 'Insufficient restaurant membership role',
        });
      }
    }

    return {
      restaurantId: membership.restaurantId,
      memberRole: membership.memberRole,
      via: 'membership',
    };
  }

  /**
   * Lists restaurant ids the user may access.
   */
  async listAccessibleRestaurantIds(userId: string): Promise<string[]> {
    const memberships = await this.prisma.restaurantMember.findMany({
      where: { userId },
      select: { restaurantId: true },
    });
    return memberships.map((row) => row.restaurantId);
  }
}
