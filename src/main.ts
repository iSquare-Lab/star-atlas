import './styles.css';
import { CITIES, type City } from './data/cities';
import { riseSet, type Horizontal } from './lib/astro';
import {
  CLASS_COLOURS,
  CONSTELLATIONS,
  STARS,
  constellationById,
  describeSpectrum,
  designation,
  displayName,
  distanceLy,
  spectralClass,
  type Constellation,
  type Star,
} from './lib/catalog';
import { insidePolygon } from './lib/sphere';
import { addDays, formatClock, formatDate, formatWeekday, zonedParts, zonedTime, zoneName, type Day } from './lib/time';
import { Combobox } from './ui/combobox';
import { escapeHtml, store } from './ui/format';
import { icons, logo } from './ui/icons';
import { SkyView, sunAltitude, type Selection, type SkyOptions } from './ui/sky';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const MINUTE = 60000;

// ---------- Theme ----------
type Theme = 'light' | 'dark';
const media = window.matchMedia('(prefers-color-scheme: dark)');
const storedTheme = store.get('atlas.theme');
let theme: Theme = storedTheme === 'light' || storedTheme === 'dark' ? storedTheme : media.matches ? 'dark' : 'light';
function applyTheme(): void {
  document.documentElement.dataset.theme = theme;
  const next = theme === 'dark' ? 'light' : 'dark';
  const b = $('theme-toggle');
  b.innerHTML = theme === 'dark' ? icons.sun() : icons.moon();
  b.setAttribute('aria-label', `Switch to ${next} theme`);
  b.title = `Switch to ${next} theme`;
}
media.addEventListener('change', (e) => {
  if (!store.get('atlas.theme')) {
    theme = e.matches ? 'dark' : 'light';
    applyTheme();
  }
});

// ---------- Place ----------
interface Place {
  name: string;
  detail: string;
  lat: number;
  lon: number;
  tz: string;
  cityId: string | null;
}

const cityId = (c: City) => `${c.name}-${c.country}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const cityPlace = (c: City): Place => ({ name: c.name, detail: c.country, lat: c.lat, lon: c.lon, tz: c.tz, cityId: cityId(c) });

function initialPlace(): Place {
  try {
    const saved = JSON.parse(store.get('atlas.place') ?? 'null') as Place | null;
    if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon) && validZone(saved.tz)) return saved;
  } catch {
    // Ignore a damaged saved place.
  }
  // Start in a city sharing the visitor's time zone, else Athens.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const city = CITIES.find((c) => c.tz === zone) ?? CITIES.find((c) => c.name === 'Athens')!;
  return cityPlace(city);
}

function validZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions();
    return true;
  } catch {
    return false;
  }
}

// ---------- State ----------
function loadOptions(): SkyOptions {
  const fallback: SkyOptions = { lines: true, names: true, milkyWay: true, magLimit: 5, bottomAz: NaN };
  try {
    const saved = JSON.parse(store.get('atlas.options') ?? 'null') as Partial<SkyOptions> | null;
    return { ...fallback, ...saved, bottomAz: NaN };
  } catch {
    return fallback;
  }
}

const state = {
  place: initialPlace(),
  /** The calendar date of the evening shown. */
  night: { year: 2000, month: 1, day: 1 } as Day,
  time: Date.now(),
  options: loadOptions(),
  selection: null as Selection | null,
  playing: false,
};

const facingDefault = () => (state.place.lat >= 0 ? 180 : 0);
state.options.bottomAz = facingDefault();

/** A good first view: tonight at 22:00, or later if the sky is not yet dark. */
function tonight(): number {
  const tz = state.place.tz;
  const now = Date.now();
  const p = zonedParts(now, tz);
  // Before dawn, "tonight" is the night already under way.
  const evening = p.hour < 6 ? addDays({ year: p.year, month: p.month, day: p.day }, -1) : { year: p.year, month: p.month, day: p.day };
  let t = zonedTime(evening.year, evening.month, evening.day, tz, 22, 0);
  for (let i = 0; i < 10 && sunAltitude(state.place.lat, state.place.lon, t) > -12; i++) t += 30 * MINUTE;
  return t;
}

/** The evening date a moment belongs to: times before noon belong to the previous evening. */
function nightOf(t: number): Day {
  const p = zonedParts(t, state.place.tz);
  const d = { year: p.year, month: p.month, day: p.day };
  return p.hour < 12 ? addDays(d, -1) : d;
}

const nightStart = (d: Day) => zonedTime(d.year, d.month, d.day, state.place.tz, 12, 0);

// ---------- Sky ----------
const sky = new SkyView($('sky'), (sel) => select(sel));

function render(): void {
  sky.update({ lat: state.place.lat, lon: state.place.lon, time: state.time, options: state.options, selection: state.selection });
  renderTime();
  renderHeading();
}

function renderHeading(): void {
  const p = state.place;
  $('place-name').textContent = p.name;
  const sunAlt = sunAltitude(p.lat, p.lon, state.time);
  const skyState =
    sunAlt > 0
      ? 'Daytime: the Sun is up, only the brightest stars are drawn'
      : sunAlt > -6
        ? 'Civil twilight'
        : sunAlt > -12
          ? 'Nautical twilight'
          : sunAlt > -18
            ? 'Astronomical twilight'
            : 'Dark night';
  $('sky-sub').textContent = `${formatDate(state.time, p.tz)} · ${formatClock(state.time, p.tz)} ${zoneName(state.time, p.tz)} · ${skyState}`;
  const visible = visibleSummary();
  sky.canvas.setAttribute(
    'aria-label',
    `Sky map over ${p.name}, ${formatDate(state.time, p.tz)} at ${formatClock(state.time, p.tz)}. ${visible}`,
  );
  document.title = `Sky over ${p.name} · Star Atlas`;
}

function visibleSummary(): string {
  const cons = sky.visibleConstellations().slice(0, 8).map((c) => c.name);
  const stars = sky.visibleStars(5).map((v) => displayName(v.star));
  return `Bright stars up: ${stars.join(', ') || 'none'}. Constellations up: ${cons.join(', ') || 'none'}.`;
}

function renderTime(): void {
  const tz = state.place.tz;
  const start = nightStart(state.night);
  const minutes = Math.round((state.time - start) / MINUTE);
  const range = $('time-range') as HTMLInputElement;
  range.value = String(Math.min(1439, Math.max(0, minutes)));
  range.setAttribute('aria-valuetext', `${formatClock(state.time, tz)}, ${formatDate(state.time, tz)}`);
  $('time-big').textContent = formatClock(state.time, tz);
  $('time-date').textContent = `${formatWeekday(state.time, tz, 'long')} · ${zoneName(state.time, tz)}`;
  const d = state.night;
  ($('date-input') as HTMLInputElement).value = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
}

// ---------- Details ----------
const compass = (az: number) => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(az / 22.5) % 16];
const fmtPos = (h: Horizontal) =>
  h.alt >= 0 ? `${h.alt.toFixed(0)}° up, ${compass(h.az)} (${h.az.toFixed(0)}°)` : `Below the horizon (${h.alt.toFixed(0)}°)`;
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

function riseSetRows(ra: number, dec: number): [string, string][] {
  const p = state.place;
  const r = riseSet({ ra, dec }, p.lat, p.lon, state.time - 12 * 60 * MINUTE);
  if (r.kind === 'circumpolar') return [['Rise and set', `Never sets from ${p.name}: circumpolar`]];
  if (r.kind === 'never') return [['Rise and set', `Never rises above the horizon at ${p.name}`]];
  const at = (t: number | null) => (t == null ? '—' : `${formatWeekday(t, p.tz)} ${formatClock(t, p.tz)}`);
  // Show the events nearest to the time on the map.
  const next = riseSet({ ra, dec }, p.lat, p.lon, state.time - 6 * 60 * MINUTE);
  const pick = next.kind === 'normal' ? next : r;
  return [
    ['Rises', at(pick.rise)],
    ['Highest', `${at(pick.transit)} · ${pick.transitAlt.toFixed(0)}° up`],
    ['Sets', at(pick.set)],
  ];
}

const row = ([k, v]: [string, string]) => `<div class="fact"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`;

function constellationOf(s: Star): Constellation | undefined {
  return s.con ? constellationById.get(s.con) : CONSTELLATIONS.find((c) => c.bounds.some((r) => insidePolygon(s, r)));
}

function renderStar(s: Star): void {
  const con = constellationOf(s);
  const cls = spectralClass(s.sp);
  const colour = CLASS_COLOURS[cls] ?? '#fff';
  const dist = distanceLy(s);
  const pos = sky.position(s.ra, s.dec);
  const facts: [string, string][] = [
    ['Magnitude', `${s.mag.toFixed(2).replace('-', '−')} (V)`],
    ['Spectral type', s.sp || 'Unknown'],
    ['Distance', dist ? `About ${dist < 100 ? dist.toFixed(1) : Math.round(dist)} light-years` : 'Not well measured'],
    ['Now', fmtPos(pos)],
    ...riseSetRows(s.ra, s.dec),
    ['Right ascension', fmtRa(s.ra)],
    ['Declination', fmtDec(s.dec)],
  ];
  $('details').innerHTML = `
    <div class="d-head">
      <span class="star-swatch" aria-hidden="true"></span>
      <div class="d-titles">
        <p class="eyebrow">Star${con ? ` · ${escapeHtml(con.name)}` : ''}</p>
        <h2 class="d-title">${escapeHtml(displayName(s))}</h2>
        <p class="d-sub">${escapeHtml([s.name ? designation(s) : '', `HR ${s.hr}`].filter(Boolean).join(' · '))} · ${escapeHtml(describeSpectrum(s.sp))}</p>
      </div>
      <button type="button" class="icon-button small" id="clear-selection" aria-label="Clear selection">${icons.close()}</button>
    </div>
    <dl class="facts">${facts.map(row).join('')}</dl>
    ${con ? `<button type="button" class="link-button" data-con="${con.id}">Show ${escapeHtml(con.name)}</button>` : ''}`;
  const sw = document.querySelector<HTMLElement>('#details .star-swatch');
  if (sw) {
    sw.style.background = `radial-gradient(circle at 40% 35%, #fff, ${colour} 45%, ${colour}00 72%)`;
  }
}

function renderConstellation(c: Constellation): void {
  const members = STARS.filter((s) => s.con === c.id);
  const brightest = members.slice(0, 5);
  const pos = sky.position(c.label[0], c.label[1]);
  const facts: [string, string][] = [
    ['Genitive', c.gen],
    ['Stars to magnitude 5.5', String(members.length)],
    ['Centre now', fmtPos(pos)],
    ...riseSetRows(c.label[0], c.label[1]).map(([k, v]) => [k === 'Rise and set' ? k : `${k} (centre)`, v] as [string, string]),
  ];
  $('details').innerHTML = `
    <div class="d-head">
      <span class="con-swatch" aria-hidden="true">${icons.star()}</span>
      <div class="d-titles">
        <p class="eyebrow">Constellation · ${escapeHtml(c.id)}</p>
        <h2 class="d-title">${escapeHtml(c.name)}</h2>
        <p class="d-sub">${brightest.length ? `Brightest: ${escapeHtml(displayName(brightest[0]))}` : 'Faint constellation'}</p>
      </div>
      <button type="button" class="icon-button small" id="clear-selection" aria-label="Clear selection">${icons.close()}</button>
    </div>
    <dl class="facts">${facts.map(row).join('')}</dl>
    ${
      brightest.length
        ? `<h3 class="mini-title">Brightest stars</h3><ul class="star-chips">${brightest
            .map(
              (s) =>
                `<li><button type="button" class="star-chip" data-hr="${s.hr}"><span class="dot" data-cls="${spectralClass(s.sp)}"></span>${escapeHtml(displayName(s))}<small>${s.mag.toFixed(1).replace('-', '−')}</small></button></li>`,
            )
            .join('')}</ul>`
        : ''
    }`;
  paintDots($('details'));
}

function renderEmpty(): void {
  $('details').innerHTML = `
    <p class="eyebrow">Explore</p>
    <h2 class="d-title">Tap a star or a constellation</h2>
    <p class="d-sub">Its magnitude, colour, distance and when it rises and sets from ${escapeHtml(state.place.name)} appear here.</p>`;
}

function renderDetails(): void {
  const s = state.selection;
  if (!s) renderEmpty();
  else if (s.kind === 'star') renderStar(s.star);
  else renderConstellation(s.con);
}

function paintDots(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.dot[data-cls]').forEach((d) => {
    d.style.background = CLASS_COLOURS[d.dataset.cls ?? ''] ?? '#fff';
  });
}

function renderUpList(): void {
  const items = sky.visibleStars(8);
  $('up-list').innerHTML = items.length
    ? items
        .map(
          ({ star, h }) => `<li><button type="button" class="up-item" data-hr="${star.hr}">
            <span class="dot" data-cls="${spectralClass(star.sp)}"></span>
            <span class="up-name">${escapeHtml(displayName(star))}</span>
            <span class="up-pos">${h.alt.toFixed(0)}° ${compass(h.az)}</span>
          </button></li>`,
        )
        .join('')
    : '<li class="up-empty">No bright stars are above the horizon.</li>';
  paintDots($('up-list'));
}

function renderPlace(): void {
  const p = state.place;
  const lat = `${Math.abs(p.lat).toFixed(2)}° ${p.lat >= 0 ? 'N' : 'S'}`;
  const lon = `${Math.abs(p.lon).toFixed(2)}° ${p.lon >= 0 ? 'E' : 'W'}`;
  const sunAlt = sunAltitude(p.lat, p.lon, state.time);
  $('place-info').innerHTML = `
    <p class="place-name">${icons.pin()}<span>${escapeHtml(p.name)}${p.detail ? `, ${escapeHtml(p.detail)}` : ''}</span></p>
    <dl class="facts compact">
      ${row(['Coordinates', `${lat}, ${lon}`])}
      ${row(['Time zone', p.tz.replace(/_/g, ' ')])}
      ${row(['Sun', `${sunAlt >= 0 ? 'Up' : 'Down'}, ${sunAlt.toFixed(0).replace('-', '−')}° ${sunAlt >= 0 ? 'above' : 'below'} the horizon`])}
    </dl>`;
}

function renderFacing(): void {
  const dirs: [string, number][] = [
    ['N', 0],
    ['E', 90],
    ['S', 180],
    ['W', 270],
  ];
  $('facing').innerHTML = dirs
    .map(
      ([label, az]) =>
        `<button type="button" data-az="${az}" aria-pressed="${state.options.bottomAz === az}" aria-label="Facing ${label === 'N' ? 'north' : label === 'E' ? 'east' : label === 'S' ? 'south' : 'west'}" title="Face ${label}">${label}</button>`,
    )
    .join('');
}

function renderOptions(): void {
  $('opt-lines').setAttribute('aria-pressed', String(state.options.lines));
  $('opt-names').setAttribute('aria-pressed', String(state.options.names));
  $('opt-mw').setAttribute('aria-pressed', String(state.options.milkyWay));
  ($('opt-mag') as HTMLSelectElement).value = String(state.options.magLimit);
  renderFacing();
}

function saveOptions(): void {
  const { lines, names, milkyWay, magLimit } = state.options;
  store.set('atlas.options', JSON.stringify({ lines, names, milkyWay, magLimit }));
}

function renderAll(): void {
  render();
  renderDetails();
  renderUpList();
  renderPlace();
  renderOptions();
}

function select(sel: Selection | null): void {
  state.selection = sel;
  render();
  renderDetails();
}

function setTime(t: number, keepNight = false): void {
  state.time = t;
  if (!keepNight) state.night = nightOf(t);
  render();
  renderUpList();
  renderPlace();
  if (state.selection) renderDetails();
}

function setPlace(p: Place): void {
  state.place = p;
  store.set('atlas.place', JSON.stringify(p));
  state.options.bottomAz = facingDefault();
  state.time = tonight();
  state.night = nightOf(state.time);
  renderAll();
}

/** On first load, select Orion when it is up, else the brightest star in the sky. */
function defaultSelection(): Selection | null {
  const orion = constellationById.get('Ori')!;
  if (sky.position(orion.label[0], orion.label[1]).alt > 15) return { kind: 'constellation', con: orion };
  const top = sky.visibleStars(1)[0];
  return top ? { kind: 'star', star: top.star } : null;
}

// ---------- Wiring ----------
$('brand-mark').innerHTML = logo(30);
$('play').innerHTML = icons.play();
applyTheme();

$('theme-toggle').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  store.set('atlas.theme', theme);
  applyTheme();
});

const citySearch = new Combobox(
  $('city-search'),
  CITIES.map((c) => ({ id: cityId(c), label: c.name, detail: c.country, keywords: c.tz })),
  state.place.cityId ?? '',
  (id) => {
    const c = CITIES.find((x) => cityId(x) === id);
    if (c) setPlace(cityPlace(c));
  },
  { id: 'city', label: 'Search cities', placeholder: `Search ${CITIES.length} cities`, nouns: ['city', 'cities'], emptyText: (q) => `No city matches “${q}”.`, shortcut: true },
);
if (!state.place.cityId) citySearch.setText(state.place.name);

const objectOptions = [
  ...CONSTELLATIONS.map((c) => ({ id: `c:${c.id}`, label: c.name, detail: 'Constellation', keywords: `${c.id} ${c.gen}` })),
  ...STARS.filter((s) => s.name || s.bayer || s.mag < 4).map((s) => ({
    id: `s:${s.hr}`,
    label: displayName(s),
    detail: `Star · ${s.name ? designation(s) + ' · ' : ''}mag ${s.mag.toFixed(1)}`,
    keywords: `${designation(s)} ${designation(s, false)} HR ${s.hr}`,
  })),
];
void new Combobox(
  $('object-search'),
  objectOptions,
  '',
  (id) => {
    if (id.startsWith('c:')) {
      const c = constellationById.get(id.slice(2));
      if (c) select({ kind: 'constellation', con: c });
    } else {
      const s = STARS.find((x) => x.hr === Number(id.slice(2)));
      if (s) select({ kind: 'star', star: s });
    }
  },
  { id: 'object', label: 'Find a star or constellation', placeholder: 'Star or constellation', nouns: ['match', 'matches'], emptyText: (q) => `No star or constellation matches “${q}”.`, showSelection: false },
);

document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const hrButton = target.closest<HTMLElement>('[data-hr]');
  if (hrButton) {
    const s = STARS.find((x) => x.hr === Number(hrButton.dataset.hr));
    if (s) select({ kind: 'star', star: s });
    return;
  }
  const conButton = target.closest<HTMLElement>('[data-con]');
  if (conButton) {
    const c = constellationById.get(conButton.dataset.con!);
    if (c) select({ kind: 'constellation', con: c });
    return;
  }
  if (target.closest('#clear-selection')) {
    select(null);
    $('details').focus();
  }
  const facing = target.closest<HTMLElement>('#facing [data-az]');
  if (facing) {
    state.options.bottomAz = Number(facing.dataset.az);
    renderFacing();
    render();
  }
});

const toggle = (id: string, key: 'lines' | 'names' | 'milkyWay') =>
  $(id).addEventListener('click', () => {
    state.options[key] = !state.options[key];
    saveOptions();
    renderOptions();
    render();
  });
toggle('opt-lines', 'lines');
toggle('opt-names', 'names');
toggle('opt-mw', 'milkyWay');
$('opt-mag').addEventListener('change', () => {
  state.options.magLimit = Number(($('opt-mag') as HTMLSelectElement).value);
  saveOptions();
  render();
});

$('time-range').addEventListener('input', () => {
  const minutes = Number(($('time-range') as HTMLInputElement).value);
  setTime(nightStart(state.night) + minutes * MINUTE, true);
});

$('date-input').addEventListener('change', () => {
  const v = ($('date-input') as HTMLInputElement).value;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return;
  const minutes = Math.round((state.time - nightStart(state.night)) / MINUTE);
  state.night = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  setTime(nightStart(state.night) + minutes * MINUTE, true);
});

$('now-button').addEventListener('click', () => setTime(Date.now()));

// Play: sweep through the night. With reduced motion, step in 15-minute jumps instead of a smooth sweep.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let lastFrame = 0;
let frameHandle = 0;
function tick(ts: number): void {
  if (!state.playing) return;
  const interval = reduceMotion.matches ? 400 : 0;
  if (ts - lastFrame >= interval) {
    lastFrame = ts;
    const step = reduceMotion.matches ? 15 * MINUTE : 2 * MINUTE;
    const start = nightStart(state.night);
    let t = state.time + step;
    if (t >= start + 1440 * MINUTE) t = start;
    state.time = t;
    render();
    if (Math.round(t / MINUTE) % 10 === 0) renderUpList();
  }
  frameHandle = requestAnimationFrame(tick);
}
function setPlaying(on: boolean): void {
  state.playing = on;
  const b = $('play');
  b.innerHTML = on ? icons.pause() : icons.play();
  b.setAttribute('aria-label', on ? 'Pause' : 'Play the night');
  b.setAttribute('aria-pressed', String(on));
  cancelAnimationFrame(frameHandle);
  if (on) frameHandle = requestAnimationFrame(tick);
  else {
    renderUpList();
    renderPlace();
    if (state.selection) renderDetails();
  }
}
$('play').addEventListener('click', () => setPlaying(!state.playing));

// Custom coordinates.
const tzSelect = $('tz-input') as HTMLSelectElement;
const zones = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [
  ...new Set(CITIES.map((c) => c.tz)),
].toSorted();
if (!zones.includes('UTC')) zones.unshift('UTC');
tzSelect.innerHTML = zones.map((z) => `<option value="${escapeHtml(z)}">${escapeHtml(z.replace(/_/g, ' '))}</option>`).join('');
tzSelect.value = zones.includes(state.place.tz) ? state.place.tz : Intl.DateTimeFormat().resolvedOptions().timeZone;
$('custom-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const lat = Number(($('lat-input') as HTMLInputElement).value.replace(',', '.').replace('−', '-'));
  const lon = Number(($('lon-input') as HTMLInputElement).value.replace(',', '.').replace('−', '-'));
  const err = $('custom-error');
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || ($('lat-input') as HTMLInputElement).value.trim() === '') {
    err.textContent = 'Latitude must be a number from −90 to 90.';
    return;
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180 || ($('lon-input') as HTMLInputElement).value.trim() === '') {
    err.textContent = 'Longitude must be a number from −180 to 180.';
    return;
  }
  err.textContent = '';
  const name = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`;
  setPlace({ name, detail: '', lat, lon, tz: tzSelect.value, cityId: null });
  citySearch.setText(name);
});

// Keep the "up now" list and the map current when showing the present moment.
window.setInterval(() => {
  if (!state.playing && Math.abs(state.time - Date.now()) < 2 * MINUTE) setTime(Date.now());
}, 60000);

// ---------- Start ----------
state.time = tonight();
state.night = nightOf(state.time);
render();
state.selection = defaultSelection();
renderAll();
