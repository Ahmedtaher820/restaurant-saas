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
  MemberRole,
  UserRole,
  type DashboardOverviewDto,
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
  AttachRestaurantMediaDto,
  UpdateBrandingDto,
  UpdateLocaleSettingsDto,
  UpdateRestaurantDto,
  UpdateRestaurantMemberDto,
} from './dto/restaurant.dto';
import { RestaurantsService } from './restaurants.service';

const ADMIN_MEMBER_ROLES = [MemberRole.OWNER, MemberRole.MANAGER] as const;
const VIEW_MEMBER_ROLES = [...ADMIN_MEMBER_ROLES, MemberRole.STAFF] as const;

/**
 * Restaurant-admin APIs scoped by verified membership (never by body restaurantId).
 */
@ApiTags('admin-restaurants')
@ApiCookieAuth()
@Roles(
  UserRole.RESTAURANT_OWNER,
  UserRole.RESTAURANT_MANAGER,
  UserRole.RESTAURANT_STAFF,
  UserRole.SUPER_ADMIN,
)
@Controller('admin')
export class AdminRestaurantsController {
  constructor(private readonly restaurants: RestaurantsService) {}

  @Get('dashboard/overview')
  @RequireTenant({ memberRoles: [...VIEW_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Dashboard overview for the active restaurant' })
  overview(@CurrentTenant() tenant: TenantContext): Promise<DashboardOverviewDto> {
    return this.restaurants.getDashboardOverview(tenant.restaurantId, tenant);
  }

  @Get('restaurant')
  @RequireTenant({ memberRoles: [...VIEW_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Get the active restaurant for the current membership' })
  getMine(@CurrentTenant() tenant: TenantContext): Promise<RestaurantDto> {
    return this.restaurants.getRestaurantById(tenant.restaurantId);
  }

  @Patch('restaurant')
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Update the active restaurant (owner/manager)' })
  updateMine(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: UpdateRestaurantDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    return this.restaurants.updateRestaurant(tenant.restaurantId, body, user);
  }

  @Patch('restaurant/branding')
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Update restaurant branding colors' })
  updateBranding(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: UpdateBrandingDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    return this.restaurants.updateBranding(tenant.restaurantId, body, user);
  }

  @Patch('restaurant/locales')
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Update Arabic/English locale settings' })
  updateLocales(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: UpdateLocaleSettingsDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    return this.restaurants.updateLocaleSettings(tenant.restaurantId, body, user);
  }

  @Post('restaurant/logo')
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Attach a confirmed logo media asset' })
  attachLogo(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: AttachRestaurantMediaDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    return this.restaurants.attachLogo(tenant.restaurantId, body, user);
  }

  @Post('restaurant/cover')
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Attach a confirmed cover image media asset' })
  attachCover(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: AttachRestaurantMediaDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    return this.restaurants.attachCover(tenant.restaurantId, body, user);
  }

  @Get('restaurant/members')
  @RequireTenant({ memberRoles: [...VIEW_MEMBER_ROLES] })
  @ApiOperation({ summary: 'List members of the active restaurant' })
  listMembers(@CurrentTenant() tenant: TenantContext): Promise<RestaurantMemberDto[]> {
    return this.restaurants.listMembers(tenant.restaurantId);
  }

  @Post('restaurant/members')
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Add a member to the active restaurant' })
  addMember(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: AddRestaurantMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantMemberDto> {
    return this.restaurants.addMember(tenant.restaurantId, body, user);
  }

  @Patch('restaurant/members/:memberId')
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Update a member role in the active restaurant' })
  updateMember(
    @CurrentTenant() tenant: TenantContext,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() body: UpdateRestaurantMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantMemberDto> {
    return this.restaurants.updateMember(tenant.restaurantId, memberId, body, user);
  }

  @Delete('restaurant/members/:memberId')
  @HttpCode(204)
  @RequireTenant({ memberRoles: [MemberRole.OWNER] })
  @ApiOperation({ summary: 'Remove a member (owner only)' })
  async removeMember(
    @CurrentTenant() tenant: TenantContext,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.restaurants.removeMember(tenant.restaurantId, memberId, user);
  }
}
