import { describe, expect, it } from 'vitest';
import { applyAction, applyTimeout, DECK, DEFAULT_CONFIG, MISSIONS, newGame, randomInt, shuffle, viewFor } from '../src/index.js';
import type { Action, GameState, RngState, SeatId } from '../src/index.js';
import { errorOf, humans, must, randomActions, seedOf, testRng } from './helpers.js';

type Viewer = SeatId | 'spectator';

/** The same game as far as `viewer` can tell, with every secret they shouldn't know changed. */
function scramble(state: GameState, viewer: Viewer, rng: RngState): GameState {
  const s = JSON.parse(JSON.stringify(state)) as GameState;
  s.rng = { seed: s.rng.seed.map((w) => w ^ 0x5a5a5a5a), counter: s.rng.counter + 9 };
  s.missionDeck = shuffle(MISSIONS.map((m) => m.id), rng).slice(0, 5);
  s.discardedMissions = shuffle(MISSIONS.map((m) => m.id), rng).slice(0, 3);
  // The count of completed missions is public; which ones isn't shown.
  s.completedMissions = s.completedMissions.map(() => 'other');
  if (s.phase === 'gameOver') return s;

  s.suitBreaks = [{ trick: 1, seat: 0, card: 'B1', led: 'pink' }];
  if (s.missionOffer && s.leader !== viewer) s.missionOffer = ['x', 'y'];

  const hidden = s.seats.filter((p, i) => i !== viewer && !p.revealed);
  const roles = hidden.map((p) => p.role);
  const by = roles.length > 1 ? 1 + randomInt(rng, roles.length - 1) : 0;
  hidden.forEach((p, i) => (p.role = roles[(i + by) % roles.length]!));

  const known = [...(viewer === 'spectator' ? [] : s.seats[viewer]!.hand), ...s.trick.map((p) => p.card)];
  const pool = shuffle(DECK.filter((c) => !known.includes(c)), rng);
  s.seats.forEach((p, i) => {
    if (i !== viewer) p.hand = pool.splice(0, p.hand.length);
    if (i !== viewer && s.votes[i as SeatId]) s.votes[i as SeatId] = [((i + 1 + randomInt(rng, s.seats.length - 1)) % s.seats.length) as SeatId];
  });
  return s;
}

function visit(n: number, games: number, check: (s: GameState, rng: RngState) => void): Set<string> {
  const phases = new Set<string>();
  for (let seed = 0; seed < games; seed++) {
    const rng = testRng(seed);
    let s = newGame({ bots: humans(n), config: DEFAULT_CONFIG, seed: seedOf(seed) });
    for (;;) {
      phases.add(s.phase);
      check(s, rng);
      if (s.phase === 'gameOver') break;
      const moves = randomActions(s, rng);
      const move = moves[randomInt(rng, Math.max(1, moves.length))];
      s = must(move ? applyAction(s, move.seat, move.action) : applyTimeout(s)).state;
    }
  }
  return phases;
}

export const secrecySuite = (n: number) => describe(`${n} players, secrecy`, () => {
  const viewers: Viewer[] = [...humans(n).map((_, i) => i as SeatId), 'spectator'];

  it('a view does not depend on any secret its viewer should not know', () => {
    const phases = visit(n, 60, (s, rng) => {
      for (const viewer of viewers) {
        const other = scramble(s, viewer, rng);
        expect(JSON.stringify(other)).not.toBe(JSON.stringify(s));
        expect(JSON.stringify(viewFor(other, viewer))).toBe(JSON.stringify(viewFor(s, viewer)));
      }
    });
    expect(phases.size).toBe(7);
  }, 60_000);

  it('neither do the errors and events a player gets from their own actions', () => {
    visit(n, 20, (s, rng) => {
      for (const seat of viewers) {
        if (seat === 'spectator') continue;
        const other = scramble(s, seat, rng);
        const tries: Action[] = [
          { type: 'ackRole' },
          { type: 'readyToVote' },
          { type: 'chooseMission', missionId: 'blue-up' },
          ...DECK.flatMap((card): Action[] => [{ type: 'playCard', card, wager: false }, { type: 'playCard', card, wager: true }]),
          ...humans(n).map((_, i): Action => ({ type: 'castVote', targets: [i as SeatId] })),
        ];
        for (const action of tries) {
          const [a, b] = [applyAction(s, seat, action), applyAction(other, seat, action)];
          expect(errorOf(b)).toBe(errorOf(a));
          if (!a.ok && !b.ok) expect(b.error).toEqual(a.error);
          // A completed trick may reveal a role, and a completed vote ends the game: that's public.
          const quiet = (r: typeof a) => (r.ok ? r.events.filter((e) => e.type !== 'roleRevealed' && e.type !== 'gameOver') : []);
          expect(quiet(b)).toEqual(quiet(a));
        }
      }
    });
  }, 60_000);
});
