import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_HEADER } from '../src/common/constants/cookies';
import { resetEnvCache } from '../src/config/env';

describe('Menu e2e (categories & products)', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];

  let restaurantAId = '';
  let restaurantBId = '';
  let ownerACookies: string[] = [];
  let ownerACsrf = '';
  let ownerBCookies: string[] = [];
  let categoryAId = '';
  let productAId = '';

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
    process.env.MEDIA_STORAGE = 'local';
    process.env.MEDIA_LOCAL_DIR = '.data/media-menu-test';
    process.env.MEDIA_PUBLIC_BASE_URL = 'http://127.0.0.1:3001/api/v1';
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

    const createRestaurant = async (slug: string, ownerEmail: string, password: string) => {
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
          owner: { email: ownerEmail, fullName: 'Owner', password },
        })
        .expect(201);
      superCookies = mergeCookies(superCookies, created.headers['set-cookie'] as string[]);
      const next = await refreshCsrf(superCookies);
      superCookies = next.cookies;
      superCsrf = next.csrfToken;
      return created.body.id as string;
    };

    restaurantAId = await createRestaurant(
      `menu-a-${suffix}`,
      `menu-a-${suffix}@example.com`,
      'MenuA-Pass!123',
    );
    restaurantBId = await createRestaurant(
      `menu-b-${suffix}`,
      `menu-b-${suffix}@example.com`,
      'MenuB-Pass!123',
    );

    const ownerA = await login(`menu-a-${suffix}@example.com`, 'MenuA-Pass!123');
    ownerACookies = ownerA.cookies;
    ownerACsrf = ownerA.csrfToken;
    const ownerB = await login(`menu-b-${suffix}@example.com`, 'MenuB-Pass!123');
    ownerBCookies = ownerB.cookies;
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates ordered categories and AED-priced products dynamically', async () => {
    let csrf = await refreshCsrf(ownerACookies);
    ownerACookies = csrf.cookies;
    ownerACsrf = csrf.csrfToken;

    const cat1 = await request(server)
      .post('/api/v1/admin/categories')
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({ nameI18n: { ar: 'مشروبات', en: 'Drinks' } })
      .expect(201);
    categoryAId = cat1.body.id;

    csrf = await refreshCsrf(ownerACookies);
    ownerACookies = csrf.cookies;
    ownerACsrf = csrf.csrfToken;

    const cat2 = await request(server)
      .post('/api/v1/admin/categories')
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({ nameI18n: { ar: 'أطباق', en: 'Mains' } })
      .expect(201);

    csrf = await refreshCsrf(ownerACookies);
    ownerACookies = csrf.cookies;
    ownerACsrf = csrf.csrfToken;

    const reordered = await request(server)
      .put('/api/v1/admin/categories/reorder')
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({ orderedIds: [cat2.body.id, categoryAId] })
      .expect(200);
    expect(reordered.body.map((c: { id: string }) => c.id)).toEqual([
      cat2.body.id,
      categoryAId,
    ]);

    csrf = await refreshCsrf(ownerACookies);
    ownerACookies = csrf.cookies;
    ownerACsrf = csrf.csrfToken;

    const product = await request(server)
      .post('/api/v1/admin/products')
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({
        categoryId: categoryAId,
        nameI18n: { ar: 'قهوة', en: 'Coffee' },
        descriptionI18n: { ar: 'طازجة', en: 'Fresh brew' },
        priceAed: 18.5,
      })
      .expect(201);

    expect(product.body.currency).toBe('AED');
    expect(product.body.priceMinor).toBe(1850);
    expect(product.body.priceAed).toBe(18.5);
    expect(product.body.isAvailable).toBe(true);
    productAId = product.body.id;
  });

  it('uploads a product image and toggles availability', async () => {
    let csrf = await refreshCsrf(ownerACookies);
    ownerACookies = csrf.cookies;
    ownerACsrf = csrf.csrfToken;

    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );

    const presign = await request(server)
      .post('/api/v1/admin/media/presign')
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({
        purpose: 'PRODUCT',
        mimeType: 'image/png',
        byteSize: png.byteLength,
        fileName: 'coffee.png',
      })
      .expect(201);

    await request(server)
      .put(`/api/v1${presign.body.uploadUrl}`)
      .set('Content-Type', 'image/png')
      .send(png)
      .expect(200);

    csrf = await refreshCsrf(ownerACookies);
    ownerACookies = csrf.cookies;
    ownerACsrf = csrf.csrfToken;

    const confirmed = await request(server)
      .post('/api/v1/admin/media/confirm')
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({
        objectKey: presign.body.objectKey,
        purpose: 'PRODUCT',
        mimeType: 'image/png',
        byteSize: png.byteLength,
      })
      .expect(201);

    csrf = await refreshCsrf(ownerACookies);
    ownerACookies = csrf.cookies;
    ownerACsrf = csrf.csrfToken;

    const withImage = await request(server)
      .post(`/api/v1/admin/products/${productAId}/image`)
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({ mediaAssetId: confirmed.body.id })
      .expect(201);
    expect(withImage.body.imageAssetId).toBe(confirmed.body.id);

    csrf = await refreshCsrf(ownerACookies);
    ownerACookies = csrf.cookies;
    ownerACsrf = csrf.csrfToken;

    const deactivated = await request(server)
      .patch(`/api/v1/admin/products/${productAId}`)
      .set('Cookie', ownerACookies)
      .set(CSRF_HEADER, ownerACsrf)
      .send({ isAvailable: false })
      .expect(200);
    expect(deactivated.body.isAvailable).toBe(false);
  });

  it('prevents restaurant B from reading or mutating restaurant A menu', async () => {
    await request(server)
      .get('/api/v1/admin/products')
      .set('Cookie', ownerBCookies)
      .expect(200)
      .expect((res) => {
        expect(res.body.find((p: { id: string }) => p.id === productAId)).toBeUndefined();
      });

    const csrf = await refreshCsrf(ownerBCookies);
    await request(server)
      .patch(`/api/v1/admin/products/${productAId}`)
      .set('Cookie', csrf.cookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .send({ isAvailable: true })
      .expect(404);

    await request(server)
      .get(`/api/v1/admin/products/${productAId}`)
      .set('Cookie', ownerBCookies)
      .expect(404);

    // Spoofing restaurant A via header must not expose A data for B's session.
    await request(server)
      .get('/api/v1/admin/categories')
      .set('Cookie', ownerBCookies)
      .set('X-Restaurant-Id', restaurantAId)
      .expect(403);

    expect(restaurantBId).toBeTruthy();
  });
});
