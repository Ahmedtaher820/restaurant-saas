import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OfferKind, Prisma } from '@restaurant-saas/prisma';
import {
  computeDiscountMinor,
  type CreateOfferInput,
  type OfferDto,
  type UpdateOfferInput,
} from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { isOfferWithinSchedule } from './offer-schedule.util';
import { toOfferDto } from './offers.mapper';

const offerInclude = {
  products: {
    include: {
      product: { select: { nameI18n: true, priceMinor: true } },
    },
    orderBy: { sortOrder: 'asc' as const },
  },
} as const;

/**
 * Restaurant offer CRUD + eligibility helpers for order pricing.
 */
@Injectable()
export class OffersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(restaurantId: string, options?: { activeOnly?: boolean }): Promise<OfferDto[]> {
    const rows = await this.prisma.offer.findMany({
      where: {
        restaurantId,
        deletedAt: null,
        ...(options?.activeOnly ? { isActive: true } : {}),
      },
      include: offerInclude,
      orderBy: [{ isActive: 'desc' }, { startsAt: 'desc' }],
    });
    return rows.map(toOfferDto);
  }

  async get(restaurantId: string, offerId: string): Promise<OfferDto> {
    const row = await this.requireOffer(restaurantId, offerId);
    return toOfferDto(row);
  }

  async create(
    restaurantId: string,
    input: CreateOfferInput,
    actor: AuthenticatedUser,
  ): Promise<OfferDto> {
    await this.assertProducts(restaurantId, input.products?.map((p) => p.productId) ?? []);
    const created = await this.prisma.$transaction(async (tx) => {
      const offer = await tx.offer.create({
        data: {
          restaurantId,
          kind: input.kind,
          titleI18n: input.titleI18n,
          descriptionI18n: input.descriptionI18n,
          discountType: input.discountType,
          discountValue: input.discountValue,
          originalPriceMinor: input.originalPriceMinor ?? null,
          discountedPriceMinor: input.discountedPriceMinor ?? null,
          startsAt: new Date(input.startsAt),
          endsAt: input.endsAt ? new Date(input.endsAt) : null,
          activeDays: input.activeDays ?? Prisma.DbNull,
          activeTimeStart: input.activeTimeStart ?? null,
          activeTimeEnd: input.activeTimeEnd ?? null,
          isActive: input.isActive ?? true,
          minOrderMinor: input.minOrderMinor ?? null,
          products: input.products?.length
            ? {
                create: input.products.map((product, index) => ({
                  productId: product.productId,
                  quantity: product.quantity,
                  sortOrder: product.sortOrder ?? index,
                })),
              }
            : undefined,
        },
        include: offerInclude,
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'OFFER_CREATE',
          resourceType: 'offer',
          resourceId: offer.id,
          meta: { kind: offer.kind },
        },
      });
      return offer;
    });
    return toOfferDto(created);
  }

  async update(
    restaurantId: string,
    offerId: string,
    input: UpdateOfferInput,
    actor: AuthenticatedUser,
  ): Promise<OfferDto> {
    await this.requireOffer(restaurantId, offerId);
    if (input.products) {
      await this.assertProducts(
        restaurantId,
        input.products.map((product) => product.productId),
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.products) {
        await tx.offerProduct.deleteMany({ where: { offerId } });
      }
      const row = await tx.offer.update({
        where: { id: offerId },
        data: {
          kind: input.kind,
          titleI18n: input.titleI18n,
          descriptionI18n: input.descriptionI18n === null ? Prisma.DbNull : input.descriptionI18n,
          discountType: input.discountType,
          discountValue: input.discountValue,
          originalPriceMinor: input.originalPriceMinor,
          discountedPriceMinor: input.discountedPriceMinor,
          startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
          endsAt:
            input.endsAt === undefined
              ? undefined
              : input.endsAt
                ? new Date(input.endsAt)
                : null,
          activeDays:
            input.activeDays === undefined
              ? undefined
              : input.activeDays === null
                ? Prisma.DbNull
                : input.activeDays,
          activeTimeStart: input.activeTimeStart,
          activeTimeEnd: input.activeTimeEnd,
          isActive: input.isActive,
          minOrderMinor: input.minOrderMinor,
          products: input.products
            ? {
                create: input.products.map((product, index) => ({
                  productId: product.productId,
                  quantity: product.quantity,
                  sortOrder: product.sortOrder ?? index,
                })),
              }
            : undefined,
        },
        include: offerInclude,
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'OFFER_UPDATE',
          resourceType: 'offer',
          resourceId: offerId,
          meta: { isActive: row.isActive },
        },
      });
      return row;
    });
    return toOfferDto(updated);
  }

  async setActive(
    restaurantId: string,
    offerId: string,
    isActive: boolean,
    actor: AuthenticatedUser,
  ): Promise<OfferDto> {
    return this.update(restaurantId, offerId, { isActive }, actor);
  }

  async softDelete(
    restaurantId: string,
    offerId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.requireOffer(restaurantId, offerId);
    await this.prisma.$transaction(async (tx) => {
      await tx.offer.update({
        where: { id: offerId },
        data: { deletedAt: new Date(), isActive: false },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'OFFER_DELETE',
          resourceType: 'offer',
          resourceId: offerId,
          meta: {},
        },
      });
    });
  }

  /**
   * Resolves an eligible offer and the discount amount for a priced cart.
   */
  async resolveOrderDiscount(input: {
    restaurantId: string;
    offerId: string;
    subtotalMinor: number;
    lines: Array<{ productId: string; quantity: number; lineTotalMinor: number }>;
  }): Promise<{ offerId: string; discountMinor: number }> {
    const restaurant = await this.prisma.restaurant.findFirst({
      where: { id: input.restaurantId, deletedAt: null },
      select: { timezone: true },
    });
    if (!restaurant) {
      throw new NotFoundException({
        code: 'RESTAURANT_NOT_FOUND',
        message: 'Restaurant not found',
      });
    }

    const offer = await this.prisma.offer.findFirst({
      where: {
        id: input.offerId,
        restaurantId: input.restaurantId,
        deletedAt: null,
        isActive: true,
      },
      include: { products: true },
    });
    if (!offer) {
      throw new BadRequestException({
        code: 'OFFER_UNAVAILABLE',
        message: 'Offer is not available',
      });
    }

    const within = isOfferWithinSchedule({
      now: new Date(),
      timezone: restaurant.timezone,
      startsAt: offer.startsAt,
      endsAt: offer.endsAt,
      activeDays: Array.isArray(offer.activeDays) ? (offer.activeDays as number[]) : null,
      activeTimeStart: offer.activeTimeStart,
      activeTimeEnd: offer.activeTimeEnd,
    });
    if (!within) {
      throw new BadRequestException({
        code: 'OFFER_OUT_OF_SCHEDULE',
        message: 'Offer is outside its active schedule',
      });
    }

    if (offer.minOrderMinor != null && input.subtotalMinor < offer.minOrderMinor) {
      throw new BadRequestException({
        code: 'OFFER_MIN_ORDER',
        message: 'Cart does not meet the offer minimum',
      });
    }

    if (offer.kind === OfferKind.COMBO) {
      for (const required of offer.products) {
        const line = input.lines.find((item) => item.productId === required.productId);
        if (!line || line.quantity < required.quantity) {
          throw new BadRequestException({
            code: 'OFFER_COMBO_INCOMPLETE',
            message: 'Cart is missing required combo products',
          });
        }
      }
      const original =
        offer.originalPriceMinor ??
        offer.products.reduce((sum, item) => {
          const line = input.lines.find((row) => row.productId === item.productId);
          if (!line) return sum;
          const unit = Math.floor(line.lineTotalMinor / line.quantity);
          return sum + unit * item.quantity;
        }, 0);
      const discounted = offer.discountedPriceMinor ?? original;
      return {
        offerId: offer.id,
        discountMinor: Math.max(0, original - discounted),
      };
    }

    return {
      offerId: offer.id,
      discountMinor: computeDiscountMinor({
        discountType: offer.discountType,
        discountValue: offer.discountValue,
        subtotalMinor: input.subtotalMinor,
      }),
    };
  }

  private async requireOffer(restaurantId: string, offerId: string) {
    const row = await this.prisma.offer.findFirst({
      where: { id: offerId, restaurantId, deletedAt: null },
      include: offerInclude,
    });
    if (!row) {
      throw new NotFoundException({
        code: 'OFFER_NOT_FOUND',
        message: 'Offer not found',
      });
    }
    return row;
  }

  private async assertProducts(restaurantId: string, productIds: string[]): Promise<void> {
    if (productIds.length === 0) {
      return;
    }
    const unique = [...new Set(productIds)];
    const count = await this.prisma.product.count({
      where: {
        restaurantId,
        id: { in: unique },
        deletedAt: null,
      },
    });
    if (count !== unique.length) {
      throw new BadRequestException({
        code: 'OFFER_PRODUCT_INVALID',
        message: 'One or more offer products are invalid for this restaurant',
      });
    }
  }
}
