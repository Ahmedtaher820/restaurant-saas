import { Injectable, NotFoundException } from '@nestjs/common';
import {
  FeatureCode,
  SubscriptionStatus,
  type FeatureDefinitionDto,
  type RestaurantSubscriptionDto,
  type SetRestaurantFeaturesInput,
} from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';

/**
 * Resolves effective feature flags from plan + restaurant overrides.
 */
@Injectable()
export class FeaturesService {
  constructor(private readonly prisma: PrismaService) {}

  async listDefinitions(): Promise<FeatureDefinitionDto[]> {
    const rows = await this.prisma.featureDefinition.findMany({
      orderBy: { code: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      description: row.description,
      defaultEnabled: row.defaultEnabled,
    }));
  }

  /**
   * Effective enabled feature codes for a restaurant (override wins over plan).
   */
  async resolveFeatureCodes(restaurantId: string): Promise<string[]> {
    const subscription = await this.prisma.subscription.findUnique({
      where: { restaurantId },
      include: {
        plan: {
          include: {
            planFeatures: { include: { feature: true } },
          },
        },
      },
    });
    const overrides = await this.prisma.restaurantFeatureOverride.findMany({
      where: { restaurantId },
      include: { feature: true },
    });

    const enabled = new Set<string>();
    if (
      subscription &&
      (subscription.status === SubscriptionStatus.ACTIVE ||
        subscription.status === SubscriptionStatus.TRIALING)
    ) {
      for (const planFeature of subscription.plan.planFeatures) {
        if (planFeature.enabled) {
          enabled.add(planFeature.feature.code);
        }
      }
    }

    // Defaults for features with defaultEnabled when no subscription.
    const defs = await this.prisma.featureDefinition.findMany();
    for (const def of defs) {
      if (def.defaultEnabled) {
        enabled.add(def.code);
      }
    }

    for (const override of overrides) {
      if (override.enabled) {
        enabled.add(override.feature.code);
      } else {
        enabled.delete(override.feature.code);
      }
    }

    return [...enabled].sort();
  }

  async isEnabled(restaurantId: string, code: FeatureCode | string): Promise<boolean> {
    const codes = await this.resolveFeatureCodes(restaurantId);
    return codes.includes(code);
  }

  async setRestaurantOverrides(
    restaurantId: string,
    input: SetRestaurantFeaturesInput,
  ): Promise<string[]> {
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

    await this.prisma.$transaction(async (tx) => {
      for (const override of input.overrides) {
        const feature = await tx.featureDefinition.findUnique({
          where: { code: override.featureCode },
        });
        if (!feature) {
          throw new NotFoundException({
            code: 'FEATURE_NOT_FOUND',
            message: `Unknown feature ${override.featureCode}`,
          });
        }
        await tx.restaurantFeatureOverride.upsert({
          where: {
            restaurantId_featureId: {
              restaurantId,
              featureId: feature.id,
            },
          },
          create: {
            restaurantId,
            featureId: feature.id,
            enabled: override.enabled,
          },
          update: { enabled: override.enabled },
        });
      }
    });

    return this.resolveFeatureCodes(restaurantId);
  }

  async getRestaurantSubscription(
    restaurantId: string,
  ): Promise<RestaurantSubscriptionDto | null> {
    const row = await this.prisma.subscription.findUnique({
      where: { restaurantId },
      include: {
        plan: true,
      },
    });
    if (!row) {
      return null;
    }
    const featureCodes = await this.resolveFeatureCodes(restaurantId);
    return {
      id: row.id,
      restaurantId: row.restaurantId,
      planId: row.planId,
      planCode: row.plan.code,
      status: row.status,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt?.toISOString() ?? null,
      featureCodes,
    };
  }
}
