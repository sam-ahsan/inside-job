import { expect, it } from 'vitest';
import { applyAction, applyTimeout, DEFAULT_CONFIG, newGame, viewFor } from '../src/index.js';
import type { Action } from '../src/index.js';
import { humans, must, play, rig, seedOf } from './helpers.js';

it('breaking suit looks the same to everyone else as having none of the suit', () => {
  // Seat 2 discards B9 on a green lead. In one game they are the Insider and hold a green card;
  // in the other they are an Agent with none, and seat 3 is the Insider.
  const deal = (hand: string) => ['G13 B1', 'G5 B2', hand, 'G4 B4'];
  const broke = play(rig({ hands: deal('B9 G9'), roles: ['agent', 'agent', 'insider', 'agent'] }), 'G13 G5');
  const honest = play(rig({ hands: deal('B9 P9'), roles: ['agent', 'agent', 'agent', 'insider'] }), 'G13 G5');
  const action: Action = { type: 'playCard', card: 'B9', wager: false };
  const [a, b] = [must(applyAction(broke, 2, action)), must(applyAction(honest, 2, action))];
  expect(a.state.suitBreaks).toHaveLength(1);
  expect(a.events).toEqual(b.events);
  for (const viewer of [0, 1, 'spectator'] as const) expect(viewFor(a.state, viewer)).toEqual(viewFor(b.state, viewer));
  // And again once the trick is complete.
  const [c, d] = [play(a.state, 'G4'), play(b.state, 'G4')];
  for (const viewer of [0, 1, 'spectator'] as const) expect(viewFor(c, viewer)).toEqual(viewFor(d, viewer));
});

it('shows each player their own secrets, and everything at the end', () => {
  const s = newGame({ bots: humans(4), config: DEFAULT_CONFIG, seed: seedOf(5) });
  expect(viewFor(s, 1).you).toMatchObject({ seat: 1, role: s.seats[1]!.role, hand: s.seats[1]!.hand });
  expect(viewFor(s, 'spectator').you).toBeNull();
  expect(viewFor(s, 1).seats.map((p) => p.role)).toEqual([null, null, null, null]);

  const last = rig({ hands: ['P8 B1', 'P10 B2', 'P9 B3', 'P12 B4'], intel: [1, 1, 1, 4] });
  const over = viewFor(must(applyTimeout(play(last, 'P8 P10 P9 P12'))).state, 'spectator');
  expect(over.seats.map((p) => p.role)).toEqual(['agent', 'agent', 'agent', 'insider']);
  expect(over.gameOver).toMatchObject({ hands: [['B1'], ['B2'], ['B3'], ['B4']], votes: null, suitBreaks: [] });
});
