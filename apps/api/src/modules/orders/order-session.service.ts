import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { Response } from 'express';

import { ORDER_SESSION_COOKIE } from '../../common/constants/cookies';
import { loadEnv } from '../../config/env';

export interface OrderSessionPayload {
  sid: string;
  restaurantId: string;
  tableId: string;
  qrTokenId: string;
  exp: number;
}

/**
 * Signs and verifies httpOnly customer order sessions issued after QR validate.
 */
@Injectable()
export class OrderSessionService {
  private readonly env = loadEnv();

  createPayload(input: {
    restaurantId: string;
    tableId: string;
    qrTokenId: string;
  }): OrderSessionPayload {
    return {
      sid: randomUUID(),
      restaurantId: input.restaurantId,
      tableId: input.tableId,
      qrTokenId: input.qrTokenId,
      exp: Date.now() + this.env.ORDER_SESSION_TTL_SECONDS * 1000,
    };
  }

  sign(payload: OrderSessionPayload): string {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', this.env.JWT_ACCESS_SECRET)
      .update(body)
      .digest('base64url');
    return `${body}.${sig}`;
  }

  verify(token: string | undefined | null): OrderSessionPayload {
    if (!token) {
      throw new UnauthorizedException({
        code: 'ORDER_SESSION_MISSING',
        message: 'Scan a table QR before placing an order',
      });
    }
    const [body, sig] = token.split('.');
    if (!body || !sig) {
      throw new UnauthorizedException({
        code: 'ORDER_SESSION_INVALID',
        message: 'Order session is invalid',
      });
    }
    const expected = createHmac('sha256', this.env.JWT_ACCESS_SECRET)
      .update(body)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException({
        code: 'ORDER_SESSION_INVALID',
        message: 'Order session signature mismatch',
      });
    }
    try {
      const payload = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8'),
      ) as OrderSessionPayload;
      if (!payload.exp || payload.exp <= Date.now()) {
        throw new UnauthorizedException({
          code: 'ORDER_SESSION_EXPIRED',
          message: 'Order session expired — scan the table QR again',
        });
      }
      return payload;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException({
        code: 'ORDER_SESSION_INVALID',
        message: 'Order session payload is invalid',
      });
    }
  }

  /**
   * Sets the httpOnly order_session cookie on the response.
   * Path is `/` so the cookie is sent for both the Next BFF (`/backend/...`)
   * and direct API (`/api/v1/...`) place-order calls.
   */
  setCookie(res: Response, payload: OrderSessionPayload): void {
    const token = this.sign(payload);
    res.cookie(ORDER_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: this.env.COOKIE_SECURE,
      sameSite: this.env.COOKIE_SAME_SITE,
      path: '/',
      maxAge: this.env.ORDER_SESSION_TTL_SECONDS * 1000,
    });
  }
}
