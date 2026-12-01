import { createZodDto } from 'nestjs-zod';
import {
  addRestaurantMemberSchema,
  attachRestaurantMediaSchema,
  createRestaurantSchema,
  switchRestaurantSchema,
  updateBrandingSchema,
  updateLocaleSettingsSchema,
  updateRestaurantMemberSchema,
  updateRestaurantSchema,
} from '@restaurant-saas/shared';

export class CreateRestaurantDto extends createZodDto(createRestaurantSchema) {}
export class UpdateRestaurantDto extends createZodDto(updateRestaurantSchema) {}
export class AddRestaurantMemberDto extends createZodDto(addRestaurantMemberSchema) {}
export class UpdateRestaurantMemberDto extends createZodDto(updateRestaurantMemberSchema) {}
export class SwitchRestaurantDto extends createZodDto(switchRestaurantSchema) {}
export class UpdateBrandingDto extends createZodDto(updateBrandingSchema) {}
export class UpdateLocaleSettingsDto extends createZodDto(updateLocaleSettingsSchema) {}
export class AttachRestaurantMediaDto extends createZodDto(attachRestaurantMediaSchema) {}
