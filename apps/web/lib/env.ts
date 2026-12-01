import { z } from 'zod';

const webEnvSchema = z.object({
  /**
   * Browser-facing API prefix. Defaults to same-origin BFF rewrite (`/backend`).
   */
  NEXT_PUBLIC_API_BASE_URL: z.string().min(1).default('/backend'),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  /**
   * Optional absolute Socket.IO origin. When unset, the browser uses same-origin `/orders`
   * (proxied to the API) so httpOnly auth cookies are sent.
   */
  NEXT_PUBLIC_WS_URL: z.string().url().optional(),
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
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL || undefined,
    API_INTERNAL_URL: process.env.API_INTERNAL_URL,
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
  });
}
