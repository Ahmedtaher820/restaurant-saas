import {
  publicRestaurantMenuSchema,
  type PublicRestaurantMenuDto,
} from '@restaurant-saas/shared';

import { apiRequest } from './api-client';

/**
 * Fetches the public menu for a restaurant slug (server prices + branding).
 */
export async function fetchPublicMenu(slug: string): Promise<PublicRestaurantMenuDto> {
  return publicRestaurantMenuSchema.parse(
    await apiRequest<unknown>(`/public/restaurants/${encodeURIComponent(slug)}/menu`),
  );
}
