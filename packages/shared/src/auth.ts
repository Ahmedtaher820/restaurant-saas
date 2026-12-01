import { z } from 'zod';

import { UserRole } from './enums';

/** Login request body. */
export const loginRequestSchema = z
  .object({
    email: z.string().email().max(320),
    password: z.string().min(8).max(128),
  })
  .strict();

/** @see loginRequestSchema */
export type LoginRequest = z.infer<typeof loginRequestSchema>;

/** Authenticated user projection returned by the API (never includes secrets). */
export const authUserSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    fullName: z.string().min(1),
    role: z.nativeEnum(UserRole),
    restaurantId: z.string().uuid().nullable(),
  })
  .strict();

/** @see authUserSchema */
export type AuthUser = z.infer<typeof authUserSchema>;

/** Successful login / refresh response body. */
export const authSessionResponseSchema = z
  .object({
    user: authUserSchema,
    csrfToken: z.string().min(16),
  })
  .strict();

/** @see authSessionResponseSchema */
export type AuthSessionResponse = z.infer<typeof authSessionResponseSchema>;

/** CSRF bootstrap response. */
export const csrfResponseSchema = z
  .object({
    csrfToken: z.string().min(16),
  })
  .strict();

/** @see csrfResponseSchema */
export type CsrfResponse = z.infer<typeof csrfResponseSchema>;
