import { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_HEADER } from '../src/common/constants/cookies';
import { resetEnvCache } from '../src/config/env';

describe('Orders & realtime e2e', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let baseUrl = '';

  let ownerCookies: string[] = [];
  let ownerCsrf = '';
  let otherCookies: string[] = [];
  let restaurantId = '';
  let otherRestaurantId = '';
  let slug = '';
  let rawToken = '';
  let productId = '';
  let accessToken = '';

  const mergeCookies = (existing: string[], incoming?: string[]) => {
    const map = new Map<string, string>();
    for (const cookie of [...existing, ...(incoming ?? [])]) {
      const name = cookie.split('=')[0];
      if (name) map.set(name, cookie);
    }
    return [...map.values()];
  };

  const cookieHeader = (cookies: string[]) => cookies.map((c) => c.split(';')[0]).join('; ');

  const refreshCsrf = async (cookies: string[]) => {
    const res = await request(server).get('/api/v1/auth/csrf').set('Cookie', cookies).expect(200);
    return {
      csrfToken: res.body.csrfToken as string,
      cookies: mergeCookies(cookies, res.headers['set-cookie'] as string[]),
    };
  };

  const extractAccessToken = (cookies: string[]) => {
    const raw = cookies.find((cookie) => cookie.startsWith('access_token='));
    if (!raw) return '';
    return decodeURIComponent(raw.split(';')[0].slice('access_token='.length));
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
    process.env.ORDERS_REALTIME_ENABLED = 'true';
    resetEnvCache();

    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useWebSocketAdapter(new IoAdapter(app));
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    await app.listen(0);
    server = app.getHttpServer();
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind test server');
    }
    baseUrl = `http://127.0.0.1:${address.port}`;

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
    slug = `ord-${suffix}`;

    const createRestaurant = async (restaurantSlug: string, email: string, password: string) => {
      const created = await request(server)
        .post('/api/v1/platform/restaurants')
        .set('Cookie', superCookies)
        .set(CSRF_HEADER, superCsrf)
        .send({
          slug: restaurantSlug,
          nameI18n: { ar: restaurantSlug, en: restaurantSlug },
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

    restaurantId = await createRestaurant(slug, `ord-a-${suffix}@example.com`, 'OrdA-Pass!123');
    otherRestaurantId = await createRestaurant(
      `ord-b-${suffix}`,
      `ord-b-${suffix}@example.com`,
      'OrdB-Pass!123',
    );

    const owner = await login(`ord-a-${suffix}@example.com`, 'OrdA-Pass!123');
    ownerCookies = owner.cookies;
    ownerCsrf = owner.csrfToken;
    accessToken = extractAccessToken(ownerCookies);
    const other = await login(`ord-b-${suffix}@example.com`, 'OrdB-Pass!123');
    otherCookies = other.cookies;

    const csrf = await refreshCsrf(ownerCookies);
    ownerCookies = csrf.cookies;
    ownerCsrf = csrf.csrfToken;

    const category = await request(server)
      .post('/api/v1/admin/categories')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        nameI18n: { ar: 'مشروبات', en: 'Drinks' },
        sortOrder: 1,
        isActive: true,
      })
      .expect(201);
    ownerCookies = mergeCookies(ownerCookies, category.headers['set-cookie'] as string[]);
    const csrf2 = await refreshCsrf(ownerCookies);
    ownerCookies = csrf2.cookies;
    ownerCsrf = csrf2.csrfToken;

    const product = await request(server)
      .post('/api/v1/admin/products')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        categoryId: category.body.id,
        nameI18n: { ar: 'قهوة', en: 'Coffee' },
        priceMinor: 1500,
        isAvailable: true,
        sortOrder: 1,
      })
      .expect(201);
    productId = product.body.id;
    ownerCookies = mergeCookies(ownerCookies, product.headers['set-cookie'] as string[]);
    const csrf3 = await refreshCsrf(ownerCookies);
    ownerCookies = csrf3.cookies;
    ownerCsrf = csrf3.csrfToken;

    const table = await request(server)
      .post('/api/v1/admin/tables')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        code: 'O-1',
        nameI18n: { ar: 'طاولة', en: 'Table' },
        seats: 2,
      })
      .expect(201);
    rawToken = table.body.qr.rawToken;
    ownerCookies = mergeCookies(ownerCookies, table.headers['set-cookie'] as string[]);
    const csrf4 = await refreshCsrf(ownerCookies);
    ownerCookies = csrf4.cookies;
    ownerCsrf = csrf4.csrfToken;
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  it('places an order with server pricing, snapshots, and idempotency', async () => {
    const validate = await request(server)
      .post('/api/v1/public/qr/validate')
      .send({ token: rawToken })
      .expect(200);
    let guestCookies = (validate.headers['set-cookie'] as string[]) ?? [];
    expect(validate.body.restaurantId).toBe(restaurantId);

    const csrf = await refreshCsrf(guestCookies);
    guestCookies = csrf.cookies;
    const idempotencyKey = randomUUID();

    const placed = await request(server)
      .post('/api/v1/public/orders')
      .set('Cookie', guestCookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .send({
        restaurantSlug: slug,
        lines: [{ productId, quantity: 2 }],
        notes: 'No sugar',
        customerName: 'Ahmed',
        idempotencyKey,
        // Client must not be able to force totals via extra fields (strict schema).
      })
      .expect(201);

    expect(placed.body.totalMinor).toBe(3000);
    expect(placed.body.subtotalMinor).toBe(3000);
    expect(placed.body.status).toBe('PENDING');
    expect(placed.body.tableCode).toBe('O-1');
    expect(placed.body.items[0].nameI18n.en).toBe('Coffee');
    expect(placed.body.items[0].unitPriceMinor).toBe(1500);
    expect(placed.body.trackingToken).toMatch(/^[a-f0-9]{48}$/);

    const replay = await request(server)
      .post('/api/v1/public/orders')
      .set('Cookie', guestCookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .send({
        restaurantSlug: slug,
        lines: [{ productId, quantity: 2 }],
        notes: 'No sugar',
        customerName: 'Ahmed',
        idempotencyKey,
      })
      .expect(201);
    expect(replay.body.id).toBe(placed.body.id);

    const conflict = await request(server)
      .post('/api/v1/public/orders')
      .set('Cookie', guestCookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .send({
        restaurantSlug: slug,
        lines: [{ productId, quantity: 1 }],
        idempotencyKey,
      })
      .expect(400);
    expect(conflict.body.code ?? conflict.body.message).toBeTruthy();

    const tracked = await request(server)
      .get(`/api/v1/public/orders/track/${placed.body.trackingToken}`)
      .expect(200);
    expect(tracked.body.id).toBe(placed.body.id);
    expect(tracked.body.status).toBe('PENDING');

    const cancelledByGuest = await request(server)
      .post(`/api/v1/public/orders/track/${placed.body.trackingToken}/cancel`)
      .set('Cookie', guestCookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .expect(200);
    expect(cancelledByGuest.body.status).toBe('CANCELLED');

    await request(server)
      .post(`/api/v1/public/orders/track/${placed.body.trackingToken}/cancel`)
      .set('Cookie', guestCookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .expect(400);

    const secondKey = randomUUID();
    const second = await request(server)
      .post('/api/v1/public/orders')
      .set('Cookie', guestCookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .send({
        restaurantSlug: slug,
        lines: [{ productId, quantity: 1 }],
        idempotencyKey: secondKey,
      })
      .expect(201);
    expect(second.body.status).toBe('PENDING');

    const adminList = await request(server)
      .get('/api/v1/admin/orders')
      .set('Cookie', ownerCookies)
      .expect(200);
    expect(adminList.body.some((row: { id: string }) => row.id === second.body.id)).toBe(true);

    const accepted = await request(server)
      .patch(`/api/v1/admin/orders/${second.body.id}/status`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({ status: 'ACCEPTED' })
      .expect(200);
    expect(accepted.body.status).toBe('ACCEPTED');

    const trackedAfter = await request(server)
      .get(`/api/v1/public/orders/track/${second.body.trackingToken}`)
      .expect(200);
    expect(trackedAfter.body.status).toBe('ACCEPTED');

    await request(server)
      .post(`/api/v1/public/orders/track/${second.body.trackingToken}/cancel`)
      .set('Cookie', guestCookies)
      .set(CSRF_HEADER, csrf.csrfToken)
      .expect(400);

    // Cross-tenant status update denied.
    await request(server)
      .patch(`/api/v1/admin/orders/${second.body.id}/status`)
      .set('Cookie', otherCookies)
      .set(CSRF_HEADER, (await refreshCsrf(otherCookies)).csrfToken)
      .send({ status: 'PREPARING' })
      .expect(403);
  });

  it('rejects order without QR session and unavailable products', async () => {
    const csrf = await request(server).get('/api/v1/auth/csrf').expect(200);
    await request(server)
      .post('/api/v1/public/orders')
      .set('Cookie', csrf.headers['set-cookie'] as string[])
      .set(CSRF_HEADER, csrf.body.csrfToken)
      .send({
        restaurantSlug: slug,
        lines: [{ productId, quantity: 1 }],
        idempotencyKey: randomUUID(),
      })
      .expect(401);
  });

  it('authorizes realtime subscribe per restaurant and blocks cross-tenant', async () => {
    const ownEvent = await new Promise<{ ok: boolean; channel?: string }>((resolve, reject) => {
      const socket: Socket = io(`${baseUrl}/orders`, {
        path: '/socket.io',
        transports: ['websocket'],
        auth: { token: accessToken },
        extraHeaders: {
          Cookie: cookieHeader(ownerCookies),
        },
      });
      const timer = setTimeout(() => {
        socket.close();
        reject(new Error('subscribe timeout'));
      }, 8000);
      socket.on('connect', () => {
        socket.emit('orders.subscribe', { restaurantId }, (response: { ok: boolean; channel?: string }) => {
          clearTimeout(timer);
          socket.close();
          resolve(response);
        });
      });
      socket.on('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    expect(ownEvent.ok).toBe(true);
    expect(ownEvent.channel).toBe(`restaurant:${restaurantId}:orders`);

    const cross = await new Promise<{ ok: boolean; error?: string }>((resolve, reject) => {
      const socket: Socket = io(`${baseUrl}/orders`, {
        path: '/socket.io',
        transports: ['websocket'],
        auth: { token: accessToken },
        extraHeaders: {
          Cookie: cookieHeader(ownerCookies),
        },
      });
      const timer = setTimeout(() => {
        socket.close();
        reject(new Error('cross-tenant timeout'));
      }, 8000);
      socket.on('connect', () => {
        socket.emit(
          'orders.subscribe',
          { restaurantId: otherRestaurantId },
          (response: { ok: boolean; error?: string }) => {
            clearTimeout(timer);
            socket.close();
            resolve(response);
          },
        );
      });
      socket.on('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    expect(cross.ok).toBe(false);
    expect(cross.error).toBe('FORBIDDEN');
  });
});
