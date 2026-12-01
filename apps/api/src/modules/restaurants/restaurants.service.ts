import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@restaurant-saas/prisma';
import {
  MemberRole,
  UserRole,
  type AddRestaurantMemberInput,
  type CreateRestaurantInput,
  type RestaurantDto,
  type RestaurantMemberDto,
  type UpdateRestaurantInput,
  type UpdateRestaurantMemberInput,
} from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { toRestaurantDto, toRestaurantMemberDto } from './restaurant.mapper';

/**
 * Restaurant and membership management for platform and tenant admins.
 */
@Injectable()
export class RestaurantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  /**
   * Super Admin: create a restaurant and its owner membership in one transaction.
   */
  async createRestaurant(
    input: CreateRestaurantInput,
    actor: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    const email = input.owner.email.trim().toLowerCase();
    const existingSlug = await this.prisma.restaurant.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });
    if (existingSlug) {
      throw new ConflictException({
        code: 'SLUG_TAKEN',
        message: 'Restaurant slug is already in use',
      });
    }

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException({
        code: 'OWNER_EMAIL_TAKEN',
        message: 'Owner email is already registered',
      });
    }

    const passwordHash = await this.passwords.hash(input.owner.password);

    const restaurant = await this.prisma.$transaction(async (tx) => {
      const createdRestaurant = await tx.restaurant.create({
        data: {
          slug: input.slug,
          nameI18n: input.nameI18n,
          descriptionI18n: input.descriptionI18n ?? undefined,
          timezone: input.timezone,
          defaultLocale: input.defaultLocale,
          currency: input.currency,
          isActive: true,
          settings: {},
        },
      });

      const owner = await tx.user.create({
        data: {
          email,
          fullName: input.owner.fullName,
          passwordHash,
          role: UserRole.RESTAURANT_OWNER,
          isActive: true,
        },
      });

      await tx.restaurantMember.create({
        data: {
          restaurantId: createdRestaurant.id,
          userId: owner.id,
          memberRole: MemberRole.OWNER,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId: createdRestaurant.id,
          action: 'RESTAURANT_CREATE',
          resourceType: 'restaurant',
          resourceId: createdRestaurant.id,
          meta: { slug: createdRestaurant.slug },
        },
      });

      return createdRestaurant;
    });

    return toRestaurantDto(restaurant);
  }

  /**
   * Super Admin: list non-deleted restaurants.
   */
  async listRestaurants(): Promise<RestaurantDto[]> {
    const rows = await this.prisma.restaurant.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toRestaurantDto);
  }

  /**
   * Fetch a restaurant by id with soft-delete awareness.
   * Caller must already authorize tenant access.
   */
  async getRestaurantById(restaurantId: string): Promise<RestaurantDto> {
    const row = await this.prisma.restaurant.findFirst({
      where: { id: restaurantId, deletedAt: null },
    });
    if (!row) {
      throw new NotFoundException({
        code: 'RESTAURANT_NOT_FOUND',
        message: 'Restaurant not found',
      });
    }
    return toRestaurantDto(row);
  }

  /**
   * Update a restaurant. Authorization is performed by the caller/guards.
   */
  async updateRestaurant(
    restaurantId: string,
    input: UpdateRestaurantInput,
    actor: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    const existing = await this.prisma.restaurant.findFirst({
      where: { id: restaurantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESTAURANT_NOT_FOUND',
        message: 'Restaurant not found',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.RestaurantUpdateInput = {
        timezone: input.timezone,
        defaultLocale: input.defaultLocale,
        currency: input.currency,
        isActive: input.isActive,
      };
      if (input.nameI18n !== undefined) {
        data.nameI18n = input.nameI18n;
      }
      if (input.descriptionI18n !== undefined) {
        data.descriptionI18n =
          input.descriptionI18n === null
            ? Prisma.DbNull
            : input.descriptionI18n;
      }
      if (input.settings !== undefined) {
        data.settings = input.settings as Prisma.InputJsonValue;
      }

      const row = await tx.restaurant.update({
        where: { id: restaurantId },
        data,
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'RESTAURANT_UPDATE',
          resourceType: 'restaurant',
          resourceId: restaurantId,
          meta: { fields: Object.keys(input) },
        },
      });

      return row;
    });

    return toRestaurantDto(updated);
  }

  /**
   * Soft-delete a restaurant (platform only).
   */
  async softDeleteRestaurant(restaurantId: string, actor: AuthenticatedUser): Promise<void> {
    const existing = await this.prisma.restaurant.findFirst({
      where: { id: restaurantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESTAURANT_NOT_FOUND',
        message: 'Restaurant not found',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.restaurant.update({
        where: { id: restaurantId },
        data: { deletedAt: new Date(), isActive: false },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'RESTAURANT_SOFT_DELETE',
          resourceType: 'restaurant',
          resourceId: restaurantId,
          meta: {},
        },
      });
    });
  }

  /**
   * List members for a restaurant. Authorization is performed by the caller/guards.
   */
  async listMembers(restaurantId: string): Promise<RestaurantMemberDto[]> {
    const rows = await this.prisma.restaurantMember.findMany({
      where: { restaurantId },
      include: {
        user: {
          select: { email: true, fullName: true, role: true, isActive: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toRestaurantMemberDto);
  }

  /**
   * Add a member to a restaurant. Creates the user when needed.
   */
  async addMember(
    restaurantId: string,
    input: AddRestaurantMemberInput,
    actor: AuthenticatedUser,
  ): Promise<RestaurantMemberDto> {
    const restaurant = await this.prisma.restaurant.findFirst({
      where: { id: restaurantId, deletedAt: null },
    });
    if (!restaurant) {
      throw new NotFoundException({
        code: 'RESTAURANT_NOT_FOUND',
        message: 'Restaurant not found',
      });
    }

    const email = input.email.trim().toLowerCase();
    let user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      if (!input.password) {
        throw new ConflictException({
          code: 'PASSWORD_REQUIRED',
          message: 'Password is required when creating a new member user',
        });
      }
      const passwordHash = await this.passwords.hash(input.password);
      user = await this.prisma.user.create({
        data: {
          email,
          fullName: input.fullName,
          passwordHash,
          role: this.userRoleForMemberRole(input.memberRole),
          isActive: true,
        },
      });
    }

    const existingMembership = await this.prisma.restaurantMember.findUnique({
      where: {
        restaurantId_userId: {
          restaurantId,
          userId: user.id,
        },
      },
    });
    if (existingMembership) {
      throw new ConflictException({
        code: 'MEMBER_EXISTS',
        message: 'User is already a member of this restaurant',
      });
    }

    const member = await this.prisma.$transaction(async (tx) => {
      const created = await tx.restaurantMember.create({
        data: {
          restaurantId,
          userId: user!.id,
          memberRole: input.memberRole,
        },
        include: {
          user: {
            select: { email: true, fullName: true, role: true, isActive: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'MEMBER_ADD',
          resourceType: 'restaurant_member',
          resourceId: created.id,
          meta: { memberRole: input.memberRole, userId: user!.id },
        },
      });

      return created;
    });

    return toRestaurantMemberDto(member);
  }

  /**
   * Update a member role within a restaurant.
   */
  async updateMember(
    restaurantId: string,
    memberId: string,
    input: UpdateRestaurantMemberInput,
    actor: AuthenticatedUser,
  ): Promise<RestaurantMemberDto> {
    const existing = await this.prisma.restaurantMember.findFirst({
      where: { id: memberId, restaurantId },
      include: {
        user: {
          select: { email: true, fullName: true, role: true, isActive: true },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'MEMBER_NOT_FOUND',
        message: 'Membership not found in this restaurant',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.restaurantMember.update({
        where: { id: memberId },
        data: { memberRole: input.memberRole },
        include: {
          user: {
            select: { email: true, fullName: true, role: true, isActive: true },
          },
        },
      });

      await tx.user.update({
        where: { id: existing.userId },
        data: { role: this.userRoleForMemberRole(input.memberRole) },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'MEMBER_UPDATE',
          resourceType: 'restaurant_member',
          resourceId: memberId,
          meta: { memberRole: input.memberRole },
        },
      });

      return row;
    });

    return toRestaurantMemberDto(updated);
  }

  /**
   * Remove a membership. Prevents removing the last OWNER.
   */
  async removeMember(
    restaurantId: string,
    memberId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const existing = await this.prisma.restaurantMember.findFirst({
      where: { id: memberId, restaurantId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'MEMBER_NOT_FOUND',
        message: 'Membership not found in this restaurant',
      });
    }

    if (existing.memberRole === MemberRole.OWNER) {
      const ownerCount = await this.prisma.restaurantMember.count({
        where: { restaurantId, memberRole: MemberRole.OWNER },
      });
      if (ownerCount <= 1) {
        throw new ConflictException({
          code: 'LAST_OWNER',
          message: 'Cannot remove the last restaurant owner',
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.restaurantMember.delete({ where: { id: memberId } });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'MEMBER_REMOVE',
          resourceType: 'restaurant_member',
          resourceId: memberId,
          meta: { userId: existing.userId },
        },
      });
    });
  }

  private userRoleForMemberRole(memberRole: MemberRole): UserRole {
    switch (memberRole) {
      case MemberRole.OWNER:
        return UserRole.RESTAURANT_OWNER;
      case MemberRole.MANAGER:
        return UserRole.RESTAURANT_MANAGER;
      case MemberRole.STAFF:
        return UserRole.RESTAURANT_STAFF;
      default:
        return UserRole.RESTAURANT_STAFF;
    }
  }
}
