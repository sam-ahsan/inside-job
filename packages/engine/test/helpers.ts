import { applyAction, DECK, DEFAULT_CONFIG, legalCards, newGame, newRng, randomInt, voteTargets } from '../src/index.js';
import type { Action, ApplyResult, CardId, GameConfig, GameState, PlayedCard, RngState, Role, SeatId } from '../src/index.js';

export const seedOf = (n: number) => [n, 0, 0, 0, 0, 0, 0, 0];
export const humans = (n: number): boolean[] => Array.from({ length: n }, () => false);

/** 'P8 P10 Y5*' → cards played by seats 0, 1, 2…; `*` marks a wager. */
export function trick(text: string): PlayedCard[] {
  return text.split(' ').map((t, i) => ({ seat: i as SeatId, card: t.replace('*', '') as CardId, wagered: t.endsWith('*') }));
}

export function must(r: ApplyResult) {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r;
}

export const errorOf = (r: ApplyResult) => (r.ok ? null : r.error.code);

/**
 * A 4-player game at a chosen point: seat 0 has just picked `mission` and is about to lead.
 * Seat 3 is the Insider unless `roles` says otherwise. Hands not given are filled from what's left.
 */
export function rig(o: { mission?: string; hands?: (string | null)[]; roles?: Role[]; intel?: number[]; config?: Partial<GameConfig>; players?: number } = {}): GameState {
  const n = o.players ?? 4;
  const s = newGame({ bots: humans(n), config: { ...DEFAULT_CONFIG, ...o.config }, seed: seedOf(1), dealer: (n - 1) as SeatId });
  const given = (o.hands ?? []).flatMap((h) => (h ? h.split(' ') : []));
  const rest = DECK.filter((c) => !given.includes(c));
  s.seats.forEach((p, i) => {
    const hand = o.hands?.[i];
    p.hand = hand ? (hand.split(' ') as CardId[]) : rest.splice(0, p.hand.length);
    p.role = o.roles?.[i] ?? (i === n - 1 ? 'insider' : 'agent');
    if (o.intel) {
      s.supply += p.intel - o.intel[i]!;
      p.intel = o.intel[i]!;
    }
  });
  s.phase = 'playing';
  s.activeMission = o.mission ?? 'yellow-7-13';
  s.missionDeck = s.missionDeck.filter((id) => id !== s.activeMission);
  return s;
}

/** Play cards from the seat whose turn it is. 'Y5*' wagers. */
export function play(state: GameState, cards: string): GameState {
  let s = state;
  for (const p of trick(cards)) s = must(applyAction(s, s.turn, { type: 'playCard', card: p.card, wager: p.wagered })).state;
  return s;
}

/** Who can act now, and one random legal action for each. */
export function randomActions(s: GameState, rng: RngState): { seat: SeatId; action: Action }[] {
  const pick = <T>(xs: readonly T[]) => xs[randomInt(rng, xs.length)]!;
  const waiting = s.seats.map((_, i) => i as SeatId).filter((i) => !s.ready.includes(i) && !s.votes[i]);
  switch (s.phase) {
    case 'roleReveal':
      return waiting.map((seat) => ({ seat, action: { type: 'ackRole' } }));
    case 'missionSelect':
      return [{ seat: s.leader, action: { type: 'chooseMission', missionId: pick(s.missionOffer!) } }];
    case 'playing': {
      const p = s.seats[s.turn]!;
      const wager = s.config.wagering && s.trick.length > 0 && !p.revealed && p.intel > 0 && randomInt(rng, 3) === 0;
      return [{ seat: s.turn, action: { type: 'playCard', card: pick(legalCards(s, s.turn)), wager } }];
    }
    case 'discussion':
      return waiting.map((seat) => ({ seat, action: { type: 'readyToVote' } }));
    case 'vote':
      return waiting.map((seat) => ({ seat, action: { type: 'castVote', targets: [pick(voteTargets(s, seat))] } }));
    default:
      return [];
  }
}

export const testRng = (n: number) => newRng([n, 7, 7, 7, 7, 7, 7, 7]);
