import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { OrderDto } from '@restaurant-saas/shared';
import type { Request } from 'express';

import { ORDER_SESSION_COOKIE } from '../../common/constants/cookies';
import { Public } from '../../common/decorators/public.decorator';
import { PlaceOrderDto } from './dto/orders.dto';
import { OrderSessionService } from './order-session.service';
import { OrdersService } from './orders.service';

@ApiTags('public-orders')
@Controller('public/orders')
export class PublicOrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly orderSessions: OrderSessionService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post()
  @ApiOperation({ summary: 'Place an order from the customer cart (server-priced)' })
  place(@Req() req: Request, @Body() body: PlaceOrderDto): Promise<OrderDto> {
    const session = this.orderSessions.verify(
      req.cookies?.[ORDER_SESSION_COOKIE] as string | undefined,
    );
    return this.orders.placeOrder(session, body);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('track/:trackingToken')
  @ApiOperation({ summary: 'Track an order by opaque tracking token' })
  track(@Param('trackingToken') trackingToken: string): Promise<OrderDto> {
    return this.orders.getByTrackingToken(trackingToken);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('track/:trackingToken/cancel')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancel a PENDING order via tracking token (customer self-service)',
  })
  cancel(@Param('trackingToken') trackingToken: string): Promise<OrderDto> {
    return this.orders.cancelByTrackingToken(trackingToken);
  }
}
