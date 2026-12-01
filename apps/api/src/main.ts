import 'reflect-metadata';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';
import { loadEnv } from './config/env';

/**
 * Boots the NestJS HTTP server with CORS and optional Swagger docs.
 */
async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: true,
  });

  if (env.SWAGGER_ENABLED) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Restaurant SaaS API')
      .setDescription('Multi-tenant QR ordering platform API')
      .setVersion('0.1.0')
      .addTag('health')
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
