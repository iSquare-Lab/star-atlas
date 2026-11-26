import { describe, expect, it } from 'vitest';
import { countText, filterOptions, type Option } from '../src/ui/combobox';

const opt = (label: string, detail = '', keywords = ''): Option => ({ id: label, label, detail, keywords });
const OPTIONS = [
  opt('São Paulo', 'Brazil', 'America/Sao_Paulo'),
  opt('Reykjavík', 'Iceland', 'Atlantic/Reykjavik'),
  opt('New York', 'United States', 'America/New_York'),
  opt('Newcastle', 'United Kingdom', 'Europe/London'),
  opt('York', 'United Kingdom', 'Europe/London'),
  opt('Sydney', 'Australia', 'Australia/Sydney'),
];
const labels = (query: string) => filterOptions(OPTIONS, query).map((o) => o.label);

describe('combobox filter', () => {
  it('returns every option, in order, for an empty or blank query', () => {
    expect(labels('')).toEqual(OPTIONS.map((o) => o.label));
    expect(labels('   ')).toEqual(OPTIONS.map((o) => o.label));
  });

  it('ignores case, accents and punctuation', () => {
    expect(labels('SAO')).toEqual(['São Paulo']);
    expect(labels('reykjavik')).toEqual(['Reykjavík']);
    expect(labels('são-paulo')).toEqual(['São Paulo']);
  });

  it('needs every word to match somewhere: label, detail or keywords', () => {
    expect(labels('york united states')).toEqual(['New York']);
    expect(labels('europe london')).toEqual(['Newcastle', 'York']);
    expect(labels('australia')).toEqual(['Sydney']);
    expect(labels('york mars')).toEqual([]);
  });

  it('ranks labels starting with the word first, then a later word of the label, then other matches', () => {
    // "York" starts with "york"; "New York" has it as a later word; nothing else matches.
    expect(labels('york')).toEqual(['York', 'New York']);
    // "new": both labels start with it, kept in their original order; "America/New_York" matches only by keyword.
    expect(labels('new')).toEqual(['New York', 'Newcastle']);
  });
});

describe('combobox result count', () => {
  it('uses the right plural', () => {
    expect(countText(1, ['city', 'cities'])).toBe('1 city found');
    expect(countText(3, ['city', 'cities'])).toBe('3 cities found');
    expect(countText(0, ['city', 'cities'])).toBe('No cities found');
    expect(countText(2, ['match', 'matches'])).toBe('2 matches found');
  });
});
