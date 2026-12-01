import { Injectable } from '@nestjs/common';
import type { HealthResponse } from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';

/**
 * Aggregates process and dependency health for readiness checks.
 */
@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Builds the current health snapshot for the API.
   */
  async getHealth(): Promise<HealthResponse> {
    const databaseUp = await this.prisma.isHealthy();

    return {
      status: databaseUp ? 'ok' : 'degraded',
      service: 'restaurant-saas-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      checks: {
        database: databaseUp ? 'up' : 'down',
      },
    };
  }
}
