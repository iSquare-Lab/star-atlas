// Which night the map shows. A night runs from local noon to the next local noon and is named after its evening's
// date, so the time slider never jumps to another date at midnight.
import { sunAltitude } from './astro';
import { addDays, zonedParts, zonedTime, type Day } from './time';

const MINUTE = 60000;

export interface Site {
  lat: number;
  lon: number;
  tz: string;
}

/** The night a moment belongs to: times before noon belong to the previous evening. */
export function nightOf(t: number, tz: string): Day {
  const p = zonedParts(t, tz);
  const d = { year: p.year, month: p.month, day: p.day };
  return p.hour < 12 ? addDays(d, -1) : d;
}

/** Local noon that opens a night; the slider covers the 24 hours after it. */
export const nightStart = (d: Day, tz: string): number => zonedTime(d.year, d.month, d.day, tz, 12, 0);

/**
 * A good first view: 22:00 tonight, or later in half-hour steps, up to 03:00, while the Sun is less than 12° below the
 * horizon (light summer nights). Before 06:00, "tonight" is the night already under way.
 */
export function tonight(site: Site, now: number): number {
  const p = zonedParts(now, site.tz);
  const today = { year: p.year, month: p.month, day: p.day };
  const evening = p.hour < 6 ? addDays(today, -1) : today;
  let t = zonedTime(evening.year, evening.month, evening.day, site.tz, 22, 0);
  for (let i = 0; i < 10 && sunAltitude(site.lat, site.lon, t) > -12; i++) t += 30 * MINUTE;
  return t;
}
