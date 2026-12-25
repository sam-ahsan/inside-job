import { describe, expect, it } from 'vitest';
import { DECK, missionById, missionOutlook, MISSIONS, missionSucceeds, randomInt, shuffle, SUITS, winningIndex } from '../src/index.js';
import type { PlayedCard, SeatId } from '../src/index.js';
import { testRng, trick } from './helpers.js';

describe('trick winner', () => {
  it.each([
    ['highest of the led suit when no trump is played', 'G5 G9 B13 P13', 1],
    ['highest trump beats the led suit', 'G13 Y2 Y4 G12', 2],
    ['a wagered card counts as trump at its own value', 'G13 G2* G12 B1', 1],
    ['the later of two equal trumps wins', 'G13 G5* Y5 G4', 2],
    ['also when the wagered one is later', 'G13 Y5 G5* G4', 2],
    ['a wager on a trump changes nothing', 'G13 Y5* Y6 G4', 2],
    ['the lead wins if nobody follows or trumps', 'G1 B13 P13 B12', 0],
  ])('%s', (_, cards, index) => {
    expect(winningIndex(trick(cards), 'yellow')).toBe(index);
  });
});

// For every rule: tricks that pass and fail at 3, 4 and 5 cards, and equal values where they matter.
const CASES: Record<string, { pass: string[]; fail: string[]; equal?: string[] }> = {
  'blue-up': { pass: ['G1 G2 B3', 'G1 G2 B3 P9', 'G1 G2 B3 P9 P13'], fail: ['G2 G1 B3', 'G1 G2 B3 P2', 'G1 G2 B3 P9 P8'], equal: ['G1 G3 B3', 'G1 G2 B3 P3', 'G1 G2 B3 P9 B9'] },
  'yellow-down': { pass: ['G9 G8 B3', 'G9 G8 B3 P1', 'G9 G8 B4 P3 P1'], fail: ['G8 G9 B3', 'G9 G8 B3 P4', 'G9 G8 B4 P3 P5'], equal: ['G9 B9 B3', 'G9 G8 B3 P3', 'G9 G8 B4 P3 B3'] },
  'blue-third-wins': { pass: ['G1 G2 G3', 'G1 G2 B1 G13', 'G1 G2 G9 P13 G4'], fail: ['G1 G4 G3', 'G1 G2 G3 B1', 'G1 G2 G9 P13 G10'], equal: ['G1 G5* B5', 'G1 G5* B5 G9', 'G1 G5* B5 G9 G8'] },
  'green-first-wins': { pass: ['B9 B2 P13', 'B9 B2 P13 Y13', 'G1 B2 P13 Y13 B9'], fail: ['B9 B10 P13', 'B9 B2 P13 G1', 'G1 B2 P13 Y13 B9*'] },
  'yellow-second-wins': { pass: ['B1 B2 P13', 'B1 Y1 P13 B9', 'B1 B2* P13 B9 G9'], fail: ['B3 B2 P13', 'B1 Y1 P13 Y2', 'B1 B2* Y2 B9 G9'], equal: ['B1 Y2 B2', 'B1 Y2 P3 B9', 'B1 Y2 G3 B9 G9'] },
  'pink-last-wins': { pass: ['B1 B2 B3', 'B1 B2 B3 P1', 'B1 B2 B3 G13 B4'], fail: ['B1 B4 B3', 'B1 B2 P2 P1', 'B1 B2 B3 G13 G12'], equal: ['B1 P2 B2*', 'B1 P2 G3 B2*', 'B1 P2 G3 G4 B2*'] },
  'blue-last-high': { pass: ['G1 G2 P3', 'G1 G2 B3 P4', 'G1 G2 B3 P4 Y5'], fail: ['G1 G4 P3', 'G5 G2 B3 P4', 'G1 G2 B3 P6 Y5'], equal: ['G1 G3 P3', 'G4 G2 B3 P4', 'G1 G2 B3 P5 Y5'] },
  'green-first-high': { pass: ['G9 G2 P3', 'G9 B1 P2 P3', 'G9 B1 P2 P3 P4'], fail: ['G9 G10 P3', 'G9 B1 P2 P13', 'G9 B1 P2 P3 P10'], equal: ['G9 G2 P9', 'G9 B9 P2 P3', 'G9 B1 P2 P3 P9'] },
  'yellow-third-high': { pass: ['G1 G2 P3', 'G1 G2 P9 P3', 'G1 G2 P9 P3 P4'], fail: ['G4 G2 P3', 'G1 G2 P9 P10', 'G1 G2 P9 P3 P10'], equal: ['G3 G2 P3', 'G1 G2 P9 B9', 'G1 G2 P9 P3 B9'] },
  'pink-second-high': { pass: ['G1 G9 P3', 'G1 G9 P3 P4', 'G1 G9 P3 P4 P5'], fail: ['G10 G9 P3', 'G1 G9 P3 P10', 'G1 G9 P3 P4 P10'], equal: ['G1 G9 P9', 'G1 G9 P3 P9', 'G1 G9 P3 P4 P9'] },
  'blue-second-low': { pass: ['G5 G2 P3', 'G5 G2 P3 P4', 'G5 G2 P3 P4 P6'], fail: ['G1 G2 P3', 'G5 G2 P3 P1', 'G5 G2 P3 P4 P1'], equal: ['G5 G2 P2', 'G5 G2 P3 P2', 'G5 G2 P3 P4 P2'] },
  'green-last-low': { pass: ['G5 G2 P1', 'G5 G4 P3 P2', 'G5 G4 P3 P2 B1'], fail: ['G5 G2 P3', 'G5 G4 P1 P2', 'G5 G4 P3 P2 B3'], equal: ['G5 G2 P2', 'G5 G2 P3 P2', 'G5 G4 P3 P2 B2'] },
  'pink-first-low': { pass: ['G1 G2 P2', 'G1 G2 P3 P4', 'G1 G2 P3 P4 P5'], fail: ['G3 G2 P4', 'G2 G3 P1 P4', 'G2 G3 P4 P5 P1'], equal: ['G1 G2 P1', 'G1 G2 P1 P4', 'G1 G2 P3 P4 P1'] },
  'pink-third-low': { pass: ['G5 G2 P1', 'G5 G4 P1 P2', 'G5 G4 P1 P2 P3'], fail: ['G5 G2 P3', 'G5 G4 P3 P2', 'G5 G4 P3 P6 P2'], equal: ['G5 G2 P2', 'G5 G4 P2 B2', 'G5 G4 P2 P6 B2'] },
  'green-1-7': { pass: ['G1 G7 P7', 'G1 G7 P7 P4', 'G1 G7 P7 P4 P5'], fail: ['G1 G8 P7', 'G1 G7 P7 P8', 'G1 G7 P7 P4 P13'] },
  'yellow-7-13': { pass: ['G7 G13 P8', 'P8 P10 Y7 P12', 'G7 G13 P8 P9 P10'], fail: ['G6 G13 P8', 'G7 G13 P8 P6', 'G7 G13 P8 P9 P1'] },
  'blue-even': { pass: ['G2 G4 P2', 'G2 G4 P2 P12', 'G2 G4 P2 P12 P10'], fail: ['G2 G4 P1', 'G2 G4 P2 P13', 'G1 G4 P2 P12 P10'] },
  'pink-odd': { pass: ['G1 G3 P1', 'G1 G3 P1 P13', 'G1 G3 P1 P13 P11'], fail: ['G1 G3 P2', 'G1 G3 P1 P12', 'G2 G3 P1 P13 P11'] },
  'green-first-last-suit': { pass: ['B1 G3 B2', 'G1 B3 P4 B2*', 'B1 G3 P4 P2 B2'], fail: ['B1 B3 P2', 'B1 B3 P4 B2*', 'B1 B3 B4 B5 P2'] },
  'yellow-second-third-suit': { pass: ['B1 G3 G2', 'B1 G3* P4* B2', 'B1 Y3 P4* P2 B2'], fail: ['B1 B3 P2', 'B1 G3* G4 B2', 'B1 B3 G4 G5 G2'] },
  'blue-no-trump': { pass: ['G1 G3 P2', 'G1 G3 P2 Y4', 'G1 G3 P2 Y4 Y5'], fail: ['G1 G3 B2', 'G1 G3 P2 Y4*', 'B1 G3 P2 Y4 Y5'] },
  'green-one-trump': { pass: ['G1 B3 P2', 'B1 B3* P2 Y4', 'B1 B3 P2 Y4 G5'], fail: ['B1 B3 P2', 'G1 B3* P2 Y4', 'G1 G3 P2 Y4 G5'] },
  'yellow-two-trumps': { pass: ['Y1 Y3 P2', 'Y1 B3* P2 G4', 'Y1 Y3 Y2 Y4 Y5'], fail: ['Y1 B3 P2', 'B1 B3* P2 G4', 'B1 B3 P2 G4 Y5'] },
  'pink-trump-wins': { pass: ['P1 B3 G2', 'B1 B3* G2 Y4', 'B13 B3 G2 Y4 P1'], fail: ['G1 B3 G2', 'B1 B3 G2 Y4', 'B13 B3 G2 Y4 Y1'] },
};

describe('missions', () => {
  it('the deck has 24 different missions, six per trump suit', () => {
    expect(new Set(MISSIONS.map((x) => x.id)).size).toBe(24);
    for (const suit of SUITS) expect(MISSIONS.filter((x) => x.trump === suit)).toHaveLength(6);
    expect(Object.keys(CASES).sort()).toEqual(MISSIONS.map((x) => x.id).sort());
  });

  for (const [id, { pass, fail, equal = [] }] of Object.entries(CASES)) {
    const mission = missionById(id);
    it(`${mission.trump}: ${mission.text}`, () => {
      for (const c of pass) expect([c, missionSucceeds(mission, trick(c))]).toEqual([c, true]);
      for (const c of [...fail, ...(mission.rule.kind === 'wins' ? [] : equal)]) expect([c, missionSucceeds(mission, trick(c))]).toEqual([c, false]);
      expect([pass, fail].map((l) => l.map((c) => trick(c).length))).toEqual([[3, 4, 5], [3, 4, 5]]);
    });
  }

  it('when trumps tie, the "wins" missions go by the later card', () => {
    for (const c of CASES['blue-third-wins']!.equal!) expect(missionSucceeds(missionById('blue-third-wins'), trick(c))).toBe(true);
    for (const c of CASES['pink-last-wins']!.equal!) expect(missionSucceeds(missionById('pink-last-wins'), trick(c))).toBe(true);
    // Second and third both count as yellow 2: the third takes it.
    expect(missionSucceeds(missionById('yellow-second-wins'), trick('B1 Y2 B2*'))).toBe(false);
  });
});

describe('mission outlook', () => {
  it('says "failed" or "complete" exactly when the last card cannot change it', () => {
    const rng = testRng(1);
    for (const mission of MISSIONS) {
      for (let i = 0; i < 150; i++) {
        const players = 3 + randomInt(rng, 3);
        const cards = shuffle(DECK, rng);
        const play = (card: (typeof DECK)[number], k: number, wagered: boolean): PlayedCard => ({ card, seat: k as SeatId, wagered: k > 0 && wagered });
        const full = cards.slice(0, players).map((c, k) => play(c, k, randomInt(rng, 5) === 0));
        const result = missionSucceeds(mission, full) ? 'complete' : 'failed';
        // Once settled, it never changes and matches the result.
        for (let k = 0; k <= players; k++) {
          const outlook = missionOutlook(mission, full.slice(0, k), players);
          if (outlook !== 'open') expect([mission.id, full, k, outlook]).toEqual([mission.id, full, k, result]);
          if (k === players) expect(outlook).toBe(result);
        }
        // One card from the end, "open" means that both endings really exist.
        const before = full.slice(0, -1);
        const endings = new Set(cards.slice(players - 1).flatMap((c) => [false, true].map((w) => missionSucceeds(mission, [...before, play(c, players - 1, w)]))));
        expect([mission.id, before, missionOutlook(mission, before, players)]).toEqual([mission.id, before, endings.size === 2 ? 'open' : endings.has(true) ? 'complete' : 'failed']);
      }
    }
  });
});
