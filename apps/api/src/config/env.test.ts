import { describe, expect, it } from 'vitest';

import { loadEnv, resetEnvCache } from './env';

const baseEnv = {
  DATABASE_URL: 'postgresql://restaurant:restaurant@localhost:5432/restaurant_saas',
  JWT_ACCESS_SECRET: 'test-secret-with-at-least-32-characters!',
  CORS_ORIGINS: 'http://localhost:3000, http://127.0.0.1:3000',
  SWAGGER_ENABLED: 'true',
  COOKIE_SECURE: 'false',
};

describe('loadEnv', () => {
  it('parses defaults and CORS origins', () => {
    resetEnvCache();
    const env = loadEnv(baseEnv);

    expect(env.API_PORT).toBe(3001);
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3000', 'http://127.0.0.1:3000']);
    expect(env.SWAGGER_ENABLED).toBe(true);
    expect(env.DIRECT_URL).toContain('restaurant_saas');
    expect(env.JWT_ACCESS_TTL_SECONDS).toBe(900);
  });

  it('fails when DATABASE_URL is missing', () => {
    resetEnvCache();
    expect(() =>
      loadEnv({
        JWT_ACCESS_SECRET: 'test-secret-with-at-least-32-characters!',
      } as NodeJS.ProcessEnv),
    ).toThrow(/DATABASE_URL/);
  });

  it('fails when JWT_ACCESS_SECRET is too short', () => {
    resetEnvCache();
    expect(() =>
      loadEnv({
        DATABASE_URL: 'postgresql://restaurant:restaurant@localhost:5432/restaurant_saas',
        JWT_ACCESS_SECRET: 'short',
      } as NodeJS.ProcessEnv),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });
});
