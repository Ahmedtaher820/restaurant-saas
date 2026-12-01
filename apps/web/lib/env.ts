import { z } from 'zod';

const webEnvSchema = z.object({
  /**
   * Browser-facing API prefix. Defaults to same-origin BFF rewrite (`/backend`).
   */
  NEXT_PUBLIC_API_BASE_URL: z.string().min(1).default('/backend'),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  /**
   * Server-only upstream used by Next rewrites / middleware JWT verification helpers.
   */
  API_INTERNAL_URL: z.string().url().default('http://127.0.0.1:3001'),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
});

/**
 * Reads and validates web environment variables.
 */
export function getWebEnv() {
  return webEnvSchema.parse({
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    API_INTERNAL_URL: process.env.API_INTERNAL_URL,
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
  });
}
