import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, type RestaurantDto } from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant, RequireTenant } from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RestaurantsService } from '../restaurants/restaurants.service';
import type { TenantContext } from '../tenancy/tenant.types';
import { RestaurantActivationDto } from './dto/platform.dto';

/**
 * Dedicated activate/deactivate endpoints for platform operators.
 */
@ApiTags('platform-restaurants')
@ApiCookieAuth()
@Roles(UserRole.SUPER_ADMIN, UserRole.PLATFORM_SUPPORT)
@Controller('platform/restaurants')
export class PlatformRestaurantsOpsController {
  constructor(private readonly restaurants: RestaurantsService) {}

  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @Post(':restaurantId/activation')
  @ApiOperation({ summary: 'Activate or deactivate a restaurant' })
  setActivation(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: RestaurantActivationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Param('restaurantId', ParseUUIDPipe) _restaurantId: string,
  ): Promise<RestaurantDto> {
    return this.restaurants.updateRestaurant(
      tenant.restaurantId,
      { isActive: body.isActive },
      user,
    );
  }
}
