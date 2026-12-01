import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { OffersModule } from '../offers/offers.module';
import { AdminOrdersController } from './admin-orders.controller';
import { OrderSessionService } from './order-session.service';
import { OrdersEvents } from './orders.events';
import { OrdersGateway } from './orders.gateway';
import { OrdersService } from './orders.service';
import { PublicOrdersController } from './public-orders.controller';

@Module({
  imports: [AuthModule, OffersModule],
  controllers: [PublicOrdersController, AdminOrdersController],
  providers: [OrdersService, OrderSessionService, OrdersEvents, OrdersGateway],
  exports: [OrdersService, OrderSessionService, OrdersEvents],
})
export class OrdersModule {}
