import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_HEADER } from '../src/common/constants/cookies';
import { hashQrToken } from '../src/common/utils/crypto.util';
import { resetEnvCache } from '../src/config/env';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Tables & QR e2e', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let prisma: PrismaService;

  let ownerCookies: string[] = [];
  let ownerCsrf = '';
  let otherCookies: string[] = [];
  let tableId = '';
  let rawToken = '';
  let restaurantId = '';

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
    prisma = app.get(PrismaService);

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

    restaurantId = await createRestaurant(
      `qr-a-${suffix}`,
      `qr-a-${suffix}@example.com`,
      'QrA-Pass!123',
    );
    await createRestaurant(`qr-b-${suffix}`, `qr-b-${suffix}@example.com`, 'QrB-Pass!123');

    const owner = await login(`qr-a-${suffix}@example.com`, 'QrA-Pass!123');
    ownerCookies = owner.cookies;
    ownerCsrf = owner.csrfToken;
    const other = await login(`qr-b-${suffix}@example.com`, 'QrB-Pass!123');
    otherCookies = other.cookies;

    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const created = await request(server)
      .post('/api/v1/admin/tables')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        code: 'T-1',
        nameI18n: { ar: 'طاولة 1', en: 'Table 1' },
        seats: 4,
      })
      .expect(201);

    tableId = created.body.table.id;
    rawToken = created.body.qr.rawToken;
    expect(created.body.qr.qrPngDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(created.body.table.restaurantId).toBe(restaurantId);

    // Raw token must not equal sequential DB id.
    expect(rawToken).not.toBe(tableId);
    expect(rawToken.length).toBeGreaterThanOrEqual(40);
  });

  afterAll(async () => {
    await app.close();
  });

  it('validates an active QR and resolves restaurant + table without trusting client ids', async () => {
    const res = await request(server)
      .post('/api/v1/public/qr/validate')
      .send({ token: rawToken })
      .expect(200);

    expect(res.body.restaurantId).toBe(restaurantId);
    expect(res.body.tableId).toBe(tableId);
    expect(res.body.tableCode).toBe('T-1');
    expect(res.body.restaurantSlug).toContain('qr-a-');
  });

  it('rejects invalid / tampered tokens', async () => {
    await request(server)
      .post('/api/v1/public/qr/validate')
      .send({ token: 'totally-not-a-real-token-value-xxxxx' })
      .expect(401);

    const tampered = `${rawToken.slice(0, -4)}XXXX`;
    await request(server)
      .post('/api/v1/public/qr/validate')
      .send({ token: tampered })
      .expect(401);
  });

  it('rejects revoked tokens', async () => {
    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    await request(server)
      .post(`/api/v1/admin/tables/${tableId}/qr/revoke`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .expect(201);

    await request(server)
      .post('/api/v1/public/qr/validate')
      .send({ token: rawToken })
      .expect(410);

    // Remint for subsequent tests.
    const next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;
    const regen = await request(server)
      .post(`/api/v1/admin/tables/${tableId}/qr/regenerate`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .expect(201);
    rawToken = regen.body.rawToken;
  });

  it('rejects rotated (previous) tokens after regeneration', async () => {
    const previous = rawToken;
    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const regen = await request(server)
      .post(`/api/v1/admin/tables/${tableId}/qr/regenerate`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .expect(201);

    await request(server)
      .post('/api/v1/public/qr/validate')
      .send({ token: previous })
      .expect(410);

    await request(server)
      .post('/api/v1/public/qr/validate')
      .send({ token: regen.body.rawToken })
      .expect(200);

    rawToken = regen.body.rawToken;
  });

  it('rejects expired tokens', async () => {
    const tokenHash = hashQrToken(rawToken, process.env.QR_PEPPER!);
    await prisma.qrToken.update({
      where: { tokenHash },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    await request(server)
      .post('/api/v1/public/qr/validate')
      .send({ token: rawToken })
      .expect(410);

    const stored = await prisma.qrToken.findUnique({ where: { tokenHash } });
    expect(stored?.status).toBe('EXPIRED');

    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;
    const regen = await request(server)
      .post(`/api/v1/admin/tables/${tableId}/qr/regenerate`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .expect(201);
    rawToken = regen.body.rawToken;
  });

  it('prevents cross-tenant table manipulation', async () => {
    const csrf = await refreshCsrf(otherCookies);
    await request(server)
      .patch(`/api/v1/admin/tables/${tableId}`)
      .set('Cookie', csrf.cookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .send({ isActive: false })
      .expect(404);

    await request(server)
      .get('/api/v1/admin/tables')
      .set('Cookie', otherCookies)
      .set('X-Restaurant-Id', restaurantId)
      .expect(403);
  });

  it('stores only the HMAC hash, never the raw token', async () => {
    const tokens = await prisma.qrToken.findMany({
      where: { tableId },
      select: { tokenHash: true },
    });
    expect(tokens.length).toBeGreaterThan(0);
    for (const row of tokens) {
      expect(row.tokenHash).not.toEqual(rawToken);
      expect(row.tokenHash).toHaveLength(64);
    }
  });
});
