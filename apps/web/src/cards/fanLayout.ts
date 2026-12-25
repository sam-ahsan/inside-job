/** Narrowest visible strip of a card before the hand wraps to another row, in px. */
export const MIN_STRIP = 40;

/** Most of a card its neighbour leaves showing: a comfortable tap target on a phone. */
const MAX_STRIP = 0.8;
/** How much of the back row shows above the front row. */
const ROW_STRIP = 0.56;

export interface FanCard {
  x: number;
  y: number;
  rotate: number;
  row: number;
}

export interface FanSize {
  rows: number;
  perRow: number;
  /** Horizontal distance between neighbouring cards in a row. */
  step: number;
  /** Kept free at each side so the rotated end cards stay inside `width`. */
  margin: number;
  width: number;
  height: number;
  /** Vertical distance between rows. */
  rowOffset: number;
}

/** Room left above the fan for a selected card to lift into. */
const HEADROOM = 22;

/**
 * How much a row of `inRow` cards fans out. Small hands get up to 8° at the ends; big hands
 * flatten, because the tilt needs side room that would otherwise shrink each card's strip.
 */
function arc(inRow: number, width: number, cardW: number, cardH: number) {
  const slack = width - cardW - (inRow - 1) * MIN_STRIP; // room left at the minimum strip
  const budget = slack > 8 ? (Math.asin(Math.min(1, (slack / 2 - 3) / cardH)) * 180) / Math.PI : 0;
  const maxRotate = Math.max(0, Math.min(8, inRow * 0.8, budget));
  return { maxRotate, depth: Math.min(12, inRow * 1.2) * (maxRotate / 8) };
}

/**
 * Cards rotate about their bottom centre, so an end card tilted by θ swings its top corner
 * outward by about cardH·sin θ minus the half-width it gives back. Keep that much free.
 */
function marginFor(inRow: number, width: number, cardW: number, cardH: number): number {
  const a = (arc(inRow, width, cardW, cardH).maxRotate * Math.PI) / 180;
  return Math.max(0, Math.ceil(cardH * Math.sin(a) - (cardW / 2) * (1 - Math.cos(a)))) + 2;
}

function stepFor(count: number, width: number, cardW: number, cardH: number): number {
  if (count <= 1) return cardW;
  const room = width - 2 * marginFor(count, width, cardW, cardH);
  // Cards always overlap a little so the fan reads as one hand; tighter as it grows.
  return Math.min(cardW * MAX_STRIP, (room - cardW) / (count - 1));
}

/** Overall layout for a hand of `count` cards fanned across `width` px. */
export function fanSize(count: number, width: number, cardW: number, cardH: number): FanSize {
  let rows = 1;
  while (rows < 3 && count > rows && stepFor(Math.ceil(count / rows), width, cardW, cardH) < MIN_STRIP) rows++;
  const perRow = Math.max(1, Math.ceil(count / rows));
  const step = stepFor(perRow, width, cardW, cardH);
  const margin = perRow > 1 ? marginFor(perRow, width, cardW, cardH) : 0;
  const rowOffset = Math.round(cardH * ROW_STRIP);
  return {
    rows,
    perRow,
    step,
    margin,
    width: count ? cardW + step * (perRow - 1) + 2 * margin : 0,
    height: cardH + (rows - 1) * rowOffset + arc(perRow, width, cardW, cardH).depth + HEADROOM,
    rowOffset,
  };
}

/**
 * Where card `index` of a `count`-card hand sits: along a shallow arc, rotated away from the
 * centre, edges a little lower. Pure, so the layout can be tested without a browser.
 */
export function fanLayout(index: number, count: number, width: number, cardW: number, cardH: number): FanCard {
  const size = fanSize(count, width, cardW, cardH);
  const row = Math.floor(index / size.perRow);
  const col = index % size.perRow;
  const inRow = row === size.rows - 1 ? count - size.perRow * (size.rows - 1) : size.perRow;
  const indent = (size.step * (size.perRow - inRow)) / 2;
  const { maxRotate, depth } = arc(inRow, width, cardW, cardH);
  const half = (inRow - 1) / 2;
  const t = half > 0 ? (col - half) / half : 0; // -1 … 1 across the row
  return {
    x: size.margin + indent + col * size.step,
    y: HEADROOM + row * size.rowOffset + t * t * depth,
    rotate: t * maxRotate,
    row,
  };
}
