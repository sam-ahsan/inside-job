import { printedSuit } from './cards.js';
import type { CardId } from './cards.js';
import type { GameState, SeatId } from './types.js';

/** The seat's cards that follow the led suit, or the whole hand if none do (or nothing is led). */
export function followingCards(state: GameState, seat: SeatId): CardId[] {
  const { hand } = state.seats[seat]!;
  const lead = state.trick[0];
  const following = lead ? hand.filter((c) => printedSuit(c) === printedSuit(lead.card)) : [];
  return following.length ? following : [...hand];
}

export const mustFollowSuit = (state: GameState, seat: SeatId): boolean => state.seats[seat]!.role !== 'insider';

/** Cards the seat may play now; empty when it isn't their turn. Secret: it depends on the role. */
export function legalCards(state: GameState, seat: SeatId): CardId[] {
  if (state.phase !== 'playing' || state.turn !== seat) return [];
  return mustFollowSuit(state, seat) ? followingCards(state, seat) : [...state.seats[seat]!.hand];
}

/** Whether the seat may put a token on the card they play now. */
export function canWager(state: GameState, seat: SeatId): boolean {
  const s = state.seats[seat]!;
  return state.config.wagering && state.phase === 'playing' && state.turn === seat && state.trick.length > 0 && !s.revealed && s.intel > 0;
}

/** Players this seat may accuse: anyone else who isn't revealed. */
export function voteTargets(state: GameState, seat: SeatId): SeatId[] {
  return state.seats.flatMap((s, i) => (i !== seat && !s.revealed ? [i as SeatId] : []));
}
