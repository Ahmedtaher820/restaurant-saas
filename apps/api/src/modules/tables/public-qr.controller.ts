import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { QrValidateResponse } from '@restaurant-saas/shared';

import { Public } from '../../common/decorators/public.decorator';
import { SkipCsrf } from '../../common/decorators/skip-csrf.decorator';
import { QrValidateDto } from './dto/tables.dto';
import { QrTokenService } from './qr-token.service';

/**
 * Public QR validation — resolves restaurant + table from the opaque token only.
 */
@ApiTags('public-qr')
@Controller('public/qr')
export class PublicQrController {
  constructor(private readonly qrTokens: QrTokenService) {}

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('validate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Validate a scanned QR token and resolve table context' })
  validate(@Body() body: QrValidateDto): Promise<QrValidateResponse> {
    return this.qrTokens.validate(body.token);
  }
}
