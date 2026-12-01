import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_HOST: z.string().default('0.0.0.0'),
    API_PORT: z.coerce.number().int().positive().default(3001),
    DATABASE_URL: z.string().min(1),
    DIRECT_URL: z.string().min(1).optional(),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    SWAGGER_ENABLED: z
      .union([z.boolean(), z.string()])
      .default(true)
      .transform((value) => {
        if (typeof value === 'boolean') {
          return value;
        }
        return value === 'true' || value === '1';
      }),
  })
  .transform((env) => ({
    ...env,
    DIRECT_URL: env.DIRECT_URL ?? env.DATABASE_URL,
  }));

/** Validated runtime environment for the API process. */
export type ApiEnv = z.infer<typeof envSchema>;

let cachedEnv: ApiEnv | undefined;

/**
 * Validates and caches process environment variables for the API.
 *
 * @throws {Error} When required environment variables are missing or invalid
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): ApiEnv {
  if (cachedEnv && source === process.env) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid API environment: ${details}`);
  }

  if (source === process.env) {
    cachedEnv = parsed.data;
  }

  return parsed.data;
}

/**
 * Nest ConfigModule validate hook.
 *
 * @param config - Raw configuration object from ConfigModule
 */
export function validateEnv(config: Record<string, unknown>): ApiEnv {
  return loadEnv(config as NodeJS.ProcessEnv);
}

/**
 * Clears the cached env (used by tests).
 */
export function resetEnvCache(): void {
  cachedEnv = undefined;
}
