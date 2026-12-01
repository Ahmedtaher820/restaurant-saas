import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  MemberRole,
  UserRole,
  type MediaPresignResponse,
  type MenuImportDto,
} from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant, RequireTenant } from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { TenantContext } from '../tenancy/tenant.types';
import {
  CreateMenuImportDto,
  MenuImportConfirmFileDto,
  MenuImportPresignDto,
  PublishMenuImportDto,
  UpdateDraftCategoryDto,
  UpdateDraftProductDto,
} from './dto/menu-import.dto';
import { MenuImportService } from './menu-import.service';

const VIEW_ROLES = [MemberRole.OWNER, MemberRole.MANAGER, MemberRole.STAFF] as const;
const MANAGE_ROLES = [MemberRole.OWNER, MemberRole.MANAGER] as const;

@ApiTags('admin-menu-import')
@ApiCookieAuth()
@Roles(
  UserRole.RESTAURANT_OWNER,
  UserRole.RESTAURANT_MANAGER,
  UserRole.RESTAURANT_STAFF,
  UserRole.SUPER_ADMIN,
  UserRole.PLATFORM_SUPPORT,
)
@Controller('admin/menu-imports')
export class AdminMenuImportController {
  constructor(private readonly imports: MenuImportService) {}

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Post()
  @ApiOperation({ summary: 'Create a draft menu import session' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateMenuImportDto,
  ): Promise<MenuImportDto> {
    return this.imports.createImport(tenant.restaurantId, body, user);
  }

  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @Get()
  @ApiOperation({ summary: 'List menu imports for the restaurant' })
  list(@CurrentTenant() tenant: TenantContext): Promise<MenuImportDto[]> {
    return this.imports.listImports(tenant.restaurantId);
  }

  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @Get(':importId')
  @ApiOperation({ summary: 'Get menu import progress and drafts' })
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('importId') importId: string,
  ): Promise<MenuImportDto> {
    return this.imports.getImport(tenant.restaurantId, importId);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Post(':importId/files/presign')
  @ApiOperation({ summary: 'Presign a menu source upload (image or PDF)' })
  presign(
    @CurrentTenant() tenant: TenantContext,
    @Param('importId') importId: string,
    @Body() body: MenuImportPresignDto,
  ): Promise<MediaPresignResponse> {
    return this.imports.presignSourceFile(tenant.restaurantId, importId, body);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Post(':importId/files/confirm')
  @ApiOperation({ summary: 'Confirm an uploaded source file and enqueue processing' })
  confirm(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('importId') importId: string,
    @Body() body: MenuImportConfirmFileDto,
  ): Promise<MenuImportDto> {
    return this.imports.confirmSourceFile(tenant.restaurantId, importId, body, user);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Post(':importId/retry')
  @ApiOperation({ summary: 'Retry failed import jobs without duplicating drafts' })
  retry(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('importId') importId: string,
  ): Promise<MenuImportDto> {
    return this.imports.retryFailed(tenant.restaurantId, importId, user);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Patch(':importId/draft-products/:productId')
  @ApiOperation({ summary: 'Edit a draft imported product before publish' })
  updateProduct(
    @CurrentTenant() tenant: TenantContext,
    @Param('importId') importId: string,
    @Param('productId') productId: string,
    @Body() body: UpdateDraftProductDto,
  ): Promise<MenuImportDto> {
    return this.imports.updateDraftProduct(tenant.restaurantId, importId, productId, body);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Patch(':importId/draft-categories/:categoryId')
  @ApiOperation({ summary: 'Edit a draft imported category before publish' })
  updateCategory(
    @CurrentTenant() tenant: TenantContext,
    @Param('importId') importId: string,
    @Param('categoryId') categoryId: string,
    @Body() body: UpdateDraftCategoryDto,
  ): Promise<MenuImportDto> {
    return this.imports.updateDraftCategory(tenant.restaurantId, importId, categoryId, body);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Post(':importId/publish')
  @ApiOperation({ summary: 'Publish approved draft items into the live menu' })
  publish(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('importId') importId: string,
    @Body() body: PublishMenuImportDto,
  ): Promise<MenuImportDto> {
    return this.imports.publish(tenant.restaurantId, importId, body, user);
  }
}
