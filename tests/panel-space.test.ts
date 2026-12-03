import { describe, expect, it } from 'vitest';
import { toHorizontal } from '../src/lib/astro';
import { STARS, displayName } from '../src/lib/catalog';
import { POSITION_RESERVE, SUN_RESERVE, UP_RESERVE, UP_ROWS, compass, fmtPos, sunText, upListHtml, whenReserve } from '../src/ui/details';
import { heldText } from '../src/ui/format';
import css from '../src/styles.css?raw';

const longest = (list: readonly string[]) => Math.max(...list.map((s) => s.length));
/** The body of the first top-level rule for exactly this selector. */
const rule = (sheet: string, selector: string) => {
  const lines = sheet.replace(/\r\n/g, '\n');
  const start = lines.indexOf(`\n${selector} {`);
  expect(start, `${selector} rule`).toBeGreaterThan(-1);
  return lines.slice(start, lines.indexOf('}', start));
};
const count = (html: string, part: string) => html.split(part).length - 1;

/** The brightest stars above 5° for every latitude and sidereal time, one degree apart. */
function upEverywhere(): Set<number> {
  const seen = new Set<number>();
  for (let lat = -90; lat <= 90; lat += 1)
    for (let lst = 0; lst < 360; lst += 1) {
      let n = 0;
      for (let i = 0; i < STARS.length && n < UP_ROWS; i++) {
        if (toHorizontal(STARS[i], lat, lst).alt > 5) {
          seen.add(i);
          n++;
        }
      }
    }
  return seen;
}

describe('held text', () => {
  it('puts the live text and hidden copies of its widest versions in one cell', () => {
    expect(heldText('23° up', ['88° up'], 'up-pos')).toBe(
      '<span class="holds-space up-pos"><span>23° up</span><span class="space-reserve" aria-hidden="true">88° up</span></span>',
    );
    expect(heldText('<b>', ['&'])).toBe('<span class="holds-space"><span>&lt;b&gt;</span><span class="space-reserve" aria-hidden="true">&amp;</span></span>');
  });
});

describe('side panel values that change while time plays', () => {
  it('reserves the longest position text, up or below the horizon', () => {
    const texts = new Set<string>();
    for (let alt = -90; alt <= 90; alt += 0.25) for (let az = 0; az < 360; az += 5) texts.add(fmtPos({ alt, az }));
    const forms = [/^\d+° up, [NESW]+ \(\d+°\)$/, /^Just below the horizon, [NESW]+$/, /^Below the horizon \(−\d+°\)$/];
    for (const form of forms) {
      const live = [...texts].filter((t) => form.test(t));
      const held = POSITION_RESERVE.filter((t) => form.test(t));
      expect(live.length, String(form)).toBeGreaterThan(0);
      expect(held.length, String(form)).toBe(1);
      expect(held[0].length, String(form)).toBe(longest(live));
    }
    // WNW is the widest compass point in Space Grotesk (measured), and a longest one.
    expect(POSITION_RESERVE.join(' ')).toContain('WNW');
    expect('WNW'.length).toBe(longest(Array.from({ length: 16 }, (_, i) => compass(i * 22.5))));
  });

  it('reserves the widest short weekdays for rise, highest and set times', () => {
    expect(whenReserve('')).toEqual(['Mon 00:00', 'Wed 00:00']);
    expect(whenReserve(' · 45° up')).toEqual(['Mon 00:00 · 45° up', 'Wed 00:00 · 45° up']);
  });

  it('reserves the longest Sun text', () => {
    const texts = Array.from({ length: 181 }, (_, i) => sunText(i - 90.4));
    expect(longest(SUN_RESERVE)).toBe(longest(texts));
    expect(SUN_RESERVE).toContain('Down, 88° below the horizon');
    expect(SUN_RESERVE).toContain('Up, 88° above the horizon');
  });
});

describe('brightest stars up now', () => {
  const sirius = { star: STARS[0], h: { alt: 23.4, az: 291 } };

  it('always draws the same number of rows, hidden empty ones filling the list', () => {
    const three = upListHtml([sirius, sirius, sirius]);
    expect(count(three, '<li')).toBe(UP_ROWS);
    expect(count(three, 'class="up-slot" aria-hidden="true"')).toBe(UP_ROWS - 3);
    const none = upListHtml([]);
    expect(count(none, 'class="up-slot" aria-hidden="true"')).toBe(UP_ROWS);
    expect(none).toContain('<li class="up-empty">No bright stars are above the horizon.</li>');
    expect(count(upListHtml(Array.from({ length: UP_ROWS }, () => sirius)), 'up-slot')).toBe(0);
  });

  it('holds the widest name and position in every row, the hidden ones too', () => {
    const html = upListHtml([sirius]);
    expect(html).toContain(heldText('Sirius', [UP_RESERVE.name], 'up-name'));
    expect(html).toContain(heldText('23° WNW', [UP_RESERVE.pos], 'up-pos'));
    expect(count(html, `>${UP_RESERVE.name}</span>`)).toBe(UP_ROWS);
  });

  it('reads "name position" without the hidden copies, and gives the empty rows no button', () => {
    const html = upListHtml([sirius]);
    const visible = html
      .replace(/<span class="space-reserve" aria-hidden="true">[^<]*<\/span>/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    expect(visible).toBe('Sirius 23° WNW');
    expect(count(html, '<button')).toBe(1);
  });

  it('reserves the longest name of any star that can be among the brightest up, anywhere, any time', () => {
    const names = [...upEverywhere()].map((i) => displayName(STARS[i]));
    // Rigil Kentaurus is also the widest of them in Space Grotesk (measured).
    expect(names).toContain(UP_RESERVE.name);
    expect(UP_RESERVE.name.length).toBe(longest(names));
    expect(UP_RESERVE.pos).toBe('88° WNW');
  });

  it('hides the empty rows and lays the empty message over them', () => {
    expect(rule(css, '.up-slot')).toContain('visibility: hidden;');
    expect(rule(css, '.up-list')).toContain('position: relative;');
    expect(rule(css, '.up-empty')).toContain('position: absolute;');
  });
});
