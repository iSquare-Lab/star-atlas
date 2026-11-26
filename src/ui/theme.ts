// Light and dark themes: follows the system until the visitor picks one with the toggle, then remembers it.
import { store } from './format';
import { icons } from './icons';

type Theme = 'light' | 'dark';
const KEY = 'atlas.theme';

export function initTheme(button: HTMLElement): void {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const saved = store.get(KEY);
  let theme: Theme = saved === 'light' || saved === 'dark' ? saved : media.matches ? 'dark' : 'light';

  const apply = () => {
    document.documentElement.dataset.theme = theme;
    const next = theme === 'dark' ? 'light' : 'dark';
    button.innerHTML = theme === 'dark' ? icons.sun() : icons.moon();
    button.setAttribute('aria-label', `Switch to ${next} theme`);
    button.title = `Switch to ${next} theme`;
  };

  media.addEventListener('change', (e) => {
    if (store.get(KEY)) return;
    theme = e.matches ? 'dark' : 'light';
    apply();
  });
  button.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    store.set(KEY, theme);
    apply();
  });
  apply();
}
