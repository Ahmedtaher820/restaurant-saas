import { createZodDto } from 'nestjs-zod';
import {
  attachProductImageSchema,
  createCategorySchema,
  createProductSchema,
  reorderCategoriesSchema,
  updateCategorySchema,
  updateProductSchema,
} from '@restaurant-saas/shared';

export class CreateCategoryDto extends createZodDto(createCategorySchema) {}
export class UpdateCategoryDto extends createZodDto(updateCategorySchema) {}
export class ReorderCategoriesDto extends createZodDto(reorderCategoriesSchema) {}
export class CreateProductDto extends createZodDto(createProductSchema) {}
export class UpdateProductDto extends createZodDto(updateProductSchema) {}
export class AttachProductImageDto extends createZodDto(attachProductImageSchema) {}
