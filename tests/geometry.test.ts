import { describe, expect, it } from 'vitest';
import { project, unproject, type Dome } from '../src/lib/projection';
import { insidePolygon, separation } from '../src/lib/sphere';
import { CONSTELLATIONS, STARS, constellationById, describeSpectrum, designation, distanceLy, spectralClass } from '../src/lib/catalog';

const dome: Dome = { cx: 300, cy: 300, r: 250, bottomAz: 180 };

describe('sky dome projection', () => {
  it('puts the zenith at the centre and the horizon on the circle, north up and east left', () => {
    expect(project({ alt: 90, az: 0 }, dome)).toEqual([300, 300]);
    const [nx, ny] = project({ alt: 0, az: 0 }, dome);
    expect(nx).toBeCloseTo(300);
    expect(ny).toBeCloseTo(50);
    const [ex, ey] = project({ alt: 0, az: 90 }, dome);
    expect(ex).toBeCloseTo(50);
    expect(ey).toBeCloseTo(300);
  });

  it('inverts', () => {
    const h = unproject(...project({ alt: 23.5, az: 211 }, dome), dome);
    expect(h.alt).toBeCloseTo(23.5, 9);
    expect(h.az).toBeCloseTo(211, 9);
  });
});

describe('constellation boundaries', () => {
  const containing = (ra: number, dec: number) =>
    CONSTELLATIONS.filter((c) => c.bounds.some((ring) => insidePolygon({ ra, dec }, ring))).map((c) => c.id);

  it('finds the constellation of well-known stars, including around the pole and across 0h', () => {
    const star = (name: string) => STARS.find((s) => s.name === name)!;
    for (const [name, con] of [
      ['Betelgeuse', 'Ori'],
      ['Sirius', 'CMa'],
      ['Polaris', 'UMi'],
      ['Alpheratz', 'And'],
      ['Acrux', 'Cru'],
      ['Antares', 'Sco'],
      ['Vega', 'Lyr'],
    ] as const) {
      const s = star(name);
      expect(containing(s.ra, s.dec), name).toEqual([con]);
    }
    // The south celestial pole lies in Octans.
    expect(containing(0, -89.9)).toEqual(['Oct']);
  });

  it('assigns nearly every bright star to its own catalogue constellation', () => {
    const bright = STARS.filter((s) => s.mag < 3 && s.con);
    const wrong = bright.filter((s) => !constellationById.get(s.con)!.bounds.some((r) => insidePolygon(s, r)));
    expect(wrong.length).toBeLessThanOrEqual(2);
  });
});

describe('catalogue', () => {
  it('holds the bright stars to magnitude 5.5 with names', () => {
    expect(STARS.length).toBeGreaterThan(2500);
    expect(STARS.every((s) => s.mag <= 5.5)).toBe(true);
    const sirius = STARS[0];
    expect(sirius.name).toBe('Sirius');
    expect(designation(sirius)).toBe('α Canis Majoris');
    expect(distanceLy(sirius)).toBeCloseTo(8.7, 0);
    expect(CONSTELLATIONS).toHaveLength(88);
  });

  it('describes spectra', () => {
    expect(spectralClass('M1-2Ia-Iab')).toBe('M');
    expect(describeSpectrum('M1-2Ia-Iab')).toBe('Red supergiant');
    expect(describeSpectrum('A1Vm')).toBe('White main-sequence star');
    expect(describeSpectrum('K1.5IIIFe-0.5')).toBe('Orange giant');
    expect(describeSpectrum('F7:Ib-II')).toBe('Yellow-white supergiant');
  });

  it('measures angular separation', () => {
    expect(separation({ ra: 0, dec: 0 }, { ra: 90, dec: 0 })).toBeCloseTo(90);
    expect(separation({ ra: 10, dec: 89 }, { ra: 190, dec: 89 })).toBeCloseTo(2);
  });
});
