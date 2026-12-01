import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_HEADER } from '../src/common/constants/cookies';
import { resetEnvCache } from '../src/config/env';

describe('Platform / super-admin e2e', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let superCookies: string[] = [];
  let superCsrf = '';
  let restaurantId = '';
  let ownerCookies: string[] = [];

  const mergeCookies = (existing: string[], incoming?: string[]) => {
    const map = new Map<string, string>();
    for (const cookie of [...existing, ...(incoming ?? [])]) {
      const name = cookie.split('=')[0];
      if (name) map.set(name, cookie);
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
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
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
      };
    };

    const superLogin = await login('admin@example.com', 'ChangeMeNow!123');
    superCookies = superLogin.cookies;
    superCsrf = superLogin.csrfToken;
    const suffix = Date.now();

    const created = await request(server)
      .post('/api/v1/platform/restaurants')
      .set('Cookie', superCookies)
      .set(CSRF_HEADER, superCsrf)
      .send({
        slug: `plat-${suffix}`,
        nameI18n: { ar: 'منصة', en: 'Platform' },
        timezone: 'Asia/Dubai',
        defaultLocale: 'en',
        currency: 'AED',
        owner: {
          email: `plat-${suffix}@example.com`,
          fullName: 'Owner',
          password: 'PlatOwner-Pass!123',
        },
      })
      .expect(201);
    restaurantId = created.body.id;
    superCookies = mergeCookies(superCookies, created.headers['set-cookie'] as string[]);
    const next = await refreshCsrf(superCookies);
    superCookies = next.cookies;
    superCsrf = next.csrfToken;

    const owner = await login(`plat-${suffix}@example.com`, 'PlatOwner-Pass!123');
    ownerCookies = owner.cookies;
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  it('lists plans/features and manages restaurant activation + subscription', async () => {
    const plans = await request(server)
      .get('/api/v1/platform/plans')
      .set('Cookie', superCookies)
      .expect(200);
    expect(plans.body.some((plan: { code: string }) => plan.code === 'STARTER')).toBe(true);

    const features = await request(server)
      .get('/api/v1/platform/features')
      .set('Cookie', superCookies)
      .expect(200);
    expect(features.body.some((feature: { code: string }) => feature.code === 'OFFERS')).toBe(
      true,
    );

    const sub = await request(server)
      .get(`/api/v1/platform/restaurants/${restaurantId}/subscription`)
      .set('Cookie', superCookies)
      .expect(200);
    expect(sub.body.planCode).toBe('STARTER');
    expect(sub.body.featureCodes).toContain('OFFERS');

    const growth = plans.body.find((plan: { code: string }) => plan.code === 'GROWTH');
    const csrf = await refreshCsrf(superCookies);
    superCookies = csrf.cookies;
    superCsrf = csrf.csrfToken;

    const assigned = await request(server)
      .post(`/api/v1/platform/restaurants/${restaurantId}/subscription`)
      .set('Cookie', superCookies)
      .set(CSRF_HEADER, superCsrf)
      .send({ planId: growth.id, status: 'ACTIVE' })
      .expect(201);
    expect(assigned.body.planCode).toBe('GROWTH');

    const csrf2 = await refreshCsrf(superCookies);
    const deactivated = await request(server)
      .post(`/api/v1/platform/restaurants/${restaurantId}/activation`)
      .set('Cookie', csrf2.cookies)
      .set(CSRF_HEADER, csrf2.csrfToken)
      .send({ isActive: false })
      .expect(201);
    expect(deactivated.body.isActive).toBe(false);

    // Owner cannot access inactive restaurant admin APIs.
    await request(server).get('/api/v1/admin/restaurant').set('Cookie', ownerCookies).expect(403);

    const csrf3 = await refreshCsrf(csrf2.cookies);
    await request(server)
      .post(`/api/v1/platform/restaurants/${restaurantId}/activation`)
      .set('Cookie', csrf3.cookies)
      .set(CSRF_HEADER, csrf3.csrfToken)
      .send({ isActive: true })
      .expect(201);
  });

  it('creates platform admins and blocks restaurant owners', async () => {
    const csrf = await refreshCsrf(superCookies);
    const suffix = Date.now();
    const created = await request(server)
      .post('/api/v1/platform/users')
      .set('Cookie', csrf.cookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .send({
        email: `support-${suffix}@example.com`,
        fullName: 'Support',
        password: 'Support-Pass!123',
        role: 'PLATFORM_SUPPORT',
      })
      .expect(201);
    expect(created.body.role).toBe('PLATFORM_SUPPORT');

    await request(server).get('/api/v1/platform/users').set('Cookie', ownerCookies).expect(403);

    const csrf2 = await refreshCsrf(csrf.cookies);
    await request(server)
      .post(`/api/v1/platform/restaurants/${restaurantId}/features`)
      .set('Cookie', csrf2.cookies)
      .set(CSRF_HEADER, csrf2.csrfToken)
      .send({
        overrides: [{ featureCode: 'MENU_IMPORT', enabled: false }],
      })
      .expect(201);
  });
});
