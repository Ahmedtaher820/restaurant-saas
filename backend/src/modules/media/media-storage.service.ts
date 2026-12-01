import { createHmac, randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, sep } from 'node:path';

import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { MediaPresignResponse, MediaPurpose } from '@restaurant-saas/shared';

import { loadEnv } from '../../config/env';

interface PresignInput {
  restaurantId: string;
  purpose: MediaPurpose;
  mimeType: string;
  byteSize: number;
  fileName?: string;
}

/**
 * Local-disk media storage used by default in development and tests.
 * R2 can be enabled via MEDIA_STORAGE=r2 without changing API contracts.
 */
@Injectable()
export class MediaStorageService {
  private readonly env = loadEnv();

  /**
   * Creates an upload target for the given object metadata.
   */
  async createPresign(input: PresignInput): Promise<MediaPresignResponse> {
    const objectKey = this.buildObjectKey(input.restaurantId, input.purpose, input.fileName);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    if (this.env.MEDIA_STORAGE === 'r2') {
      return this.createR2Presign({
        objectKey,
        mimeType: input.mimeType,
        expiresAt,
      });
    }

    const token = this.signLocalUpload({
      objectKey,
      restaurantId: input.restaurantId,
      mimeType: input.mimeType,
      byteSize: input.byteSize,
      exp: expiresAt.getTime(),
    });

    return {
      strategy: 'local',
      uploadUrl: `/media/local-upload?token=${encodeURIComponent(token)}`,
      method: 'PUT',
      objectKey,
      publicUrl: this.publicUrlForKey(objectKey),
      headers: {
        'Content-Type': input.mimeType,
      },
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Persists a local upload after validating the signed token.
   */
  async saveLocalUpload(token: string, body: Buffer, contentType: string | undefined): Promise<{
    objectKey: string;
    publicUrl: string;
    byteSize: number;
    mimeType: string;
  }> {
    const claims = this.verifyLocalUpload(token);
    if (contentType && contentType !== claims.mimeType) {
      throw new BadRequestException({
        code: 'MIME_MISMATCH',
        message: 'Content-Type does not match the presigned mime type',
      });
    }
    if (body.byteLength === 0 || body.byteLength > claims.byteSize) {
      throw new BadRequestException({
        code: 'BYTE_SIZE_INVALID',
        message: 'Uploaded byte size is invalid for the presigned request',
      });
    }

    const absolutePath = this.absolutePathForKey(claims.objectKey);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, body);

    return {
      objectKey: claims.objectKey,
      publicUrl: this.publicUrlForKey(claims.objectKey),
      byteSize: body.byteLength,
      mimeType: claims.mimeType,
    };
  }

  /**
   * Opens a readable stream for a local object key.
   */
  openLocalReadStream(objectKey: string) {
    const absolutePath = this.absolutePathForKey(objectKey);
    if (!existsSync(absolutePath)) {
      throw new NotFoundException({
        code: 'MEDIA_FILE_MISSING',
        message: 'Media file not found',
      });
    }
    return createReadStream(absolutePath);
  }

  /**
   * Reads object bytes from local disk or R2 (server-side worker use).
   */
  async readObjectBytes(objectKey: string): Promise<Buffer> {
    this.assertSafeObjectKey(objectKey);
    if (this.env.MEDIA_STORAGE === 'r2') {
      const client = this.createR2Client();
      const result = await client.send(
        new GetObjectCommand({
          Bucket: this.env.R2_BUCKET!,
          Key: objectKey,
        }),
      );
      const bytes = await result.Body?.transformToByteArray();
      if (!bytes) {
        throw new NotFoundException({
          code: 'MEDIA_FILE_MISSING',
          message: 'Media file not found',
        });
      }
      return Buffer.from(bytes);
    }

    const absolutePath = this.absolutePathForKey(objectKey);
    if (!existsSync(absolutePath)) {
      throw new NotFoundException({
        code: 'MEDIA_FILE_MISSING',
        message: 'Media file not found',
      });
    }
    return readFile(absolutePath);
  }

  /**
   * Writes object bytes from a trusted server process (cropped product images).
   */
  async putObjectBytes(input: {
    restaurantId: string;
    purpose: MediaPurpose;
    mimeType: string;
    body: Buffer;
    fileName?: string;
  }): Promise<{ objectKey: string; publicUrl: string; byteSize: number }> {
    const objectKey = this.buildObjectKey(
      input.restaurantId,
      input.purpose,
      input.fileName,
    );
    this.assertTenantObjectKey(input.restaurantId, objectKey);

    if (this.env.MEDIA_STORAGE === 'r2') {
      const client = this.createR2Client();
      await client.send(
        new PutObjectCommand({
          Bucket: this.env.R2_BUCKET!,
          Key: objectKey,
          Body: input.body,
          ContentType: input.mimeType,
        }),
      );
    } else {
      const absolutePath = this.absolutePathForKey(objectKey);
      await mkdir(dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, input.body);
    }

    return {
      objectKey,
      publicUrl: this.publicUrlForKey(objectKey),
      byteSize: input.body.byteLength,
    };
  }

  private createR2Client(): S3Client {
    const endpoint =
      this.env.R2_ENDPOINT ??
      `https://${this.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
    return new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: this.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: this.env.R2_SECRET_ACCESS_KEY!,
      },
    });
  }

  /**
   * Ensures an object key belongs to the given restaurant prefix.
   */
  assertTenantObjectKey(restaurantId: string, objectKey: string): void {
    const expectedPrefix = `restaurants/${restaurantId}/`;
    if (!objectKey.startsWith(expectedPrefix) || objectKey.includes('..')) {
      throw new BadRequestException({
        code: 'OBJECT_KEY_INVALID',
        message: 'Object key is not valid for this restaurant',
      });
    }
  }

  /**
   * Builds the public URL for an object key under the configured media base.
   */
  publicUrlForKey(objectKey: string): string {
    if (this.env.MEDIA_STORAGE === 'r2' && this.env.R2_PUBLIC_BASE_URL) {
      return `${this.env.R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${objectKey
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
    }
    const base = this.env.MEDIA_PUBLIC_BASE_URL.replace(/\/$/, '');
    return `${base}/public/media/${objectKey.split('/').map(encodeURIComponent).join('/')}`;
  }

  private async createR2Presign(input: {
    objectKey: string;
    mimeType: string;
    expiresAt: Date;
  }): Promise<MediaPresignResponse> {
    const client = this.createR2Client();
    const command = new PutObjectCommand({
      Bucket: this.env.R2_BUCKET!,
      Key: input.objectKey,
      ContentType: input.mimeType,
    });

    const uploadUrl = await getSignedUrl(client, command, { expiresIn: 600 });

    return {
      strategy: 'r2',
      uploadUrl,
      method: 'PUT',
      objectKey: input.objectKey,
      publicUrl: this.publicUrlForKey(input.objectKey),
      headers: {
        'Content-Type': input.mimeType,
      },
      expiresAt: input.expiresAt.toISOString(),
    };
  }

  buildObjectKey(
    restaurantId: string,
    purpose: MediaPurpose,
    fileName?: string,
  ): string {
    const ext = this.extensionFromFileName(fileName) ?? 'bin';
    return `restaurants/${restaurantId}/${purpose.toLowerCase()}/${randomUUID()}.${ext}`;
  }

  private extensionFromFileName(fileName?: string): string | null {
    if (!fileName) {
      return null;
    }
    const parts = fileName.split('.');
    if (parts.length < 2) {
      return null;
    }
    const ext = parts.at(-1)?.toLowerCase();
    if (!ext || !/^[a-z0-9]{1,8}$/.test(ext)) {
      return null;
    }
    return ext;
  }

  private absolutePathForKey(objectKey: string): string {
    this.assertSafeObjectKey(objectKey);
    const root = join(process.cwd(), this.env.MEDIA_LOCAL_DIR);
    const absolute = normalize(join(root, objectKey));
    if (!absolute.startsWith(normalize(root + sep))) {
      throw new BadRequestException({
        code: 'OBJECT_KEY_INVALID',
        message: 'Object key escapes the media root',
      });
    }
    return absolute;
  }

  private assertSafeObjectKey(objectKey: string): void {
    if (!objectKey.startsWith('restaurants/') || objectKey.includes('..')) {
      throw new BadRequestException({
        code: 'OBJECT_KEY_INVALID',
        message: 'Object key is invalid',
      });
    }
  }

  private signLocalUpload(claims: {
    objectKey: string;
    restaurantId: string;
    mimeType: string;
    byteSize: number;
    exp: number;
  }): string {
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signature = createHmac('sha256', this.env.JWT_ACCESS_SECRET)
      .update(payload)
      .digest('base64url');
    return `${payload}.${signature}`;
  }

  private verifyLocalUpload(token: string): {
    objectKey: string;
    restaurantId: string;
    mimeType: string;
    byteSize: number;
    exp: number;
  } {
    const [payload, signature] = token.split('.');
    if (!payload || !signature) {
      throw new BadRequestException({
        code: 'UPLOAD_TOKEN_INVALID',
        message: 'Upload token is invalid',
      });
    }
    const expected = createHmac('sha256', this.env.JWT_ACCESS_SECRET)
      .update(payload)
      .digest('base64url');
    if (expected !== signature) {
      throw new BadRequestException({
        code: 'UPLOAD_TOKEN_INVALID',
        message: 'Upload token signature mismatch',
      });
    }

    try {
      const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        objectKey: string;
        restaurantId: string;
        mimeType: string;
        byteSize: number;
        exp: number;
      };
      if (claims.exp <= Date.now()) {
        throw new BadRequestException({
          code: 'UPLOAD_TOKEN_EXPIRED',
          message: 'Upload token expired',
        });
      }
      this.assertTenantObjectKey(claims.restaurantId, claims.objectKey);
      return claims;
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException({
        code: 'UPLOAD_TOKEN_INVALID',
        message: 'Upload token payload is invalid',
      });
    }
  }
}
