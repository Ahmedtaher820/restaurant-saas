import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';

import { CSRF_HEADER } from '../src/common/constants/cookies';
import { resetEnvCache } from '../src/config/env';
import { MenuImportService } from '../src/modules/menu-import/menu-import.service';
import { MenuImportWorkerService } from '../src/modules/menu-import/menu-import.worker';

describe('Menu import e2e', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  let worker: MenuImportWorkerService;
  let imports: MenuImportService;
  let ownerCookies: string[] = [];
  let ownerCsrf = '';
  let otherCookies: string[] = [];
  let restaurantId = '';
  let importId = '';
  let objectKey = '';
  let contentHash = '';
  let pngBytes = Buffer.alloc(0);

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
    process.env.MEDIA_LOCAL_DIR = '.data/media-import-test';
    process.env.MEDIA_PUBLIC_BASE_URL = 'http://127.0.0.1:3001/api/v1';
    process.env.MENU_IMPORT_PROVIDER = 'stub';
    process.env.MENU_IMPORT_ENABLED = 'true';
    resetEnvCache();

    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    await app.init();
    server = app.getHttpServer();
    worker = app.get(MenuImportWorkerService);
    imports = app.get(MenuImportService);

    pngBytes = await sharp({
      create: {
        width: 320,
        height: 240,
        channels: 3,
        background: { r: 20, g: 80, b: 60 },
      },
    })
      .png()
      .toBuffer();
    contentHash = createHash('sha256').update(pngBytes).digest('hex');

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
      `imp-a-${suffix}`,
      `imp-a-${suffix}@example.com`,
      'ImpA-Pass!123',
    );
    await createRestaurant(`imp-b-${suffix}`, `imp-b-${suffix}@example.com`, 'ImpB-Pass!123');

    const owner = await login(`imp-a-${suffix}@example.com`, 'ImpA-Pass!123');
    ownerCookies = owner.cookies;
    ownerCsrf = owner.csrfToken;
    const other = await login(`imp-b-${suffix}@example.com`, 'ImpB-Pass!123');
    otherCookies = other.cookies;
  });

  afterAll(async () => {
    await app.close();
  });

  it('uploads source files asynchronously and preserves originals', async () => {
    const created = await request(server)
      .post('/api/v1/admin/menu-imports')
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({ options: { translateMissing: true, detectProductImages: true } })
      .expect(201);
    importId = created.body.id;

    let next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;

    const presign = await request(server)
      .post(`/api/v1/admin/menu-imports/${importId}/files/presign`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        mimeType: 'image/png',
        byteSize: pngBytes.byteLength,
        fileName: 'menu-page.png',
      })
      .expect(201);

    objectKey = presign.body.objectKey;
    await request(server)
      .put(`/api/v1${presign.body.uploadUrl}`)
      .set(presign.body.headers)
      .send(pngBytes)
      .expect(200);

    next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;

    await request(server)
      .post(`/api/v1/admin/menu-imports/${importId}/files/confirm`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        objectKey,
        mimeType: 'image/png',
        byteSize: pngBytes.byteLength,
        fileName: 'menu-page.png',
        contentHash,
      })
      .expect(201);

    next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;
    const dup = await request(server)
      .post(`/api/v1/admin/menu-imports/${importId}/files/confirm`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        objectKey,
        mimeType: 'image/png',
        byteSize: pngBytes.byteLength,
        fileName: 'menu-page.png',
        contentHash,
      })
      .expect(201);
    expect(dup.body.files).toHaveLength(1);

    for (let i = 0; i < 10; i += 1) {
      await worker.tick();
    }

    const detail = await request(server)
      .get(`/api/v1/admin/menu-imports/${importId}`)
      .set('Cookie', ownerCookies)
      .expect(200);
    expect(detail.body.progress.filesTotal).toBe(1);
    expect(detail.body.files[0].status).toBe('COMPLETED');

    const saved = await readFile(`.data/media-import-test/${objectKey}`);
    expect(saved.byteLength).toBe(pngBytes.byteLength);
  });

  it('rejects cross-tenant access and duplicate product upserts on retry', async () => {
    await request(server)
      .get(`/api/v1/admin/menu-imports/${importId}`)
      .set('Cookie', otherCookies)
      .expect(404);

    const sourceFileId = (
      await request(server)
        .get(`/api/v1/admin/menu-imports/${importId}`)
        .set('Cookie', ownerCookies)
        .expect(200)
    ).body.files[0].id as string;

    const payload = [
      {
        categoryName: { ar: 'مشروبات', en: 'Drinks', confidence: 0.9 },
        name: { ar: 'قهوة', en: 'Coffee', confidence: 0.9 },
        description: { ar: null, en: null, confidence: null },
        priceMinor: 1500,
        currency: 'AED',
        priceConfidence: 0.9,
        sizeLabel: null,
      },
      {
        categoryName: { ar: 'مشروبات', en: 'Drinks', confidence: 0.9 },
        name: { ar: 'شاي', en: 'Tea', confidence: 0.8 },
        description: { ar: null, en: null, confidence: null },
        priceMinor: null,
        currency: null,
        priceConfidence: null,
        sizeLabel: null,
      },
    ];

    await imports.upsertExtraction({
      importId,
      restaurantId,
      sourceFileId,
      pageIndex: 0,
      products: payload,
    });
    await imports.upsertExtraction({
      importId,
      restaurantId,
      sourceFileId,
      pageIndex: 1,
      products: payload,
    });
    await imports.markDuplicates(importId, restaurantId);

    const detail = await request(server)
      .get(`/api/v1/admin/menu-imports/${importId}`)
      .set('Cookie', ownerCookies)
      .expect(200);

    expect(detail.body.draftProducts).toHaveLength(2);
    expect(detail.body.draftProducts.find((p: { nameI18n: { en: string } }) => p.nameI18n.en === 'Tea').incomplete).toBe(
      true,
    );
  });

  it('blocks publish when approved items are missing prices, then publishes after edit', async () => {
    let detail = await request(server)
      .get(`/api/v1/admin/menu-imports/${importId}`)
      .set('Cookie', ownerCookies)
      .expect(200);

    const tea = detail.body.draftProducts.find(
      (product: { nameI18n: { en: string } }) => product.nameI18n.en === 'Tea',
    );
    const coffee = detail.body.draftProducts.find(
      (product: { nameI18n: { en: string } }) => product.nameI18n.en === 'Coffee',
    );
    const categoryId = detail.body.draftCategories[0].id as string;

    let next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;

    await request(server)
      .patch(`/api/v1/admin/menu-imports/${importId}/draft-categories/${categoryId}`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({ status: 'APPROVED' })
      .expect(200);

    next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;
    await request(server)
      .patch(`/api/v1/admin/menu-imports/${importId}/draft-products/${coffee.id}`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        status: 'APPROVED',
        nameI18n: { ar: 'قهوة', en: 'Coffee' },
      })
      .expect(200);

    next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;
    await request(server)
      .patch(`/api/v1/admin/menu-imports/${importId}/draft-products/${tea.id}`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        status: 'APPROVED',
        nameI18n: { ar: 'شاي', en: 'Tea' },
      })
      .expect(200);

    next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;
    await request(server)
      .post(`/api/v1/admin/menu-imports/${importId}/publish`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({ approvedOnly: true, publishAsUnavailable: true })
      .expect(400);

    next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;
    await request(server)
      .patch(`/api/v1/admin/menu-imports/${importId}/draft-products/${tea.id}`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({
        priceMinor: 1200,
        currency: 'AED',
        status: 'APPROVED',
        nameI18n: { ar: 'شاي', en: 'Tea' },
      })
      .expect(200);

    next = await refreshCsrf(ownerCookies);
    ownerCookies = next.cookies;
    ownerCsrf = next.csrfToken;
    detail = await request(server)
      .post(`/api/v1/admin/menu-imports/${importId}/publish`)
      .set('Cookie', ownerCookies)
      .set(CSRF_HEADER, ownerCsrf)
      .send({ approvedOnly: true, publishAsUnavailable: true })
      .expect(201);

    expect(detail.body.status).toBe('PUBLISHED');
    expect(
      detail.body.draftProducts.filter(
        (product: { status: string }) => product.status === 'PUBLISHED',
      ).length,
    ).toBeGreaterThanOrEqual(2);

    const products = await request(server)
      .get('/api/v1/admin/products')
      .set('Cookie', ownerCookies)
      .expect(200);
    expect(products.body.some((product: { nameI18n: { en: string }; isAvailable: boolean }) => product.nameI18n.en === 'Coffee' && product.isAvailable === false)).toBe(
      true,
    );
  });
});
