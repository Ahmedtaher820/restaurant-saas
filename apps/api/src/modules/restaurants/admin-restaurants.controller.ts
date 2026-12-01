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
  UpdateRestaurantDto,
  UpdateRestaurantMemberDto,
} from './dto/restaurant.dto';
import { RestaurantsService } from './restaurants.service';

const ADMIN_MEMBER_ROLES = [MemberRole.OWNER, MemberRole.MANAGER] as const;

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
@Controller('admin/restaurant')
export class AdminRestaurantsController {
  constructor(private readonly restaurants: RestaurantsService) {}

  @Get()
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES, MemberRole.STAFF] })
  @ApiOperation({ summary: 'Get the active restaurant for the current membership' })
  getMine(@CurrentTenant() tenant: TenantContext): Promise<RestaurantDto> {
    return this.restaurants.getRestaurantById(tenant.restaurantId);
  }

  @Patch()
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Update the active restaurant (owner/manager)' })
  updateMine(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: UpdateRestaurantDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantDto> {
    return this.restaurants.updateRestaurant(tenant.restaurantId, body, user);
  }

  @Get('members')
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES, MemberRole.STAFF] })
  @ApiOperation({ summary: 'List members of the active restaurant' })
  listMembers(@CurrentTenant() tenant: TenantContext): Promise<RestaurantMemberDto[]> {
    return this.restaurants.listMembers(tenant.restaurantId);
  }

  @Post('members')
  @RequireTenant({ memberRoles: [...ADMIN_MEMBER_ROLES] })
  @ApiOperation({ summary: 'Add a member to the active restaurant' })
  addMember(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: AddRestaurantMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RestaurantMemberDto> {
    return this.restaurants.addMember(tenant.restaurantId, body, user);
  }

  @Patch('members/:memberId')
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

  @Delete('members/:memberId')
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
