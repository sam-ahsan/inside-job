import { describe, expect, it } from 'vitest';
import type { ClientMessage } from '@inside-job/protocol';
import { buildView, handleAlarm, handleDisconnect, handleMessage, initRoom, newRoom, nextAlarm, TIMEOUTS } from '../src/index.js';
import type { Ctx } from '../src/index.js';

function setup() {
  let n = 0;
  const ctx: Ctx = { now: 1000, timerScale: 1, newToken: () => `token-${++n}` };
  const room = newRoom('ABCDE', 'creator');
  initRoom(room, ctx);
  const send = (token: string | null, msg: ClientMessage) => handleMessage(room, token, msg, ctx);
  const join = (nickname: string, playerToken?: string) => send(null, { type: 'hello', nickname, playerToken }).attachToken ?? null;
  const names = () => room.seats.map((s) => s?.name ?? null);
  const hostName = () => room.seats.find((s) => s?.token === room.hostToken)?.name;
  return { ctx, room, send, join, names, hostName };
}

describe('joining', () => {
  it('seats players in order and gives the creator host rights whenever they arrive', () => {
    const t = setup();
    t.join('Alex');
    t.join('Sam', 'creator');
    expect(t.names()).toEqual(['Alex', 'Sam', null, null, null]);
    expect(t.hostName()).toBe('Sam');
  });

  it('a token returns to its seat; the same name does not', () => {
    const t = setup();
    const alex = t.join('Alex')!;
    handleDisconnect(t.room, alex, t.ctx);
    expect(t.join('Alex')).not.toBe(alex);
    expect(t.join('Alex', alex)).toBe(alex);
    expect(t.names()).toEqual(['Alex', 'Alex', null, null, null]);
  });

  it('replaces an unknown token instead of trusting it', () => {
    const t = setup();
    expect(t.join('Alex', 'made-up')).toBe('token-1');
  });

  it('a seated socket cannot take a second seat', () => {
    const t = setup();
    const alex = t.join('Alex');
    t.send(alex, { type: 'hello', nickname: 'Alex', playerToken: 'made-up' });
    expect(t.names()).toEqual(['Alex', null, null, null, null]);
  });

  it('refuses a sixth player', () => {
    const t = setup();
    for (const n of ['A', 'B', 'C', 'D', 'E']) t.join(n);
    expect(t.send(null, { type: 'hello', nickname: 'F' }).replies).toMatchObject([{ code: 'ROOM_FULL' }]);
  });
});

describe('host', () => {
  it('passes on when the host leaves, and to the next arrival if nobody is left', () => {
    const t = setup();
    const sam = t.join('Sam', 'creator');
    const alex = t.join('Alex');
    expect(t.send(sam, { type: 'leave' }).events).toEqual([{ type: 'hostChanged', seat: 1 }]);
    expect(t.hostName()).toBe('Alex');
    t.send(alex, { type: 'leave' });
    t.join('Kim');
    expect(t.hostName()).toBe('Kim');
  });

  it('passes on after a minute away, but not if the host returns', () => {
    const t = setup();
    const sam = t.join('Sam', 'creator')!;
    t.join('Alex');
    handleDisconnect(t.room, sam, t.ctx);
    const deadline = nextAlarm(t.room);
    expect(deadline).toBe(1000 + TIMEOUTS.hostMigrateMs);

    t.join('Sam', sam);
    t.ctx.now = deadline;
    expect(handleAlarm(t.room, t.ctx).changed).toBe(false);
    expect(t.hostName()).toBe('Sam');

    handleDisconnect(t.room, sam, t.ctx);
    t.ctx.now = nextAlarm(t.room);
    handleAlarm(t.room, t.ctx);
    expect(t.hostName()).toBe('Alex');
  });

  it('passes on if the creator never shows up', () => {
    const t = setup();
    t.join('Alex');
    t.ctx.now = nextAlarm(t.room);
    handleAlarm(t.room, t.ctx);
    expect(t.hostName()).toBe('Alex');
  });

  it('only the host can kick or move seats, and cannot kick themselves', () => {
    const t = setup();
    const sam = t.join('Sam', 'creator');
    const alex = t.join('Alex');
    expect(t.send(alex, { type: 'lobby.kick', seat: 0 }).replies).toMatchObject([{ code: 'NOT_HOST' }]);
    expect(t.send(sam, { type: 'lobby.kick', seat: 0 }).replies).toMatchObject([{ code: 'NOT_NOW' }]);
    t.send(sam, { type: 'lobby.moveSeat', from: 1, to: 3 });
    expect(t.names()).toEqual(['Sam', null, null, 'Alex', null]);
    expect(t.send(sam, { type: 'lobby.kick', seat: 3 }).kick).toEqual([alex]);
    expect(t.names()).toEqual(['Sam', null, null, null, null]);
  });
});

describe('expiry', () => {
  it('deletes the room 24 hours after the last activity, and never early', () => {
    const t = setup();
    t.ctx.now += 5_000;
    t.join('Sam', 'creator');
    const at = nextAlarm(t.room);
    expect(at).toBe(6_000 + TIMEOUTS.expiryMs);
    t.ctx.now = at - 1;
    expect(handleAlarm(t.room, t.ctx).deleteRoom).toBe(false);
    t.ctx.now = at;
    expect(handleAlarm(t.room, t.ctx).deleteRoom).toBe(true);
  });
});

describe('views', () => {
  it('never contain a token', () => {
    const t = setup();
    const sam = t.join('Sam', 'creator');
    const alex = t.join('Alex');
    for (const token of [sam, alex]) {
      const json = JSON.stringify(buildView(t.room, token));
      expect(json).not.toContain('creator');
      expect(json).not.toContain('token');
    }
    expect(buildView(t.room, 'stranger')).toBeNull();
  });
});
