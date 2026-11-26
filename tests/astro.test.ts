import { describe, expect, it } from 'vitest';
import {
  gmst,
  precessFromJ2000,
  precessToJ2000,
  riseSet,
  toEquatorial,
  toHorizontal,
} from '../src/lib/astro';

const hms = (h: number, m: number, s: number) => (h + m / 60 + s / 3600) * 15;
const dms = (d: number, m: number, s: number) => Math.sign(d || 1) * (Math.abs(d) + m / 60 + s / 3600);

describe('sidereal time (Meeus, Astronomical Algorithms, examples 12.a and 12.b)', () => {
  it('1987 April 10, 0h UT: 13h10m46.3668s', () => {
    expect(gmst(Date.UTC(1987, 3, 10))).toBeCloseTo(hms(13, 10, 46.3668), 4);
  });
  it('1987 April 10, 19h21m UT: 8h34m57.0896s', () => {
    expect(gmst(Date.UTC(1987, 3, 10, 19, 21))).toBeCloseTo(hms(8, 34, 57.0896), 4);
  });
});

describe('horizontal coordinates (Meeus example 13.b: Venus from Washington)', () => {
  // α = 23h09m16.641s, δ = −6°43′11.61″; φ = +38°55′17″, L = 77°03′56″ W; 1987 April 10, 19h21m UT.
  const venus = { ra: hms(23, 9, 16.641), dec: -dms(6, 43, 11.61) };
  const lat = dms(38, 55, 17);
  const lon = -dms(77, 3, 56);
  // Meeus uses apparent sidereal time 8h34m56.853s; mean sidereal time differs by 0.24 s, under 0.004°.
  const local = gmst(Date.UTC(1987, 3, 10, 19, 21)) + lon;

  it('altitude 15.1249°, azimuth 68.0337° west of south', () => {
    const h = toHorizontal(venus, lat, local);
    expect(h.alt).toBeCloseTo(15.1249, 2);
    expect(h.az).toBeCloseTo(68.0337 + 180, 2);
  });

  it('round-trips through equatorial coordinates', () => {
    const back = toEquatorial(toHorizontal(venus, lat, local), lat, local);
    expect(back.ra).toBeCloseTo(venus.ra, 6);
    expect(back.dec).toBeCloseTo(venus.dec, 6);
  });
});

describe('precession (Meeus example 21.b: θ Persei to 2028 Nov 13.19)', () => {
  it('moves the J2000 position to the date', () => {
    const t = Date.UTC(2028, 10, 13) + 0.19 * 86400000;
    const years = (t - Date.UTC(2000, 0, 1, 12)) / (365.25 * 86400000);
    // Proper motion first, as in the example: +0.03425 s/yr in RA, −0.0895″/yr in Dec.
    const j2000 = {
      ra: hms(2, 44, 11.986 + 0.03425 * years),
      dec: dms(49, 13, 42.48 - 0.0895 * years),
    };
    const p = precessFromJ2000(j2000, t);
    expect(Math.abs(p.ra - hms(2, 46, 11.331)) * 3600).toBeLessThan(1);
    expect(Math.abs(p.dec - dms(49, 20, 54.54)) * 3600).toBeLessThan(1);
    const back = precessToJ2000(p, t);
    expect(back.ra).toBeCloseTo(j2000.ra, 7);
    expect(back.dec).toBeCloseTo(j2000.dec, 7);
  });
});

describe('rising and setting', () => {
  it('keeps Polaris up all night from London and never shows it from Sydney', () => {
    const polaris = { ra: 37.95, dec: 89.26 };
    expect(riseSet(polaris, 51.5, 0, Date.UTC(2026, 0, 1)).kind).toBe('circumpolar');
    expect(riseSet(polaris, -33.9, 151.2, Date.UTC(2026, 0, 1)).kind).toBe('never');
  });

  it('puts a star on the celestial equator up for about 12 hours at the equator', () => {
    const r = riseSet({ ra: 90, dec: 0 }, 0, 0, Date.UTC(2026, 0, 1));
    if (r.kind !== 'normal') throw new Error(r.kind);
    const up = (((r.set! - r.rise!) % 86164091) + 86164091) % 86164091;
    expect(up / 3600000).toBeGreaterThan(11.9);
    expect(up / 3600000).toBeLessThan(12.2);
  });

  it('brings Sirius to the meridian near local midnight on New Year (from London)', () => {
    const r = riseSet({ ra: 101.2871, dec: -16.7161 }, 51.5, 0, Date.UTC(2025, 11, 31, 18));
    if (r.kind !== 'normal') throw new Error(r.kind);
    // Sirius (RA 6h45m) culminates when local sidereal time is 6h45m: a few minutes after midnight on 1 January.
    expect(Math.abs(r.transit - Date.UTC(2026, 0, 1)) / 60000).toBeLessThan(20);
    expect(r.transitAlt).toBeCloseTo(90 - 51.5 - 16.7, 0);
  });
});

describe('rising and setting: the 24-hour window', () => {
  const SIDEREAL_DAY = 86164091; // ms
  const betelgeuse = { ra: 88.7929, dec: 7.4071 };
  const berlin = { lat: 52.52, lon: 13.4 };
  const normal = (from: number) => {
    const r = riseSet(betelgeuse, berlin.lat, berlin.lon, from);
    if (r.kind !== 'normal') throw new Error(r.kind);
    return r;
  };

  it('always gives the next events, within one sidereal day after the start', () => {
    const start = Date.UTC(2026, 0, 10);
    for (let h = 0; h < 48; h += 0.75) {
      const from = start + h * 3600000;
      const r = normal(from);
      for (const t of [r.rise!, r.set!, r.transit]) {
        expect(t).toBeGreaterThanOrEqual(from);
        expect(t).toBeLessThan(from + SIDEREAL_DAY);
      }
    }
  });

  it('moves to the next day once an event has passed', () => {
    const first = normal(Date.UTC(2026, 0, 10));
    const later = normal(first.rise! + 60000);
    // The next rising is one sidereal day on (precession shifts it by well under a second).
    expect(Math.abs(later.rise! - first.rise! - SIDEREAL_DAY)).toBeLessThan(1000);
    // Starting just after the rising, the setting comes before the next rising.
    expect(later.set!).toBeLessThan(later.rise!);
    // Starting exactly on an event keeps that event.
    expect(Math.abs(normal(first.transit).transit - first.transit)).toBeLessThan(1000);
  });

  it('handles the poles: everything north is circumpolar at the North Pole, never seen at the South Pole', () => {
    expect(riseSet(betelgeuse, 90, 0, Date.UTC(2026, 0, 1)).kind).toBe('circumpolar');
    expect(riseSet(betelgeuse, -90, 0, Date.UTC(2026, 0, 1)).kind).toBe('never');
    expect(riseSet({ ra: 0, dec: -30 }, 90, 0, Date.UTC(2026, 0, 1)).kind).toBe('never');
  });

  it('switches from rising and setting to circumpolar at the right latitude', () => {
    // Capella (dec +46.0°) never sets north of about 43.4° (90° − 46.0° − 0.57° for refraction at the horizon).
    const capella = { ra: 79.1723, dec: 45.998 };
    expect(riseSet(capella, 43.2, 0, Date.UTC(2026, 0, 1)).kind).toBe('normal');
    expect(riseSet(capella, 43.6, 0, Date.UTC(2026, 0, 1)).kind).toBe('circumpolar');
  });
});
