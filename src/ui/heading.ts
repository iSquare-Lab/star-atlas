// Text in the sky card that changes while time plays, and the hidden copies that hold its space,
// so the header and the time bar keep the same size and the sky never moves.
import { zoneName, zonedTime } from '../lib/time';

const DAYTIME = 'Daytime · faint stars hidden';
export const SKY_STATES = [DAYTIME, 'Civil twilight', 'Nautical twilight', 'Astronomical twilight', 'Dark night'] as const;

/** What the sky looks like, from the Sun's altitude in degrees. */
export function skyState(sunAlt: number): (typeof SKY_STATES)[number] {
  if (sunAlt > 0) return DAYTIME;
  if (sunAlt > -6) return 'Civil twilight';
  if (sunAlt > -12) return 'Nautical twilight';
  if (sunAlt > -18) return 'Astronomical twilight';
  return 'Dark night';
}

const NBSP = String.fromCharCode(0xa0); // no-break space

/** The sky state never breaks inside itself: on a narrow card it moves to the next line whole, the dot staying behind. */
export const subtitle = (date: string, clock: string, zone: string, state: string): string =>
  `${date} · ${clock} ${zone}${NBSP}· ${state.replaceAll(' ', NBSP)}`;

export const timeLabel = (weekday: string, zone: string): string => `${weekday} · ${zone}`;

/**
 * The widest weekday and date the en-US formatters produce in Space Grotesk. Digits are
 * tabular, so every clock and day number takes the same width.
 */
export const WIDEST = { weekday: 'Wednesday', date: 'Wednesday, September 30', clock: '00:00' } as const;

const DAY = 86_400_000;

/**
 * The short zone names a time zone uses from 1 January of `year` to the end of that year's last night:
 * one or two today (summer time), more in years when the zone itself changed.
 */
export function zoneNames(tz: string, year: number): string[] {
  const start = zonedTime(year, 1, 1, tz);
  return [...new Set(Array.from({ length: 14 }, (_, i) => zoneName(start + i * 30 * DAY, tz)))];
}

/** One copy per zone name and sky state: the subtitle box is as big as the biggest of them at every width. */
export const subtitleReserve = (zones: readonly string[]): string[] =>
  zones.flatMap((zone) => SKY_STATES.map((state) => subtitle(WIDEST.date, WIDEST.clock, zone, state)));

export const timeLabelReserve = (zones: readonly string[]): string[] => zones.map((zone) => timeLabel(WIDEST.weekday, zone));

/** Puts hidden copies of the widest texts beside the live text, in the same grid cell (see `.holds-space`). */
export function reserveSpace(host: HTMLElement, texts: readonly string[]): void {
  host.querySelectorAll('.space-reserve').forEach((old) => old.remove());
  for (const text of texts) {
    const ghost = document.createElement('span');
    ghost.className = 'space-reserve';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.textContent = text;
    host.append(ghost);
  }
}
