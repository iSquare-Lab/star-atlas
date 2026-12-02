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

  it('finds every zone name a place uses in the year, summer time included', () => {
    const december = Date.UTC(2026, 11, 2, 21);
    expect(zoneNames('Europe/Berlin', december).toSorted()).toEqual(['GMT+1', 'GMT+2']);
    expect(zoneNames('Australia/Lord_Howe', december).toSorted()).toEqual(['GMT+10:30', 'GMT+11']);
    expect(zoneNames('Asia/Kolkata', december)).toEqual(['GMT+5:30']);
    expect(zoneNames('America/New_York', december).toSorted()).toEqual(['EDT', 'EST']);
  });

  it('uses the longest weekday and month the formatters produce', () => {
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
});
