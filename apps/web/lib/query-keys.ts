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
  menuImports: ['admin', 'menu-imports'] as const,
  menuImport: (importId: string) => ['admin', 'menu-imports', importId] as const,
  publicMenu: (slug: string) => ['public', 'menu', slug] as const,
  adminOrders: (status?: string | null) =>
    ['admin', 'orders', status ?? 'all'] as const,
  trackOrder: (trackingToken: string) => ['public', 'orders', trackingToken] as const,
  offers: ['admin', 'offers'] as const,
  platformRestaurants: ['platform', 'restaurants'] as const,
  platformUsers: ['platform', 'users'] as const,
  platformPlans: ['platform', 'plans'] as const,
  platformFeatures: ['platform', 'features'] as const,
};
