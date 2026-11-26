// Positional astronomy for a naked-eye sky map: Julian dates, Greenwich mean sidereal time, precession of J2000
// coordinates to the date, and conversion between equatorial and horizontal coordinates. Formulae from Meeus,
// "Astronomical Algorithms" (2nd ed.), chapters 7, 12, 13 and 21. Angles in degrees.

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;
export const mod360 = (x: number): number => ((x % 360) + 360) % 360;

/** Julian Date of a JavaScript time (UTC milliseconds). */
export const julianDate = (ms: number): number => ms / 86400000 + 2440587.5;

/** Julian centuries since J2000.0. */
const centuries = (ms: number): number => (julianDate(ms) - 2451545.0) / 36525;

/** Greenwich mean sidereal time in degrees (Meeus 12.4). */
export function gmst(ms: number): number {
  const jd = julianDate(ms);
  const T = (jd - 2451545.0) / 36525;
  return mod360(280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T - (T * T * T) / 38710000);
}

/** Local mean sidereal time in degrees for a longitude east of Greenwich. */
export const lst = (ms: number, lonDeg: number): number => mod360(gmst(ms) + lonDeg);

export interface Equatorial {
  ra: number;
  dec: number;
}

export interface Horizontal {
  /** Altitude above the horizon. */
  alt: number;
  /** Azimuth from north through east. */
  az: number;
}

/** Precession angles ζ, z, θ (degrees) from J2000.0 to the date (Meeus 21.3). */
function precessionAngles(ms: number): [number, number, number] {
  const T = centuries(ms);
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) / 3600;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) / 3600;
  const theta = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) / 3600;
  return [zeta, z, theta];
}

function rotate(p: Equatorial, zeta: number, z: number, theta: number): Equatorial {
  const a = (p.ra + zeta) * D2R;
  const d = p.dec * D2R;
  const t = theta * D2R;
  const A = Math.cos(d) * Math.sin(a);
  const B = Math.cos(t) * Math.cos(d) * Math.cos(a) - Math.sin(t) * Math.sin(d);
  const C = Math.sin(t) * Math.cos(d) * Math.cos(a) + Math.cos(t) * Math.sin(d);
  return { ra: mod360(Math.atan2(A, B) * R2D + z), dec: Math.asin(Math.max(-1, Math.min(1, C))) * R2D };
}

/** Mean equatorial coordinates of the date from J2000.0 coordinates (Meeus 21.4, rigorous). */
export function precessFromJ2000(p: Equatorial, ms: number): Equatorial {
  const [zeta, z, theta] = precessionAngles(ms);
  return rotate(p, zeta, z, theta);
}

/** J2000.0 coordinates from mean equatorial coordinates of the date (the inverse rotation). */
export function precessToJ2000(p: Equatorial, ms: number): Equatorial {
  const [zeta, z, theta] = precessionAngles(ms);
  return rotate(p, -z, -zeta, -theta);
}

/** Horizontal coordinates for a given local sidereal time and latitude (Meeus 13.5, 13.6). */
export function toHorizontal(p: Equatorial, latDeg: number, lstDeg: number): Horizontal {
  const H = (lstDeg - p.ra) * D2R;
  const d = p.dec * D2R;
  const phi = latDeg * D2R;
  const sinAlt = Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  // Meeus measures azimuth from the south; add 180° to measure from the north through east.
  const azSouth = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(d) * Math.cos(phi));
  return { alt: alt * R2D, az: mod360(azSouth * R2D + 180) };
}

/** Equatorial coordinates (of the date) of a point on the sky given in horizontal coordinates. */
export function toEquatorial(h: Horizontal, latDeg: number, lstDeg: number): Equatorial {
  const A = h.az * D2R;
  const a = h.alt * D2R;
  const phi = latDeg * D2R;
  const sinDec = Math.sin(phi) * Math.sin(a) + Math.cos(phi) * Math.cos(a) * Math.cos(A);
  const H = Math.atan2(-Math.sin(A) * Math.cos(a), Math.cos(phi) * Math.sin(a) - Math.sin(phi) * Math.cos(a) * Math.cos(A));
  return { ra: mod360(lstDeg - H * R2D), dec: Math.asin(Math.max(-1, Math.min(1, sinDec))) * R2D };
}

/** Low-precision apparent position of the Sun (about 0.01°). */
export function sunPosition(ms: number): Equatorial {
  const n = julianDate(ms) - 2451545;
  const L = mod360(280.46 + 0.9856474 * n);
  const g = mod360(357.528 + 0.9856003 * n) * D2R;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
  const eps = (23.439 - 0.0000004 * n) * D2R;
  return {
    ra: mod360(Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) * R2D),
    dec: Math.asin(Math.sin(eps) * Math.sin(lambda)) * R2D,
  };
}

/** Altitude of the Sun in degrees for a place and time. */
export function sunAltitude(latDeg: number, lonDeg: number, ms: number): number {
  return toHorizontal(sunPosition(ms), latDeg, lst(ms, lonDeg)).alt;
}

/** Standard altitude for rising and setting of a star: atmospheric refraction at the horizon. */
const STAR_HORIZON = -0.5667;

export type RiseSet =
  | { kind: 'circumpolar' }
  | { kind: 'never' }
  | { kind: 'normal'; rise: number | null; set: number | null; transit: number; transitAlt: number };

/**
 * Next rising and setting within 24 hours after `from` of a fixed point (J2000 coordinates), and its next transit.
 * Uses the hour angle at the standard altitude, iterated once for the sidereal-solar rate.
 */
export function riseSet(p: Equatorial, latDeg: number, lonDeg: number, from: number): RiseSet {
  const q = precessFromJ2000(p, from);
  const phi = latDeg * D2R;
  const d = q.dec * D2R;
  const cosH0 = (Math.sin(STAR_HORIZON * D2R) - Math.sin(phi) * Math.sin(d)) / (Math.cos(phi) * Math.cos(d));
  if (cosH0 < -1) return { kind: 'circumpolar' };
  if (cosH0 > 1) return { kind: 'never' };
  const H0 = Math.acos(cosH0) * R2D;
  const SIDEREAL_DEG_PER_MS = 360.98564736629 / 86400000;
  // Time until the hour angle reaches a target value.
  const until = (target: number) => {
    const H = mod360(lst(from, lonDeg) - q.ra);
    return (mod360(target - H) / SIDEREAL_DEG_PER_MS) | 0;
  };
  const transit = from + until(0);
  const rise = from + until(360 - H0);
  const set = from + until(H0);
  const transitAlt = 90 - Math.abs(latDeg - q.dec);
  return { kind: 'normal', rise, set, transit, transitAlt };
}
