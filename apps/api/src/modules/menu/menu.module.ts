import { Module } from '@nestjs/common';

import { AdminCategoriesController } from './admin-categories.controller';
import { AdminProductsController } from './admin-products.controller';
import { MenuService } from './menu.service';
import { PublicMenuController } from './public-menu.controller';

@Module({
  controllers: [
    AdminCategoriesController,
    AdminProductsController,
    PublicMenuController,
  ],
  providers: [MenuService],
  exports: [MenuService],
})
export class MenuModule {}
