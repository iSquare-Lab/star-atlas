import { describe, expect, it } from 'vitest';
import { lst, sunAltitude, toHorizontal } from '../src/lib/astro';
import { STARS } from '../src/lib/catalog';
import { starLimit } from '../src/ui/sky';

const BERLIN = { lat: 52.52, lon: 13.4 };
const CHOICES = [3, 4, 5, 5.5];

/** Stars above the horizon and bright enough to be drawn at each brightness choice. */
const shown = (iso: string) => {
  const t = Date.parse(iso);
  const sunAlt = sunAltitude(BERLIN.lat, BERLIN.lon, t);
  const local = lst(t, BERLIN.lon);
  return CHOICES.map((m) => STARS.filter((s) => s.mag <= starLimit(m, sunAlt) && toHorizontal(s, BERLIN.lat, local).alt > 0).length);
};

describe('sky brightness choice', () => {
  it('uses the chosen limit in a dark night', () => {
    for (const m of CHOICES) expect(starLimit(m, -40)).toBe(m);
  });

  it('shows clearly fewer stars at each brighter sky, at night', () => {
    const counts = shown('2026-12-02T21:00:00Z');
    expect(counts).toEqual([76, 232, 779, 1415]);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1] * 1.5);
  });

  it('still orders the choices in twilight, with smaller steps', () => {
    const counts = shown('2026-12-02T16:00:00Z');
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
  });

  it('hides every star fainter than Sirius by day, whatever the choice', () => {
    for (const m of CHOICES) expect(starLimit(m, 20)).toBe(-1);
    expect(STARS.filter((s) => s.mag <= -1).map((s) => s.name)).toEqual(['Sirius']);
  });
});
