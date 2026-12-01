import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthSessionResponse, AuthUser, CsrfResponse } from '@restaurant-saas/shared';
import type { Request, Response } from 'express';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { REFRESH_COOKIE } from '../../common/constants/cookies';
import { SwitchRestaurantDto } from '../restaurants/dto/restaurant.dto';
import { AuthService } from './auth.service';
import type { AuthenticatedUser } from './auth.types';
import { LoginDto } from './dto/login.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * Issues a CSRF token for subsequent mutating requests.
   */
  @Public()
  @Get('csrf')
  @ApiOperation({ summary: 'Bootstrap CSRF token (double-submit cookie)' })
  getCsrf(@Res({ passthrough: true }) res: Response): CsrfResponse {
    return this.authService.issueCsrf(res);
  }

  /**
   * Email/password login. Sets httpOnly access + refresh cookies.
   */
  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Login with email and password' })
  login(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    return this.authService.login(body.email, body.password, res, this.authService.getRequestMeta(req));
  }

  /**
   * Rotates refresh token and issues a new access token cookie.
   */
  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotate refresh token and renew access cookie' })
  refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const refreshToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    return this.authService.refresh(refreshToken, res, this.authService.getRequestMeta(req));
  }

  /**
   * Revokes the current refresh session and clears auth cookies.
   */
  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Logout and revoke refresh session' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const refreshToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    await this.authService.logout(refreshToken, res);
  }

  /**
   * Returns the authenticated user for session bootstrap on the web app.
   */
  @Get('me')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Current authenticated user' })
  me(@CurrentUser() user: AuthenticatedUser): AuthUser {
    return this.authService.getMe(user);
  }

  /**
   * Switches active restaurant after membership verification.
   */
  @Post('switch-restaurant')
  @HttpCode(200)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Switch active restaurant (membership-verified)' })
  switchRestaurant(
    @Body() body: SwitchRestaurantDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    return this.authService.switchRestaurant(user, body.restaurantId, res);
  }
}
