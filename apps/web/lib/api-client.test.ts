import { describe, expect, it } from 'vitest';

import { queryKeys } from './query-keys';

describe('queryKeys', () => {
  it('exposes a stable health key', () => {
    expect(queryKeys.health).toEqual(['health']);
  });
});
