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
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  MemberRole,
  UserRole,
  type ProductDto,
} from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant, RequireTenant } from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { TenantContext } from '../tenancy/tenant.types';
import {
  AttachProductImageDto,
  CreateProductDto,
  UpdateProductDto,
} from './dto/menu.dto';
import { MenuService } from './menu.service';

const VIEW_ROLES = [MemberRole.OWNER, MemberRole.MANAGER, MemberRole.STAFF] as const;
const MANAGE_ROLES = [MemberRole.OWNER, MemberRole.MANAGER] as const;

/**
 * Tenant-scoped product CRUD for restaurant admins.
 */
@ApiTags('admin-menu')
@ApiCookieAuth()
@Roles(
  UserRole.RESTAURANT_OWNER,
  UserRole.RESTAURANT_MANAGER,
  UserRole.RESTAURANT_STAFF,
  UserRole.SUPER_ADMIN,
)
@Controller('admin/products')
export class AdminProductsController {
  constructor(private readonly menu: MenuService) {}

  @Get()
  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @ApiOperation({ summary: 'List restaurant products' })
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query('categoryId') categoryId?: string,
  ): Promise<ProductDto[]> {
    return this.menu.listProducts(tenant.restaurantId, categoryId);
  }

  @Get(':productId')
  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @ApiOperation({ summary: 'Get one product' })
  getOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('productId', ParseUUIDPipe) productId: string,
  ): Promise<ProductDto> {
    return this.menu.getProduct(tenant.restaurantId, productId);
  }

  @Post()
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Create a product (AED pricing)' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: CreateProductDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ProductDto> {
    return this.menu.createProduct(tenant.restaurantId, body, user);
  }

  @Patch(':productId')
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Update a product / availability' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: UpdateProductDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ProductDto> {
    return this.menu.updateProduct(tenant.restaurantId, productId, body, user);
  }

  @Post(':productId/image')
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Attach a PRODUCT media asset as the product image' })
  attachImage(
    @CurrentTenant() tenant: TenantContext,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: AttachProductImageDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ProductDto> {
    return this.menu.attachProductImage(tenant.restaurantId, productId, body, user);
  }

  @Delete(':productId')
  @HttpCode(204)
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Soft-delete a product' })
  async remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.menu.deleteProduct(tenant.restaurantId, productId, user);
  }
}
