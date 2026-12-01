import { describe, expect, it } from 'vitest';

import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes with argon2id and verifies successfully', async () => {
    const hash = await service.hash('CorrectHorseBatteryStaple!');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(service.verify(hash, 'CorrectHorseBatteryStaple!')).resolves.toBe(true);
    await expect(service.verify(hash, 'wrong-password')).resolves.toBe(false);
  });
});
