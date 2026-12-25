import type { Action } from '../types.js';
import type { GameView } from '../view.js';

/**
 * A random legal action for the player this view belongs to, or null if they have nothing to do.
 * Like every bot it gets only a view, so it can't know more than a person in that seat.
 * `randomInt(n)` returns an integer in [0, n).
 */
export function randomAction(view: GameView, randomInt: (n: number) => number): Action | null {
  const { you } = view;
  if (!you) return null;
  const pick = <T>(xs: readonly T[]) => xs[randomInt(xs.length)]!;
  const { done } = view.seats[you.seat]!;
  switch (view.phase) {
    case 'roleReveal':
      return done ? null : { type: 'ackRole' };
    case 'missionSelect':
      return you.missionOffer && { type: 'chooseMission', missionId: pick(you.missionOffer) };
    case 'playing':
      return you.legal.length ? { type: 'playCard', card: pick(you.legal), wager: false } : null;
    case 'discussion':
      return done ? null : { type: 'readyToVote' };
    case 'vote':
      return done ? null : { type: 'castVote', targets: [pick(you.voteTargets)] };
    case 'trickResult':
    case 'gameOver':
      return null;
  }
}
