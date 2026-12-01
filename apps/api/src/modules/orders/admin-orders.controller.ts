import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  MemberRole,
  OrderStatus,
  UserRole,
  type OrderDto,
} from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant, RequireTenant } from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { TenantContext } from '../tenancy/tenant.types';
import { UpdateOrderStatusDto } from './dto/orders.dto';
import { OrdersService } from './orders.service';

const VIEW_ROLES = [MemberRole.OWNER, MemberRole.MANAGER, MemberRole.STAFF] as const;

@ApiTags('admin-orders')
@ApiCookieAuth()
@Roles(
  UserRole.RESTAURANT_OWNER,
  UserRole.RESTAURANT_MANAGER,
  UserRole.RESTAURANT_STAFF,
  UserRole.SUPER_ADMIN,
  UserRole.PLATFORM_SUPPORT,
)
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @Get()
  @ApiOperation({ summary: 'List restaurant orders (newest first)' })
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query('status') status?: OrderStatus,
  ): Promise<OrderDto[]> {
    return this.orders.listForRestaurant(tenant.restaurantId, {
      status: status && Object.values(OrderStatus).includes(status) ? status : undefined,
    });
  }

  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @Get(':orderId')
  @ApiOperation({ summary: 'Get one restaurant order' })
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('orderId') orderId: string,
  ): Promise<OrderDto> {
    return this.orders.getForRestaurant(tenant.restaurantId, orderId);
  }

  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @Patch(':orderId/status')
  @ApiOperation({ summary: 'Transition order status (server state machine)' })
  updateStatus(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId') orderId: string,
    @Body() body: UpdateOrderStatusDto,
  ): Promise<OrderDto> {
    return this.orders.updateStatus(tenant.restaurantId, orderId, body, user);
  }
}
