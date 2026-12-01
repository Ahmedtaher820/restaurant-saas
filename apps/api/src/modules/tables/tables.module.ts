import { Module } from '@nestjs/common';

import { AdminTablesController } from './admin-tables.controller';
import { PublicQrController } from './public-qr.controller';
import { QrTokenService } from './qr-token.service';
import { TablesService } from './tables.service';

@Module({
  controllers: [AdminTablesController, PublicQrController],
  providers: [TablesService, QrTokenService],
  exports: [TablesService, QrTokenService],
})
export class TablesModule {}
