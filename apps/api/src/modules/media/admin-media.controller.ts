import { Body, Controller, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  MemberRole,
  UserRole,
  type MediaAssetDto,
  type MediaPresignResponse,
} from '@restaurant-saas/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentTenant, RequireTenant } from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { TenantContext } from '../tenancy/tenant.types';
import { MediaConfirmDto, MediaPresignDto } from './dto/media.dto';
import { MediaService } from './media.service';

const MEDIA_ROLES = [MemberRole.OWNER, MemberRole.MANAGER] as const;

/**
 * Authenticated media APIs for restaurant admins.
 */
@ApiTags('admin-media')
@ApiCookieAuth()
@Roles(
  UserRole.RESTAURANT_OWNER,
  UserRole.RESTAURANT_MANAGER,
  UserRole.SUPER_ADMIN,
)
@Controller('admin/media')
export class AdminMediaController {
  constructor(private readonly media: MediaService) {}

  @Post('presign')
  @RequireTenant({ memberRoles: [...MEDIA_ROLES] })
  @ApiOperation({ summary: 'Presign a restaurant media upload' })
  presign(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: MediaPresignDto,
  ): Promise<MediaPresignResponse> {
    return this.media.presign(tenant.restaurantId, body);
  }

  @Post('confirm')
  @RequireTenant({ memberRoles: [...MEDIA_ROLES] })
  @ApiOperation({ summary: 'Confirm an uploaded media object' })
  confirm(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: MediaConfirmDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MediaAssetDto> {
    return this.media.confirm(tenant.restaurantId, body, user);
  }
}
