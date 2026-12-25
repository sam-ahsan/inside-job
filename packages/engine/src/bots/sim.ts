import { applyAction, applyTimeout } from '../apply.js';
import { waitingOn } from '../legal.js';
import { randomInt } from '../rng.js';
import { newGame } from '../setup.js';
import { DEFAULT_CONFIG } from '../types.js';
import type { Action, GameState } from '../types.js';
import { viewFor } from '../view.js';
import { remember } from './memory.js';
import type { BotMemory } from './memory.js';
import { randomAction } from './random.js';
import { botAction } from './standard.js';

export type BotKind = 'standard' | 'random';

/** Play one game between bots. `onDecision` wraps each decision, for timing. */
export function simulate(players: number, seed: number, kinds: { agents: BotKind; insider: BotKind }, onDecision = (decide: () => Action | null) => decide()): GameState {
  let s = newGame({ bots: Array.from({ length: players }, () => true), config: DEFAULT_CONFIG, seed: [seed, 1, 1, 1, 1, 1, 1, 1] });
  // Bots get their own stream, so a change to them doesn't change the deals.
  const rng = { seed: [seed, 2, 2, 2, 2, 2, 2, 2], counter: 0 };
  let memory: BotMemory = [];
  while (s.phase !== 'gameOver') {
    const seat = waitingOn(s)[0];
    let r;
    if (seat === undefined) r = applyTimeout(s);
    else {
      const view = viewFor(s, seat);
      const kind = kinds[s.seats[seat]!.role === 'insider' ? 'insider' : 'agents'];
      const action = onDecision(() => (kind === 'random' ? randomAction(view, (n) => randomInt(rng, n)) : botAction(view, memory, randomInt(rng, 2 ** 32))));
      if (!action) throw new Error(`the bot had nothing to do in ${s.phase}`);
      r = applyAction(s, seat, action);
    }
    if (!r.ok) throw new Error(`${r.error.code} in ${s.phase} (seed ${seed})`);
    if (r.events.some((e) => e.type === 'trickResolved')) memory = remember(memory, viewFor(r.state, 'spectator'));
    s = r.state;
  }
  return s;
}
