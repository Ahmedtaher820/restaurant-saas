import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_HEADER } from '../src/common/constants/cookies';
import { resetEnvCache } from '../src/config/env';

describe('Public menu e2e', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let slug = '';
  let rawToken = '';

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
    process.env.QR_PEPPER = 'test-qr-pepper-with-at-least-32-chars!!';
    process.env.PUBLIC_APP_URL = 'http://localhost:3000';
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
    const suffix = Date.now();
    slug = `pub-${suffix}`;

    await request(server)
      .post('/api/v1/platform/restaurants')
      .set('Cookie', superLogin.cookies)
      .set(CSRF_HEADER, superLogin.csrfToken)
      .send({
        slug,
        nameI18n: { ar: 'عام', en: 'Public' },
        timezone: 'Asia/Dubai',
        defaultLocale: 'en',
        currency: 'AED',
        owner: {
          email: `pub-${suffix}@example.com`,
          fullName: 'Owner',
          password: 'PubOwner-Pass!123',
        },
      })
      .expect(201);

    const owner = await login(`pub-${suffix}@example.com`, 'PubOwner-Pass!123');
    let cookies = owner.cookies;
    let csrf = owner.csrfToken;

    await request(server)
      .patch('/api/v1/admin/restaurant/branding')
      .set('Cookie', cookies)
      .set(CSRF_HEADER, csrf)
      .send({
        primaryColor: '#115544',
        secondaryColor: '#102018',
        accentColor: '#C5A46D',
      })
      .expect(200);

    let next = await refreshCsrf(cookies);
    cookies = next.cookies;
    csrf = next.csrfToken;

    const cat = await request(server)
      .post('/api/v1/admin/categories')
      .set('Cookie', cookies)
      .set(CSRF_HEADER, csrf)
      .send({ nameI18n: { ar: 'مشروبات', en: 'Drinks' } })
      .expect(201);

    next = await refreshCsrf(cookies);
    cookies = next.cookies;
    csrf = next.csrfToken;

    await request(server)
      .post('/api/v1/admin/products')
      .set('Cookie', cookies)
      .set(CSRF_HEADER, csrf)
      .send({
        categoryId: cat.body.id,
        nameI18n: { ar: 'قهوة', en: 'Coffee' },
        descriptionI18n: { ar: 'طازجة', en: 'Fresh' },
        priceAed: 22,
        isAvailable: true,
      })
      .expect(201);

    next = await refreshCsrf(cookies);
    cookies = next.cookies;
    csrf = next.csrfToken;

    await request(server)
      .post('/api/v1/admin/products')
      .set('Cookie', cookies)
      .set(CSRF_HEADER, csrf)
      .send({
        categoryId: cat.body.id,
        nameI18n: { ar: 'مخفي', en: 'Hidden' },
        priceAed: 9,
        isAvailable: false,
      })
      .expect(201);

    next = await refreshCsrf(cookies);
    cookies = next.cookies;
    csrf = next.csrfToken;

    await request(server)
      .post('/api/v1/admin/categories')
      .set('Cookie', cookies)
      .set(CSRF_HEADER, csrf)
      .send({ nameI18n: { ar: 'مغلق', en: 'Closed' }, isActive: false })
      .expect(201);

    next = await refreshCsrf(cookies);
    cookies = next.cookies;
    csrf = next.csrfToken;

    const table = await request(server)
      .post('/api/v1/admin/tables')
      .set('Cookie', cookies)
      .set(CSRF_HEADER, csrf)
      .send({ code: 'P-1' })
      .expect(201);
    rawToken = table.body.qr.rawToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns branded public menu with server prices and only available items', async () => {
    const res = await request(server).get(`/api/v1/public/restaurants/${slug}/menu`).expect(200);
    expect(res.body.slug).toBe(slug);
    expect(res.body.branding.primaryColor).toBe('#115544');
    expect(res.body.categories).toHaveLength(1);
    expect(res.body.categories[0].products).toHaveLength(1);
    expect(res.body.categories[0].products[0].priceMinor).toBe(2200);
    expect(res.body.categories[0].products[0].currency).toBe('AED');
    expect(res.body.categories[0].nameI18n.en).toBe('Drinks');
  });

  it('returns 404 for unknown slug', async () => {
    await request(server).get('/api/v1/public/restaurants/does-not-exist-xyz/menu').expect(404);
  });

  it('resolves restaurant/table from QR then serves the matching public menu', async () => {
    const validated = await request(server)
      .post('/api/v1/public/qr/validate')
      .send({ token: rawToken })
      .expect(200);

    expect(validated.body.restaurantSlug).toBe(slug);
    expect(validated.body.tableCode).toBe('P-1');

    const menu = await request(server)
      .get(`/api/v1/public/restaurants/${validated.body.restaurantSlug}/menu`)
      .expect(200);
    expect(menu.body.restaurantId).toBe(validated.body.restaurantId);
  });
});
