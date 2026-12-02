// Text in the sky card that changes while time plays, and the hidden copies that hold its space,
// so the header and the time bar keep the same size and the sky never moves.
import { zoneName } from '../lib/time';

const DAYTIME = 'Daytime: the Sun is up, only the brightest stars are drawn';
export const SKY_STATES = [DAYTIME, 'Civil twilight', 'Nautical twilight', 'Astronomical twilight', 'Dark night'] as const;

/** What the sky looks like, from the Sun's altitude in degrees. */
export function skyState(sunAlt: number): (typeof SKY_STATES)[number] {
  if (sunAlt > 0) return DAYTIME;
  if (sunAlt > -6) return 'Civil twilight';
  if (sunAlt > -12) return 'Nautical twilight';
  if (sunAlt > -18) return 'Astronomical twilight';
  return 'Dark night';
}

export const subtitle = (date: string, clock: string, zone: string, state: string): string =>
  `${date} · ${clock} ${zone} · ${state}`;

export const timeLabel = (weekday: string, zone: string): string => `${weekday} · ${zone}`;

/**
 * The widest weekday and date the en-US formatters produce in Space Grotesk. Digits are
 * tabular, so every clock and day number takes the same width.
 */
export const WIDEST = { weekday: 'Wednesday', date: 'Wednesday, September 30', clock: '00:00' } as const;

const DAY = 86_400_000;

/** The short zone names a time zone uses in the year from `time`: one or two, with summer time. */
export function zoneNames(tz: string, time: number): string[] {
  return [...new Set(Array.from({ length: 12 }, (_, i) => zoneName(time + i * 30 * DAY, tz)))];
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
