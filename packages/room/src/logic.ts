import { applyAction, applyTimeout, botAction, MIN_PLAYERS, newGame, remember, SEED_WORDS, setBot, viewFor, waitingOn } from '@inside-job/engine';
import type { ApplyResult, SeatId } from '@inside-job/engine';
import { sanitizeNickname } from '@inside-job/protocol';
import type { ClientMessage, ErrorCode, PlayerView, RoomEvent, ServerMessage } from '@inside-job/protocol';
import { BOT_NAMES, openSeat, seatOfToken } from './state.js';
import type { RoomState, SeatInfo, Timer } from './state.js';

export const TIMEOUTS = {
  /** How long the host can be gone before another connected player takes over. */
  hostMigrateMs: 60_000,
  /** The room is deleted after this long without activity. */
  expiryMs: 24 * 60 * 60 * 1000,
  /** How long a finished trick stays on the table. */
  trickResultMs: 4_000,
  /** A bot's delay is random in this range, and never depends on its role or cards. */
  botMinMs: 700,
  botMaxMs: 1_400,
};

export const MAX_SPECTATORS = 10;

export interface Ctx {
  now: number;
  /** Multiplier for every timeout; 1 in production. */
  timerScale: number;
  newToken: () => string;
  /** 32 bits from a cryptographic source. */
  random32: () => number;
}

/** What a handler wants the Durable Object to do. */
export interface Effects {
  /** Whether room state changed (persist, then broadcast). */
  changed: boolean;
  /** For everyone in the room. */
  events: RoomEvent[];
  /** Messages for the socket that sent the request, and nobody else. */
  replies: ServerMessage[];
  /** Send the requester the current state again: they acted on an old one. */
  resend: boolean;
  /** Token to attach to the requesting socket (after hello). */
  attachToken?: string;
  /** Tokens whose sockets must be told and closed. */
  kick: string[];
  /** The room expired: wipe storage and close everything. */
  deleteRoom: boolean;
}

const fx = (): Effects => ({ changed: false, events: [], replies: [], resend: false, kick: [], deleteRoom: false });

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

// ---------------------------------------------------------------------------------------------
// Deadlines

/** How long the current turn or phase may last, or null for no limit. */
function phaseLimitMs(room: RoomState): number | null {
  const sec = (s: number | null) => (s === null ? null : s * 1000);
  switch (room.game?.phase) {
    case 'trickResult':
      return TIMEOUTS.trickResultMs;
    case 'discussion':
      return sec(room.game.config.discussionSec);
    case 'missionSelect':
    case 'playing':
    case 'vote':
      return sec(room.game.config.turnTimerSec);
    default:
      return null;
  }
}

/** The deadlines for the current state. Ones already running for this step keep their time. */
function timersFor(room: RoomState, ctx: Ctx): Timer[] {
  const timers: Timer[] = [{ kind: 'expiry', at: ctx.now + scaled(TIMEOUTS.expiryMs, ctx) }];

  // Runs while someone is here to take over from a missing host.
  if (!hostPresent(room) && room.seats.some((s) => s?.connected)) {
    timers.push(room.timers.find((t) => t.kind === 'hostMigrate') ?? { kind: 'hostMigrate', at: ctx.now + scaled(TIMEOUTS.hostMigrateMs, ctx) });
  }

  const { game, step } = room;
  const limit = phaseLimitMs(room);
  if (limit !== null) {
    timers.push(room.timers.find((t) => t.kind === 'phase' && t.step === step) ?? { kind: 'phase', step, at: ctx.now + scaled(limit, ctx) });
  }
  for (const seat of game ? waitingOn(game) : []) {
    if (!game!.seats[seat]!.isBot) continue;
    const delay = TIMEOUTS.botMinMs + (ctx.random32() % (TIMEOUTS.botMaxMs - TIMEOUTS.botMinMs));
    timers.push(room.timers.find((t) => t.kind === 'bot' && t.seat === seat && t.step === step) ?? { kind: 'bot', seat, step, at: ctx.now + scaled(delay, ctx) });
  }
  return timers;
}

/** Finish a change: bump the version, seat anyone waiting, and recompute the deadlines. */
function commit(room: RoomState, ctx: Ctx, out: Effects): Effects {
  out.changed = true;
  room.version += 1;
  if (!room.game) {
    for (let seat = openSeat(room); seat !== null && room.spectators.length > 0; seat = openSeat(room)) {
      room.seats[seat] = { ...room.spectators.shift()!, connected: true, isBot: false };
    }
  }
  room.timers = timersFor(room, ctx);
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

/** Run the deadlines that are due. Alarms can fire twice, so one that isn't due does nothing. */
export function handleAlarm(room: RoomState, ctx: Ctx): Effects {
  const out = fx();
  // Each pass handles one deadline and then recomputes them; new ones are always in the future.
  for (;;) {
    const due = room.timers.filter((t) => t.at <= ctx.now).sort((a, b) => a.at - b.at)[0];
    if (!due) return out;
    if (due.kind === 'expiry') return { ...out, deleteRoom: true };
    room.timers = room.timers.filter((t) => t !== due);
    if (due.kind === 'hostMigrate') migrateHost(room, out);
    if (due.kind === 'phase') setGame(room, applyTimeout(room.game!), out);
    if (due.kind === 'bot') {
      const action = botAction(viewFor(room.game!, due.seat), room.memory, ctx.random32());
      if (action) setGame(room, applyAction(room.game!, due.seat, action), out);
    }
    commit(room, ctx, out);
  }
}

// ---------------------------------------------------------------------------------------------
// Game

/** Take the engine's result as the new game state. Returns the error reply if it refused. */
function setGame(room: RoomState, r: ApplyResult, out: Effects): Effects | null {
  if (!r.ok) return err(r.error.code, r.error.message);
  if (r.state.phase !== room.game!.phase || r.state.turn !== room.game!.turn) room.step += 1;
  room.game = r.state;
  if (r.events.some((e) => e.type === 'trickResolved')) room.memory = remember(room.memory, viewFor(r.state, 'spectator'));
  out.events.push(...r.events);
  out.changed = true;
  return null;
}

/** Start from the lobby, or a rematch with the same seats and settings. */
function startGame(room: RoomState, ctx: Ctx, out: Effects): Effects {
  const previous = room.game;
  if (previous && previous.phase !== 'gameOver') return err('NOT_NOW', 'A game is already running');
  const players = room.seats.filter((s): s is SeatInfo => s !== null);
  if (players.length < MIN_PLAYERS) return err('NOT_ENOUGH_PLAYERS', `You need at least ${MIN_PLAYERS} players`);
  const bots = players.map((p, i) => p.isBot || (previous?.seats[i]!.isBot ?? false));
  const away = players.find((p, i) => !p.connected && !bots[i]);
  if (away) return err('PLAYER_AWAY', `${away.name} is away`);

  // Close up empty seats, so that room seats and game seats are the same.
  room.seats = room.seats.map((_, i) => players[i] ?? null);
  room.game = newGame({
    bots,
    config: room.config,
    seed: Array.from({ length: SEED_WORDS }, () => ctx.random32()),
    ...(previous ? { dealer: previous.firstLeader } : {}),
  });
  room.memory = [];
  room.step += 1;
  out.events.push({ type: 'gameStarted' });
  out.changed = true;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Messages

export function handleMessage(room: RoomState, token: string | null, msg: ClientMessage, ctx: Ctx): Effects {
  const out = msg.type === 'hello' ? hello(room, token, msg, ctx) : act(room, token, msg, ctx);
  return out.changed ? commit(room, ctx, out) : out;
}

function hello(room: RoomState, current: string | null, msg: Extract<ClientMessage, { type: 'hello' }>, ctx: Ctx): Effects {
  const name = sanitizeNickname(msg.nickname);
  if (!name) return err('BAD_NICKNAME', 'Pick a nickname (1–16 characters)');
  const out = fx();
  const welcome = (token: string) => {
    out.changed = true;
    out.attachToken = token;
    out.replies.push({ type: 'welcome', playerToken: token, seat: seatOfToken(room, token) });
    return out;
  };
  // A socket that already has a place keeps it, whatever token it sends.
  if (room.spectators.some((s) => s.token === current)) return welcome(current!);
  const claimed = seatOfToken(room, current) !== null ? current : (msg.playerToken ?? null);

  const seat = seatOfToken(room, claimed);
  if (seat !== null) {
    const info = room.seats[seat]!;
    info.connected = true;
    if (!room.game) info.name = name;
    // Back at the table: take over from the bot.
    else if (room.game.seats[seat]!.isBot) setGame(room, setBot(room.game, seat, false), out);
    return welcome(claimed!);
  }

  if (room.game) {
    if (room.spectators.length >= MAX_SPECTATORS) return err('ROOM_FULL', 'This room is full');
    const token = ctx.newToken();
    room.spectators.push({ name, token });
    return welcome(token);
  }

  const free = openSeat(room);
  if (free === null) return err('ROOM_FULL', 'This room is full');
  // The creator's token comes from POST /api/rooms. Any other unknown token is replaced.
  const token = claimed !== null && claimed === room.hostToken ? claimed : ctx.newToken();
  room.seats[free] = { name, token, connected: true, isBot: false };
  room.hostToken ??= token;
  return welcome(token);
}

function act(room: RoomState, token: string | null, msg: Exclude<ClientMessage, { type: 'hello' }>, ctx: Ctx): Effects {
  const out = fx();
  const seat = seatOfToken(room, token);
  if (seat === null) {
    if (!room.spectators.some((s) => s.token === token)) return err('NOT_JOINED', 'Say hello first');
    if (msg.type !== 'leave') return err('NOT_NOW', "You're watching this game");
    room.spectators = room.spectators.filter((s) => s.token !== token);
    out.kick.push(token!);
    out.changed = true;
    return out;
  }
  const isHost = room.hostToken === token;

  if (msg.type === 'leave') {
    const passedOn = isHost && migrateHost(room, out);
    if (room.game) {
      // The seat waits, as for any lost connection. The same token can come back to it.
      room.seats[seat]!.connected = false;
    } else {
      if (isHost && !passedOn) room.hostToken = null;
      room.seats[seat] = null;
    }
    out.kick.push(token!);
    out.changed = true;
    return out;
  }

  if (msg.type === 'game') {
    if (!room.game) return err('NOT_NOW', 'No game is running');
    if (msg.step !== room.step) return { ...err('STALE', 'The game has moved on'), resend: true };
    return setGame(room, applyAction(room.game, seat, msg.action), out) ?? out;
  }

  if (!isHost) return err('NOT_HOST', 'Only the host can do that');
  const inLobby = room.game === null;
  switch (msg.type) {
    case 'lobby.addBot': {
      if (!inLobby) return err('NOT_NOW', 'Not during a game');
      const free = room.seats.findIndex((s) => s === null);
      if (free < 0) return err('ROOM_FULL', 'All the seats are taken');
      const name = BOT_NAMES.find((n) => !room.seats.some((s) => s?.name === n))!;
      room.seats[free] = { name, token: ctx.newToken(), connected: false, isBot: true };
      break;
    }
    case 'lobby.kick': {
      const target = room.seats[msg.seat];
      if (!inLobby) return err('NOT_NOW', 'Not during a game');
      if (!target) return out;
      if (msg.seat === seat) return err('NOT_NOW', "You can't kick yourself");
      room.seats[msg.seat] = null;
      out.kick.push(target.token);
      break;
    }
    case 'lobby.moveSeat': {
      if (!inLobby) return err('NOT_NOW', 'Not during a game');
      const { from, to } = msg;
      [room.seats[from], room.seats[to]] = [room.seats[to] ?? null, room.seats[from] ?? null];
      break;
    }
    case 'lobby.setConfig':
      if (!inLobby) return err('NOT_NOW', 'Not during a game');
      room.config = { ...msg.config };
      break;
    case 'startGame':
      return startGame(room, ctx, out);
    case 'backToLobby':
      if (room.game?.phase !== 'gameOver') return err('NOT_NOW', "The game isn't over");
      room.game = null;
      room.memory = [];
      room.step += 1;
      break;
    case 'seatToBot': {
      const target = room.seats[msg.seat];
      if (!room.game || !target || target.connected || target.isBot) return err('NOT_NOW', 'Only for a player who is away during a game');
      setGame(room, setBot(room.game, msg.seat, true), out);
      break;
    }
  }
  out.changed = true;
  return out;
}

/** A socket for `token` closed and no other socket for it remains. */
export function handleDisconnect(room: RoomState, token: string, ctx: Ctx): Effects {
  const seat = seatOfToken(room, token);
  if (seat !== null) {
    if (!room.seats[seat]!.connected) return fx();
    room.seats[seat]!.connected = false;
  } else {
    if (!room.spectators.some((s) => s.token === token)) return fx();
    room.spectators = room.spectators.filter((s) => s.token !== token);
  }
  return commit(room, ctx, fx());
}

// ---------------------------------------------------------------------------------------------
// Views

/** What the holder of `token` may see, or null if they aren't in the room. Built field by field. */
export function buildView(room: RoomState, token: string | null, now: number): PlayerView | null {
  const you = seatOfToken(room, token);
  if (you === null && !room.spectators.some((s) => s.token === token)) return null;
  return {
    code: room.code,
    version: room.version,
    step: room.step,
    seats: room.seats.map((s, i) => (s ? { seat: i as SeatId, name: s.name, connected: s.connected, isBot: s.isBot, isHost: s.token === room.hostToken } : null)),
    you: { seat: you, isHost: you !== null && room.hostToken === token },
    spectators: room.spectators.map((s) => s.name),
    config: { wagering: room.config.wagering, discussionSec: room.config.discussionSec, turnTimerSec: room.config.turnTimerSec },
    game: room.game ? viewFor(room.game, you ?? 'spectator') : null,
    deadline: room.timers.find((t) => t.kind === 'phase')?.at ?? null,
    serverNow: now,
  };
}
