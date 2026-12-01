import { createZodDto } from 'nestjs-zod';
import {
  assignSubscriptionSchema,
  createPlatformUserSchema,
  createSubscriptionPlanSchema,
  restaurantActivationSchema,
  setRestaurantFeaturesSchema,
  updatePlatformUserSchema,
  updateSubscriptionPlanSchema,
} from '@restaurant-saas/shared';

export class CreatePlatformUserDto extends createZodDto(createPlatformUserSchema) {}
export class UpdatePlatformUserDto extends createZodDto(updatePlatformUserSchema) {}
export class CreateSubscriptionPlanDto extends createZodDto(createSubscriptionPlanSchema) {}
export class UpdateSubscriptionPlanDto extends createZodDto(updateSubscriptionPlanSchema) {}
export class AssignSubscriptionDto extends createZodDto(assignSubscriptionSchema) {}
export class SetRestaurantFeaturesDto extends createZodDto(setRestaurantFeaturesSchema) {}
export class RestaurantActivationDto extends createZodDto(restaurantActivationSchema) {}
