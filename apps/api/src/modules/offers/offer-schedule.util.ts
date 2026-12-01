/**
 * Evaluates whether an offer is within its calendar and optional local-time window.
 */
export function isOfferWithinSchedule(input: {
  now: Date;
  timezone: string;
  startsAt: Date;
  endsAt: Date | null;
  activeDays: number[] | null;
  activeTimeStart: string | null;
  activeTimeEnd: string | null;
}): boolean {
  if (input.now.getTime() < input.startsAt.getTime()) {
    return false;
  }
  if (input.endsAt && input.now.getTime() > input.endsAt.getTime()) {
    return false;
  }

  const local = toZonedParts(input.now, input.timezone);
  if (input.activeDays && input.activeDays.length > 0) {
    if (!input.activeDays.includes(local.weekday)) {
      return false;
    }
  }

  if (input.activeTimeStart && input.activeTimeEnd) {
    const minutes = local.hour * 60 + local.minute;
    const start = parseHm(input.activeTimeStart);
    const end = parseHm(input.activeTimeEnd);
    if (start <= end) {
      if (minutes < start || minutes > end) {
        return false;
      }
    } else {
      // Overnight window e.g. 22:00 → 02:00
      if (minutes < start && minutes > end) {
        return false;
      }
    }
  }

  return true;
}

function parseHm(value: string): number {
  const [h = '0', m = '0'] = value.split(':');
  return Number(h) * 60 + Number(m);
}

function toZonedParts(
  date: Date,
  timeZone: string,
): { weekday: number; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const weekdayLabel = parts.find((part) => part.type === 'weekday')?.value ?? 'Sun';
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? '0');
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return { weekday: map[weekdayLabel] ?? 0, hour, minute };
}
