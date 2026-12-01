import { SetMetadata } from '@nestjs/common';

export const SKIP_CSRF_KEY = 'skipCsrf';

/**
 * Marks a mutating route as CSRF-exempt (e.g. signed local media upload).
 */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);
