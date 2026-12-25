import type { CardId } from './cards.js';
import { canWager, legalCards, voteTargets } from './legal.js';
import type { MissionId } from './missions.js';
import { setupFor } from './setup.js';
import type { PlayedCard } from './trick.js';
import type { GameConfig, GameState, Outcome, Phase, Role, SeatId, SuitBreak, TrickResult } from './types.js';

export interface SeatView {
  isBot: boolean;
  intel: number;
  cardCount: number;
  /** Null until this player is publicly revealed or the game is over. */
  role: Role | null;
  /** Revealed by intel: can't wager or be voted for. */
  revealed: boolean;
  /** Has confirmed their role, is ready to vote, or has voted, depending on the phase. */
  done: boolean;
}

/** What only this player may know. */
export interface OwnView {
  seat: SeatId;
  role: Role;
  hand: CardId[];
  /** Cards you may play now; empty when it isn't your turn. */
  legal: CardId[];
  canWager: boolean;
  /** The two missions to pick from, when you lead. */
  missionOffer: MissionId[] | null;
  /** Who you may vote for, during the vote. */
  voteTargets: SeatId[];
  vote: SeatId[] | null;
}

export interface GameOverView {
  outcome: Outcome;
  hands: CardId[][];
  /** Each seat's vote; null if the game ended before the final vote. */
  votes: SeatId[][] | null;
  /** "Caught breaking suit". */
  suitBreaks: SuitBreak[];
}

export interface GameView {
  phase: Phase;
  config: GameConfig;
  seats: SeatView[];
  you: OwnView | null;
  dealer: SeatId;
  leader: SeatId;
  turn: SeatId;
  activeMission: MissionId | null;
  missionsCompleted: number;
  missionTarget: number;
  revealThreshold: number;
  tricksPlayed: number;
  maxTricks: number;
  supply: number;
  /** The current trick only. Earlier tricks are never sent. */
  trick: PlayedCard[];
  trickResult: TrickResult | null;
  gameOver: GameOverView | null;
}

/**
 * What one viewer may see. This is the only way game state leaves the server, so it is built
 * field by field from an allow-list (design section 7). Never spread or copy `state` itself.
 */
export function viewFor(state: GameState, viewer: SeatId | 'spectator'): GameView {
  const over = state.phase === 'gameOver';
  const { missionTarget, revealThreshold, maxTricks } = setupFor(state.seats.length);
  return {
    phase: state.phase,
    config: { wagering: state.config.wagering, discussionSec: state.config.discussionSec, turnTimerSec: state.config.turnTimerSec },
    seats: state.seats.map((s, i) => ({
      isBot: s.isBot,
      intel: s.intel,
      cardCount: s.hand.length,
      role: s.revealed || over ? s.role : null,
      revealed: s.revealed,
      done: state.ready.includes(i as SeatId) || (state.phase === 'vote' && state.votes[i as SeatId] !== undefined),
    })),
    you: viewer === 'spectator' ? null : ownView(state, viewer),
    dealer: state.dealer,
    leader: state.leader,
    turn: state.turn,
    activeMission: state.activeMission,
    missionsCompleted: state.completedMissions.length,
    missionTarget,
    revealThreshold,
    tricksPlayed: state.tricksPlayed,
    maxTricks,
    supply: state.supply,
    trick: state.trick.map((p) => ({ seat: p.seat, card: p.card, wagered: p.wagered })),
    trickResult: state.trickResult
      ? { winner: state.trickResult.winner, missionSucceeded: state.trickResult.missionSucceeded, tokens: state.trickResult.tokens }
      : null,
    gameOver: over ? gameOverView(state) : null,
  };
}

function ownView(state: GameState, seat: SeatId): OwnView {
  const s = state.seats[seat]!;
  return {
    seat,
    role: s.role,
    hand: [...s.hand],
    legal: legalCards(state, seat),
    canWager: canWager(state, seat),
    missionOffer: state.leader === seat && state.missionOffer ? [...state.missionOffer] : null,
    voteTargets: state.phase === 'vote' ? voteTargets(state, seat) : [],
    vote: state.votes[seat] ? [...state.votes[seat]] : null,
  };
}

function gameOverView(state: GameState): GameOverView {
  const { reason, side, winners } = state.outcome!;
  return {
    outcome: { reason, side, winners: [...winners] },
    hands: state.seats.map((s) => [...s.hand]),
    votes: reason === 'vote' ? state.seats.map((_, i) => [...state.votes[i as SeatId]!]) : null,
    suitBreaks: state.suitBreaks.map((b) => ({ trick: b.trick, seat: b.seat, card: b.card, led: b.led })),
  };
}
