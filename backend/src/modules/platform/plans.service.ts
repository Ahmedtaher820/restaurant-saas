import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@restaurant-saas/prisma';
import {
  type AssignSubscriptionInput,
  type CreateSubscriptionPlanInput,
  type RestaurantSubscriptionDto,
  type SubscriptionPlanDto,
  type UpdateSubscriptionPlanInput,
} from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';
import { FeaturesService } from './features.service';

/**
 * Platform subscription plan management.
 */
@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly features: FeaturesService,
  ) {}

  async listPlans(): Promise<SubscriptionPlanDto[]> {
    const rows = await this.prisma.subscriptionPlan.findMany({
      include: { planFeatures: { include: { feature: true } } },
      orderBy: { priceMinor: 'asc' },
    });
    return rows.map(this.toPlanDto);
  }

  async createPlan(input: CreateSubscriptionPlanInput): Promise<SubscriptionPlanDto> {
    const existing = await this.prisma.subscriptionPlan.findUnique({
      where: { code: input.code },
    });
    if (existing) {
      throw new ConflictException({
        code: 'PLAN_CODE_TAKEN',
        message: 'Plan code already exists',
      });
    }

    const featureIds = await this.resolveFeatureIds(input.featureCodes);
    const created = await this.prisma.subscriptionPlan.create({
      data: {
        code: input.code,
        nameI18n: input.nameI18n,
        priceMinor: input.priceMinor,
        currency: input.currency,
        billingPeriod: input.billingPeriod,
        isActive: input.isActive ?? true,
        limits: (input.limits ?? {}) as Prisma.InputJsonValue,
        planFeatures: {
          create: featureIds.map((featureId) => ({
            featureId,
            enabled: true,
          })),
        },
      },
      include: { planFeatures: { include: { feature: true } } },
    });
    return this.toPlanDto(created);
  }

  async updatePlan(
    planId: string,
    input: UpdateSubscriptionPlanInput,
  ): Promise<SubscriptionPlanDto> {
    const existing = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'PLAN_NOT_FOUND',
        message: 'Plan not found',
      });
    }

    const featureIds =
      input.featureCodes !== undefined
        ? await this.resolveFeatureIds(input.featureCodes)
        : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (featureIds) {
        await tx.planFeature.deleteMany({ where: { planId } });
        if (featureIds.length > 0) {
          await tx.planFeature.createMany({
            data: featureIds.map((featureId) => ({
              planId,
              featureId,
              enabled: true,
            })),
          });
        }
      }
      return tx.subscriptionPlan.update({
        where: { id: planId },
        data: {
          code: input.code,
          nameI18n: input.nameI18n,
          priceMinor: input.priceMinor,
          currency: input.currency,
          billingPeriod: input.billingPeriod,
          isActive: input.isActive,
          limits:
            input.limits === undefined
              ? undefined
              : (input.limits as Prisma.InputJsonValue),
        },
        include: { planFeatures: { include: { feature: true } } },
      });
    });
    return this.toPlanDto(updated);
  }

  async assignSubscription(
    restaurantId: string,
    input: AssignSubscriptionInput,
  ): Promise<RestaurantSubscriptionDto> {
    const restaurant = await this.prisma.restaurant.findFirst({
      where: { id: restaurantId, deletedAt: null },
      select: { id: true },
    });
    if (!restaurant) {
      throw new NotFoundException({
        code: 'RESTAURANT_NOT_FOUND',
        message: 'Restaurant not found',
      });
    }
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: input.planId },
    });
    if (!plan || !plan.isActive) {
      throw new NotFoundException({
        code: 'PLAN_NOT_FOUND',
        message: 'Plan not found or inactive',
      });
    }

    await this.prisma.subscription.upsert({
      where: { restaurantId },
      create: {
        restaurantId,
        planId: plan.id,
        status: input.status,
        startsAt: input.startsAt ? new Date(input.startsAt) : new Date(),
        endsAt: input.endsAt ? new Date(input.endsAt) : null,
      },
      update: {
        planId: plan.id,
        status: input.status,
        startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
        endsAt:
          input.endsAt === undefined
            ? undefined
            : input.endsAt
              ? new Date(input.endsAt)
              : null,
      },
    });

    const dto = await this.features.getRestaurantSubscription(restaurantId);
    if (!dto) {
      throw new NotFoundException({
        code: 'SUBSCRIPTION_NOT_FOUND',
        message: 'Subscription missing after assign',
      });
    }
    return dto;
  }

  private async resolveFeatureIds(codes: string[]): Promise<string[]> {
    if (codes.length === 0) {
      return [];
    }
    const rows = await this.prisma.featureDefinition.findMany({
      where: { code: { in: codes } },
    });
    if (rows.length !== codes.length) {
      throw new NotFoundException({
        code: 'FEATURE_NOT_FOUND',
        message: 'One or more feature codes are unknown',
      });
    }
    return rows.map((row) => row.id);
  }

  private toPlanDto = (row: {
    id: string;
    code: string;
    nameI18n: Prisma.JsonValue;
    priceMinor: number;
    currency: string;
    billingPeriod: SubscriptionPlanDto['billingPeriod'];
    isActive: boolean;
    limits: Prisma.JsonValue;
    createdAt: Date;
    updatedAt: Date;
    planFeatures: Array<{ feature: { code: string }; enabled: boolean }>;
  }): SubscriptionPlanDto => ({
    id: row.id,
    code: row.code,
    nameI18n: row.nameI18n as SubscriptionPlanDto['nameI18n'],
    priceMinor: row.priceMinor,
    currency: row.currency,
    billingPeriod: row.billingPeriod,
    isActive: row.isActive,
    limits: (row.limits ?? {}) as Record<string, unknown>,
    featureCodes: row.planFeatures
      .filter((item) => item.enabled)
      .map((item) => item.feature.code)
      .sort(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}
