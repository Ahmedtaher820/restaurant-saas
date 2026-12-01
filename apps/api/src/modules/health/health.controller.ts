import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@restaurant-saas/shared';

import { Public } from '../../common/decorators/public.decorator';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * Liveness/readiness endpoint used by local tooling and future probes.
   */
  @Public()
  @Get()
  @ApiOperation({ summary: 'API health check' })
  @ApiOkResponse({ description: 'Service health snapshot' })
  getHealth(): Promise<HealthResponse> {
    return this.healthService.getHealth();
  }
}
