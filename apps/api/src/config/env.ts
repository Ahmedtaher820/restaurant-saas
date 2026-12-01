import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

// Ensure `.env` is available before Nest module factories evaluate.
// Override polluted shell vars (e.g. AUTH_COOKIE_PATH_PREFIX=/api/v1 from e2e)
// so local `apps/api/.env` / BFF defaults win in development.
loadDotenv({
  override: process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test',
});

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .default(true)
  .transform((value) => {
    if (typeof value === 'boolean') {
      return value;
    }
    return value === 'true' || value === '1';
  });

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
    SWAGGER_ENABLED: booleanFromEnv,
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 7),
    COOKIE_SECURE: booleanFromEnv.default(false),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    AUTH_COOKIE_PATH_PREFIX: z.string().default('/backend'),
    THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
    AUTH_THROTTLE_LIMIT: z.coerce.number().int().positive().default(10),
    MEDIA_STORAGE: z.enum(['local', 'r2']).default('local'),
    MEDIA_LOCAL_DIR: z.string().default('.data/media'),
    MEDIA_PUBLIC_BASE_URL: z.string().url().default('http://127.0.0.1:3001/api/v1'),
    R2_ACCOUNT_ID: z.string().optional(),
    R2_ACCESS_KEY_ID: z.string().optional(),
    R2_SECRET_ACCESS_KEY: z.string().optional(),
    R2_BUCKET: z.string().optional(),
    R2_PUBLIC_BASE_URL: z.string().url().optional(),
    R2_ENDPOINT: z.string().url().optional(),
    QR_PEPPER: z.string().min(32).default('dev-only-qr-pepper-change-me-32chars!!'),
    PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
    QR_DEFAULT_LOCALE: z.enum(['ar', 'en']).default('ar'),
    QR_TOKEN_TTL_DAYS: z.coerce.number().int().positive().max(3650).optional(),
    MENU_IMPORT_ENABLED: booleanFromEnv.default(true),
    MENU_IMPORT_PROVIDER: z.enum(['stub', 'openai']).default('stub'),
    OPENAI_API_KEY: z.string().optional(),
    OPENAI_MENU_MODEL: z.string().default('gpt-4o'),
    MENU_IMPORT_MAX_FILES_PER_IMPORT: z.coerce.number().int().positive().default(20),
    MENU_IMPORT_MAX_FILE_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .default(20 * 1024 * 1024),
    MENU_IMPORT_MAX_PAGES_PER_FILE: z.coerce.number().int().positive().default(30),
    MENU_IMPORT_MAX_PAGES_PER_DAY: z.coerce.number().int().positive().default(200),
    MENU_IMPORT_MAX_CONCURRENT_JOBS: z.coerce.number().int().positive().default(2),
    MENU_IMPORT_WORKER_POLL_MS: z.coerce.number().int().positive().default(2000),
    MENU_IMPORT_IMAGE_CONFIDENCE_MIN: z.coerce.number().min(0).max(1).default(0.72),
    ORDER_SESSION_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 4),
    /** When true, Nest Socket.IO gateway is enabled (preferred secure realtime). */
    ORDERS_REALTIME_ENABLED: booleanFromEnv.default(true),
    /**
     * Optional Supabase Realtime. Left unset intentionally — without guaranteed
     * claim-scoped auth we use the Nest WebSocket gateway instead.
     */
    SUPABASE_URL: z.string().url().optional(),
    SUPABASE_JWT_SECRET: z.string().min(16).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.MENU_IMPORT_PROVIDER === 'openai' && !env.OPENAI_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OPENAI_API_KEY'],
        message: 'OPENAI_API_KEY is required when MENU_IMPORT_PROVIDER=openai',
      });
    }
  })
  .superRefine((env, ctx) => {
    if (env.MEDIA_STORAGE === 'r2') {
      for (const key of [
        'R2_ACCOUNT_ID',
        'R2_ACCESS_KEY_ID',
        'R2_SECRET_ACCESS_KEY',
        'R2_BUCKET',
        'R2_PUBLIC_BASE_URL',
      ] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} is required when MEDIA_STORAGE=r2`,
          });
        }
      }
    }
  })
  .transform((env) => ({
    ...env,
    DIRECT_URL: env.DIRECT_URL ?? env.DATABASE_URL,
    COOKIE_SECURE: env.NODE_ENV === 'production' ? true : env.COOKIE_SECURE,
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
