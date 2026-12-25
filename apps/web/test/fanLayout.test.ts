import { describe, expect, it } from 'vitest';
import { fanLayout, fanSize, MIN_STRIP } from '../src/cards/fanLayout';

const W = 56;
const H = 78;
const PHONE = 359; // a 375 px screen less its margins
const layout = (n: number) => Array.from({ length: n }, (_, i) => fanLayout(i, n, PHONE, W, H));

describe('fanLayout', () => {
  it('fits every hand on a phone, even counting the rotated corners', () => {
    for (let n = 1; n <= 13; n++) {
      const size = fanSize(n, PHONE, W, H);
      expect(size.width).toBeLessThanOrEqual(PHONE);
      for (const c of layout(n)) {
        const a = (c.rotate * Math.PI) / 180;
        const cx = c.x + W / 2;
        const xs = [-W / 2, W / 2].flatMap((dx) => [0, -H].map((dy) => cx + dx * Math.cos(a) - dy * Math.sin(a)));
        expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...xs)).toBeLessThanOrEqual(size.width + 0.001);
      }
    }
  });

  it('leaves at least 40 px of every card to tap, in one row or two', () => {
    for (let n = 2; n <= 13; n++) {
      const size = fanSize(n, PHONE, W, H);
      expect(size.rows).toBeLessThanOrEqual(2);
      expect(size.step).toBeGreaterThanOrEqual(MIN_STRIP);
      expect(size.rowOffset).toBeGreaterThanOrEqual(MIN_STRIP);
    }
  });

  it('fans symmetrically, with the middle card upright', () => {
    const cards = layout(5);
    expect(cards[2]!.rotate).toBeCloseTo(0);
    expect(cards[0]!.rotate).toBeCloseTo(-cards[4]!.rotate);
    expect(cards[0]!.rotate).toBeLessThan(0);
  });
});
