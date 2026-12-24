import type { SeatId } from '@inside-job/engine';
import { sanitizeNickname } from '@inside-job/protocol';
import type { ClientMessage, ErrorCode, PlayerView, RoomEvent, ServerMessage } from '@inside-job/protocol';
import { seatOfToken } from './state.js';
import type { RoomState, Timer } from './state.js';

export const TIMEOUTS = {
  /** How long the host can be gone before another connected player takes over. */
  hostMigrateMs: 60_000,
  /** The room is deleted after this long without activity. */
  expiryMs: 24 * 60 * 60 * 1000,
};

export interface Ctx {
  now: number;
  /** Multiplier for every timeout; 1 in production. */
  timerScale: number;
  newToken: () => string;
}

/** What a handler wants the Durable Object to do. */
export interface Effects {
  /** Whether room state changed (persist, then broadcast). */
  changed: boolean;
  events: RoomEvent[];
  /** Messages for the socket that sent the request, and nobody else. */
  replies: ServerMessage[];
  /** Token to attach to the requesting socket (after hello). */
  attachToken?: string;
  /** Tokens whose sockets must be told and closed. */
  kick: string[];
  /** The room expired: wipe storage and close everything. */
  deleteRoom: boolean;
}

const fx = (): Effects => ({ changed: false, events: [], replies: [], kick: [], deleteRoom: false });

function err(code: ErrorCode, message: string): Effects {
  return { ...fx(), replies: [{ type: 'error', code, message }] };
}

const scaled = (ms: number, ctx: Ctx) => Math.max(1, Math.round(ms * ctx.timerScale));

function hostPresent(room: RoomState): boolean {
  const seat = seatOfToken(room, room.hostToken);
  return seat !== null && room.seats[seat]!.connected;
}

/** Pass host to the next connected player after the current host, in seat order. */
function migrateHost(room: RoomState, out: Effects): boolean {
  const from = seatOfToken(room, room.hostToken) ?? -1;
  for (let k = 1; k <= room.seats.length; k++) {
    const i = (from + k) % room.seats.length;
    const s = room.seats[i];
    if (s?.connected && s.token !== room.hostToken) {
      room.hostToken = s.token;
      out.events.push({ type: 'hostChanged', seat: i as SeatId });
      return true;
    }
  }
  return false;
}

/** Finish a change: bump the version, push expiry back and recompute the other deadlines. */
function commit(room: RoomState, ctx: Ctx, out: Effects): Effects {
  out.changed = true;
  room.version += 1;
  const timers: Timer[] = [{ kind: 'expiry', at: ctx.now + scaled(TIMEOUTS.expiryMs, ctx) }];
  // Runs while someone is here to take over from a missing host, keeping the original deadline.
  if (!hostPresent(room) && room.seats.some((s) => s?.connected)) {
    timers.push(room.timers.find((t) => t.kind === 'hostMigrate') ?? { kind: 'hostMigrate', at: ctx.now + scaled(TIMEOUTS.hostMigrateMs, ctx) });
  }
  room.timers = timers;
  return out;
}

/** Set up the deadlines of a room that was just created. */
export function initRoom(room: RoomState, ctx: Ctx): void {
  commit(room, ctx, fx());
}

/** When the Durable Object's alarm should fire. */
export function nextAlarm(room: RoomState): number {
  return Math.min(...room.timers.map((t) => t.at));
}

export function handleMessage(room: RoomState, token: string | null, msg: ClientMessage, ctx: Ctx): Effects {
  const out = msg.type === 'hello' ? hello(room, token, msg, ctx) : act(room, token, msg);
  return out.changed ? commit(room, ctx, out) : out;
}

function hello(room: RoomState, current: string | null, msg: Extract<ClientMessage, { type: 'hello' }>, ctx: Ctx): Effects {
  const name = sanitizeNickname(msg.nickname);
  if (!name) return err('BAD_NICKNAME', 'Pick a nickname (1–16 characters)');
  const out = fx();
  // A socket that already has a seat keeps it, whatever token it sends.
  const claimed = seatOfToken(room, current) !== null ? current : (msg.playerToken ?? null);

  let seat = seatOfToken(room, claimed);
  let token = claimed;
  if (seat !== null) {
    const info = room.seats[seat]!;
    info.connected = true;
    info.name = name;
  } else {
    const free = room.seats.findIndex((s) => s === null);
    if (free < 0) return err('ROOM_FULL', 'This room is full');
    // The creator's token comes from POST /api/rooms. Any other unknown token is replaced.
    token = claimed !== null && claimed === room.hostToken ? claimed : ctx.newToken();
    seat = free as SeatId;
    room.seats[free] = { name, token, connected: true };
    room.hostToken ??= token;
  }
  out.changed = true;
  out.attachToken = token!;
  out.replies.push({ type: 'welcome', playerToken: token!, seat });
  return out;
}

function act(room: RoomState, token: string | null, msg: Exclude<ClientMessage, { type: 'hello' }>): Effects {
  const seat = seatOfToken(room, token);
  if (seat === null) return err('NOT_JOINED', 'Say hello first');
  const out = fx();
  const isHost = room.hostToken === token;

  if (msg.type === 'leave') {
    if (isHost && !migrateHost(room, out)) room.hostToken = null;
    room.seats[seat] = null;
    out.kick.push(token!);
    out.changed = true;
    return out;
  }

  if (!isHost) return err('NOT_HOST', 'Only the host can do that');
  switch (msg.type) {
    case 'lobby.kick': {
      const target = room.seats[msg.seat];
      if (!target) return out;
      if (msg.seat === seat) return err('NOT_NOW', "You can't kick yourself");
      room.seats[msg.seat] = null;
      out.kick.push(target.token);
      break;
    }
    case 'lobby.moveSeat': {
      const { from, to } = msg;
      [room.seats[from], room.seats[to]] = [room.seats[to] ?? null, room.seats[from] ?? null];
      break;
    }
  }
  out.changed = true;
  return out;
}

/** A socket for `token` closed and no other socket for it remains. */
export function handleDisconnect(room: RoomState, token: string, ctx: Ctx): Effects {
  const seat = seatOfToken(room, token);
  if (seat === null || !room.seats[seat]!.connected) return fx();
  room.seats[seat]!.connected = false;
  return commit(room, ctx, fx());
}

/** Run the deadlines that are due. Alarms can fire twice, so one that isn't due does nothing. */
export function handleAlarm(room: RoomState, ctx: Ctx): Effects {
  const out = fx();
  const due = (kind: Timer['kind']) => room.timers.some((t) => t.kind === kind && t.at <= ctx.now);
  if (due('expiry')) return { ...out, deleteRoom: true };
  if (due('hostMigrate') && migrateHost(room, out)) return commit(room, ctx, out);
  return out;
}

/** What the player holding `token` may see, or null if they have no seat. Built field by field. */
export function buildView(room: RoomState, token: string | null): PlayerView | null {
  const you = seatOfToken(room, token);
  if (you === null) return null;
  return {
    code: room.code,
    version: room.version,
    phase: room.status,
    seats: room.seats.map((s, i) => (s ? { seat: i as SeatId, name: s.name, connected: s.connected, isHost: s.token === room.hostToken } : null)),
    you: { seat: you, isHost: room.hostToken === token },
  };
}
