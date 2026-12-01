import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_HEADER } from '../src/common/constants/cookies';
import { resetEnvCache } from '../src/config/env';

describe('Offers e2e', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let ownerCookies: string[] = [];
  let ownerCsrf = '';
  let otherCookies: string[] = [];
  let otherCsrf = '';
  let productA = '';
  let productB = '';
  let offerId = '';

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
    let superCookies = superLogin.cookies;
    let superCsrf = superLogin.csrfToken;
    const suffix = Date.now();

    const createRestaurant = async (slug: string, email: string, password: string) => {
      const created = await request(server)
        .post('/api/v1/platform/restaurants')
        .set('Cookie', superCookies)
        .set(CSRF_HEADER, superCsrf)
        .send({
          slug,
          nameI18n: { ar: slug, en: slug },
          timezone: 'Asia/Dubai',
          defaultLocale: 'en',
          currency: 'AED',
          owner: { email, fullName: 'Owner', password },
        })
        .expect(201);
      superCookies = mergeCookies(superCookies, created.headers['set-cookie'] as string[]);
      const next = await refreshCsrf(superCookies);
      superCookies = next.cookies;
      superCsrf = next.csrfToken;
      return created.body.id as string;
    };

    await createRestaurant(`off-a-${suffix}`, `off-a-${suffix}@example.com`, 'OffA-Pass!123');
    await createRestaurant(`off-b-${suffix}`, `off-b-${suffix}@example.com`, 'OffB-Pass!123');

    const owner = await login(`off-a-${suffix}@example.com`, 'OffA-Pass!123');
    ownerCookies = owner.cookies;
    ownerCsrf = owner.csrfToken;
    const other = await login(`off-b-${suffix}@example.com`, 'OffB-Pass!123');
    otherCookies = other.cookies;
    otherCsrf = other.csrfToken;

    let csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const category = await request(server)
      .post('/api/v1/admin/categories')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({ nameI18n: { ar: 'عروض', en: 'Offers' } })
      .expect(201);
    csrf = await refreshCsrf(mergeCookies(ownerCookies, category.headers['set-cookie']));
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const p1 = await request(server)
      .post('/api/v1/admin/products')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        categoryId: category.body.id,
        nameI18n: { ar: 'أ', en: 'A' },
        priceMinor: 1000,
      })
      .expect(201);
    productA = p1.body.id;
    csrf = await refreshCsrf(mergeCookies(ownerCookies, p1.headers['set-cookie']));
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const p2 = await request(server)
      .post('/api/v1/admin/products')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        categoryId: category.body.id,
        nameI18n: { ar: 'ب', en: 'B' },
        priceMinor: 1500,
      })
      .expect(201);
    productB = p2.body.id;
    csrf = await refreshCsrf(mergeCookies(ownerCookies, p2.headers['set-cookie']));
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  it('creates discount and combo offers and blocks cross-tenant access', async () => {
    const discount = await request(server)
      .post('/api/v1/admin/offers')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        kind: 'DISCOUNT',
        titleI18n: { ar: 'خصم', en: 'Ten off' },
        discountType: 'PERCENT',
        discountValue: 10,
        startsAt: new Date().toISOString(),
        isActive: true,
      })
      .expect(201);
    offerId = discount.body.id;
    expect(discount.body.kind).toBe('DISCOUNT');

    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const combo = await request(server)
      .post('/api/v1/admin/offers')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        kind: 'COMBO',
        titleI18n: { ar: 'كومبو', en: 'Combo' },
        discountType: 'FIXED_MINOR',
        discountValue: 500,
        originalPriceMinor: 2500,
        discountedPriceMinor: 2000,
        startsAt: new Date().toISOString(),
        products: [
          { productId: productA, quantity: 1 },
          { productId: productB, quantity: 1 },
        ],
      })
      .expect(201);
    expect(combo.body.products).toHaveLength(2);

    await request(server)
      .get(`/api/v1/admin/offers/${offerId}`)
      .set('Cookie', otherCookies)
      .expect(404);

    const otherRefresh = await refreshCsrf(otherCookies);
    await request(server)
      .post(`/api/v1/admin/offers/${offerId}/deactivate`)
      .set('Cookie', otherRefresh.cookies)
      .set(CSRF_HEADER, otherRefresh.csrfToken)
      .expect(404);
  });

  it('activates and deactivates offers for the owning tenant', async () => {
    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const deactivated = await request(server)
      .post(`/api/v1/admin/offers/${offerId}/deactivate`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .expect(201);
    expect(deactivated.body.isActive).toBe(false);

    const csrf2 = await refreshCsrf(ownerCookies);
    const activated = await request(server)
      .post(`/api/v1/admin/offers/${offerId}/activate`)
      .set('Cookie', csrf2.cookies)
      .set(CSRF_HEADER, csrf2.csrfToken)
      .expect(201);
    expect(activated.body.isActive).toBe(true);
  });
});
