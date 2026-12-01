import { createZodDto } from 'nestjs-zod';
import {
  mediaConfirmRequestSchema,
  mediaPresignRequestSchema,
} from '@restaurant-saas/shared';

/** @see mediaPresignRequestSchema */
export class MediaPresignDto extends createZodDto(mediaPresignRequestSchema) {}

/** @see mediaConfirmRequestSchema */
export class MediaConfirmDto extends createZodDto(mediaConfirmRequestSchema) {}
