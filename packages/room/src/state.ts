import { MAX_PLAYERS } from '@inside-job/engine';
import type { SeatId } from '@inside-job/engine';

export interface SeatInfo {
  name: string;
  /** Secret. Whoever holds it owns the seat; it never goes into a view or an event. */
  token: string;
  connected: boolean;
}

/** One pending deadline. The Durable Object has a single alarm, set to the earliest of these. */
export interface Timer {
  at: number;
  kind: 'hostMigrate' | 'expiry';
}

export interface RoomState {
  code: string;
  /** Bumps on every change that is broadcast. */
  version: number;
  status: 'lobby';
  seats: (SeatInfo | null)[];
  /** The host's token. The creator holds it before taking a seat. Null = the next to join hosts. */
  hostToken: string | null;
  timers: Timer[];
}

export function newRoom(code: string, hostToken: string): RoomState {
  return {
    code,
    version: 0,
    status: 'lobby',
    seats: Array.from({ length: MAX_PLAYERS }, () => null),
    hostToken,
    timers: [],
  };
}

export function seatOfToken(room: RoomState, token: string | null): SeatId | null {
  if (!token) return null;
  const i = room.seats.findIndex((s) => s?.token === token);
  return i >= 0 ? (i as SeatId) : null;
}
