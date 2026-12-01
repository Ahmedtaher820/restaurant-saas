import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { IoAdapter } from '@nestjs/platform-socket.io';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

import { AppModule } from './app.module';
import { loadEnv } from './config/env';

/**
 * Boots the NestJS HTTP server with CORS, security headers, and optional Swagger docs.
 */
async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  app.useWebSocketAdapter(new IoAdapter(app));
  app.use(helmet({
    contentSecurityPolicy: env.NODE_ENV === 'production',
    crossOriginResourcePolicy: { policy: 'same-site' },
  }));
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'Idempotency-Key'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  if (env.SWAGGER_ENABLED) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Restaurant SaaS API')
      .setDescription('Multi-tenant QR ordering platform API')
      .setVersion('0.2.0')
      .addCookieAuth('access_token')
      .addTag('health')
      .addTag('auth')
      .addTag('platform-restaurants')
      .addTag('admin-restaurants')
      .addTag('admin-media')
      .addTag('admin-menu')
      .addTag('admin-menu-import')
      .addTag('admin-tables')
      .addTag('admin-orders')
      .addTag('admin-offers')
      .addTag('platform-users')
      .addTag('platform-plans')
      .addTag('public-qr')
      .addTag('public-menu')
      .addTag('public-orders')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(env.API_PORT, env.API_HOST);
  Logger.log(
    `API listening on http://${env.API_HOST}:${env.API_PORT}/api/v1 (swagger=${env.SWAGGER_ENABLED})`,
    'Bootstrap',
  );
}

void bootstrap();
