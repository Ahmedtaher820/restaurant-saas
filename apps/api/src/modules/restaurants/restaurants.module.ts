import { Module } from '@nestjs/common';

import { AdminRestaurantsController } from './admin-restaurants.controller';
import { PlatformRestaurantsController } from './platform-restaurants.controller';
import { RestaurantsService } from './restaurants.service';

@Module({
  controllers: [PlatformRestaurantsController, AdminRestaurantsController],
  providers: [RestaurantsService],
  exports: [RestaurantsService],
})
export class RestaurantsModule {}
