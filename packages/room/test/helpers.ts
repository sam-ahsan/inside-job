import { randomAction } from '@inside-job/engine';
import type { Action, SeatId } from '@inside-job/engine';
import type { ClientMessage } from '@inside-job/protocol';
import { buildView, handleAlarm, handleMessage, initRoom, newRoom, nextAlarm } from '../src/index.js';
import type { Ctx } from '../src/index.js';

export function setup(seed = 12345) {
  let n = 0;
  let r = seed;
  const random32 = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) >>> 8;
  const ctx: Ctx = { now: 1000, timerScale: 1, newToken: () => `token-${++n}`, random32 };
  const room = newRoom('ABCDE', 'creator');
  initRoom(room, ctx);
  const send = (token: string | null, msg: ClientMessage) => handleMessage(room, token, msg, ctx);
  const join = (nickname: string, playerToken?: string) => send(null, { type: 'hello', nickname, playerToken }).attachToken ?? null;
  const names = () => room.seats.map((s) => s?.name ?? null);
  const hostName = () => room.seats.find((s) => s?.token === room.hostToken)?.name;
  const view = (token: string | null) => buildView(room, token, ctx.now);
  const token = (seat: number) => room.seats[seat]!.token;
  const act = (seat: number, action: Action, step = room.step) => send(token(seat), { type: 'game', step, action });

  /** Sit down `players` people, the first of them hosting, and start. */
  const start = (players = 4) => {
    for (let i = 0; i < players; i++) join(['Sam', 'Alex', 'Kim', 'Lee', 'Max'][i]!, i === 0 ? 'creator' : undefined);
    send('creator', { type: 'startGame' });
  };
  /** Let the next deadline pass. */
  const wait = () => {
    ctx.now = nextAlarm(room);
    return handleAlarm(room, ctx);
  };
  /** Play randomly until `done`, with people acting at once and the clock moving only when nobody can. */
  const playUntil = (done: () => boolean) => {
    for (let i = 0; !done(); i++) {
      if (i > 500) throw new Error(`stuck in ${room.game?.phase}`);
      const moves = room.seats.flatMap((s, seat) => {
        if (!s?.connected) return [];
        const action = randomAction(view(s.token)!.game!, (k) => random32() % k);
        return action ? [{ seat: seat as SeatId, action }] : [];
      });
      if (moves[0]) act(moves[0].seat, moves[0].action);
      else wait();
    }
  };
  const phase = () => room.game?.phase ?? 'lobby';
  return { ctx, room, send, join, names, hostName, view, token, act, start, wait, playUntil, phase };
}

/** A game that has got as far as `phase`. The Insider can win early, so this tries several deals. */
export function reach(phase: 'discussion' | 'vote', players = 4) {
  for (let seed = 1; seed < 100; seed++) {
    const t = setup(seed);
    t.start(players);
    t.playUntil(() => t.phase() === phase || t.phase() === 'gameOver');
    if (t.phase() === phase) return t;
  }
  throw new Error(`no game reached ${phase}`);
}
