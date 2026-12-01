import { createZodDto } from 'nestjs-zod';
import {
  addRestaurantMemberSchema,
  createRestaurantSchema,
  switchRestaurantSchema,
  updateRestaurantMemberSchema,
  updateRestaurantSchema,
} from '@restaurant-saas/shared';

export class CreateRestaurantDto extends createZodDto(createRestaurantSchema) {}
export class UpdateRestaurantDto extends createZodDto(updateRestaurantSchema) {}
export class AddRestaurantMemberDto extends createZodDto(addRestaurantMemberSchema) {}
export class UpdateRestaurantMemberDto extends createZodDto(updateRestaurantMemberSchema) {}
export class SwitchRestaurantDto extends createZodDto(switchRestaurantSchema) {}
