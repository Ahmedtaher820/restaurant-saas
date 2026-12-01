/**
 * Central TanStack Query key factory.
 */
export const queryKeys = {
  health: ['health'] as const,
  me: ['auth', 'me'] as const,
  restaurantProfile: ['admin', 'restaurant'] as const,
  dashboardOverview: ['admin', 'dashboard', 'overview'] as const,
  categories: ['admin', 'categories'] as const,
  products: (categoryId?: string | null) =>
    ['admin', 'products', categoryId ?? 'all'] as const,
  tables: ['admin', 'tables'] as const,
  publicMenu: (slug: string) => ['public', 'menu', slug] as const,
};
