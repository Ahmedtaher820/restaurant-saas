import { ForbiddenException } from '@nestjs/common';
import { MemberRole, UserRole } from '@restaurant-saas/shared';
import { describe, expect, it, vi } from 'vitest';

import { TenantAccessService } from './tenant-access.service';

describe('TenantAccessService', () => {
  it('rejects restaurant users without membership to the requested tenant', async () => {
    const prisma = {
      restaurantMember: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    const service = new TenantAccessService(prisma as never);

    await expect(
      service.resolveTenantAccess(
        {
          id: 'user-a',
          email: 'a@example.com',
          fullName: 'A',
          role: UserRole.RESTAURANT_OWNER,
          restaurantId: 'rest-a',
          sessionId: 'sid',
        },
        'rest-b',
        [MemberRole.OWNER],
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows members with an permitted membership role', async () => {
    const prisma = {
      restaurantMember: {
        findUnique: vi.fn().mockResolvedValue({
          restaurantId: 'rest-a',
          memberRole: MemberRole.OWNER,
          restaurant: { id: 'rest-a', isActive: true, deletedAt: null },
        }),
      },
    };
    const service = new TenantAccessService(prisma as never);
    const result = await service.resolveTenantAccess(
      {
        id: 'user-a',
        email: 'a@example.com',
        fullName: 'A',
        role: UserRole.RESTAURANT_OWNER,
        restaurantId: 'rest-a',
        sessionId: 'sid',
      },
      'rest-a',
      [MemberRole.OWNER, MemberRole.MANAGER],
    );

    expect(result).toEqual({
      restaurantId: 'rest-a',
      memberRole: MemberRole.OWNER,
      via: 'membership',
    });
  });
});
