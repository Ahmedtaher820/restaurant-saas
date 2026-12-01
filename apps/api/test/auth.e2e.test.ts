import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_COOKIE, CSRF_HEADER, REFRESH_COOKIE } from '../src/common/constants/cookies';
import { resetEnvCache } from '../src/config/env';

/**
 * Negative and happy-path authentication tests against a real Nest app + Postgres.
 */
describe('Auth e2e', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://restaurant:restaurant@127.0.0.1:5432/restaurant_saas?schema=public';
    process.env.DIRECT_URL = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET ?? 'test-secret-with-at-least-32-characters!';
    process.env.AUTH_COOKIE_PATH_PREFIX = '/api/v1';
    process.env.COOKIE_SECURE = 'false';
    process.env.SWAGGER_ENABLED = 'false';
    resetEnvCache();

    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    await app.init();
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  async function bootstrapCsrf() {
    const csrf = await request(server).get('/api/v1/auth/csrf').expect(200);
    const csrfToken = csrf.body.csrfToken as string;
    const csrfCookie = csrf.headers['set-cookie'] as string[];
    return { csrfToken, csrfCookie };
  }

  it('rejects login without CSRF', async () => {
    await request(server)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@example.com', password: 'ChangeMeNow!123' })
      .expect(403);
  });

  it('rejects invalid credentials', async () => {
    const { csrfToken, csrfCookie } = await bootstrapCsrf();
    await request(server)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set(CSRF_HEADER, csrfToken)
      .send({ email: 'admin@example.com', password: 'WrongPassword!!!' })
      .expect(401);
  });

  it('rejects malformed login payloads', async () => {
    const { csrfToken, csrfCookie } = await bootstrapCsrf();
    await request(server)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set(CSRF_HEADER, csrfToken)
      .send({ email: 'not-an-email', password: 'short' })
      .expect(400);
  });

  it('logs in, reads /me, refreshes, and logs out', async () => {
    const { csrfToken, csrfCookie } = await bootstrapCsrf();
    const login = await request(server)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set(CSRF_HEADER, csrfToken)
      .send({ email: 'admin@example.com', password: 'ChangeMeNow!123' })
      .expect(200);

    expect(login.body.user.email).toBe('admin@example.com');
    expect(login.body.csrfToken).toBeTruthy();

    const cookies = login.headers['set-cookie'] as string[];
    expect(cookies.some((value) => value.startsWith('access_token='))).toBe(true);
    expect(cookies.some((value) => value.startsWith('refresh_token='))).toBe(true);
    expect(cookies.some((value) => value.includes('HttpOnly'))).toBe(true);

    const me = await request(server).get('/api/v1/auth/me').set('Cookie', cookies).expect(200);
    expect(me.body.role).toBe('SUPER_ADMIN');

    const nextCsrf = login.body.csrfToken as string;
    const refresh = await request(server)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies)
      .set(CSRF_HEADER, nextCsrf)
      .expect(200);
    expect(refresh.body.user.email).toBe('admin@example.com');

    const refreshedCookies = refresh.headers['set-cookie'] as string[];
    await request(server)
      .post('/api/v1/auth/logout')
      .set('Cookie', refreshedCookies)
      .set(CSRF_HEADER, refresh.body.csrfToken)
      .expect(204);

    await request(server).get('/api/v1/auth/me').set('Cookie', refreshedCookies).expect(401);
  });

  it('detects refresh token reuse and revokes the family', async () => {
    const { csrfToken, csrfCookie } = await bootstrapCsrf();
    const login = await request(server)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set(CSRF_HEADER, csrfToken)
      .send({ email: 'admin@example.com', password: 'ChangeMeNow!123' })
      .expect(200);

    const firstCookies = login.headers['set-cookie'] as string[];
    const firstCsrf = login.body.csrfToken as string;

    const refresh = await request(server)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookies)
      .set(CSRF_HEADER, firstCsrf)
      .expect(200);

    // Reuse the old refresh cookie after rotation (CSRF must match the old cookie jar).
    await request(server)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstCookies)
      .set(CSRF_HEADER, firstCsrf)
      .expect(401);

    // New rotated cookies should also be dead after family revoke.
    await request(server)
      .post('/api/v1/auth/refresh')
      .set('Cookie', refresh.headers['set-cookie'] as string[])
      .set(CSRF_HEADER, refresh.body.csrfToken as string)
      .expect(401);
  });

  it('rejects authenticated /me without cookies', async () => {
    await request(server).get('/api/v1/auth/me').expect(401);
  });

  it('keeps CSRF cookie name available after bootstrap', async () => {
    const csrf = await request(server).get('/api/v1/auth/csrf').expect(200);
    const cookies = csrf.headers['set-cookie'] as string[];
    expect(cookies.some((value) => value.startsWith(`${CSRF_COOKIE}=`))).toBe(true);
    expect(cookies.some((value) => value.startsWith(`${REFRESH_COOKIE}=`))).toBe(false);
  });
});
