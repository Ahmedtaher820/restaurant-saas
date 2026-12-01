import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  type FeatureDefinitionDto,
  type RestaurantSubscriptionDto,
  type SubscriptionPlanDto,
} from '@restaurant-saas/shared';

import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant, RequireTenant } from '../../common/decorators/tenant.decorator';
import type { TenantContext } from '../tenancy/tenant.types';
import {
  AssignSubscriptionDto,
  CreateSubscriptionPlanDto,
  SetRestaurantFeaturesDto,
  UpdateSubscriptionPlanDto,
} from './dto/platform.dto';
import { FeaturesService } from './features.service';
import { PlansService } from './plans.service';

@ApiTags('platform-plans')
@ApiCookieAuth()
@Roles(UserRole.SUPER_ADMIN, UserRole.PLATFORM_SUPPORT)
@Controller('platform')
export class PlatformPlansController {
  constructor(
    private readonly plans: PlansService,
    private readonly features: FeaturesService,
  ) {}

  @Get('plans')
  @ApiOperation({ summary: 'List subscription plans' })
  listPlans(): Promise<SubscriptionPlanDto[]> {
    return this.plans.listPlans();
  }

  @Post('plans')
  @ApiOperation({ summary: 'Create a subscription plan' })
  createPlan(@Body() body: CreateSubscriptionPlanDto): Promise<SubscriptionPlanDto> {
    return this.plans.createPlan(body);
  }

  @Patch('plans/:planId')
  @ApiOperation({ summary: 'Update a subscription plan and its features' })
  updatePlan(
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() body: UpdateSubscriptionPlanDto,
  ): Promise<SubscriptionPlanDto> {
    return this.plans.updatePlan(planId, body);
  }

  @Get('features')
  @ApiOperation({ summary: 'List feature definitions' })
  listFeatures(): Promise<FeatureDefinitionDto[]> {
    return this.features.listDefinitions();
  }

  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @Get('restaurants/:restaurantId/subscription')
  @ApiOperation({ summary: 'Get restaurant subscription + effective features' })
  getSubscription(
    @CurrentTenant() tenant: TenantContext,
  ): Promise<RestaurantSubscriptionDto | null> {
    return this.features.getRestaurantSubscription(tenant.restaurantId);
  }

  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @Post('restaurants/:restaurantId/subscription')
  @ApiOperation({ summary: 'Assign or replace restaurant subscription plan' })
  assignSubscription(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: AssignSubscriptionDto,
  ): Promise<RestaurantSubscriptionDto> {
    return this.plans.assignSubscription(tenant.restaurantId, body);
  }

  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @Post('restaurants/:restaurantId/features')
  @ApiOperation({ summary: 'Set per-restaurant feature overrides' })
  setFeatures(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: SetRestaurantFeaturesDto,
  ): Promise<{ featureCodes: string[] }> {
    return this.features
      .setRestaurantOverrides(tenant.restaurantId, body)
      .then((featureCodes) => ({ featureCodes }));
  }
}
