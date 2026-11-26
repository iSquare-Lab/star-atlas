import { describe, expect, it } from 'vitest';
import { sunAltitude } from '../src/lib/astro';
import { crossedMark, nightOf, nightStart, tonight } from '../src/lib/night';
import { zonedParts, zonedTime } from '../src/lib/time';

const MINUTE = 60000;
const m = (minutes: number) => minutes * MINUTE;
const BERLIN = { lat: 52.52, lon: 13.4, tz: 'Europe/Berlin' };
const LONDON = { lat: 51.51, lon: -0.13, tz: 'Europe/London' };
const TROMSO = { lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' };
const SYDNEY = { lat: -33.87, lon: 151.21, tz: 'Australia/Sydney' };
const local = (t: number, tz: string) => {
  const p = zonedParts(t, tz);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${String(p.minute).padStart(2, '0')}`;
};

describe('the night a moment belongs to', () => {
  it('runs from local noon to local noon, named after the evening', () => {
    const tz = BERLIN.tz;
    expect(nightOf(zonedTime(2026, 1, 10, tz, 23, 0), tz)).toEqual({ year: 2026, month: 1, day: 10 });
    expect(nightOf(zonedTime(2026, 1, 11, tz, 3, 0), tz)).toEqual({ year: 2026, month: 1, day: 10 });
    expect(nightOf(zonedTime(2026, 1, 11, tz, 11, 59), tz)).toEqual({ year: 2026, month: 1, day: 10 });
    expect(nightOf(zonedTime(2026, 1, 11, tz, 12, 0), tz)).toEqual({ year: 2026, month: 1, day: 11 });
    // Across a year end.
    expect(nightOf(zonedTime(2026, 1, 1, tz, 2, 0), tz)).toEqual({ year: 2025, month: 12, day: 31 });
  });

  it('starts at local noon, so a daylight-saving night lasts 23 hours', () => {
    const tz = BERLIN.tz;
    expect(nightStart({ year: 2026, month: 3, day: 28 }, tz)).toBe(Date.UTC(2026, 2, 28, 11, 0));
    expect(nightStart({ year: 2026, month: 3, day: 29 }, tz)).toBe(Date.UTC(2026, 2, 29, 10, 0));
  });
});

describe('the first view: tonight', () => {
  it('is 22:00 this evening when the sky is dark by then', () => {
    const t = tonight(BERLIN, zonedTime(2026, 1, 10, BERLIN.tz, 15, 0));
    expect(local(t, BERLIN.tz)).toBe('2026-1-10 22:00');
  });

  it('before 06:00 is the night already under way', () => {
    const t = tonight(BERLIN, zonedTime(2026, 1, 11, BERLIN.tz, 2, 0));
    expect(local(t, BERLIN.tz)).toBe('2026-1-10 22:00');
    // From 06:00 on, it is the coming evening.
    expect(local(tonight(BERLIN, zonedTime(2026, 1, 11, BERLIN.tz, 6, 0)), BERLIN.tz)).toBe('2026-1-11 22:00');
  });

  it('waits for the Sun to be 12° down on a light summer night', () => {
    const t = tonight(LONDON, zonedTime(2026, 6, 21, LONDON.tz, 12, 0));
    expect(t).toBeGreaterThan(zonedTime(2026, 6, 21, LONDON.tz, 22, 0));
    expect(sunAltitude(LONDON.lat, LONDON.lon, t)).toBeLessThanOrEqual(-12);
    expect(sunAltitude(LONDON.lat, LONDON.lon, t - 30 * MINUTE)).toBeGreaterThan(-12);
  });

  it('gives up at 03:00 under the midnight sun', () => {
    const t = tonight(TROMSO, zonedTime(2026, 6, 21, TROMSO.tz, 12, 0));
    expect(local(t, TROMSO.tz)).toBe('2026-6-22 3:00');
  });

  it('works in the southern hemisphere in its summer', () => {
    const t = tonight(SYDNEY, zonedTime(2026, 12, 21, SYDNEY.tz, 12, 0));
    expect(sunAltitude(SYDNEY.lat, SYDNEY.lon, t)).toBeLessThanOrEqual(-12);
    expect(local(t, SYDNEY.tz)).toBe('2026-12-21 22:00');
  });
});

describe('panel refresh while playing', () => {

  it('fires once per 10-minute mark even when the steps never land on one', () => {
    // 2-minute steps from 22:01 (an odd minute) never hit a multiple of 10 minutes exactly.
    let t = zonedTime(2026, 1, 10, BERLIN.tz, 22, 1);
    let fired = 0;
    for (let i = 0; i < 30; i++) {
      if (crossedMark(t, t + m(2))) fired++;
      t += m(2);
    }
    expect(fired).toBe(6);
  });

  it('fires on every 15-minute step (reduced motion) and when the sweep wraps to the start', () => {
    expect(crossedMark(m(7), m(22))).toBe(true);
    expect(crossedMark(m(1441), m(721))).toBe(true);
    expect(crossedMark(m(21), m(23))).toBe(false);
  });
});
