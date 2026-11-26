// Places: a bundled city or any latitude/longitude with a time zone.
import { CITIES, type City } from '../data/cities';

export interface Place {
  name: string;
  /** Country for a city; empty for custom coordinates. */
  detail: string;
  lat: number;
  lon: number;
  tz: string;
  /** Id of the bundled city, or null for custom coordinates. */
  cityId: string | null;
}

export const cityId = (c: City): string => `${c.name}-${c.country}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export const cityPlace = (c: City): Place => ({ name: c.name, detail: c.country, lat: c.lat, lon: c.lon, tz: c.tz, cityId: cityId(c) });

export const cityById = (id: string): City | undefined => CITIES.find((c) => cityId(c) === id);

/** Whether the browser knows an IANA time zone name. */
export function validZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions();
    return true;
  } catch {
    return false;
  }
}

/** A saved place read back from storage, or null when it is missing or damaged. */
export function parsePlace(json: string | null): Place | null {
  if (!json) return null;
  try {
    const p = JSON.parse(json) as Partial<Place> | null;
    if (!p || typeof p !== 'object') return null;
    const { name, detail, lat, lon, tz, cityId: id } = p;
    if (typeof name !== 'string' || !Number.isFinite(lat) || !Number.isFinite(lon) || !validZone(tz)) return null;
    if (Math.abs(lat!) > 90 || Math.abs(lon!) > 180) return null;
    return { name, detail: typeof detail === 'string' ? detail : '', lat: lat!, lon: lon!, tz, cityId: typeof id === 'string' ? id : null };
  } catch {
    return null;
  }
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ /g, '_');

/**
 * The first place for a new visitor: a city in their own time zone, preferring the one the zone is named after
 * (Tokyo, not Osaka, for Asia/Tokyo), else Athens.
 */
export function startPlace(zone: string): Place {
  const inZone = CITIES.filter((c) => c.tz === zone);
  const city =
    inZone.find((c) => zone.endsWith('/' + plain(c.name))) ?? inZone[0] ?? CITIES.find((c) => c.name === 'Athens')!;
  return cityPlace(city);
}

/** "51.48° N, 0.01° W" */
export function coordinateName(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;
}

/**
 * A coordinate typed by a person: accepts a decimal comma and a typographic minus. Null when it is not a number
 * from −limit to limit.
 */
export function parseCoordinate(text: string, limit: number): number | null {
  const clean = text.trim().replace(',', '.').replace(/^[−–]/, '-');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  const value = Number(clean);
  return Math.abs(value) <= limit ? value : null;
}
