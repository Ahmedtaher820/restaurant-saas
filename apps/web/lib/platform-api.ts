import {
  featureDefinitionSchema,
  platformUserSchema,
  restaurantSchema,
  restaurantSubscriptionSchema,
  subscriptionPlanSchema,
  type AssignSubscriptionInput,
  type CreatePlatformUserInput,
  type CreateRestaurantInput,
  type CreateSubscriptionPlanInput,
  type FeatureDefinitionDto,
  type PlatformUserDto,
  type RestaurantDto,
  type RestaurantSubscriptionDto,
  type SetRestaurantFeaturesInput,
  type SubscriptionPlanDto,
  type UpdatePlatformUserInput,
} from '@restaurant-saas/shared';
import { z } from 'zod';

import { apiRequest, fetchCsrfToken, getCsrfToken } from './api-client';

async function ensureCsrf(): Promise<void> {
  if (!getCsrfToken()) {
    await fetchCsrfToken();
  }
}

export async function fetchPlatformRestaurants(): Promise<RestaurantDto[]> {
  return z.array(restaurantSchema).parse(await apiRequest<unknown>('/platform/restaurants'));
}

export async function createPlatformRestaurant(
  input: CreateRestaurantInput,
): Promise<RestaurantDto> {
  await ensureCsrf();
  return restaurantSchema.parse(
    await apiRequest<unknown>('/platform/restaurants', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

export async function setRestaurantActivation(
  restaurantId: string,
  isActive: boolean,
): Promise<RestaurantDto> {
  await ensureCsrf();
  return restaurantSchema.parse(
    await apiRequest<unknown>(`/platform/restaurants/${restaurantId}/activation`, {
      method: 'POST',
      csrf: true,
      body: JSON.stringify({ isActive }),
    }),
  );
}

export async function fetchPlatformUsers(): Promise<PlatformUserDto[]> {
  return z.array(platformUserSchema).parse(await apiRequest<unknown>('/platform/users'));
}

export async function createPlatformUser(
  input: CreatePlatformUserInput,
): Promise<PlatformUserDto> {
  await ensureCsrf();
  return platformUserSchema.parse(
    await apiRequest<unknown>('/platform/users', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

export async function updatePlatformUser(
  userId: string,
  input: UpdatePlatformUserInput,
): Promise<PlatformUserDto> {
  await ensureCsrf();
  return platformUserSchema.parse(
    await apiRequest<unknown>(`/platform/users/${userId}`, {
      method: 'PATCH',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

export async function fetchPlans(): Promise<SubscriptionPlanDto[]> {
  return z
    .array(subscriptionPlanSchema)
    .parse(await apiRequest<unknown>('/platform/plans'));
}

export async function createPlan(
  input: CreateSubscriptionPlanInput,
): Promise<SubscriptionPlanDto> {
  await ensureCsrf();
  return subscriptionPlanSchema.parse(
    await apiRequest<unknown>('/platform/plans', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

export async function fetchFeatureDefinitions(): Promise<FeatureDefinitionDto[]> {
  return z
    .array(featureDefinitionSchema)
    .parse(await apiRequest<unknown>('/platform/features'));
}

export async function fetchRestaurantSubscription(
  restaurantId: string,
): Promise<RestaurantSubscriptionDto | null> {
  const payload = await apiRequest<unknown>(
    `/platform/restaurants/${restaurantId}/subscription`,
  );
  if (payload == null) {
    return null;
  }
  return restaurantSubscriptionSchema.parse(payload);
}

export async function assignRestaurantSubscription(
  restaurantId: string,
  input: AssignSubscriptionInput,
): Promise<RestaurantSubscriptionDto> {
  await ensureCsrf();
  return restaurantSubscriptionSchema.parse(
    await apiRequest<unknown>(`/platform/restaurants/${restaurantId}/subscription`, {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

export async function setRestaurantFeatureOverrides(
  restaurantId: string,
  input: SetRestaurantFeaturesInput,
): Promise<string[]> {
  await ensureCsrf();
  const payload = await apiRequest<{ featureCodes: string[] }>(
    `/platform/restaurants/${restaurantId}/features`,
    {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    },
  );
  return payload.featureCodes;
}
