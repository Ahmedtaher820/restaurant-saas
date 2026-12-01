import { Module } from '@nestjs/common';

import { AdminCategoriesController } from './admin-categories.controller';
import { AdminProductsController } from './admin-products.controller';
import { MenuService } from './menu.service';

@Module({
  controllers: [AdminCategoriesController, AdminProductsController],
  providers: [MenuService],
  exports: [MenuService],
})
export class MenuModule {}
