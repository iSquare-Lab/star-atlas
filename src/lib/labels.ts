// Label placement for the sky map: labels never overlap each other or a labelled star, and never cross the
// horizon circle (where the map is clipped). Pure geometry, so it is unit-tested without a canvas.

/** A rectangle by its top-left corner and size, in pixels. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Circle {
  cx: number;
  cy: number;
  r: number;
}

/** A star to label: its centre and drawn radius, and the size of its label text. */
export interface StarLabel {
  x: number;
  y: number;
  r: number;
  w: number;
  h: number;
}

/** Space kept between a label and anything else. */
const PAD = 2;
/** Space between a star's disc and its label. */
const GAP = 5;

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w + PAD && b.x < a.x + a.w + PAD && a.y < b.y + b.h + PAD && b.y < a.y + a.h + PAD;

const inside = (b: Box, c: Circle) =>
  [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x, b.y + b.h],
    [b.x + b.w, b.y + b.h],
  ].every(([x, y]) => Math.hypot(x - c.cx, y - c.cy) <= c.r);

/**
 * Chooses, for each item in order, the first of its candidate boxes that lies inside `area` and touches neither a
 * fixed box nor a box already chosen; null when none fits. Earlier items win, so pass the most important first.
 */
export function placeBoxes(candidates: Box[][], area: Circle, fixed: Box[] = []): (Box | null)[] {
  const taken = [...fixed];
  return candidates.map((spots) => {
    const spot = spots.find((b) => inside(b, area) && !taken.some((t) => overlaps(b, t))) ?? null;
    if (spot) taken.push(spot);
    return spot;
  });
}

/**
 * Where a star's label may go, in order of preference: right of the star, left, above, below, then half a line
 * higher or lower on either side.
 */
export function starLabelSpots({ x, y, r, w, h }: StarLabel): Box[] {
  return [
    { x: x + r + GAP, y: y - h / 2, w, h },
    { x: x - r - GAP - w, y: y - h / 2, w, h },
    { x: x - w / 2, y: y - r - GAP / 2 - h, w, h },
    { x: x - w / 2, y: y + r + GAP / 2, w, h },
    { x: x + r + GAP, y: y - h * 1.1, w, h },
    { x: x + r + GAP, y: y + h * 0.1, w, h },
    { x: x - r - GAP - w, y: y - h * 1.1, w, h },
    { x: x - r - GAP - w, y: y + h * 0.1, w, h },
  ];
}

/**
 * Places star labels, brightest first (the order given): a label never covers another label, another labelled star
 * or a fixed box (constellation names), and stays inside the dome. Fainter labels that do not fit are dropped.
 */
export function placeStarLabels(stars: StarLabel[], dome: Circle, fixed: Box[] = []): (Box | null)[] {
  const discs = stars.map(({ x, y, r }) => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r }));
  return placeBoxes(stars.map(starLabelSpots), dome, [...fixed, ...discs]);
}
