import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { RestaurantsModule } from '../restaurants/restaurants.module';
import { FeaturesService } from './features.service';
import { PlansService } from './plans.service';
import { PlatformPlansController } from './platform-plans.controller';
import { PlatformRestaurantsOpsController } from './platform-restaurants-ops.controller';
import { PlatformUsersController } from './platform-users.controller';
import { PlatformUsersService } from './platform-users.service';

@Module({
  imports: [AuthModule, RestaurantsModule],
  controllers: [
    PlatformUsersController,
    PlatformPlansController,
    PlatformRestaurantsOpsController,
  ],
  providers: [PlatformUsersService, PlansService, FeaturesService],
  exports: [FeaturesService, PlansService],
})
export class PlatformModule {}
