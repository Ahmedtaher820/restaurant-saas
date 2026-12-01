import { createZodDto } from 'nestjs-zod';
import { loginRequestSchema } from '@restaurant-saas/shared';

/**
 * Login body DTO backed by the shared Zod schema.
 */
export class LoginDto extends createZodDto(loginRequestSchema) {}
