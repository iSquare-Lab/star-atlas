export type Units = 'ft' | 'm';

const FEET_PER_METRE = 1 / 0.3048;

export const toUnits = (metres: number, units: Units): number => (units === 'ft' ? metres * FEET_PER_METRE : metres);

const minus = (s: string) => s.replace('-', '−');

/** "12.4 ft" or "3.78 m" */
export const formatHeight = (metres: number, units: Units, withUnit = true): string => {
  const v = toUnits(metres, units);
  const text = minus(units === 'ft' ? v.toFixed(1) : v.toFixed(2));
  return withUnit ? `${text} ${units}` : text;
};

/** "+1.3 ft/h" */
export const formatRate = (metresPerHour: number, units: Units): string => {
  const v = toUnits(metresPerHour, units);
  const sign = v >= 0 ? '+' : '−';
  return `${sign}${Math.abs(v).toFixed(units === 'ft' ? 1 : 2)} ${units}/h`;
};

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const store = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Storage can be unavailable (private mode, blocked site data); the app works without it.
    }
  },
};
