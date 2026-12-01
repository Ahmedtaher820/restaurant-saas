import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { loadEnv } from '../../config/env';
import type { AccessTokenPayload } from './auth.types';

/**
 * Signs and verifies short-lived access JWTs.
 */
@Injectable()
export class TokenService {
  private readonly env = loadEnv();

  constructor(private readonly jwt: JwtService) {}

  /**
   * Creates a signed access token for the given claims.
   */
  async signAccessToken(payload: AccessTokenPayload): Promise<string> {
    return this.jwt.signAsync(payload, {
      secret: this.env.JWT_ACCESS_SECRET,
      expiresIn: this.env.JWT_ACCESS_TTL_SECONDS,
    });
  }

  /**
   * Verifies an access token and returns its payload.
   */
  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    return this.jwt.verifyAsync<AccessTokenPayload>(token, {
      secret: this.env.JWT_ACCESS_SECRET,
    });
  }
}
