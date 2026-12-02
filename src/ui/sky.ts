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
import { placeBoxes, placeStarLabels, type Box } from '../lib/labels';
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
const FONT = '"Space Grotesk Variable", system-ui, sans-serif';

/** Everything one drawing of the map needs, worked out once per frame. */
interface Frame {
  ctx: CanvasRenderingContext2D;
  scene: SkyScene;
  dome: Dome;
  width: number;
  /** Scale for sizes: 1 for a dome of 320 px radius. */
  k: number;
  /** Local sidereal time in degrees. */
  lst: number;
  altAz: (ra: number, dec: number) => Horizontal;
  sun: Horizontal;
  /** 0 in a dark night, 1 at sunrise or sunset. */
  twilight: number;
  /** 0 with the Sun down, 1 with it 10° up. */
  day: number;
  /** Faintest magnitude drawn. */
  limit: number;
  /** The selected constellation, or the constellation of the selected star. */
  selectedCon: string | null;
}

/** What the label pass leaves for later drawing: the stars that got a name, and the space already taken. */
interface Labels {
  labelled: Set<number>;
  taken: Box[];
}

/** A star drawn on screen, for labels and hit testing. */
interface Hit {
  i: number;
  x: number;
  y: number;
  r: number;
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
  /** Visible stars on screen, for hit testing. */
  private hits: Hit[] = [];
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

  private frame(): Frame | null {
    const s = this.scene;
    if (!s || this.width === 0) return null;
    const W = this.width;
    const margin = W < 420 ? 26 : 34;
    const r = Math.max(60, Math.min(W, this.height) / 2 - margin);
    this.dome = { cx: W / 2, cy: this.height / 2, r, bottomAz: s.options.bottomAz };
    const local = lst(s.time, s.lon);
    const altAz = (ra: number, dec: number): Horizontal => toHorizontal({ ra, dec }, s.lat, local);
    const sunEq = sunPosition(s.time);
    const sun = altAz(sunEq.ra, sunEq.dec);
    const { twilight, day } = skyLight(sun.alt);
    const { selection, options } = s;
    return {
      ctx: this.ctx,
      scene: s,
      dome: this.dome,
      width: W,
      k: Math.min(1.5, Math.max(0.75, r / 320)),
      lst: local,
      altAz,
      sun,
      twilight,
      day,
      limit: starLimit(options.magLimit, sun.alt),
      selectedCon: selection?.kind === 'constellation' ? selection.con.id : selection?.kind === 'star' ? selection.star.con : null,
    };
  }

  private draw(): void {
    const f = this.frame();
    if (!f) return;
    const { ctx, dome } = f;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this.drawSky(f);
    ctx.save();
    ctx.beginPath();
    ctx.arc(dome.cx, dome.cy, dome.r, 0, Math.PI * 2);
    ctx.clip();
    this.drawTwilight(f);
    this.drawMilkyWay(f);
    this.drawFigures(f);
    this.hits = this.drawStars(f);
    const labels = this.drawLabels(f);
    this.drawSelectedStar(f, labels);
    this.drawSun(f);
    ctx.restore();
    this.drawHorizon(f);
  }

  /** The dome: darker at the zenith, lighter near the horizon, warmer and brighter in twilight; altitude rings. */
  private drawSky({ ctx, dome, twilight, day }: Frame): void {
    const zenith = mix(mix([4, 6, 20], [20, 36, 86], twilight), [58, 104, 168], day);
    const horizon = mix(mix([17, 21, 52], [58, 70, 130], twilight), [118, 160, 210], day);
    const g = ctx.createRadialGradient(dome.cx, dome.cy, 0, dome.cx, dome.cy, dome.r);
    g.addColorStop(0, `rgb(${zenith})`);
    g.addColorStop(0.75, `rgb(${mix(zenith, horizon, 0.45)})`);
    g.addColorStop(1, `rgb(${horizon})`);
    ctx.beginPath();
    ctx.arc(dome.cx, dome.cy, dome.r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();

    // Altitude rings at 30° and 60°.
    ctx.strokeStyle = 'rgba(160, 175, 255, 0.10)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 5]);
    for (const alt of [30, 60]) {
      ctx.beginPath();
      ctx.arc(dome.cx, dome.cy, dome.r * Math.tan(((90 - alt) / 2) * D2R), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  /** A glow towards the Sun during twilight. */
  private drawTwilight({ ctx, dome, sun, twilight, day }: Frame): void {
    if (twilight <= 0) return;
    const [sx, sy] = project({ alt: Math.max(sun.alt, -30), az: sun.az }, dome);
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, dome.r * 1.3);
    glow.addColorStop(0, `rgba(255, 170, 110, ${0.45 * twilight * (1 - day * 0.5)})`);
    glow.addColorStop(1, 'rgba(255, 170, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  /** The Milky Way: five nested brightness levels, fading out as the sky lightens. */
  private drawMilkyWay({ ctx, dome, scene, twilight, altAz }: Frame): void {
    const darkness = 1 - twilight;
    if (!scene.options.milkyWay || darkness <= 0.05) return;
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

  /** Constellation figures, and the boundary of the selected constellation. */
  private drawFigures({ ctx, dome, scene, altAz, selectedCon }: Frame): void {
    const conSelected = scene.selection?.kind === 'constellation';
    if (scene.options.lines) {
      CONSTELLATIONS.forEach((c, ci) => {
        const selected = conSelected && c.id === selectedCon;
        ctx.strokeStyle = selected ? 'rgba(196, 184, 255, 0.95)' : 'rgba(150, 170, 255, 0.32)';
        ctx.lineWidth = selected ? 1.8 : 1;
        ctx.beginPath();
        for (const line of this.lines[ci]) {
          let pen = false;
          let prevAlt = -90;
          for (const [ra, dec] of line) {
            const h = altAz(ra, dec);
            const [x, y] = project({ alt: Math.max(h.alt, -60), az: h.az }, dome);
            // Lift the pen for segments far below the horizon, where the projection stretches them across the map.
            if (pen && (h.alt > -20 || prevAlt > -20)) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
            pen = true;
            prevAlt = h.alt;
          }
        }
        ctx.stroke();
      });
    }

    if (scene.selection?.kind !== 'constellation') return;
    ctx.strokeStyle = 'rgba(196, 184, 255, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    for (const ring of scene.selection.con.bounds) {
      for (let i = 0; i <= ring.length; i++) {
        const [ra1, dec1] = ring[i % ring.length];
        const [ra2, dec2] = ring[(i + 1) % ring.length];
        let dra = ra2 - ra1;
        if (dra > 180) dra -= 360;
        if (dra < -180) dra += 360;
        // Boundaries run along lines of constant RA or Dec: draw them in short steps so they curve correctly.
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

  /** Stars above the horizon, sized by magnitude and coloured by spectral class. Returns where each was drawn. */
  private drawStars({ ctx, dome, scene, k, lst: local, twilight, limit }: Frame): Hit[] {
    const hits: Hit[] = [];
    const lstR = local * D2R;
    const phi = scene.lat * D2R;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let i = 0; i < STARS.length; i++) {
      const star = STARS[i];
      if (star.mag > limit) break; // sorted by magnitude
      // toHorizontal, inlined: this loop runs for every star on every frame of the night sweep.
      const d = this.starDec[i] * D2R;
      const H = lstR - this.starRa[i] * D2R;
      const sinAlt = sinPhi * Math.sin(d) + cosPhi * Math.cos(d) * Math.cos(H);
      if (sinAlt < -0.005) continue;
      const alt = Math.asin(sinAlt) * R2D;
      const az = (Math.atan2(Math.sin(H), Math.cos(H) * sinPhi - Math.tan(d) * cosPhi) * R2D + 540) % 360;
      const [x, y] = project({ alt, az }, dome);
      const rad = (0.55 + 0.5 * Math.max(0, 5.8 - star.mag) ** 1.12) * k;
      // Atmospheric extinction dims stars low in the sky.
      const ext = alt < 12 ? 0.45 + 0.55 * (alt / 12) : 1;
      const fade = Math.min(1, (limit - star.mag) / 1.2 + 0.25);
      const alpha = Math.max(0.15, Math.min(1, ext * fade));
      const colour = CLASS_COLOURS[spectralClass(star.sp)] ?? '#ffffff';
      if (star.mag < 2.2 && twilight < 0.8) {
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
      hits.push({ i, x, y, r: rad });
    }
    return hits;
  }

  /**
   * Star and constellation names, placed so that no two overlap and none crosses the horizon: the selected
   * constellation first, then the brightest stars, then the other constellations by prominence. Returns the stars that
   * got a label, and every box taken by a label or a labelled star.
   */
  private drawLabels({ ctx, dome, scene, k, altAz, selectedCon }: Frame): Labels {
    const labelled = new Set<number>();
    if (!scene.options.names) return { labelled, taken: [] };
    const area = { cx: dome.cx, cy: dome.cy, r: dome.r - 2 };
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    // Constellations: fewer of them on a small map. A name may shift a line up or down to make room.
    const maxRank = dome.r < 260 ? 1 : dome.r < 420 ? 2 : 3;
    const conSize = Math.round(10.5 * Math.min(1.2, k));
    const conFont = `600 ${conSize}px ${FONT}`;
    const selectedId = scene.selection?.kind === 'constellation' ? selectedCon : null;
    ctx.font = conFont;
    setSpacing(ctx, '1.6px');
    const cons = CONSTELLATIONS.map((c, ci) => ({ c, h: altAz(...this.labels[ci]) }))
      .filter(({ c, h }) => h.alt >= 4 && (c.rank <= maxRank || c.id === selectedId))
      .toSorted((a, b) => Number(b.c.id === selectedId) - Number(a.c.id === selectedId) || a.c.rank - b.c.rank)
      .map(({ c, h }) => {
        const [x, y] = project(h, dome);
        const text = c.name.toUpperCase();
        const w = ctx.measureText(text).width;
        const spots = [0, -1.3, 1.3].map((dy) => ({ x: x - w / 2, y: y - conSize / 2 + dy * conSize, w, h: conSize }));
        return { c, text, spots };
      });
    setSpacing(ctx, '0px');
    const selectedBoxes = cons[0]?.c.id === selectedId ? placeBoxes([cons[0].spots], area) : [];
    const fixed = selectedBoxes.filter((b): b is Box => b !== null);

    // Stars: named and bright, brightest first (the hits are in magnitude order).
    const starSize = Math.round(12 * Math.min(1.15, k));
    const starFont = `500 ${starSize}px ${FONT}`;
    ctx.font = starFont;
    const named = this.hits.filter((hit) => STARS[hit.i].name && STARS[hit.i].mag <= (dome.r < 260 ? 1.3 : 1.9));
    const starBoxes = placeStarLabels(
      named.map((hit) => ({ x: hit.x, y: hit.y, r: hit.r, w: ctx.measureText(STARS[hit.i].name).width, h: starSize })),
      area,
      fixed,
    );
    const discs = named.map((hit) => ({ x: hit.x - hit.r, y: hit.y - hit.r, w: 2 * hit.r, h: 2 * hit.r }));
    const others = placeBoxes(
      cons.slice(selectedBoxes.length).map((con) => con.spots),
      area,
      [...fixed, ...starBoxes.filter((b): b is Box => b !== null), ...discs],
    );
    const conBoxes = [...selectedBoxes, ...others];

    ctx.font = conFont;
    setSpacing(ctx, '1.6px');
    cons.forEach(({ c, text }, n) => {
      const box = conBoxes[n];
      if (!box) return;
      ctx.fillStyle = c.id === selectedId ? 'rgba(214, 205, 255, 1)' : `rgba(170, 182, 255, ${c.rank === 1 ? 0.7 : 0.5})`;
      ctx.fillText(text, box.x, box.y + box.h / 2);
    });
    setSpacing(ctx, '0px');

    ctx.font = starFont;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    named.forEach((hit, n) => {
      const box = starBoxes[n];
      if (!box) return;
      ctx.fillText(STARS[hit.i].name, box.x, box.y + box.h / 2);
      labelled.add(hit.i);
    });
    return { labelled, taken: [...conBoxes, ...starBoxes].filter((b): b is Box => b !== null).concat(discs) };
  }

  /** A ring around the selected star, and its name when it has no label yet and there is room for one. */
  private drawSelectedStar({ ctx, dome, scene, k }: Frame, { labelled, taken }: Labels): void {
    if (scene.selection?.kind !== 'star') return;
    const sel = scene.selection.star;
    const hit = this.hits.find((h) => STARS[h.i] === sel);
    if (!hit) return;
    ctx.strokeStyle = '#c4b8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hit.x, hit.y, hit.r + 7, 0, Math.PI * 2);
    ctx.stroke();
    if (labelled.has(hit.i)) return;
    const size = Math.round(12.5 * Math.min(1.15, k));
    ctx.font = `600 ${size}px ${FONT}`;
    const name = displayName(sel);
    // Placed like the other names, around the ring (radius r + 7) and clear of every label already drawn.
    const [box] = placeStarLabels(
      [{ x: hit.x, y: hit.y, r: hit.r + 6, w: ctx.measureText(name).width, h: size }],
      { cx: dome.cx, cy: dome.cy, r: dome.r - 2 },
      taken,
    );
    if (!box) return;
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(name, box.x, box.y + box.h / 2);
  }

  /** The Sun, when it is up. */
  private drawSun({ ctx, dome, sun, k }: Frame): void {
    if (sun.alt <= -0.8) return;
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

  /** The horizon circle with ticks every 15° and the compass points outside it. */
  private drawHorizon({ ctx, dome, width }: Frame): void {
    ctx.strokeStyle = 'rgba(170, 182, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(dome.cx, dome.cy, dome.r, 0, Math.PI * 2);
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
    const small = width < 420;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    CARDINALS.forEach((label, i) => {
      const main = i % 2 === 0;
      const rho = dome.r + (main ? 18 : 16);
      const a = (i * 45 - dome.bottomAz + 180) * D2R;
      ctx.font = main ? `700 ${small ? 13 : 15}px ${FONT}` : `600 ${small ? 9 : 10.5}px ${FONT}`;
      ctx.fillStyle = main ? (label === 'N' ? '#ffb4a8' : 'rgba(225, 230, 255, 0.92)') : 'rgba(180, 190, 240, 0.6)';
      ctx.fillText(label, dome.cx - rho * Math.sin(a), dome.cy - rho * Math.cos(a) + 1);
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

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** How light the sky is from the Sun's altitude: twilight 0 → 1 from −18° to 0°, day 0 → 1 from 0° to 10°. */
function skyLight(sunAlt: number): { twilight: number; day: number } {
  return { twilight: clamp01((sunAlt + 18) / 18), day: clamp01(sunAlt / 10) };
}

/** The faintest magnitude drawn: the chosen limit at night, brighter through twilight, -1 by day (only Sirius). */
export function starLimit(magLimit: number, sunAlt: number): number {
  const { twilight, day } = skyLight(sunAlt);
  return magLimit - twilight * (magLimit - 1.5) - day * 2.5;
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
