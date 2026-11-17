// Stereographic projection of the sky dome: the zenith at the centre, the horizon on a circle of radius R, north up
// and east to the left, as the sky looks when you lie on your back with your head to the north.
import { D2R, R2D, mod360, type Horizontal } from './astro';

export interface Dome {
  cx: number;
  cy: number;
  /** Radius of the horizon circle in pixels. */
  r: number;
  /** Rotation of the map: the azimuth shown at the bottom (180 = south at the bottom). */
  bottomAz: number;
}

/** Projects altitude/azimuth to screen coordinates; points below the horizon land outside the circle. */
export function project(h: Horizontal, dome: Dome): [number, number] {
  const rho = dome.r * Math.tan(((90 - h.alt) / 2) * D2R);
  const a = (h.az - dome.bottomAz + 180) * D2R; // 0 at the top of the map
  return [dome.cx - rho * Math.sin(a), dome.cy - rho * Math.cos(a)];
}

/** Inverse of `project`. */
export function unproject(x: number, y: number, dome: Dome): Horizontal {
  const dx = dome.cx - x;
  const dy = dome.cy - y;
  const rho = Math.hypot(dx, dy);
  const alt = 90 - 2 * Math.atan(rho / dome.r) * R2D;
  const a = Math.atan2(dx, dy) * R2D;
  return { alt, az: mod360(a + dome.bottomAz - 180) };
}
