import { createZodDto } from 'nestjs-zod';
import {
  createDiningTableSchema,
  qrValidateRequestSchema,
  updateDiningTableSchema,
} from '@restaurant-saas/shared';

export class CreateDiningTableDto extends createZodDto(createDiningTableSchema) {}
export class UpdateDiningTableDto extends createZodDto(updateDiningTableSchema) {}
export class QrValidateDto extends createZodDto(qrValidateRequestSchema) {}
