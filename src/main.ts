import './styles.css';
import { CITIES } from './data/cities';
import { sunAltitude } from './lib/astro';
import { CONSTELLATIONS, STARS, constellationById, designation, displayName } from './lib/catalog';
import { crossedMark, nightOf, nightStart, tonight } from './lib/night';
import { cityById, cityId, cityPlace, parsePlace, startPlace, type Place } from './lib/place';
import { formatClock, formatDate, formatWeekday, zoneName } from './lib/time';
import { Combobox } from './ui/combobox';
import { initCustomPlace } from './ui/custom-place';
import { describeSelection, renderDetails, sameSelection, renderPlaceInfo, renderUpList } from './ui/details';
import { store } from './ui/format';
import { reserveSpace, skyState, subtitle, subtitleReserve, timeLabel, timeLabelReserve, zoneNames } from './ui/heading';
import { icons, logo } from './ui/icons';
import { PLAY_SPEEDS, REDUCED_JUMP, reducedInterval, skyStep, speedById } from './ui/play';
import { SkyView, type Selection, type SkyOptions } from './ui/sky';
import { initTheme } from './ui/theme';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const MINUTE = 60000;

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
  place: parsePlace(store.get('atlas.place')) ?? startPlace(Intl.DateTimeFormat().resolvedOptions().timeZone),
  /** The evening date of the night shown. */
  night: { year: 2000, month: 1, day: 1 },
  time: Date.now(),
  options: loadOptions(),
  selection: null as Selection | null,
  playing: false,
  speed: speedById(store.get('atlas.speed')),
};

const facingDefault = () => (state.place.lat >= 0 ? 180 : 0);
state.options.bottomAz = facingDefault();

// ---------- Rendering ----------
const sky = new SkyView($('sky'), (sel) => select(sel));
const details = () => ({ sky, place: state.place, time: state.time });

function render(): void {
  holdSpace();
  sky.update({ lat: state.place.lat, lon: state.place.lon, time: state.time, options: state.options, selection: state.selection });
  renderTime();
  renderHeading();
}

/** The time zone and year the subtitle and time label hold space for. */
let heldFor = '';

function holdSpace(): void {
  const { tz } = state.place;
  const { year } = state.night;
  if (`${tz} ${year}` === heldFor) return;
  heldFor = `${tz} ${year}`;
  const zones = zoneNames(tz, year);
  reserveSpace($('sky-sub').parentElement!, subtitleReserve(zones));
  reserveSpace($('time-date').parentElement!, timeLabelReserve(zones));
}

function renderHeading(): void {
  const p = state.place;
  const date = formatDate(state.time, p.tz);
  const clock = formatClock(state.time, p.tz);
  $('place-name').textContent = p.name;
  $('sky-sub').textContent = subtitle(date, clock, zoneName(state.time, p.tz), skyState(sunAltitude(p.lat, p.lon, state.time)));
  const cons = sky.visibleConstellations().slice(0, 8).map((c) => c.name);
  const stars = sky.visibleStars(5).map((v) => displayName(v.star));
  sky.canvas.setAttribute(
    'aria-label',
    `Sky map over ${p.name}, ${date} at ${clock}. Bright stars up: ${stars.join(', ') || 'none'}. Constellations up: ${cons.join(', ') || 'none'}.`,
  );
  document.title = `Sky over ${p.name} · Star Atlas`;
}

function renderTime(): void {
  const tz = state.place.tz;
  const minutes = Math.round((state.time - nightStart(state.night, tz)) / MINUTE);
  const range = $<HTMLInputElement>('time-range');
  range.value = String(Math.min(1439, Math.max(0, minutes)));
  range.setAttribute('aria-valuetext', `${formatClock(state.time, tz)}, ${formatDate(state.time, tz)}`);
  $('time-big').textContent = formatClock(state.time, tz);
  $('time-date').textContent = timeLabel(formatWeekday(state.time, tz, 'long'), zoneName(state.time, tz));
  const d = state.night;
  $<HTMLInputElement>('date-input').value = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
}

const FACING = [
  { label: 'N', az: 0, name: 'north' },
  { label: 'E', az: 90, name: 'east' },
  { label: 'S', az: 180, name: 'south' },
  { label: 'W', az: 270, name: 'west' },
];

/** The brightness chip says the sky in words; its tooltip gives the magnitude. */
function renderMagnitude(): void {
  const mag = $<HTMLSelectElement>('opt-mag');
  mag.value = String(state.options.magLimit);
  mag.title = `Stars down to magnitude ${state.options.magLimit}`;
}

function renderOptions(): void {
  $('opt-lines').setAttribute('aria-pressed', String(state.options.lines));
  $('opt-names').setAttribute('aria-pressed', String(state.options.names));
  $('opt-mw').setAttribute('aria-pressed', String(state.options.milkyWay));
  renderMagnitude();
  $('facing').innerHTML = FACING.map(
    ({ label, az, name }) =>
      `<button type="button" data-az="${az}" aria-pressed="${state.options.bottomAz === az}" aria-label="Facing ${name}" title="Face ${name}">${label}</button>`,
  ).join('');
}

/** The panel views that change with the time: refreshed on every change, but only now and then while playing. */
function renderPanel(): void {
  renderUpList($('up-list'), sky);
  renderPlaceInfo($('place-info'), state.place, state.time);
  if (state.selection) renderDetails($('details'), state.selection, details());
}

function renderAll(): void {
  render();
  renderDetails($('details'), state.selection, details());
  renderPanel();
  renderOptions();
}

// ---------- Changes ----------
function select(sel: Selection | null): void {
  const changed = !sameSelection(sel, state.selection);
  state.selection = sel;
  render();
  renderDetails($('details'), sel, details());
  // The details card re-renders with every tick of the clock; only a new selection is announced.
  if (changed) $('selection-status').textContent = describeSelection(sel);
}

function setTime(t: number, keepNight = false): void {
  state.time = t;
  if (!keepNight) state.night = nightOf(t, state.place.tz);
  render();
  renderPanel();
}

function setPlace(p: Place): void {
  state.place = p;
  store.set('atlas.place', JSON.stringify(p));
  state.options.bottomAz = facingDefault();
  state.time = tonight(p, Date.now());
  state.night = nightOf(state.time, p.tz);
  customPlace.prefill(p);
  renderAll();
}

function saveOptions(): void {
  const { lines, names, milkyWay, magLimit } = state.options;
  store.set('atlas.options', JSON.stringify({ lines, names, milkyWay, magLimit }));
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
initTheme($('theme-toggle'));

const citySearch = new Combobox(
  $('city-search'),
  CITIES.map((c) => ({ id: cityId(c), label: c.name, detail: c.country, keywords: c.tz })),
  state.place.cityId ?? '',
  (id) => {
    const c = cityById(id);
    if (c) setPlace(cityPlace(c));
  },
  {
    id: 'city',
    label: 'Search cities',
    placeholder: `Search ${CITIES.length} cities`,
    nouns: ['city', 'cities'],
    emptyText: (q) => `No city matches “${q}”.`,
    shortcut: true,
  },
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
  {
    id: 'object',
    label: 'Find a star or constellation',
    placeholder: 'Star or constellation',
    nouns: ['match', 'matches'],
    emptyText: (q) => `No star or constellation matches “${q}”.`,
    showSelection: false,
  },
);

const customPlace = initCustomPlace((p) => {
  setPlace(p);
  citySearch.setText(p.name);
});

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
    return;
  }
  const facing = target.closest<HTMLElement>('#facing [data-az]');
  if (facing) {
    state.options.bottomAz = Number(facing.dataset.az);
    renderOptions();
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
  state.options.magLimit = Number($<HTMLSelectElement>('opt-mag').value);
  renderMagnitude();
  saveOptions();
  render();
});

$('time-range').addEventListener('input', () => {
  const minutes = Number($<HTMLInputElement>('time-range').value);
  setTime(nightStart(state.night, state.place.tz) + minutes * MINUTE, true);
});

$('date-input').addEventListener('change', () => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($<HTMLInputElement>('date-input').value);
  if (!m) return;
  const tz = state.place.tz;
  const minutes = Math.round((state.time - nightStart(state.night, tz)) / MINUTE);
  state.night = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  setTime(nightStart(state.night, tz) + minutes * MINUTE, true);
});

$('now-button').addEventListener('click', () => setTime(Date.now()));

// Play: sweep through the night at the chosen speed. With reduced motion, step in 15-minute jumps instead.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let lastFrame = 0;
let frameHandle = 0;
function advance(step: number): void {
  const start = nightStart(state.night, state.place.tz);
  const prev = state.time;
  let t = prev + step;
  if (t >= start + 1440 * MINUTE) t = start;
  state.time = t;
  render();
  if (crossedMark(prev, t)) renderUpList($('up-list'), sky);
}
function tick(ts: number): void {
  if (!state.playing) return;
  if (reduceMotion.matches) {
    if (ts - lastFrame >= reducedInterval(state.speed)) {
      lastFrame = ts;
      advance(REDUCED_JUMP);
    }
  } else {
    if (lastFrame) advance(skyStep(state.speed, ts - lastFrame));
    lastFrame = ts;
  }
  frameHandle = requestAnimationFrame(tick);
}
function setPlaying(on: boolean): void {
  state.playing = on;
  lastFrame = 0;
  const b = $('play');
  b.innerHTML = on ? icons.pause() : icons.play();
  b.setAttribute('aria-label', on ? 'Pause' : 'Play the night');
  b.setAttribute('aria-pressed', String(on));
  cancelAnimationFrame(frameHandle);
  if (on) frameHandle = requestAnimationFrame(tick);
  else renderPanel();
}
$('play').addEventListener('click', () => setPlaying(!state.playing));

const speedSelect = $<HTMLSelectElement>('play-speed');
speedSelect.innerHTML = PLAY_SPEEDS.map((s) => `<option value="${s.id}" aria-label="${s.spoken}">${s.label}</option>`).join('');
speedSelect.value = state.speed.id;
speedSelect.addEventListener('change', () => {
  state.speed = speedById(speedSelect.value);
  store.set('atlas.speed', state.speed.id);
});

// Keep the map and the "up now" list current when showing the present moment.
window.setInterval(() => {
  if (!state.playing && Math.abs(state.time - Date.now()) < 2 * MINUTE) setTime(Date.now());
}, 60000);

// ---------- Start ----------
state.time = tonight(state.place, Date.now());
state.night = nightOf(state.time, state.place.tz);
customPlace.prefill(state.place);
render();
state.selection = defaultSelection();
renderAll();
