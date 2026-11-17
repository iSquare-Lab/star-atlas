// Spherical geometry helpers on (RA, Dec) in degrees.
import { D2R, R2D, type Equatorial } from './astro';

/** Angular distance in degrees. */
export function separation(a: Equatorial, b: Equatorial): number {
  const d1 = a.dec * D2R;
  const d2 = b.dec * D2R;
  const dra = (a.ra - b.ra) * D2R;
  const s = Math.sin((d2 - d1) / 2) ** 2 + Math.cos(d1) * Math.cos(d2) * Math.sin(dra / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(s))) * R2D;
}

/**
 * Whether `p` lies inside a polygon given by (RA, Dec) vertices. The ring is projected stereographically about `p`
 * itself (so polygons around a celestial pole and across RA 0h work) after densifying long edges, then tested by
 * ray casting from the origin. Rings with no vertex within 90° of `p` are rejected first: the projection sends the
 * antipode of `p` to infinity, and no constellation is that large.
 */
export function insidePolygon(p: Equatorial, ring: readonly (readonly [number, number])[]): boolean {
  if (!ring.some(([ra, dec]) => separation(p, { ra, dec }) < 90)) return false;
  const ra0 = p.ra * D2R;
  const sd0 = Math.sin(p.dec * D2R);
  const cd0 = Math.cos(p.dec * D2R);
  const proj = (ra: number, dec: number): [number, number] => {
    const a = ra * D2R - ra0;
    const d = dec * D2R;
    const k = 2 / (1 + sd0 * Math.sin(d) + cd0 * Math.cos(d) * Math.cos(a));
    return [k * Math.cos(d) * Math.sin(a), k * (cd0 * Math.sin(d) - sd0 * Math.cos(d) * Math.cos(a))];
  };
  const pts: [number, number][] = [];
  for (let i = 0; i < ring.length; i++) {
    const [ra1, dec1] = ring[i];
    const [ra2, dec2] = ring[(i + 1) % ring.length];
    let dra = ra2 - ra1;
    if (dra > 180) dra -= 360;
    if (dra < -180) dra += 360;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dra), Math.abs(dec2 - dec1)) / 2));
    for (let s = 0; s < steps; s++) pts.push(proj(ra1 + (dra * s) / steps, dec1 + ((dec2 - dec1) * s) / steps));
  }
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > 0 !== yj > 0 && 0 < ((xj - xi) * (0 - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
