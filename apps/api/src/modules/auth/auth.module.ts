import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { loadEnv } from '../../config/env';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CookieService } from './cookie.service';
import { CsrfGuard } from './guards/csrf.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const env = loadEnv();
        return {
          secret: env.JWT_ACCESS_SECRET,
          signOptions: {
            expiresIn: env.JWT_ACCESS_TTL_SECONDS,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    TokenService,
    CookieService,
    JwtAuthGuard,
    RolesGuard,
    CsrfGuard,
  ],
  exports: [AuthService, PasswordService, TokenService, JwtAuthGuard, RolesGuard, CsrfGuard],
})
export class AuthModule {}
