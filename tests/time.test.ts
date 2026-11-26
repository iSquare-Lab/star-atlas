import { describe, expect, it } from 'vitest';
import { addDays, formatClock, zonedParts, zonedTime } from '../src/lib/time';

const HOUR = 3600000;
const dayLength = (y: number, m: number, d: number, tz: string) => {
  const next = addDays({ year: y, month: m, day: d }, 1);
  return (zonedTime(next.year, next.month, next.day, tz) - zonedTime(y, m, d, tz)) / HOUR;
};

describe('zoned wall-clock time', () => {
  it('turns a local time into the right instant on either side of Greenwich', () => {
    expect(zonedTime(2026, 1, 10, 'Europe/Berlin', 22, 0)).toBe(Date.UTC(2026, 0, 10, 21, 0));
    expect(zonedTime(2026, 1, 10, 'America/New_York', 22, 0)).toBe(Date.UTC(2026, 0, 11, 3, 0));
    expect(zonedTime(2026, 7, 1, 'Asia/Kathmandu', 0, 0)).toBe(Date.UTC(2026, 5, 30, 18, 15));
  });

  it('knows days of 23 and 25 hours at daylight-saving changes', () => {
    expect(dayLength(2026, 3, 29, 'Europe/Berlin')).toBe(23);
    expect(dayLength(2026, 10, 25, 'Europe/Berlin')).toBe(25);
    expect(dayLength(2026, 3, 8, 'America/New_York')).toBe(23);
    expect(dayLength(2026, 11, 1, 'America/New_York')).toBe(25);
    expect(dayLength(2026, 4, 5, 'Australia/Sydney')).toBe(25);
    expect(dayLength(2026, 3, 29, 'Asia/Tokyo')).toBe(24);
  });

  it('settles times just before a change, where one pass would use the wrong offset', () => {
    // Berlin springs forward at 01:00 UTC on 29 March 2026: 01:30 local is still winter time (UTC+1).
    expect(zonedTime(2026, 3, 29, 'Europe/Berlin', 1, 30)).toBe(Date.UTC(2026, 2, 29, 0, 30));
    // And falls back at 01:00 UTC on 25 October: 01:30 local is still summer time (UTC+2).
    expect(zonedTime(2026, 10, 25, 'Europe/Berlin', 1, 30)).toBe(Date.UTC(2026, 9, 24, 23, 30));
    // Just after the changes.
    expect(zonedTime(2026, 3, 29, 'Europe/Berlin', 3, 30)).toBe(Date.UTC(2026, 2, 29, 1, 30));
    expect(zonedTime(2026, 10, 25, 'Europe/Berlin', 3, 30)).toBe(Date.UTC(2026, 9, 25, 2, 30));
  });

  it('reads local parts back, with midnight as hour 0', () => {
    expect(zonedParts(Date.UTC(2026, 0, 1, 23, 5, 9), 'Europe/Berlin')).toEqual({
      year: 2026,
      month: 1,
      day: 2,
      hour: 0,
      minute: 5,
      second: 9,
    });
    expect(formatClock(Date.UTC(2026, 0, 1, 23, 5), 'Europe/Berlin')).toBe('00:05');
  });
});

describe('calendar days', () => {
  it('adds days across months, years and leap days', () => {
    expect(addDays({ year: 2026, month: 1, day: 31 }, 1)).toEqual({ year: 2026, month: 2, day: 1 });
    expect(addDays({ year: 2026, month: 1, day: 1 }, -1)).toEqual({ year: 2025, month: 12, day: 31 });
    expect(addDays({ year: 2028, month: 2, day: 28 }, 1)).toEqual({ year: 2028, month: 2, day: 29 });
    expect(addDays({ year: 2026, month: 2, day: 28 }, 1)).toEqual({ year: 2026, month: 3, day: 1 });
  });
});
