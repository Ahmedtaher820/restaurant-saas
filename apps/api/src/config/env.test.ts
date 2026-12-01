import { describe, expect, it } from 'vitest';

import { loadEnv, resetEnvCache } from './env';

describe('loadEnv', () => {
  it('parses defaults and CORS origins', () => {
    resetEnvCache();
    const env = loadEnv({
      DATABASE_URL: 'postgresql://restaurant:restaurant@localhost:5432/restaurant_saas',
      CORS_ORIGINS: 'http://localhost:3000, http://127.0.0.1:3000',
      SWAGGER_ENABLED: 'true',
    });

    expect(env.API_PORT).toBe(3001);
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3000', 'http://127.0.0.1:3000']);
    expect(env.SWAGGER_ENABLED).toBe(true);
    expect(env.DIRECT_URL).toContain('restaurant_saas');
  });

  it('fails when DATABASE_URL is missing', () => {
    resetEnvCache();
    expect(() => loadEnv({} as NodeJS.ProcessEnv)).toThrow(/DATABASE_URL/);
  });
});
