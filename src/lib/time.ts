// Calendar arithmetic in a place's own IANA time zone, using only Intl.

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = partFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    partFormatters.set(tz, f);
  }
  return f;
}

export function zonedParts(t: number, tz: string): ZonedParts {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(tz).formatToParts(new Date(t))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour % 24,
    minute: out.minute,
    second: out.second,
  };
}

/** Offset of the zone from UTC at instant `t`, in milliseconds (positive east of Greenwich). */
export function zoneOffset(t: number, tz: string): number {
  const p = zonedParts(t, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(t / 1000) * 1000;
}

/** UTC instant of local wall-clock time y-m-d h:m in `tz` (month 1–12). */
export function zonedTime(year: number, month: number, day: number, tz: string, hour = 0, minute = 0): number {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  let t = wall - zoneOffset(wall, tz);
  // A second pass settles instants near a daylight-saving change.
  t = wall - zoneOffset(t, tz);
  return t;
}

/** A calendar day, independent of time zone. */
export interface Day {
  year: number;
  month: number;
  day: number;
}

export const dayOf = (t: number, tz: string): Day => {
  const p = zonedParts(t, tz);
  return { year: p.year, month: p.month, day: p.day };
};

export const addDays = (d: Day, n: number): Day => {
  const u = new Date(Date.UTC(d.year, d.month - 1, d.day + n));
  return { year: u.getUTCFullYear(), month: u.getUTCMonth() + 1, day: u.getUTCDate() };
};

export const sameDay = (a: Day, b: Day): boolean => a.year === b.year && a.month === b.month && a.day === b.day;

/** Local midnight at the start and end of a day in `tz` (days can last 23 or 25 hours). */
export const dayBounds = (d: Day, tz: string): [number, number] => {
  const next = addDays(d, 1);
  return [zonedTime(d.year, d.month, d.day, tz), zonedTime(next.year, next.month, next.day, tz)];
};

const formatters = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = tz + JSON.stringify(options);
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, ...options });
    formatters.set(key, f);
  }
  return f;
}

export const formatClock = (t: number, tz: string): string =>
  fmt(tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));

export const formatWeekday = (t: number, tz: string, style: 'short' | 'long' = 'short'): string =>
  fmt(tz, { weekday: style }).format(new Date(t));

export const formatDate = (t: number, tz: string): string =>
  fmt(tz, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(t));

export const formatShortDate = (t: number, tz: string): string =>
  fmt(tz, { month: 'short', day: 'numeric' }).format(new Date(t));

export const zoneName = (t: number, tz: string): string =>
  fmt(tz, { timeZoneName: 'short' })
    .formatToParts(new Date(t))
    .find((p) => p.type === 'timeZoneName')?.value ?? tz;

/** "3 h 12 min", "45 min", "now" */
export function formatDuration(ms: number): string {
  const minutes = Math.round(Math.abs(ms) / 60000);
  if (minutes < 1) return 'now';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return `${d} d ${h % 24} h`;
  }
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
