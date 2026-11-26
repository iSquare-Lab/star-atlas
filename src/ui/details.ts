// The side panel's views: the selected star or constellation, the brightest stars up now, and the place.
import { riseSet, sunAltitude, type Horizontal } from '../lib/astro';
import {
  CLASS_COLOURS,
  STARS,
  constellationOf,
  describeSpectrum,
  designation,
  displayName,
  distanceLy,
  spectralClass,
  type Constellation,
  type Star,
} from '../lib/catalog';
import { coordinateName, type Place } from '../lib/place';
import { formatClock, formatWeekday } from '../lib/time';
import { escapeHtml } from './format';
import { icons } from './icons';
import type { Selection, SkyView } from './sky';

const HOUR = 3600000;
const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

/** Sixteen-point compass direction of an azimuth. */
export const compass = (az: number): string => POINTS[Math.round(az / 22.5) % 16];

const minus = (s: string) => s.replace('-', '−');

function fmtPos(h: Horizontal): string {
  if (h.alt >= 0) return `${h.alt.toFixed(0)}° up, ${compass(h.az)} (${h.az.toFixed(0)}°)`;
  // No "−0°": a point less than a degree down is just below the horizon.
  if (h.alt > -1) return `Just below the horizon, ${compass(h.az)}`;
  return `Below the horizon (${minus(h.alt.toFixed(0))}°)`;
}

const fmtRa = (ra: number) => {
  const h = ra / 15;
  const hh = Math.floor(h);
  const mm = (h - hh) * 60;
  return `${hh}h ${mm.toFixed(1).padStart(4, '0')}m`;
};

const fmtDec = (dec: number) => {
  const a = Math.abs(dec);
  const d = Math.floor(a);
  const m = Math.round((a - d) * 60);
  return `${dec < 0 ? '−' : '+'}${d}° ${String(m).padStart(2, '0')}′`;
};

const row = ([k, v]: [string, string]) => `<div class="fact"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`;

const closeButton = `<button type="button" class="icon-button small" id="clear-selection" aria-label="Clear selection">${icons.close()}</button>`;

/** What the details card is drawn from. */
export interface DetailsContext {
  sky: SkyView;
  place: Place;
  time: number;
}

/** Rising, culmination and setting nearest to the time on the map: from six hours before it to 18 hours after. */
function riseSetRows(ra: number, dec: number, { place: p, time }: DetailsContext): [string, string][] {
  const r = riseSet({ ra, dec }, p.lat, p.lon, time - 6 * HOUR);
  if (r.kind === 'circumpolar') return [['Rise and set', `Never sets from ${p.name}: circumpolar`]];
  if (r.kind === 'never') return [['Rise and set', `Never rises above the horizon at ${p.name}`]];
  const at = (t: number | null) => (t == null ? '—' : `${formatWeekday(t, p.tz)} ${formatClock(t, p.tz)}`);
  return [
    ['Rises', at(r.rise)],
    ['Highest', `${at(r.transit)} · ${r.transitAlt.toFixed(0)}° up`],
    ['Sets', at(r.set)],
  ];
}

function starHtml(s: Star, ctx: DetailsContext): string {
  const con = constellationOf(s);
  const dist = distanceLy(s);
  const facts: [string, string][] = [
    ['Magnitude', `${minus(s.mag.toFixed(2))} (V)`],
    ['Spectral type', s.sp || 'Unknown'],
    ['Distance', dist ? `About ${dist < 100 ? dist.toFixed(1) : Math.round(dist)} light-years` : 'Not well measured'],
    ['Now', fmtPos(ctx.sky.position(s.ra, s.dec))],
    ...riseSetRows(s.ra, s.dec, ctx),
    ['Right ascension', fmtRa(s.ra)],
    ['Declination', fmtDec(s.dec)],
  ];
  const sub = [s.name ? designation(s) : '', `HR ${s.hr}`, describeSpectrum(s.sp)].filter(Boolean).join(' · ');
  return `
    <div class="d-head">
      <span class="star-swatch" data-cls="${spectralClass(s.sp)}" aria-hidden="true"></span>
      <div class="d-titles">
        <p class="eyebrow">Star${con ? ` · ${escapeHtml(con.name)}` : ''}</p>
        <h2 class="d-title">${escapeHtml(displayName(s))}</h2>
        <p class="d-sub">${escapeHtml(sub)}</p>
      </div>
      ${closeButton}
    </div>
    <dl class="facts">${facts.map(row).join('')}</dl>
    ${con ? `<button type="button" class="link-button" data-con="${con.id}">Show ${escapeHtml(con.name)}</button>` : ''}`;
}

function constellationHtml(c: Constellation, ctx: DetailsContext): string {
  const members = STARS.filter((s) => s.con === c.id);
  const brightest = members.slice(0, 5);
  const facts: [string, string][] = [
    ['Genitive', c.gen],
    ['Stars to magnitude 5.5', String(members.length)],
    ['Centre now', fmtPos(ctx.sky.position(c.label[0], c.label[1]))],
    ...riseSetRows(c.label[0], c.label[1], ctx).map(([k, v]): [string, string] => [k === 'Rise and set' ? k : `${k} (centre)`, v]),
  ];
  const chips = brightest
    .map(
      (s) =>
        `<li><button type="button" class="star-chip" data-hr="${s.hr}"><span class="dot" data-cls="${spectralClass(s.sp)}"></span>${escapeHtml(displayName(s))}<small>${minus(s.mag.toFixed(1))}</small></button></li>`,
    )
    .join('');
  return `
    <div class="d-head">
      <span class="con-swatch" aria-hidden="true">${icons.star()}</span>
      <div class="d-titles">
        <p class="eyebrow">Constellation · ${escapeHtml(c.id)}</p>
        <h2 class="d-title">${escapeHtml(c.name)}</h2>
        <p class="d-sub">${brightest.length ? `Brightest: ${escapeHtml(displayName(brightest[0]))}` : 'Faint constellation'}</p>
      </div>
      ${closeButton}
    </div>
    <dl class="facts">${facts.map(row).join('')}</dl>
    ${brightest.length ? `<h3 class="mini-title">Brightest stars</h3><ul class="star-chips">${chips}</ul>` : ''}`;
}

const emptyHtml = (place: Place) => `
    <p class="eyebrow">Explore</p>
    <h2 class="d-title">Tap a star or a constellation</h2>
    <p class="d-sub">Its magnitude, colour, distance and when it rises and sets from ${escapeHtml(place.name)} appear here.</p>`;

/** Colours the spectral-class dots and the star swatch from the class colour table. */
function paintColours(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.dot[data-cls]').forEach((d) => {
    d.style.background = CLASS_COLOURS[d.dataset.cls ?? ''] ?? '#fff';
  });
  root.querySelectorAll<HTMLElement>('.star-swatch[data-cls]').forEach((sw) => {
    const colour = CLASS_COLOURS[sw.dataset.cls ?? ''] ?? '#fff';
    // The star glows on a patch of night sky in both themes.
    sw.style.background = `radial-gradient(circle at 40% 35%, #fff, ${colour} 45%, ${colour}00 72%), var(--night)`;
  });
}

/** A selector that finds a control again after its container is redrawn: its id, or the star or constellation it shows. */
export function focusSelector(control: { id: string; dataset: Record<string, string | undefined> }): string | null {
  if (control.id) return `[id="${control.id}"]`;
  if (control.dataset.hr) return `[data-hr="${control.dataset.hr}"]`;
  if (control.dataset.con) return `[data-con="${control.dataset.con}"]`;
  return null;
}

/**
 * Replaces a container's content. The views redraw every minute while showing the present moment, so keyboard focus
 * on a control inside goes back to the same control, or to the container when that control is gone.
 */
function redraw(el: HTMLElement, html: string): void {
  const active = document.activeElement;
  const inside = active instanceof HTMLElement && active !== el && el.contains(active);
  const selector = inside ? focusSelector(active) : null;
  el.innerHTML = html;
  paintColours(el);
  if (!inside) return;
  const again = selector ? el.querySelector<HTMLElement>(selector) : null;
  if (again) again.focus({ preventScroll: true });
  else if (el.hasAttribute('tabindex')) el.focus({ preventScroll: true });
}

export function renderDetails(el: HTMLElement, selection: Selection | null, ctx: DetailsContext): void {
  redraw(
    el,
    !selection ? emptyHtml(ctx.place) : selection.kind === 'star' ? starHtml(selection.star, ctx) : constellationHtml(selection.con, ctx),
  );
}

export function sameSelection(a: Selection | null, b: Selection | null): boolean {
  if (!a || !b) return a === b;
  if (a.kind === 'star') return b.kind === 'star' && a.star === b.star;
  return b.kind === 'constellation' && a.con === b.con;
}

/** A short sentence for screen readers when the selection changes. */
export function describeSelection(selection: Selection | null): string {
  if (!selection) return 'Selection cleared.';
  if (selection.kind === 'constellation') return `Selected ${selection.con.name}, a constellation.`;
  const con = constellationOf(selection.star);
  return `Selected ${displayName(selection.star)}, a star${con ? ` in ${con.name}` : ''}.`;
}

export function renderUpList(el: HTMLElement, sky: SkyView): void {
  const items = sky.visibleStars(8);
  const html = items.length
    ? items
        .map(
          ({ star, h }) => `<li><button type="button" class="up-item" data-hr="${star.hr}">
            <span class="dot" data-cls="${spectralClass(star.sp)}"></span>
            <span class="up-text"><span class="up-name">${escapeHtml(displayName(star))}</span>
            <span class="up-pos">${h.alt.toFixed(0)}° ${compass(h.az)}</span></span>
          </button></li>`,
        )
        .join('')
    : '<li class="up-empty">No bright stars are above the horizon.</li>';
  redraw(el, html);
}

export function renderPlaceInfo(el: HTMLElement, p: Place, time: number): void {
  const sunAlt = sunAltitude(p.lat, p.lon, time);
  const sun = `${sunAlt >= 0 ? 'Up' : 'Down'}, ${minus(Math.abs(sunAlt).toFixed(0))}° ${sunAlt >= 0 ? 'above' : 'below'} the horizon`;
  el.innerHTML = `
    <p class="place-name">${icons.pin()}<span>${escapeHtml(p.name)}${p.detail ? `, ${escapeHtml(p.detail)}` : ''}</span></p>
    <dl class="facts compact">
      ${row(['Coordinates', coordinateName(p.lat, p.lon)])}
      ${row(['Time zone', p.tz.replace(/_/g, ' ')])}
      ${row(['Sun', sun])}
    </dl>`;
}
