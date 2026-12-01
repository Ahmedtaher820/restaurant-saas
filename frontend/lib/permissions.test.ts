import { UserRole } from '@restaurant-saas/shared';
import { describe, expect, it } from 'vitest';

import { canManageRestaurant, canViewAdmin } from './permissions';

describe('permissions', () => {
  it('allows owners and managers to manage restaurant settings', () => {
    expect(
      canManageRestaurant({
        id: '00000000-0000-4000-8000-000000000001',
        email: 'owner@example.com',
        fullName: 'Owner',
        role: UserRole.RESTAURANT_OWNER,
        restaurantId: '00000000-0000-4000-8000-000000000010',
      }),
    ).toBe(true);

    expect(
      canManageRestaurant({
        id: '00000000-0000-4000-8000-000000000002',
        email: 'staff@example.com',
        fullName: 'Staff',
        role: UserRole.RESTAURANT_STAFF,
        restaurantId: '00000000-0000-4000-8000-000000000010',
      }),
    ).toBe(false);
  });

  it('allows staff to view the admin shell', () => {
    expect(
      canViewAdmin({
        id: '00000000-0000-4000-8000-000000000002',
        email: 'staff@example.com',
        fullName: 'Staff',
        role: UserRole.RESTAURANT_STAFF,
        restaurantId: '00000000-0000-4000-8000-000000000010',
      }),
    ).toBe(true);
  });
});
