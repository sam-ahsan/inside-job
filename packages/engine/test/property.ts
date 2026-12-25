import { describe, expect, it } from 'vitest';
import { applyAction, applyTimeout, DEFAULT_CONFIG, newGame, randomInt, setupFor, TOTAL_INTEL } from '../src/index.js';
import type { GameState } from '../src/index.js';
import { humans, must, randomActions, seedOf, testRng } from './helpers.js';

const GAMES = Number(process.env.PROPERTY_GAMES ?? 1000);

/** Play random legal moves (and now and then a timeout) to the end, checking every state. */
function playOut(n: number, seed: number, check: (s: GameState) => void): GameState {
  const rng = testRng(seed);
  let s = newGame({ bots: humans(n), config: { ...DEFAULT_CONFIG, wagering: seed % 4 !== 0 }, seed: seedOf(seed) });
  for (let step = 0; s.phase !== 'gameOver'; step++) {
    if (step > 200) throw new Error('the game did not end');
    check(s);
    const moves = randomActions(s, rng);
    const move = moves[randomInt(rng, Math.max(1, moves.length))];
    const timeout = !move || (s.phase !== 'roleReveal' && randomInt(rng, 20) === 0);
    s = must(timeout ? applyTimeout(s) : applyAction(s, move.seat, move.action)).state;
  }
  check(s);
  return s;
}

export const propertySuite = (n: number) => describe(`${n} players, random games`, () => {
  it('conserve tokens and cards, and end in time', () => {
    const { handSize, maxTricks } = setupFor(n);
    const reasons = new Set<string>();
    for (let seed = 0; seed < GAMES; seed++) {
      const seen = new Set<string>();
      const end = playOut(n, seed, (s) => {
        // Once the trick is resolved its wagers have gone to the winner.
        const wagered = s.phase === 'playing' ? s.trick.filter((p) => p.wagered).length : 0;
        const held = s.seats.reduce((sum, p) => sum + p.intel, 0);
        if (s.supply + held + wagered !== TOTAL_INTEL || s.supply < 0 || s.seats.some((p) => p.intel < 0)) throw new Error(`seed ${seed}: tokens`);

        for (const p of s.trick) seen.add(p.card);
        const cards = s.seats.flatMap((p) => p.hand);
        if (new Set([...cards, ...seen]).size !== n * handSize || cards.length + seen.size !== n * handSize) throw new Error(`seed ${seed}: cards`);
        for (const [i, p] of s.seats.entries()) {
          const played = s.trick.some((t) => t.seat === i) && s.phase === 'playing' ? 1 : 0;
          if (p.hand.length !== handSize - s.tricksPlayed - played) throw new Error(`seed ${seed}: hand sizes`);
        }
        if (s.tricksPlayed > maxTricks) throw new Error(`seed ${seed}: too many tricks`);
      });
      reasons.add(end.outcome!.reason);
      if (end.outcome!.reason === 'vote' && end.tricksPlayed !== maxTricks) throw new Error(`seed ${seed}: voted early`);
    }
    // Random play reaches the vote and the Insider's win; the Agents' win is covered in rules.test.ts.
    expect([...reasons]).toEqual(expect.arrayContaining(['intel', 'vote']));
  }, 120_000);

  it('the same seed and actions give the same game, without changing earlier states', () => {
    for (let seed = 0; seed < 20; seed++) {
      const run = () => {
        const states: [GameState, string][] = [];
        playOut(n, seed, (s) => states.push([s, JSON.stringify(s)]));
        for (const [s, json] of states) expect(JSON.stringify(s)).toBe(json);
        return states.map(([, json]) => json);
      };
      expect(run()).toEqual(run());
    }
  });
});
