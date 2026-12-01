import { createZodDto } from 'nestjs-zod';
import {
  createMenuImportSchema,
  menuImportConfirmFileSchema,
  menuImportPresignSchema,
  publishMenuImportSchema,
  updateDraftCategorySchema,
  updateDraftProductSchema,
} from '@restaurant-saas/shared';

export class CreateMenuImportDto extends createZodDto(createMenuImportSchema) {}
export class MenuImportPresignDto extends createZodDto(menuImportPresignSchema) {}
export class MenuImportConfirmFileDto extends createZodDto(menuImportConfirmFileSchema) {}
export class UpdateDraftProductDto extends createZodDto(updateDraftProductSchema) {}
export class UpdateDraftCategoryDto extends createZodDto(updateDraftCategorySchema) {}
export class PublishMenuImportDto extends createZodDto(publishMenuImportSchema) {}
