// The sky dome: a canvas rendering of the stars, constellations and Milky Way above a place at a time, with hit
// testing for stars and constellations.
import milkyWayJson from '../data/milkyway.json';
import {
  D2R,
  R2D,
  lst,
  precessFromJ2000,
  precessToJ2000,
  sunPosition,
  toEquatorial,
  toHorizontal,
  type Horizontal,
} from '../lib/astro';
import { CLASS_COLOURS, CONSTELLATIONS, STARS, displayName, spectralClass, type Constellation, type Star } from '../lib/catalog';
import { project, unproject, type Dome } from '../lib/projection';
import { insidePolygon } from '../lib/sphere';

export interface SkyOptions {
  lines: boolean;
  names: boolean;
  milkyWay: boolean;
  magLimit: number;
  /** Azimuth shown at the bottom of the map. */
  bottomAz: number;
}

export type Selection = { kind: 'star'; star: Star } | { kind: 'constellation'; con: Constellation };

export interface SkyScene {
  lat: number;
  lon: number;
  time: number;
  options: SkyOptions;
  selection: Selection | null;
}

type Pt = [number, number];
const MILKY_WAY = milkyWayJson as unknown as Pt[][][];
const YEAR = 365.25 * 86400000;
const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Sun altitude in degrees for a place and time. */
export function sunAltitude(lat: number, lon: number, time: number): number {
  return toHorizontal(sunPosition(time), lat, lst(time, lon)).alt;
}

export class SkyView {
  readonly canvas: HTMLCanvasElement;
  private host: HTMLElement;
  private ctx: CanvasRenderingContext2D;
  private scene: SkyScene | null = null;
  private dome: Dome = { cx: 0, cy: 0, r: 1, bottomAz: 180 };
  private width = 0;
  private height = 0;
  private dpr = 1;
  /** Coordinates of the date (precessed once per epoch). */
  private epoch = NaN;
  private starRa = new Float64Array(STARS.length);
  private starDec = new Float64Array(STARS.length);
  private lines: Pt[][][] = [];
  private labels: Pt[] = [];
  private mw: Pt[][][] = [];
  /** Visible stars on screen, for hit testing: index, x, y, radius. */
  private hits: { i: number; x: number; y: number; r: number }[] = [];
  private tip: HTMLElement;
  private onPick: (s: Selection | null) => void;

  constructor(host: HTMLElement, onPick: (s: Selection | null) => void) {
    this.host = host;
    this.onPick = onPick;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.ctx = this.canvas.getContext('2d')!;
    this.tip = document.createElement('div');
    this.tip.className = 'sky-tip';
    this.tip.setAttribute('aria-hidden', 'true');
    host.append(this.canvas, this.tip);
    new ResizeObserver(() => this.resize()).observe(host);

    let down: { x: number; y: number } | null = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY };
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
      down = null;
      const { x, y } = this.local(e);
      this.onPick(this.pick(x, y, e.pointerType === 'touch' ? 22 : 12));
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const { x, y } = this.local(e);
      const hit = this.pick(x, y, 12, true);
      this.canvas.style.cursor = hit ? 'pointer' : 'default';
      if (hit?.kind === 'star') {
        this.tip.textContent = displayName(hit.star);
        this.tip.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y - 12)}px)`;
        this.tip.classList.add('show');
      } else this.tip.classList.remove('show');
    });
    this.canvas.addEventListener('pointerleave', () => this.tip.classList.remove('show'));
  }

  private local(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  update(scene: SkyScene): void {
    this.scene = scene;
    if (!(Math.abs(scene.time - this.epoch) < YEAR / 2)) this.precess(scene.time);
    this.draw();
  }

  /** Re-expresses all J2000 positions in coordinates of the date. */
  private precess(time: number): void {
    this.epoch = time;
    STARS.forEach((s, i) => {
      const p = precessFromJ2000(s, time);
      this.starRa[i] = p.ra;
      this.starDec[i] = p.dec;
    });
    const pp = ([ra, dec]: Pt): Pt => {
      const p = precessFromJ2000({ ra, dec }, time);
      return [p.ra, p.dec];
    };
    this.lines = CONSTELLATIONS.map((c) => c.lines.map((line) => line.map(pp)));
    this.labels = CONSTELLATIONS.map((c) => pp(c.label));
    this.mw = MILKY_WAY.map((level) => level.map((ring) => ring.map(pp)));
  }

  private resize(): void {
    const rect = this.host.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(200, Math.round(rect.width));
    this.height = Math.max(200, Math.round(rect.height));
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.draw();
  }

  /** Horizontal coordinates of a point given in coordinates of the date. */
  private horiz(ra: number, dec: number): Horizontal {
    const s = this.scene!;
    return toHorizontal({ ra, dec }, s.lat, lst(s.time, s.lon));
  }

  private draw(): void {
    const s = this.scene;
    if (!s || this.width === 0) return;
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const margin = W < 420 ? 26 : 34;
    const r = Math.max(60, Math.min(W, H) / 2 - margin);
    this.dome = { cx: W / 2, cy: H / 2, r, bottomAz: s.options.bottomAz };
    const dome = this.dome;
    const k = Math.min(1.5, Math.max(0.75, r / 320));
    const local = lst(s.time, s.lon);
    const phi = s.lat * D2R;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const altAz = (ra: number, dec: number): Horizontal => toHorizontal({ ra, dec }, s.lat, local);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Sky: darker at the zenith, a little light near the horizon, warmer and brighter in twilight.
    const sunEq = sunPosition(s.time);
    const sun = altAz(sunEq.ra, sunEq.dec);
    const twilight = Math.min(1, Math.max(0, (sun.alt + 18) / 18)); // 0 dark night … 1 sunrise or sunset
    const day = Math.min(1, Math.max(0, sun.alt / 10));
    const zenith = mix(mix([4, 6, 20], [20, 36, 86], twilight), [58, 104, 168], day);
    const horizon = mix(mix([17, 21, 52], [58, 70, 130], twilight), [118, 160, 210], day);
    const g = ctx.createRadialGradient(dome.cx, dome.cy, 0, dome.cx, dome.cy, r);
    g.addColorStop(0, `rgb(${zenith})`);
    g.addColorStop(0.75, `rgb(${mix(zenith, horizon, 0.45)})`);
    g.addColorStop(1, `rgb(${horizon})`);
    ctx.beginPath();
    ctx.arc(dome.cx, dome.cy, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(dome.cx, dome.cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Glow towards the Sun during twilight.
    if (twilight > 0) {
      const sunAlt = Math.max(sun.alt, -30);
      const [sx, sy] = project({ alt: sunAlt, az: sun.az }, dome);
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 1.3);
      glow.addColorStop(0, `rgba(255, 170, 110, ${0.45 * twilight * (1 - day * 0.5)})`);
      glow.addColorStop(1, 'rgba(255, 170, 110, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
    }

    const darkness = 1 - twilight;
    // Faintest magnitude visible: the chosen limit at night, brighter as the sky lightens.
    const limit = s.options.magLimit - twilight * (s.options.magLimit - 1.5) - day * 2.5;

    // Milky Way.
    if (s.options.milkyWay && darkness > 0.05) {
      const alphas = [0.035, 0.04, 0.05, 0.06, 0.07];
      this.mw.forEach((level, li) => {
        ctx.beginPath();
        for (const ring of level) {
          ring.forEach(([ra, dec], j) => {
            const h = altAz(ra, dec);
            const [x, y] = project({ alt: Math.max(h.alt, -70), az: h.az }, dome);
            if (j === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.closePath();
        }
        ctx.fillStyle = `rgba(190, 200, 255, ${alphas[li] * darkness})`;
        ctx.fill('evenodd');
      });
    }

    // Altitude rings at 30° and 60°.
    ctx.strokeStyle = 'rgba(160, 175, 255, 0.10)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 5]);
    for (const alt of [30, 60]) {
      const rho = r * Math.tan(((90 - alt) / 2) * D2R);
      ctx.beginPath();
      ctx.arc(dome.cx, dome.cy, rho, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    const selectedCon =
      s.selection?.kind === 'constellation' ? s.selection.con.id : s.selection?.kind === 'star' ? s.selection.star.con : null;

    // Constellation figures.
    if (s.options.lines) {
      CONSTELLATIONS.forEach((c, ci) => {
        const selected = s.selection?.kind === 'constellation' && c.id === selectedCon;
        ctx.strokeStyle = selected ? 'rgba(196, 184, 255, 0.95)' : 'rgba(150, 170, 255, 0.32)';
        ctx.lineWidth = selected ? 1.8 : 1;
        ctx.beginPath();
        for (const line of this.lines[ci]) {
          let pen = false;
          let prevAlt = -90;
          for (const [ra, dec] of line) {
            const h = altAz(ra, dec);
            const [x, y] = project({ alt: Math.max(h.alt, -60), az: h.az }, dome);
            if (pen && (h.alt > -20 || prevAlt > -20)) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
            pen = true;
            prevAlt = h.alt;
          }
        }
        ctx.stroke();
      });
    }

    // Selected constellation boundary.
    if (s.selection?.kind === 'constellation') {
      ctx.strokeStyle = 'rgba(196, 184, 255, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (const ring of s.selection.con.bounds) {
        for (let i = 0; i <= ring.length; i++) {
          const [ra1, dec1] = ring[i % ring.length];
          const [ra2, dec2] = ring[(i + 1) % ring.length];
          let dra = ra2 - ra1;
          if (dra > 180) dra -= 360;
          if (dra < -180) dra += 360;
          const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dra), Math.abs(dec2 - dec1)) / 1.5));
          for (let st = 0; st < steps; st++) {
            const p = precessFromJ2000({ ra: ra1 + (dra * st) / steps, dec: dec1 + ((dec2 - dec1) * st) / steps }, this.epoch);
            const h = altAz(p.ra, p.dec);
            const [x, y] = project({ alt: Math.max(h.alt, -60), az: h.az }, dome);
            if (i === 0 && st === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        }
        ctx.closePath();
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Stars.
    this.hits = [];
    const lstR = local * D2R;
    for (let i = 0; i < STARS.length; i++) {
      const star = STARS[i];
      if (star.mag > limit) break; // sorted by magnitude
      const d = this.starDec[i] * D2R;
      const Hh = lstR - this.starRa[i] * D2R;
      const sinAlt = sinPhi * Math.sin(d) + cosPhi * Math.cos(d) * Math.cos(Hh);
      if (sinAlt < -0.005) continue;
      const alt = Math.asin(sinAlt) * R2D;
      const az = (Math.atan2(Math.sin(Hh), Math.cos(Hh) * sinPhi - Math.tan(d) * cosPhi) * R2D + 540) % 360;
      const [x, y] = project({ alt, az }, dome);
      const rad = (0.55 + 0.5 * Math.max(0, 5.8 - star.mag) ** 1.12) * k;
      // Atmospheric extinction dims stars low in the sky.
      const ext = alt < 12 ? 0.45 + 0.55 * (alt / 12) : 1;
      const fade = Math.min(1, (limit - star.mag) / 1.2 + 0.25);
      const alpha = Math.max(0.15, Math.min(1, ext * fade));
      const colour = CLASS_COLOURS[spectralClass(star.sp)] ?? '#ffffff';
      if (star.mag < 2.2 && darkness > 0.2) {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, rad * 3.6);
        glow.addColorStop(0, hexA(colour, 0.38 * alpha));
        glow.addColorStop(1, hexA(colour, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, rad * 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = hexA(colour, alpha);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      this.hits.push({ i, x, y, r: rad });
    }

    // Labels.
    ctx.textBaseline = 'middle';
    if (s.options.names) {
      ctx.font = `600 ${Math.round(10.5 * Math.min(1.2, k))}px "Space Grotesk Variable", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      setSpacing(ctx, '1.6px');
      CONSTELLATIONS.forEach((c, ci) => {
        const [ra, dec] = this.labels[ci];
        const h = altAz(ra, dec);
        if (h.alt < 4) return;
        if (c.rank > (r < 260 ? 1 : r < 420 ? 2 : 3)) return;
        const [x, y] = project(h, dome);
        const selected = c.id === selectedCon && s.selection?.kind === 'constellation';
        ctx.fillStyle = selected ? 'rgba(214, 205, 255, 1)' : `rgba(170, 182, 255, ${c.rank === 1 ? 0.7 : 0.5})`;
        ctx.fillText(c.name.toUpperCase(), x, y);
      });
      setSpacing(ctx, '0px');
      ctx.font = `500 ${Math.round(12 * Math.min(1.15, k))}px "Space Grotesk Variable", system-ui, sans-serif`;
      ctx.textAlign = 'left';
      for (const hit of this.hits) {
        const star = STARS[hit.i];
        if (!star.name || star.mag > (r < 260 ? 1.3 : 1.9)) continue;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.fillText(star.name, hit.x + hit.r + 5, hit.y - 1);
      }
    }

    // Selected star.
    if (s.selection?.kind === 'star') {
      const sel = s.selection.star;
      const hit = this.hits.find((h) => STARS[h.i] === sel);
      if (hit) {
        ctx.strokeStyle = '#c4b8ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, hit.r + 7, 0, Math.PI * 2);
        ctx.stroke();
        if (!s.options.names || !sel.name || sel.mag > 1.9) {
          ctx.font = `600 ${Math.round(12.5 * Math.min(1.15, k))}px "Space Grotesk Variable", system-ui, sans-serif`;
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'left';
          ctx.fillText(displayName(sel), hit.x + hit.r + 11, hit.y - 1);
        }
      }
    }

    // The Sun, when it is up.
    if (sun.alt > -0.8) {
      const [x, y] = project(sun, dome);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 40 * k);
      glow.addColorStop(0, 'rgba(255, 236, 170, 1)');
      glow.addColorStop(0.25, 'rgba(255, 220, 140, 0.6)');
      glow.addColorStop(1, 'rgba(255, 220, 140, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 40 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Horizon and compass.
    ctx.strokeStyle = 'rgba(170, 182, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(dome.cx, dome.cy, r, 0, Math.PI * 2);
    ctx.stroke();
    for (let a = 0; a < 360; a += 15) {
      const major = a % 45 === 0;
      const [x1, y1] = project({ alt: 0, az: a }, dome);
      const [x2, y2] = project({ alt: major ? -5 : -2.5, az: a }, dome);
      ctx.strokeStyle = major ? 'rgba(200, 208, 255, 0.7)' : 'rgba(170, 182, 255, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    CARDINALS.forEach((label, i) => {
      const az = i * 45;
      const main = i % 2 === 0;
      const rho = r + (main ? 18 : 16);
      const a = (az - dome.bottomAz + 180) * D2R;
      const x = dome.cx - rho * Math.sin(a);
      const y = dome.cy - rho * Math.cos(a);
      ctx.font = main
        ? `700 ${W < 420 ? 13 : 15}px "Space Grotesk Variable", system-ui, sans-serif`
        : `600 ${W < 420 ? 9 : 10.5}px "Space Grotesk Variable", system-ui, sans-serif`;
      ctx.fillStyle = main ? (label === 'N' ? '#ffb4a8' : 'rgba(225, 230, 255, 0.92)') : 'rgba(180, 190, 240, 0.6)';
      ctx.fillText(label, x, y + 1);
    });
  }

  /** The star near a screen point, else the constellation containing it. */
  pick(x: number, y: number, radius: number, starsOnly = false): Selection | null {
    let best: { i: number; score: number } | null = null;
    for (const h of this.hits) {
      const dist = Math.hypot(h.x - x, h.y - y);
      if (dist > radius + h.r) continue;
      const score = dist - (6 - STARS[h.i].mag) * 1.5;
      if (!best || score < best.score) best = { i: h.i, score };
    }
    if (best) return { kind: 'star', star: STARS[best.i] };
    if (starsOnly || !this.scene) return null;
    if (Math.hypot(x - this.dome.cx, y - this.dome.cy) > this.dome.r) return null;
    const h = unproject(x, y, this.dome);
    const s = this.scene;
    const ofDate = toEquatorial(h, s.lat, lst(s.time, s.lon));
    const j2000 = precessToJ2000(ofDate, s.time);
    const con = CONSTELLATIONS.find((c) => c.bounds.some((ring) => insidePolygon(j2000, ring)));
    return con ? { kind: 'constellation', con } : null;
  }

  /** Stars above the horizon right now, brightest first. */
  visibleStars(count: number): { star: Star; h: Horizontal }[] {
    const s = this.scene;
    if (!s) return [];
    const out: { star: Star; h: Horizontal }[] = [];
    for (let i = 0; i < STARS.length && out.length < count; i++) {
      const h = this.horiz(this.starRa[i], this.starDec[i]);
      if (h.alt > 5) out.push({ star: STARS[i], h });
    }
    return out;
  }

  /** Constellations whose label point is above the horizon, by rank then altitude. */
  visibleConstellations(): Constellation[] {
    if (!this.scene) return [];
    return CONSTELLATIONS.map((c, ci) => ({ c, h: this.horiz(...this.labels[ci]) }))
      .filter((x) => x.h.alt > 10)
      .toSorted((a, b) => a.c.rank - b.c.rank || b.h.alt - a.h.alt)
      .map((x) => x.c);
  }

  /** Current horizontal position of a J2000 point. */
  position(ra: number, dec: number): Horizontal {
    const s = this.scene!;
    const p = precessFromJ2000({ ra, dec }, s.time);
    return this.horiz(p.ra, p.dec);
  }
}

/** Linear blend of two RGB triples. */
function mix(a: number[], b: number[], t: number): number[] {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

function hexA(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha.toFixed(3)})`;
}

function setSpacing(ctx: CanvasRenderingContext2D, value: string): void {
  // letterSpacing is a recent canvas feature; older browsers simply ignore it.
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = value;
}
