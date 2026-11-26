import { describe, expect, it } from 'vitest';
import { cityById, cityId, coordinateName, parseCoordinate, parsePlace, startPlace, validZone } from '../src/lib/place';
import { CITIES } from '../src/data/cities';

describe('typed coordinates', () => {
  it('accepts decimals with a point or comma, signs and a typographic minus', () => {
    expect(parseCoordinate('51.48', 90)).toBe(51.48);
    expect(parseCoordinate(' -0.01 ', 180)).toBe(-0.01);
    expect(parseCoordinate('−33,87', 90)).toBe(-33.87);
    expect(parseCoordinate('+151', 180)).toBe(151);
    expect(parseCoordinate('.5', 90)).toBe(0.5);
    expect(parseCoordinate('90', 90)).toBe(90);
  });

  it('rejects empty, out-of-range and non-decimal input', () => {
    for (const bad of ['', '  ', 'abc', '90.01', '-91', '1e2', 'Infinity', '12°', '1.2.3', '-']) {
      expect(parseCoordinate(bad, 90), bad).toBeNull();
    }
  });

  it('names a custom place by its coordinates', () => {
    expect(coordinateName(51.4779, -0.0015)).toBe('51.48° N, 0.00° W');
    expect(coordinateName(-33.87, 151.21)).toBe('33.87° S, 151.21° E');
  });
});

describe('saved places', () => {
  it('reads a saved place back', () => {
    const p = { name: 'Tokyo', detail: 'Japan', lat: 35.68, lon: 139.69, tz: 'Asia/Tokyo', cityId: 'tokyo-japan' };
    expect(parsePlace(JSON.stringify(p))).toEqual(p);
  });

  it('ignores missing or damaged data instead of breaking the app', () => {
    for (const bad of [null, '', 'not json', 'null', '42', '{"name":"X","lat":1,"lon":2,"tz":"Mars/Base"}', '{"name":"X","lat":95,"lon":2,"tz":"UTC"}', '{"lat":1,"lon":2,"tz":"UTC"}']) {
      expect(parsePlace(bad), String(bad)).toBeNull();
    }
  });

  it('starts new visitors in a city of their time zone, else Athens', () => {
    expect(startPlace('Asia/Tokyo').name).toBe('Tokyo');
    expect(startPlace('America/Sao_Paulo').name).toBe('São Paulo');
    expect(startPlace('Asia/Kolkata').name).toBe('Bangalore');
    expect(startPlace('Antarctica/Troll').name).toBe('Athens');
  });

  it('finds every city by its id', () => {
    for (const c of CITIES) expect(cityById(cityId(c))).toBe(c);
  });
});

describe('time zone names', () => {
  it('accepts zones the browser knows, including UTC and links, and nothing else', () => {
    expect(validZone('Europe/Berlin')).toBe(true);
    expect(validZone('America/Argentina/Ushuaia')).toBe(true);
    expect(validZone('UTC')).toBe(true);
    for (const bad of ['', 'Mars/Olympus_Mons', 'Europe/Berlin ', 42, null, undefined, {}]) {
      expect(validZone(bad), String(bad)).toBe(false);
    }
  });
});
