import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import { SKY_STATES, WIDEST, skyState, subtitle, subtitleReserve, timeLabelReserve, zoneNames } from '../src/ui/heading';
import css from '../src/styles.css?raw';

const longest = (list: string[]) => Math.max(...list.map((s) => s.length));
/** The body of the first top-level rule for exactly this selector. */
const rule = (sheet: string, selector: string) => {
  const lines = sheet.replace(/\r\n/g, '\n');
  const start = lines.indexOf(`\n${selector} {`);
  expect(start, `${selector} rule`).toBeGreaterThan(-1);
  return lines.slice(start, lines.indexOf('}', start));
};

describe('sky state', () => {
  it('names the sky from the Sun altitude', () => {
    expect(skyState(10)).toBe(SKY_STATES[0]);
    expect(skyState(0)).toBe('Civil twilight');
    expect(skyState(-6)).toBe('Nautical twilight');
    expect(skyState(-12)).toBe('Astronomical twilight');
    expect(skyState(-18)).toBe('Dark night');
    expect(skyState(-40)).toBe('Dark night');
  });
});

describe('space held for text that changes while time plays', () => {
  it('keeps one widest copy of the subtitle per zone name and sky state', () => {
    const zones = ['GMT+1', 'GMT+2'];
    expect(subtitleReserve(zones)).toEqual(
      zones.flatMap((zone) => SKY_STATES.map((s) => subtitle('Wednesday, September 30', '00:00', zone, s))),
    );
    expect(timeLabelReserve(zones)).toEqual(['Wednesday · GMT+1', 'Wednesday · GMT+2']);
  });

  it('finds every zone name a place uses in the year shown, summer time included', () => {
    expect(zoneNames('Europe/Berlin', 2026).toSorted()).toEqual(['GMT+1', 'GMT+2']);
    expect(zoneNames('Australia/Lord_Howe', 2026).toSorted()).toEqual(['GMT+10:30', 'GMT+11']);
    expect(zoneNames('Asia/Kolkata', 2026)).toEqual(['GMT+5:30']);
    expect(zoneNames('America/New_York', 2026).toSorted()).toEqual(['EDT', 'EST']);
  });

  it('follows the year shown, also when the zone itself changed that year', () => {
    // Berlin moved from local mean time to GMT+1 on 1 April 1893.
    expect(zoneNames('Europe/Berlin', 1893)).toContain('GMT+1');
    expect(zoneNames('Europe/Berlin', 1893).some((z) => z.startsWith('GMT+0:53'))).toBe(true);
    expect(zoneNames('Europe/Berlin', 1893)).not.toEqual(zoneNames('Europe/Berlin', 2026));
  });

  it('uses the longest weekday and month names (by length here; measured widest in Space Grotesk too)', () => {
    const weekdays = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' });
    const months = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
    const days = Array.from({ length: 7 }, (_, i) => weekdays.format(Date.UTC(2026, 0, 5 + i)));
    const names = Array.from({ length: 12 }, (_, i) => months.format(Date.UTC(2026, i, 1)));
    expect(WIDEST.weekday.length).toBe(longest(days));
    expect(WIDEST.date).toBe(`${WIDEST.weekday}, September 30`);
    expect('September'.length).toBe(longest(names));
    expect(WIDEST.clock).toBe('00:00');
  });
});

describe('sky card header layout', () => {
  it('always puts the controls under the title, whatever the subtitle says', () => {
    const bar = rule(css, '.sky-bar');
    expect(bar).toContain('display: grid;');
    expect(bar).toContain('grid-template-columns: minmax(0, 1fr);');
    expect(bar).not.toContain('flex-wrap');
    expect(css).not.toMatch(/\.sky-bar\s*\{[^}]*display:\s*flex/);
  });

  it('holds the space of the subtitle and the time label, with tabular digits', () => {
    expect(html).toContain('<p class="sky-sub holds-space"><span id="sky-sub"></span></p>');
    expect(html).toContain('<p class="time-date holds-space"><span id="time-date"></span></p>');
    const holds = rule(css, '.holds-space');
    expect(holds).toContain('display: grid;');
    expect(holds).toContain('font-variant-numeric: tabular-nums;');
    expect(rule(css, '.holds-space > *')).toContain('grid-area: 1 / 1;');
    expect(rule(css, '.space-reserve')).toContain('visibility: hidden;');
    expect(rule(css, '.time-big')).toContain('font-variant-numeric: tabular-nums;');
  });

  it('sizes the sky from the viewport, never from the header', () => {
    expect(rule(css, '.sky')).toMatch(/height: clamp\(360px, calc\(100vh - \d+px\), 820px\);/);
  });

  it('keeps three hour labels on a narrow time slider, so they never overlap', () => {
    expect(rule(css, '.time-slider')).toContain('container-type: inline-size;');
    expect(css.replace(/\r\n/g, '\n')).toContain('@container (max-width: 240px) {\n  .time-scale span:nth-child(even) {\n    display: none;');
  });

  it('gives the time bar actions a row of their own on a card narrower than 860 px, by card width only', () => {
    const sheet = css.replace(/\r\n/g, '\n');
    expect(rule(sheet, '.sky-card')).toContain('container: sky-card / inline-size;');
    expect(sheet).toContain('@container sky-card (max-width: 859.98px) {\n  .timebar {\n    grid-template-columns: auto minmax(0, 1fr);');
    expect(sheet).toMatch(/@container sky-card \(max-width: 859\.98px\) \{[^@]*\.time-actions \{\n\s+grid-column: 1 \/ -1;/);
    // The sky gives up the extra row's height there, so the sticky card still fits the window.
    expect(sheet).toMatch(/@container sky-card \(max-width: 859\.98px\) \{[^@]*\.sky \{\n\s+height: clamp\(360px, calc\(100vh - 334px\), 820px\);/);
  });

  it('keeps every sky state to four words or fewer', () => {
    for (const state of SKY_STATES) expect(state.split(' ').filter((w) => w !== '·').length, state).toBeLessThanOrEqual(4);
  });
});

describe('subtitle', () => {
  it('keeps the sky state whole, with its dot left at the end of the line before', () => {
    expect(subtitle('Thursday, December 3', '02:10', 'GMT+1', 'Dark night')).toBe('Thursday, December 3 · 02:10 GMT+1\u00a0· Dark\u00a0night');
  });
});
