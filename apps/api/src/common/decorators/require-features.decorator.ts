import { SetMetadata } from '@nestjs/common';

export const REQUIRED_FEATURES_KEY = 'requiredFeatures';

/**
 * Requires one or more feature codes to be enabled for the active restaurant.
 */
export const RequireFeatures = (...codes: string[]) =>
  SetMetadata(REQUIRED_FEATURES_KEY, codes);
