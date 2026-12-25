import type { CardId, Suit } from './cards.js';
import type { MissionId } from './missions.js';
import type { RngState } from './rng.js';
import type { PlayedCard } from './trick.js';

/** Seats at the table, clockwise in turn order. */
export type SeatId = 0 | 1 | 2 | 3 | 4;

export type Role = 'agent' | 'insider';
export type Side = 'agents' | 'insider';

export interface GameConfig {
  wagering: boolean;
  /** Length of the final discussion, or null for no limit. The server runs the clock. */
  discussionSec: number | null;
  turnTimerSec: number | null;
}

export const DEFAULT_CONFIG: GameConfig = { wagering: true, discussionSec: 180, turnTimerSec: null };

export type Phase = 'roleReveal' | 'missionSelect' | 'playing' | 'trickResult' | 'discussion' | 'vote' | 'gameOver';

export interface SeatState {
  isBot: boolean;
  /** Secret unless `revealed`. */
  role: Role;
  revealed: boolean;
  /** Secret. */
  hand: CardId[];
  intel: number;
}

/** The Insider played off-suit while able to follow. Secret until the game is over. */
export interface SuitBreak {
  trick: number;
  seat: SeatId;
  card: CardId;
  led: Suit;
}

export interface TrickResult {
  winner: SeatId;
  missionSucceeded: boolean;
  /** Tokens the winner took: one from the supply plus all wagers. */
  tokens: number;
}

/** How the game ended: the Insider's intel, the Agents' missions, or the final vote. */
export type EndReason = 'intel' | 'missions' | 'vote';

export interface Outcome {
  reason: EndReason;
  side: Side;
  winners: SeatId[];
}

/** The whole truth, for the server only. Clients get `viewFor`. Must stay JSON-serializable. */
export interface GameState {
  config: GameConfig;
  phase: Phase;
  /** Secret, always. */
  rng: RngState;
  seats: SeatState[];
  dealer: SeatId;
  firstLeader: SeatId;
  leader: SeatId;
  turn: SeatId;
  /** Secret. */
  missionDeck: MissionId[];
  /** For the leader's eyes only. */
  missionOffer: [MissionId, MissionId] | null;
  /** Secret. */
  discardedMissions: MissionId[];
  activeMission: MissionId | null;
  completedMissions: MissionId[];
  trick: PlayedCard[];
  trickResult: TrickResult | null;
  tricksPlayed: number;
  supply: number;
  /** Seats that confirmed their role (roleReveal) or are ready to vote (discussion). */
  ready: SeatId[];
  /** Secret until all are in; an empty list is an abstention. */
  votes: Partial<Record<SeatId, SeatId[]>>;
  /** Secret until the game is over. */
  suitBreaks: SuitBreak[];
  outcome: Outcome | null;
}

export type Action =
  | { type: 'ackRole' }
  | { type: 'chooseMission'; missionId: MissionId }
  | { type: 'playCard'; card: CardId; wager: boolean }
  | { type: 'readyToVote' }
  | { type: 'castVote'; targets: SeatId[] };

/**
 * Things to animate. Every event is public and goes to everyone, so an event must never carry,
 * or by its presence hint at, anything secret. In particular nothing may mark an off-suit play.
 */
export type GameEvent =
  | { type: 'missionChosen'; seat: SeatId; missionId: MissionId }
  | { type: 'cardPlayed'; seat: SeatId; card: CardId; wagered: boolean }
  | { type: 'trickResolved'; result: TrickResult }
  | { type: 'roleRevealed'; seat: SeatId; role: Role }
  | { type: 'voted'; seat: SeatId }
  | { type: 'gameOver'; outcome: Outcome };

export const ENGINE_ERROR_CODES = [
  'WRONG_PHASE',
  'NOT_YOUR_TURN',
  'ALREADY_DONE',
  'NOT_OFFERED',
  'CARD_NOT_IN_HAND',
  'MUST_FOLLOW_SUIT',
  'CANNOT_WAGER',
  'BAD_VOTE',
] as const;
export type EngineErrorCode = (typeof ENGINE_ERROR_CODES)[number];

/** For the player who tried the action, and nobody else. */
export interface EngineError {
  code: EngineErrorCode;
  message: string;
}

export type ApplyResult = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: EngineError };
