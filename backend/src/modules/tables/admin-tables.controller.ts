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
  type DiningTableDto,
  type DiningTableWithQrDto,
  type QrTokenMetaDto,
  type QrTokenMintDto,
} from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant, RequireTenant } from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { TenantContext } from '../tenancy/tenant.types';
import { CreateDiningTableDto, UpdateDiningTableDto } from './dto/tables.dto';
import { QrTokenService } from './qr-token.service';
import { TablesService } from './tables.service';

const VIEW_ROLES = [MemberRole.OWNER, MemberRole.MANAGER, MemberRole.STAFF] as const;
const MANAGE_ROLES = [MemberRole.OWNER, MemberRole.MANAGER] as const;

/**
 * Tenant-scoped dining table + QR management.
 */
@ApiTags('admin-tables')
@ApiCookieAuth()
@Roles(
  UserRole.RESTAURANT_OWNER,
  UserRole.RESTAURANT_MANAGER,
  UserRole.RESTAURANT_STAFF,
  UserRole.SUPER_ADMIN,
)
@Controller('admin/tables')
export class AdminTablesController {
  constructor(
    private readonly tables: TablesService,
    private readonly qrTokens: QrTokenService,
  ) {}

  @Get()
  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @ApiOperation({ summary: 'List dining tables' })
  list(@CurrentTenant() tenant: TenantContext): Promise<DiningTableDto[]> {
    return this.tables.listTables(tenant.restaurantId);
  }

  @Post()
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Create a table and mint a secure QR token' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: CreateDiningTableDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DiningTableWithQrDto> {
    return this.tables.createTable(tenant.restaurantId, body, user);
  }

  @Patch(':tableId')
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Update / deactivate a table' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @Body() body: UpdateDiningTableDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DiningTableDto> {
    return this.tables.updateTable(tenant.restaurantId, tableId, body, user);
  }

  @Delete(':tableId')
  @HttpCode(204)
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Soft-delete a table and revoke its QR' })
  async remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.tables.deleteTable(tenant.restaurantId, tableId, user);
  }

  @Get(':tableId/qr')
  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @ApiOperation({ summary: 'List QR token metadata for a table (no secrets)' })
  listQr(
    @CurrentTenant() tenant: TenantContext,
    @Param('tableId', ParseUUIDPipe) tableId: string,
  ): Promise<QrTokenMetaDto[]> {
    return this.qrTokens.listForTable(tenant.restaurantId, tableId);
  }

  @Post(':tableId/qr/regenerate')
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Rotate QR token and return a downloadable QR once' })
  regenerate(
    @CurrentTenant() tenant: TenantContext,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<QrTokenMintDto> {
    return this.qrTokens.regenerate(tenant.restaurantId, tableId, user);
  }

  @Post(':tableId/qr/revoke')
  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @ApiOperation({ summary: 'Revoke the active QR token' })
  revoke(
    @CurrentTenant() tenant: TenantContext,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<QrTokenMetaDto | null> {
    return this.qrTokens.revokeActive(tenant.restaurantId, tableId, user);
  }
}
