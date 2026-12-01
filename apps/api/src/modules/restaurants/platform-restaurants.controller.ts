import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  type RestaurantDto,
  type RestaurantMemberDto,
} from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequireTenant, CurrentTenant } from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { TenantContext } from '../tenancy/tenant.types';
import {
  AddRestaurantMemberDto,
  CreateRestaurantDto,
  UpdateRestaurantDto,
  UpdateRestaurantMemberDto,
} from './dto/restaurant.dto';
import { RestaurantsService } from './restaurants.service';

/**
 * Super Admin / platform restaurant management APIs.
 */
@ApiTags('platform-restaurants')
@ApiCookieAuth()
@Roles(UserRole.SUPER_ADMIN, UserRole.PLATFORM_SUPPORT)
@Controller('platform/restaurants')
export class PlatformRestaurantsController {
  constructor(private readonly restaurants: RestaurantsService) {}

  @Post()
  @ApiOperation({ summary: 'Create restaurant + owner membership' })
  create(
    @Body() body: CreateRestaurantDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    return this.restaurants.createRestaurant(body, user);
  }

  @Get()
  @ApiOperation({ summary: 'List all restaurants' })
  list(): Promise<RestaurantDto[]> {
    return this.restaurants.listRestaurants();
  }

  @Get(':restaurantId')
  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @ApiOperation({ summary: 'Get restaurant by id' })
  getOne(@CurrentTenant() tenant: TenantContext): Promise<RestaurantDto> {
    return this.restaurants.getRestaurantById(tenant.restaurantId);
  }

  @Patch(':restaurantId')
  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @ApiOperation({ summary: 'Update restaurant' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: UpdateRestaurantDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    return this.restaurants.updateRestaurant(tenant.restaurantId, body, user);
  }

  @Delete(':restaurantId')
  @HttpCode(204)
  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @ApiOperation({ summary: 'Soft-delete restaurant' })
  async remove(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.restaurants.softDeleteRestaurant(tenant.restaurantId, user);
  }

  @Get(':restaurantId/members')
  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @ApiOperation({ summary: 'List restaurant members' })
  listMembers(@CurrentTenant() tenant: TenantContext): Promise<RestaurantMemberDto[]> {
    return this.restaurants.listMembers(tenant.restaurantId);
  }

  @Post(':restaurantId/members')
  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @ApiOperation({ summary: 'Add restaurant member' })
  addMember(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: AddRestaurantMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantMemberDto> {
    return this.restaurants.addMember(tenant.restaurantId, body, user);
  }

  @Patch(':restaurantId/members/:memberId')
  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @ApiOperation({ summary: 'Update restaurant member role' })
  updateMember(
    @CurrentTenant() tenant: TenantContext,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() body: UpdateRestaurantMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantMemberDto> {
    return this.restaurants.updateMember(tenant.restaurantId, memberId, body, user);
  }

  @Delete(':restaurantId/members/:memberId')
  @HttpCode(204)
  @RequireTenant({ restaurantIdParam: 'restaurantId' })
  @ApiOperation({ summary: 'Remove restaurant member' })
  async removeMember(
    @CurrentTenant() tenant: TenantContext,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.restaurants.removeMember(tenant.restaurantId, memberId, user);
  }
}
