import { describe, expect, it, vi } from 'vitest';

import { HealthService } from './health.service';

describe('HealthService', () => {
  it('returns ok when the database probe succeeds', async () => {
    const prisma = {
      isHealthy: vi.fn().mockResolvedValue(true),
    };
    const service = new HealthService(prisma as never);
    const result = await service.getHealth();

    expect(result.status).toBe('ok');
    expect(result.checks.database).toBe('up');
  });

  it('returns degraded when the database probe fails', async () => {
    const prisma = {
      isHealthy: vi.fn().mockResolvedValue(false),
    };
    const service = new HealthService(prisma as never);
    const result = await service.getHealth();

    expect(result.status).toBe('degraded');
    expect(result.checks.database).toBe('down');
  });
});
