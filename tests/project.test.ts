import { describe, expect, it } from 'vitest';
import readme from '../README.md?raw';
import listing from '../listing.json';
import { CITIES } from '../src/data/cities';

describe('bundled cities', () => {
  it('match the number the README and the listing promise', () => {
    const count = String(CITIES.length);
    expect(/(\d+) bundled cities/.exec(readme)?.[1]).toBe(count);
    expect(/over (\d+) cities/.exec(listing.description)?.[1]).toBe(count);
  });

  it('have unique names, sane coordinates and real time zones', () => {
    const keys = CITIES.map((c) => `${c.name}, ${c.country}`);
    expect(new Set(keys).size).toBe(CITIES.length);
    for (const c of CITIES) {
      expect(Math.abs(c.lat), c.name).toBeLessThanOrEqual(90);
      expect(Math.abs(c.lon), c.name).toBeLessThanOrEqual(180);
      expect(() => new Intl.DateTimeFormat('en-US', { timeZone: c.tz }), c.name).not.toThrow();
    }
  });
});

describe('icons', () => {
  it('serve the listing icon as the favicon, unchanged', async () => {
    const icon = (await import('../icon.svg?raw')).default;
    const favicon = (await import('../public/favicon.svg?raw')).default;
    expect(favicon).toBe(icon);
    expect(icon).toMatch(/viewBox="0 0 48 48"/);
  });
});
