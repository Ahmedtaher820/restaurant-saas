import type { MediaAsset, Restaurant, RestaurantMember, User } from '@restaurant-saas/prisma';
import type {
  MemberRole,
  RestaurantDto,
  RestaurantMemberDto,
  UserRole,
} from '@restaurant-saas/shared';

type RestaurantRow = Pick<
  Restaurant,
  | 'id'
  | 'slug'
  | 'nameI18n'
  | 'descriptionI18n'
  | 'timezone'
  | 'defaultLocale'
  | 'currency'
  | 'isActive'
  | 'settings'
  | 'logoAssetId'
  | 'coverAssetId'
  | 'createdAt'
  | 'updatedAt'
> & {
  logoAsset?: Pick<MediaAsset, 'publicUrl'> | null;
  coverAsset?: Pick<MediaAsset, 'publicUrl'> | null;
};

/**
 * Maps a Prisma restaurant row to the public DTO.
 */
export function toRestaurantDto(row: RestaurantRow): RestaurantDto {
  return {
    id: row.id,
    slug: row.slug,
    nameI18n: row.nameI18n as RestaurantDto['nameI18n'],
    descriptionI18n: (row.descriptionI18n as RestaurantDto['descriptionI18n']) ?? null,
    timezone: row.timezone,
    defaultLocale: row.defaultLocale as 'ar' | 'en',
    currency: row.currency,
    isActive: row.isActive,
    settings: (row.settings as Record<string, unknown>) ?? {},
    logoAssetId: row.logoAssetId ?? null,
    coverAssetId: row.coverAssetId ?? null,
    logoUrl: row.logoAsset?.publicUrl ?? null,
    coverUrl: row.coverAsset?.publicUrl ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Maps a membership + user join to the public DTO.
 */
export function toRestaurantMemberDto(
  row: RestaurantMember & { user: Pick<User, 'email' | 'fullName' | 'role' | 'isActive'> },
): RestaurantMemberDto {
  return {
    id: row.id,
    restaurantId: row.restaurantId,
    userId: row.userId,
    memberRole: row.memberRole as MemberRole,
    email: row.user.email,
    fullName: row.user.fullName,
    userRole: row.user.role as UserRole,
    isActive: row.user.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}
