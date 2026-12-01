import { Module } from '@nestjs/common';

import { OrdersModule } from '../orders/orders.module';
import { AdminTablesController } from './admin-tables.controller';
import { PublicQrController } from './public-qr.controller';
import { QrTokenService } from './qr-token.service';
import { TablesService } from './tables.service';

@Module({
  imports: [OrdersModule],
  controllers: [AdminTablesController, PublicQrController],
  providers: [TablesService, QrTokenService],
  exports: [TablesService, QrTokenService],
})
export class TablesModule {}
