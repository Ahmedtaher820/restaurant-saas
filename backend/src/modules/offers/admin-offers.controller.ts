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
  type OfferDto,
} from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireFeatures } from '../../common/decorators/require-features.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant, RequireTenant } from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { TenantContext } from '../tenancy/tenant.types';
import { CreateOfferDto, UpdateOfferDto } from './dto/offers.dto';
import { OffersService } from './offers.service';

const MANAGE_ROLES = [MemberRole.OWNER, MemberRole.MANAGER] as const;
const VIEW_ROLES = [MemberRole.OWNER, MemberRole.MANAGER, MemberRole.STAFF] as const;

@ApiTags('admin-offers')
@ApiCookieAuth()
@RequireFeatures('OFFERS')
@Roles(
  UserRole.RESTAURANT_OWNER,
  UserRole.RESTAURANT_MANAGER,
  UserRole.RESTAURANT_STAFF,
  UserRole.SUPER_ADMIN,
  UserRole.PLATFORM_SUPPORT,
)
@Controller('admin/offers')
export class AdminOffersController {
  constructor(private readonly offers: OffersService) {}

  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @Get()
  @ApiOperation({ summary: 'List restaurant offers' })
  list(@CurrentTenant() tenant: TenantContext): Promise<OfferDto[]> {
    return this.offers.list(tenant.restaurantId);
  }

  @RequireTenant({ memberRoles: [...VIEW_ROLES] })
  @Get(':offerId')
  @ApiOperation({ summary: 'Get one offer' })
  get(
    @CurrentTenant() tenant: TenantContext,
    @Param('offerId', ParseUUIDPipe) offerId: string,
  ): Promise<OfferDto> {
    return this.offers.get(tenant.restaurantId, offerId);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Post()
  @ApiOperation({ summary: 'Create discount or combo offer' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateOfferDto,
  ): Promise<OfferDto> {
    return this.offers.create(tenant.restaurantId, body, user);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Patch(':offerId')
  @ApiOperation({ summary: 'Update offer fields / schedule / products' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @Body() body: UpdateOfferDto,
  ): Promise<OfferDto> {
    return this.offers.update(tenant.restaurantId, offerId, body, user);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Post(':offerId/activate')
  @ApiOperation({ summary: 'Activate an offer' })
  activate(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('offerId', ParseUUIDPipe) offerId: string,
  ): Promise<OfferDto> {
    return this.offers.setActive(tenant.restaurantId, offerId, true, user);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Post(':offerId/deactivate')
  @ApiOperation({ summary: 'Deactivate an offer' })
  deactivate(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('offerId', ParseUUIDPipe) offerId: string,
  ): Promise<OfferDto> {
    return this.offers.setActive(tenant.restaurantId, offerId, false, user);
  }

  @RequireTenant({ memberRoles: [...MANAGE_ROLES] })
  @Delete(':offerId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft-delete an offer' })
  async remove(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('offerId', ParseUUIDPipe) offerId: string,
  ): Promise<void> {
    await this.offers.softDelete(tenant.restaurantId, offerId, user);
  }
}
