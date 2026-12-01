/**
 * Platform and restaurant membership roles.
 * Restaurant-scoped authorization also uses `restaurant_members.member_role`.
 */
export const UserRole = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  PLATFORM_SUPPORT: 'PLATFORM_SUPPORT',
  RESTAURANT_OWNER: 'RESTAURANT_OWNER',
  RESTAURANT_MANAGER: 'RESTAURANT_MANAGER',
  RESTAURANT_STAFF: 'RESTAURANT_STAFF',
} as const;

/** @see UserRole */
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

/**
 * Order lifecycle statuses for the MVP state machine.
 */
export const OrderStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  PREPARING: 'PREPARING',
  READY: 'READY',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;

/** @see OrderStatus */
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

/**
 * Subscription lifecycle statuses.
 */
export const SubscriptionStatus = {
  TRIALING: 'TRIALING',
  ACTIVE: 'ACTIVE',
  PAST_DUE: 'PAST_DUE',
  SUSPENDED: 'SUSPENDED',
  CANCELED: 'CANCELED',
} as const;

/** @see SubscriptionStatus */
export type SubscriptionStatus =
  (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

/**
 * Discount modes for restaurant offers.
 */
export const DiscountType = {
  PERCENT: 'PERCENT',
  FIXED_MINOR: 'FIXED_MINOR',
} as const;

/** @see DiscountType */
export type DiscountType = (typeof DiscountType)[keyof typeof DiscountType];

/**
 * Offer shapes: cart-wide discount vs multi-product combo.
 */
export const OfferKind = {
  DISCOUNT: 'DISCOUNT',
  COMBO: 'COMBO',
} as const;

/** @see OfferKind */
export type OfferKind = (typeof OfferKind)[keyof typeof OfferKind];
