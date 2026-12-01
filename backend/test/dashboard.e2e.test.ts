import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_HEADER } from '../src/common/constants/cookies';
import { resetEnvCache } from '../src/config/env';

describe('Dashboard & media e2e', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let restaurantId = '';
  let ownerCookies: string[] = [];
  let ownerCsrf = '';
  let staffCookies: string[] = [];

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
    process.env.MEDIA_LOCAL_DIR = '.data/media-test';
    process.env.MEDIA_PUBLIC_BASE_URL = 'http://127.0.0.1:3001/api/v1';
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
      };
    };

    const superLogin = await login('admin@example.com', 'ChangeMeNow!123');
    const superCookies = superLogin.cookies;
    const superCsrf = superLogin.csrfToken;

    const suffix = Date.now();
    const create = await request(server)
      .post('/api/v1/platform/restaurants')
      .set('Cookie', superCookies)
      .set(CSRF_HEADER, superCsrf)
      .send({
        slug: `dash-${suffix}`,
        nameI18n: { ar: 'لوحة', en: 'Dash' },
        timezone: 'Africa/Cairo',
        defaultLocale: 'ar',
        currency: 'EGP',
        owner: {
          email: `dash-owner-${suffix}@example.com`,
          fullName: 'Dash Owner',
          password: 'DashOwner-Pass!123',
        },
      })
      .expect(201);

    restaurantId = create.body.id;
    expect(create.body.logoUrl).toBeNull();

    const owner = await login(`dash-owner-${suffix}@example.com`, 'DashOwner-Pass!123');
    ownerCookies = owner.cookies;
    ownerCsrf = owner.csrfToken;

    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const staff = await request(server)
      .post('/api/v1/admin/restaurant/members')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        email: `dash-staff-${suffix}@example.com`,
        fullName: 'Dash Staff',
        password: 'DashStaff-Pass!123',
        memberRole: 'STAFF',
      })
      .expect(201);
    expect(staff.body.memberRole).toBe('STAFF');

    const staffLogin = await login(`dash-staff-${suffix}@example.com`, 'DashStaff-Pass!123');
    staffCookies = staffLogin.cookies;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns dashboard overview for the owner', async () => {
    const res = await request(server)
      .get('/api/v1/admin/dashboard/overview')
      .set('Cookie', ownerCookies)
      .expect(200);

    expect(res.body.restaurantId).toBe(restaurantId);
    expect(res.body.memberCount).toBeGreaterThanOrEqual(2);
    expect(res.body.branding.primaryColor).toMatch(/^#/);
    expect(res.body.enabledLocales).toContain('ar');
  });

  it('allows owner to update branding and locales', async () => {
    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const branding = await request(server)
      .patch('/api/v1/admin/restaurant/branding')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        primaryColor: '#114433',
        secondaryColor: '#101820',
        accentColor: '#D4AF37',
      })
      .expect(200);
    expect(branding.body.settings.branding.primaryColor).toBe('#114433');

    const next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;

    const locales = await request(server)
      .patch('/api/v1/admin/restaurant/locales')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        defaultLocale: 'en',
        enabledLocales: ['en', 'ar'],
      })
      .expect(200);
    expect(locales.body.defaultLocale).toBe('en');
  });

  it('rejects staff branding updates (permission-aware)', async () => {
    const csrf = await refreshCsrf(staffCookies);
    await request(server)
      .patch('/api/v1/admin/restaurant/branding')
      .set('Cookie', csrf.cookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .send({
        primaryColor: '#000000',
        secondaryColor: '#111111',
        accentColor: '#222222',
      })
      .expect(403);
  });

  it('uploads logo via local media flow and attaches it', async () => {
    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );

    const presign = await request(server)
      .post('/api/v1/admin/media/presign')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        purpose: 'LOGO',
        mimeType: 'image/png',
        byteSize: png.byteLength,
        fileName: 'logo.png',
      })
      .expect(201);

    expect(presign.body.strategy).toBe('local');
    expect(presign.body.objectKey).toContain(`restaurants/${restaurantId}/logo/`);

    await request(server)
      .put(`/api/v1${presign.body.uploadUrl}`)
      .set('Content-Type', 'image/png')
      .send(png)
      .expect(200);

    const confirmCsrf = await refreshCsrf(ownerCookies);
    ownerCookies = confirmCsrf.cookies;
    ownerCsrf = confirmCsrf.csrfToken;

    const confirmed = await request(server)
      .post('/api/v1/admin/media/confirm')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        objectKey: presign.body.objectKey,
        purpose: 'LOGO',
        mimeType: 'image/png',
        byteSize: png.byteLength,
      })
      .expect(201);

    const attachCsrf = await refreshCsrf(ownerCookies);
    ownerCookies = attachCsrf.cookies;
    ownerCsrf = attachCsrf.csrfToken;

    const attached = await request(server)
      .post('/api/v1/admin/restaurant/logo')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({ mediaAssetId: confirmed.body.id })
      .expect(201);

    expect(attached.body.logoAssetId).toBe(confirmed.body.id);
    expect(attached.body.logoUrl).toContain('/public/media/restaurants/');

    const parts = presign.body.objectKey.split('/');
    const publicPath = `/api/v1/public/media/${parts.join('/')}`;
    const file = await request(server).get(publicPath).expect(200);
    expect(file.headers['content-type']).toContain('image/png');
    expect(Buffer.isBuffer(file.body) ? file.body.length : String(file.body).length).toBeGreaterThan(
      0,
    );
  });
});
