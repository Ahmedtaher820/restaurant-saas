import { describe, expect, it } from 'vitest';

import { isOfferWithinSchedule } from './offer-schedule.util';

describe('isOfferWithinSchedule', () => {
  it('rejects before startsAt', () => {
    const ok = isOfferWithinSchedule({
      now: new Date('2026-01-01T10:00:00.000Z'),
      timezone: 'UTC',
      startsAt: new Date('2026-01-02T00:00:00.000Z'),
      endsAt: null,
      activeDays: null,
      activeTimeStart: null,
      activeTimeEnd: null,
    });
    expect(ok).toBe(false);
  });

  it('honors weekday filters', () => {
    // 2026-01-05 is Monday (UTC)
    const monday = new Date('2026-01-05T12:00:00.000Z');
    expect(
      isOfferWithinSchedule({
        now: monday,
        timezone: 'UTC',
        startsAt: new Date('2026-01-01T00:00:00.000Z'),
        endsAt: null,
        activeDays: [1],
        activeTimeStart: null,
        activeTimeEnd: null,
      }),
    ).toBe(true);
    expect(
      isOfferWithinSchedule({
        now: monday,
        timezone: 'UTC',
        startsAt: new Date('2026-01-01T00:00:00.000Z'),
        endsAt: null,
        activeDays: [0],
        activeTimeStart: null,
        activeTimeEnd: null,
      }),
    ).toBe(false);
  });
});
