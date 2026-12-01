import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_HEADER } from '../src/common/constants/cookies';
import { resetEnvCache } from '../src/config/env';

describe('Tenancy e2e (cross-tenant isolation)', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];

  let restaurantAId = '';
  let restaurantBId = '';
  let ownerACookies: string[] = [];
  let ownerACsrf = '';
  let ownerBCookies: string[] = [];
  let superCookies: string[] = [];
  let superCsrf = '';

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

    const bootstrap = async () => {
      const csrf = await request(server).get('/api/v1/auth/csrf').expect(200);
      return {
        csrfToken: csrf.body.csrfToken as string,
        cookies: csrf.headers['set-cookie'] as string[],
      };
    };

    const login = async (email: string, password: string) => {
      const { csrfToken, cookies } = await bootstrap();
      const res = await request(server)
        .post('/api/v1/auth/login')
        .set('Cookie', cookies)
        .set(CSRF_HEADER, csrfToken)
        .send({ email, password })
        .expect(200);
      return {
        cookies: res.headers['set-cookie'] as string[],
        csrfToken: res.body.csrfToken as string,
        user: res.body.user,
      };
    };

    const superLogin = await login('admin@example.com', 'ChangeMeNow!123');
    superCookies = superLogin.cookies;
    superCsrf = superLogin.csrfToken;

    const mergeCookies = (existing: string[], incoming?: string[]) => {
      const map = new Map<string, string>();
      for (const cookie of [...existing, ...(incoming ?? [])]) {
        const name = cookie.split('=')[0];
        if (name) {
          map.set(name, cookie);
        }
      }
      return [...map.values()];
    };

    const refreshCsrf = async (cookies: string[]) => {
      const res = await request(server).get('/api/v1/auth/csrf').set('Cookie', cookies).expect(200);
      return {
        csrfToken: res.body.csrfToken as string,
        cookies: mergeCookies(cookies, res.headers['set-cookie'] as string[]),
      };
    };

    const suffix = Date.now();
    const createA = await request(server)
      .post('/api/v1/platform/restaurants')
      .set('Cookie', superCookies)
      .set(CSRF_HEADER, superCsrf)
      .send({
        slug: `alpha-${suffix}`,
        nameI18n: { ar: 'ألفا', en: 'Alpha' },
        timezone: 'Africa/Cairo',
        defaultLocale: 'ar',
        currency: 'EGP',
        owner: {
          email: `owner-a-${suffix}@example.com`,
          fullName: 'Owner A',
          password: 'OwnerA-Pass!123',
        },
      })
      .expect(201);
    restaurantAId = createA.body.id;
    superCookies = mergeCookies(superCookies, createA.headers['set-cookie'] as string[]);

    // Refresh CSRF cookie + header together after the previous mutating call.
    const nextCsrf = await refreshCsrf(superCookies);
    superCookies = nextCsrf.cookies;
    superCsrf = nextCsrf.csrfToken;

    const createB = await request(server)
      .post('/api/v1/platform/restaurants')
      .set('Cookie', superCookies)
      .set(CSRF_HEADER, superCsrf)
      .send({
        slug: `beta-${suffix}`,
        nameI18n: { ar: 'بيتا', en: 'Beta' },
        timezone: 'Africa/Cairo',
        defaultLocale: 'en',
        currency: 'EGP',
        owner: {
          email: `owner-b-${suffix}@example.com`,
          fullName: 'Owner B',
          password: 'OwnerB-Pass!123',
        },
      })
      .expect(201);
    restaurantBId = createB.body.id;
    superCookies = mergeCookies(superCookies, createB.headers['set-cookie'] as string[]);

    const ownerA = await login(`owner-a-${suffix}@example.com`, 'OwnerA-Pass!123');
    ownerACookies = ownerA.cookies;
    ownerACsrf = ownerA.csrfToken;
    expect(ownerA.user.restaurantId).toBe(restaurantAId);

    const ownerB = await login(`owner-b-${suffix}@example.com`, 'OwnerB-Pass!123');
    ownerBCookies = ownerB.cookies;
    expect(ownerB.user.restaurantId).toBe(restaurantBId);
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows each owner to read their own restaurant', async () => {
    const a = await request(server)
      .get('/api/v1/admin/restaurant')
      .set('Cookie', ownerACookies)
      .expect(200);
    expect(a.body.id).toBe(restaurantAId);

    const b = await request(server)
      .get('/api/v1/admin/restaurant')
      .set('Cookie', ownerBCookies)
      .expect(200);
    expect(b.body.id).toBe(restaurantBId);
  });

  it('prevents owner A from reading restaurant B via X-Restaurant-Id spoofing', async () => {
    await request(server)
      .get('/api/v1/admin/restaurant')
      .set('Cookie', ownerACookies)
      .set('X-Restaurant-Id', restaurantBId)
      .expect(403);
  });

  it('prevents owner A from listing restaurant B members through platform route', async () => {
    await request(server)
      .get(`/api/v1/platform/restaurants/${restaurantBId}/members`)
      .set('Cookie', ownerACookies)
      .expect(403);
  });

  it('prevents owner A from patching restaurant B through platform route', async () => {
    await request(server)
      .patch(`/api/v1/platform/restaurants/${restaurantBId}`)
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({ timezone: 'UTC' })
      .expect(403);
  });

  it('ignores body restaurantId for authorization on admin update', async () => {
    const before = await request(server)
      .get('/api/v1/admin/restaurant')
      .set('Cookie', ownerBCookies)
      .expect(200);

    await request(server)
      .patch('/api/v1/admin/restaurant')
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({
        restaurantId: restaurantBId,
        nameI18n: { ar: 'اختراق', en: 'Hacked' },
      })
      .expect(400); // unknown keys rejected by strict Zod; even if accepted, tenant stays A

    const after = await request(server)
      .get('/api/v1/admin/restaurant')
      .set('Cookie', ownerBCookies)
      .expect(200);
    expect(after.body.nameI18n).toEqual(before.body.nameI18n);
  });

  it('allows owner A to update only restaurant A', async () => {
    const csrfRes = await request(server)
      .get('/api/v1/auth/csrf')
      .set('Cookie', ownerACookies)
      .expect(200);
    ownerACsrf = csrfRes.body.csrfToken as string;
    ownerACookies = [
      ...ownerACookies.filter((c) => !c.startsWith('csrf_token=')),
      ...((csrfRes.headers['set-cookie'] as string[]) ?? []),
    ];

    const updated = await request(server)
      .patch('/api/v1/admin/restaurant')
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({ timezone: 'Asia/Dubai' })
      .expect(200);
    expect(updated.body.id).toBe(restaurantAId);
    expect(updated.body.timezone).toBe('Asia/Dubai');

    const b = await request(server)
      .get('/api/v1/admin/restaurant')
      .set('Cookie', ownerBCookies)
      .expect(200);
    expect(b.body.timezone).toBe('Africa/Cairo');
  });

  it('allows super admin to manage both restaurants', async () => {
    const csrfRes = await request(server)
      .get('/api/v1/auth/csrf')
      .set('Cookie', superCookies)
      .expect(200);
    const csrf = csrfRes.body.csrfToken as string;
    superCookies = [
      ...superCookies.filter((c) => !c.startsWith('csrf_token=')),
      ...((csrfRes.headers['set-cookie'] as string[]) ?? []),
    ];

    const a = await request(server)
      .get(`/api/v1/platform/restaurants/${restaurantAId}`)
      .set('Cookie', superCookies)
      .expect(200);
    expect(a.body.id).toBe(restaurantAId);

    const b = await request(server)
      .patch(`/api/v1/platform/restaurants/${restaurantBId}`)
      .set('Cookie', superCookies)
      .set(CSRF_HEADER, csrf)
      .send({ isActive: true })
      .expect(200);
    expect(b.body.id).toBe(restaurantBId);
  });

  it('rejects switch-restaurant into a foreign tenant', async () => {
    const csrfRes = await request(server)
      .get('/api/v1/auth/csrf')
      .set('Cookie', ownerACookies)
      .expect(200);
    ownerACsrf = csrfRes.body.csrfToken as string;
    ownerACookies = [
      ...ownerACookies.filter((c) => !c.startsWith('csrf_token=')),
      ...((csrfRes.headers['set-cookie'] as string[]) ?? []),
    ];

    await request(server)
      .post('/api/v1/auth/switch-restaurant')
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({ restaurantId: restaurantBId })
      .expect(403);
  });
});
