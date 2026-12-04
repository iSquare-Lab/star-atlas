// Small helpers shared by the views: HTML escaping, text that holds its space, and storage that never throws.

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Text that changes while time plays, with hidden copies of its widest versions in the same grid cell
 * (see `.holds-space`), so its box keeps the size of the widest and nothing around it moves.
 */
export const heldText = (text: string, reserves: readonly string[], className = ''): string =>
  `<span class="holds-space${className ? ` ${className}` : ''}"><span>${escapeHtml(text)}</span>${reserves
    .map((r) => `<span class="space-reserve" aria-hidden="true">${escapeHtml(r)}</span>`)
    .join('')}</span>`;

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
