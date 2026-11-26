// Search box: an ARIA 1.2 combobox with a filtered listbox (keyboard: arrows, Enter, Escape, Home/End).
import { escapeHtml } from './format';
import { icons } from './icons';

export interface Option {
  id: string;
  label: string;
  detail: string;
  /** Extra words matched by the filter. */
  keywords: string;
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // drop combining accents: "São" matches "sao"
    .replace(/[^a-z0-9 ]/g, ' ');

export function filterOptions(options: Option[], query: string): Option[] {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  const scored: { o: Option; score: number }[] = [];
  for (const o of options) {
    const label = normalise(o.label);
    const hay = `${label} ${normalise(o.detail)} ${normalise(o.keywords)}`;
    if (!words.every((w) => hay.includes(w))) continue;
    const score = label.startsWith(words[0]) ? 0 : label.includes(` ${words[0]}`) ? 1 : 2;
    scored.push({ o, score });
  }
  return scored.toSorted((a, b) => a.score - b.score).map((s) => s.o);
}

/** "1 city found", "3 cities found", "No cities found". */
export function countText(n: number, [one, many]: [string, string]): string {
  return n === 0 ? `No ${many} found` : `${n} ${n === 1 ? one : many} found`;
}

export interface ComboConfig {
  /** Prefix for element ids; must be unique on the page. */
  id: string;
  label: string;
  placeholder: string;
  /** Singular and plural of what the options are, for the result count: ['city', 'cities']. */
  nouns: [string, string];
  /** What to say when nothing matches `query`. */
  emptyText: (query: string) => string;
  /** Focus with the "/" key. */
  shortcut?: boolean;
  /** Show the selected option's label in the box (true) or clear it after a choice (false). */
  showSelection?: boolean;
}

export class Combobox {
  private config: ComboConfig;
  private input: HTMLInputElement;
  private list: HTMLUListElement;
  private empty: HTMLElement;
  private status: HTMLElement;
  private options: Option[];
  private shown: Option[] = [];
  private active = -1;
  private selectedId: string;
  private freeText = '';
  private onSelect: (id: string) => void;

  constructor(
    host: HTMLElement,
    options: Option[],
    selectedId: string,
    onSelect: (id: string) => void,
    config: ComboConfig,
  ) {
    this.config = config;
    const { id } = config;
    this.options = options;
    this.selectedId = selectedId;
    this.onSelect = onSelect;
    host.classList.add('combo');
    host.innerHTML = `
      <label class="sr-only" for="${id}-input">${escapeHtml(config.label)}</label>
      <span class="combo-icon">${icons.search()}</span>
      <input id="${id}-input" type="text" role="combobox" autocomplete="off" spellcheck="false"
        aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-list" placeholder="${escapeHtml(config.placeholder)}" />
      ${config.shortcut ? '<kbd class="combo-kbd" aria-hidden="true">/</kbd>' : ''}
      <ul id="${id}-list" role="listbox" aria-label="${escapeHtml(config.label)}" hidden></ul>
      <p class="combo-empty" hidden></p>
      <p class="sr-only" role="status" aria-live="polite"></p>`;
    this.input = host.querySelector('input')!;
    this.list = host.querySelector('ul')!;
    this.empty = host.querySelector('.combo-empty')!;
    this.status = host.querySelector('[role=status]')!;

    this.input.addEventListener('input', () => this.open(this.input.value));
    this.input.addEventListener('focus', () => this.input.select());
    this.input.addEventListener('click', () =>
      this.open(this.input.value === this.restingText() ? '' : this.input.value),
    );
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    this.input.addEventListener('blur', () => {
      // Let a click on an option land before closing.
      window.setTimeout(() => {
        if (document.activeElement !== this.input) this.close(true);
      }, 120);
    });
    this.list.addEventListener('mousedown', (e) => e.preventDefault());
    this.list.addEventListener('click', (e) => {
      const li = (e.target as HTMLElement).closest<HTMLLIElement>('[role=option]');
      if (li?.dataset.id) this.choose(li.dataset.id);
    });
    if (config.shortcut) {
      document.addEventListener('keydown', (e) => {
        const target = e.target as HTMLElement | null;
        const typing = target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
        if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          this.input.focus();
        }
      });
    }
    this.setSelected(selectedId);
  }

  private labelOf(id: string): string {
    return this.options.find((o) => o.id === id)?.label ?? '';
  }

  /** The text the box shows when it is not being edited. */
  private restingText(): string {
    if (this.config.showSelection === false) return '';
    return this.selectedId ? this.labelOf(this.selectedId) : this.freeText;
  }

  setSelected(id: string): void {
    this.selectedId = id;
    this.input.value = this.restingText();
  }

  /** Shows text that is not one of the options (a custom place) and clears the selection. */
  setText(text: string): void {
    this.freeText = text;
    this.setSelected('');
  }

  private open(query: string): void {
    this.shown = filterOptions(this.options, query).slice(0, 80);
    this.active = this.shown.length ? Math.max(0, query ? 0 : this.shown.findIndex((o) => o.id === this.selectedId)) : -1;
    this.list.innerHTML = this.shown
      .map(
        (o, i) => `<li role="option" id="${this.config.id}-opt-${o.id}" data-id="${o.id}" aria-selected="${i === this.active}">
          <span class="opt-text"><span class="opt-label">${escapeHtml(o.label)}</span><span class="opt-detail">${escapeHtml(o.detail)}</span></span>
          ${o.id === this.selectedId ? `<span class="opt-check">${icons.check()}</span>` : ''}
        </li>`,
      )
      .join('');
    // An empty listbox is invalid ARIA: the "no match" message sits outside it, and the box reports itself closed.
    const any = this.shown.length > 0;
    this.list.hidden = !any;
    this.empty.hidden = any;
    this.empty.textContent = any ? '' : this.config.emptyText(query.trim());
    this.input.setAttribute('aria-expanded', String(any));
    this.status.textContent = any ? countText(this.shown.length, this.config.nouns) : this.empty.textContent;
    this.highlight();
  }

  private close(restore: boolean): void {
    this.list.hidden = true;
    this.empty.hidden = true;
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
    if (restore) this.input.value = this.restingText();
  }

  private highlight(): void {
    const items = this.list.querySelectorAll<HTMLLIElement>('[role=option]');
    items.forEach((li, i) => li.setAttribute('aria-selected', String(i === this.active)));
    const current = items[this.active];
    if (current) {
      this.input.setAttribute('aria-activedescendant', current.id);
      current.scrollIntoView({ block: 'nearest' });
    } else this.input.removeAttribute('aria-activedescendant');
  }

  private choose(id: string): void {
    this.close(false);
    this.setSelected(id);
    this.onSelect(id);
  }

  private onKey(e: KeyboardEvent): void {
    const isOpen = !this.list.hidden;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!isOpen) this.open('');
        else if (this.shown.length) this.active = (this.active + 1) % this.shown.length;
        this.highlight();
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!isOpen) this.open('');
        else if (this.shown.length) this.active = (this.active - 1 + this.shown.length) % this.shown.length;
        this.highlight();
        break;
      case 'Home':
      case 'End':
        if (isOpen && this.shown.length && e.ctrlKey) {
          e.preventDefault();
          this.active = e.key === 'Home' ? 0 : this.shown.length - 1;
          this.highlight();
        }
        break;
      case 'Enter':
        if (isOpen && this.active >= 0 && this.shown[this.active]) {
          e.preventDefault();
          this.choose(this.shown[this.active].id);
        }
        break;
      case 'Escape':
        if (isOpen || !this.empty.hidden) {
          e.preventDefault();
          this.close(true);
        } else this.input.blur();
        break;
      case 'Tab':
        this.close(true);
        break;
    }
  }
}
