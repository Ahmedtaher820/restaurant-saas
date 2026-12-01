import { z } from 'zod';

/**
 * Shared health-check payload returned by the API and consumed by the web client.
 */
export const healthResponseSchema = z
  .object({
    status: z.enum(['ok', 'degraded']),
    service: z.string().min(1),
    version: z.string().min(1),
    timestamp: z.string().datetime(),
    checks: z
      .object({
        database: z.enum(['up', 'down']),
      })
      .strict(),
  })
  .strict();

/** @see healthResponseSchema */
export type HealthResponse = z.infer<typeof healthResponseSchema>;
