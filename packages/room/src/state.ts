import { DEFAULT_CONFIG, MAX_PLAYERS } from '@inside-job/engine';
import type { BotMemory, GameConfig, GameState, SeatId } from '@inside-job/engine';

export interface SeatInfo {
  name: string;
  /** Secret. Whoever holds it owns the seat; it never goes into a view or an event. */
  token: string;
  /** Someone is here. Never true for a bot. */
  connected: boolean;
  /** Added by the host to fill the seat. A bot standing in for a person is only in the game state. */
  isBot: boolean;
}

/** Someone who arrived during a game. They get a seat in the lobby when there is one. */
export interface Spectator {
  name: string;
  token: string;
}

/** One pending deadline. The Durable Object has a single alarm, set to the earliest of these. */
export type Timer =
  | { at: number; kind: 'hostMigrate' | 'expiry' }
  /** The current turn or phase runs out. */
  | { at: number; kind: 'phase'; step: number }
  /** A bot makes its move. */
  | { at: number; kind: 'bot'; step: number; seat: SeatId };

export interface RoomState {
  code: string;
  /** Bumps on every change that is broadcast. */
  version: number;
  /** Bumps when the game moves to a new turn or phase, and never goes back. */
  step: number;
  /** While there is a game, seat i here is seat i in the game. */
  seats: (SeatInfo | null)[];
  spectators: Spectator[];
  /** The host's token. The creator holds it before taking a seat. Null = the next to join hosts. */
  hostToken: string | null;
  config: GameConfig;
  /** Null in the lobby. A finished game stays until a rematch or a return to the lobby. */
  game: GameState | null;
  /** The finished tricks of this game, for the bots only. Never sent to anyone. */
  memory: BotMemory;
  timers: Timer[];
}

export function newRoom(code: string, hostToken: string): RoomState {
  return {
    code,
    version: 0,
    step: 0,
    seats: Array.from({ length: MAX_PLAYERS }, () => null),
    spectators: [],
    hostToken,
    config: { ...DEFAULT_CONFIG },
    game: null,
    memory: [],
    timers: [],
  };
}

/** Where a new person can sit: an empty seat, or else a bot's. Null if people have them all. */
export function openSeat(room: RoomState): SeatId | null {
  const empty = room.seats.findIndex((s) => s === null);
  const i = empty >= 0 ? empty : room.seats.findLastIndex((s) => s?.isBot);
  return i >= 0 ? (i as SeatId) : null;
}

export const BOT_NAMES = ['Falcon', 'Badger', 'Magpie', 'Otter', 'Lynx', 'Heron', 'Viper', 'Marten'];

export function seatOfToken(room: RoomState, token: string | null): SeatId | null {
  if (!token) return null;
  const i = room.seats.findIndex((s) => s?.token === token);
  return i >= 0 ? (i as SeatId) : null;
}
