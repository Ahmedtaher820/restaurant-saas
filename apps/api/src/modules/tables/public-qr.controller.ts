import { Body, Controller, HttpCode, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { QrValidateResponse } from '@restaurant-saas/shared';
import type { Response } from 'express';

import { Public } from '../../common/decorators/public.decorator';
import { SkipCsrf } from '../../common/decorators/skip-csrf.decorator';
import { OrderSessionService } from '../orders/order-session.service';
import { QrValidateDto } from './dto/tables.dto';
import { QrTokenService } from './qr-token.service';

/**
 * Public QR validation — resolves restaurant + table from the opaque token only.
 */
@ApiTags('public-qr')
@Controller('public/qr')
export class PublicQrController {
  constructor(
    private readonly qrTokens: QrTokenService,
    private readonly orderSessions: OrderSessionService,
  ) {}

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('validate')
  @HttpCode(200)
  @ApiOperation({ summary: 'Validate a scanned QR token and resolve table context' })
  async validate(
    @Body() body: QrValidateDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<QrValidateResponse> {
    const result = await this.qrTokens.validate(body.token);
    const session = this.orderSessions.createPayload({
      restaurantId: result.restaurantId,
      tableId: result.tableId,
      qrTokenId: result.qrTokenId,
    });
    this.orderSessions.setCookie(res, session);
    return result;
  }
}
