import { describe, expect, it } from 'vitest';
import { STARS, constellationById } from '../src/lib/catalog';
import { compass, describeSelection, sameSelection } from '../src/ui/details';

const star = (name: string) => STARS.find((s) => s.name === name)!;
const orion = constellationById.get('Ori')!;

describe('selection announcements', () => {
  it('says what was selected, once', () => {
    expect(describeSelection({ kind: 'star', star: star('Betelgeuse') })).toBe(
      'Selected Betelgeuse, a star in Orion. Details below the map.',
    );
    expect(describeSelection({ kind: 'constellation', con: orion })).toBe('Selected Orion, a constellation. Details below the map.');
    expect(describeSelection(null)).toBe('Selection cleared.');
  });

  it('tells a new selection from the same one drawn again', () => {
    const b = { kind: 'star', star: star('Betelgeuse') } as const;
    expect(sameSelection(b, { kind: 'star', star: star('Betelgeuse') })).toBe(true);
    expect(sameSelection(b, { kind: 'star', star: star('Rigel') })).toBe(false);
    expect(sameSelection(b, { kind: 'constellation', con: orion })).toBe(false);
    expect(sameSelection({ kind: 'constellation', con: orion }, { kind: 'constellation', con: orion })).toBe(true);
    expect(sameSelection(null, null)).toBe(true);
    expect(sameSelection(b, null)).toBe(false);
  });
});

describe('compass points', () => {
  it('rounds an azimuth to the nearest of 16 points', () => {
    expect(compass(0)).toBe('N');
    expect(compass(11)).toBe('N');
    expect(compass(12)).toBe('NNE');
    expect(compass(180)).toBe('S');
    expect(compass(250)).toBe('WSW');
    expect(compass(259)).toBe('W');
    expect(compass(355)).toBe('N');
  });
});
