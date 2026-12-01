import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { PublicRestaurantMenuDto } from '@restaurant-saas/shared';

import { Public } from '../../common/decorators/public.decorator';
import { MenuService } from './menu.service';

/**
 * Public customer menu read APIs (no auth). Prices are server-authored.
 */
@ApiTags('public-menu')
@Controller('public/restaurants')
export class PublicMenuController {
  constructor(private readonly menu: MenuService) {}

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get(':slug/menu')
  @ApiOperation({ summary: 'Get the public menu for a restaurant slug' })
  getMenu(@Param('slug') slug: string): Promise<PublicRestaurantMenuDto> {
    return this.menu.getPublicMenuBySlug(slug);
  }
}
