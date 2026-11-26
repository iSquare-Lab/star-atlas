import { describe, expect, it } from 'vitest';
import { placeBoxes, placeStarLabels, type Box } from '../src/lib/labels';

const dome = { cx: 200, cy: 200, r: 180 };
const label = (x: number, y: number, w = 60) => ({ x, y, r: 3, w, h: 12 });
const intersects = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('star label placement', () => {
  it('puts a lone label to the right of its star', () => {
    expect(placeStarLabels([label(200, 200)], dome)).toEqual([{ x: 208, y: 194, w: 60, h: 12 }]);
  });

  it('moves a fainter label aside rather than over a brighter one (Betelgeuse next to Bellatrix)', () => {
    // The fainter star sits just below the brighter one's label: its own label cannot go right, left or above.
    const [bright, faint] = placeStarLabels([label(150, 200, 70), label(170, 212, 70)], dome);
    expect(bright).toEqual({ x: 158, y: 194, w: 70, h: 12 });
    expect(faint).toEqual({ x: 135, y: 217.5, w: 70, h: 12 });
    expect(intersects(bright!, faint!)).toBe(false);
  });

  it('never covers another labelled star', () => {
    // The faint star sits exactly where the bright star's label would go.
    const [bright, faint] = placeStarLabels([label(150, 200), label(180, 200)], dome);
    const disc = { x: 177, y: 197, w: 6, h: 6 };
    expect(intersects(bright!, disc)).toBe(false);
    expect(faint).not.toBeNull();
  });

  it('drops a fainter label that fits nowhere', () => {
    // Three stars 30 px apart in a narrow band: the middle one has no room left.
    const fixed: Box[] = [
      { x: 0, y: 0, w: 400, h: 190 },
      { x: 0, y: 210, w: 400, h: 190 },
    ];
    const [a, b, c] = placeStarLabels([label(100, 200, 50), label(130, 200, 50), label(160, 200, 50)], dome, fixed);
    expect(a).toEqual({ x: 42, y: 194, w: 50, h: 12 });
    expect(b).toBeNull();
    expect(c).toEqual({ x: 168, y: 194, w: 50, h: 12 });
  });

  it('keeps labels inside the dome: a star at the right edge is labelled on its left (no "Betelg" cut off)', () => {
    const [box] = placeStarLabels([label(370, 200, 80)], dome);
    expect(box).toEqual({ x: 370 - 3 - 5 - 80, y: 194, w: 80, h: 12 });
  });

  it('uses the space above or below when both sides are blocked', () => {
    const fixed: Box[] = [
      { x: 100, y: 194, w: 80, h: 12 },
      { x: 220, y: 194, w: 80, h: 12 },
    ];
    const [box] = placeStarLabels([label(200, 200, 30)], dome, fixed);
    expect(box).toEqual({ x: 185, y: 200 - 3 - 2.5 - 12, w: 30, h: 12 });
  });

  it('places whatever is given first before anything else', () => {
    const a = { x: 100, y: 100, w: 50, h: 10 };
    const b = { x: 120, y: 100, w: 50, h: 10 };
    expect(placeBoxes([[a], [b]], dome)).toEqual([a, null]);
    expect(placeBoxes([[b], [a]], dome)).toEqual([b, null]);
  });
});
