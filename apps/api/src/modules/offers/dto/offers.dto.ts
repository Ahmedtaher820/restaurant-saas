import { createZodDto } from 'nestjs-zod';
import { createOfferSchema, updateOfferSchema } from '@restaurant-saas/shared';

export class CreateOfferDto extends createZodDto(createOfferSchema) {}
export class UpdateOfferDto extends createZodDto(updateOfferSchema) {}
