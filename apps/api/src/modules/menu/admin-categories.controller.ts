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
  Put,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  MemberRole,
  UserRole,
  type CategoryDto,
} from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant, RequireTenant } from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { TenantContext } from '../tenancy/tenant.types';
import {
  CreateCategoryDto,
  ReorderCategoriesDto,
  UpdateCategoryDto,
} from './dto/menu.dto';
import { MenuService } from './menu.service';

const VIEW_ROLES = [MemberRole.OWNER, MemberRole.MANAGER, MemberRole.STAFF] as const;
const MANAGE_ROLES = [MemberRole.OWNER, MemberRole.MANAGER] as const;

/**
 * Tenant-scoped category CRUD for restaurant admins.
 */
@ApiTags('admin-menu')
@ApiCookieAuth()
@Roles(
  UserRole.RESTAURANT_OWNER,
  UserRole.RESTAURANT_MANAGER,
  UserRole.RESTAURANT_STAFF,
  UserRole.SUPER_ADMIN,
)
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(private readonly menu: MenuService) {}

  @Get()
  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @ApiOperation({ summary: 'List restaurant categories' })
  list(@CurrentTenant() tenant: TenantContext): Promise<CategoryDto[]> {
    return this.menu.listCategories(tenant.restaurantId);
  }

  @Post()
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Create a category' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: CreateCategoryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CategoryDto> {
    return this.menu.createCategory(tenant.restaurantId, body, user);
  }

  @Put('reorder')
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Reorder categories' })
  reorder(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: ReorderCategoriesDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CategoryDto[]> {
    return this.menu.reorderCategories(tenant.restaurantId, body, user);
  }

  @Patch(':categoryId')
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Update a category' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body() body: UpdateCategoryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CategoryDto> {
    return this.menu.updateCategory(tenant.restaurantId, categoryId, body, user);
  }

  @Delete(':categoryId')
  @HttpCode(204)
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Soft-delete a category' })
  async remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.menu.deleteCategory(tenant.restaurantId, categoryId, user);
  }
}
