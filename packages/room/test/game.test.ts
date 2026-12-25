import { describe, expect, it } from 'vitest';
import { handleAlarm, handleDisconnect, TIMEOUTS } from '../src/index.js';
import { reach, setup } from './helpers.js';

const at = (t: ReturnType<typeof setup>, phase: string) => t.playUntil(() => t.phase() === phase);

describe('starting', () => {
  it('needs the host, three players, and everyone present', () => {
    const t = setup();
    const sam = t.join('Sam', 'creator')!;
    const alex = t.join('Alex')!;
    expect(t.send(sam, { type: 'startGame' }).replies).toMatchObject([{ code: 'NOT_ENOUGH_PLAYERS' }]);
    const kim = t.join('Kim')!;
    expect(t.send(alex, { type: 'startGame' }).replies).toMatchObject([{ code: 'NOT_HOST' }]);
    handleDisconnect(t.room, kim, t.ctx);
    expect(t.send(sam, { type: 'startGame' }).replies).toMatchObject([{ code: 'PLAYER_AWAY' }]);
    t.join('Kim', kim);
    t.send(sam, { type: 'lobby.moveSeat', from: 2, to: 4 });
    t.send(sam, { type: 'lobby.setConfig', config: { wagering: false, discussionSec: null, turnTimerSec: 30 } });
    expect(t.send(sam, { type: 'startGame' }).events).toEqual([{ type: 'gameStarted' }]);
    expect(t.names()).toEqual(['Sam', 'Alex', 'Kim', null, null]);
    expect(t.view(kim)!.game).toMatchObject({ phase: 'roleReveal', config: { wagering: false, turnTimerSec: 30 }, you: { seat: 2 } });
    for (const type of ['startGame', 'backToLobby'] as const) expect(t.send(sam, { type }).replies).toMatchObject([{ code: 'NOT_NOW' }]);
    expect(t.send(sam, { type: 'lobby.kick', seat: 1 }).replies).toMatchObject([{ code: 'NOT_NOW' }]);
  });
});

describe('actions', () => {
  it('simultaneous ones from the same step all count; repeats and late ones are refused', () => {
    const t = setup();
    t.start(3);
    const step = t.room.step;
    expect(t.act(0, { type: 'ackRole' }, step).changed).toBe(true);
    expect(t.act(0, { type: 'ackRole' }, step).replies).toMatchObject([{ code: 'ALREADY_DONE' }]);
    t.act(1, { type: 'ackRole' }, step);
    t.act(2, { type: 'ackRole' }, step);
    expect(t.phase()).toBe('missionSelect');
    expect(t.act(2, { type: 'ackRole' }, step)).toMatchObject({ changed: false, resend: true, replies: [{ code: 'STALE' }] });
  });

  it('votes sent at the same moment all count', () => {
    const t = reach('vote', 3);
    const voting = t.room.step;
    for (const seat of [0, 1, 2]) {
      const [target] = t.view(t.token(seat))!.game!.you!.voteTargets;
      expect(t.act(seat, { type: 'castVote', targets: [target!] }, voting).changed).toBe(true);
    }
    expect(t.phase()).toBe('gameOver');
  });

  it("a connection dropping doesn't make anyone else's move late", () => {
    const t = setup();
    t.start(3);
    at(t, 'missionSelect');
    const leader = t.room.game!.leader;
    const step = t.room.step;
    handleDisconnect(t.room, t.token((leader + 1) % 3), t.ctx);
    const [missionId] = t.room.game!.missionOffer!;
    expect(t.act(leader, { type: 'chooseMission', missionId }, step).changed).toBe(true);
  });
});

describe('clock', () => {
  it('clears a finished trick after 4 seconds', () => {
    const t = setup();
    t.start();
    at(t, 'trickResult');
    const shown = t.ctx.now;
    expect(t.view('creator')!.deadline).toBe(shown + TIMEOUTS.trickResultMs);
    t.ctx.now = shown + TIMEOUTS.trickResultMs - 1;
    expect(handleAlarm(t.room, t.ctx).changed).toBe(false);
    t.wait();
    expect(t.view('creator')!.game).toMatchObject({ phase: 'missionSelect', trick: [], trickResult: null });
  });

  it('plays for someone who runs out of time, and does not restart the clock on a reconnect', () => {
    const t = setup();
    t.join('Sam', 'creator');
    t.send('creator', { type: 'lobby.setConfig', config: { wagering: true, discussionSec: 60, turnTimerSec: 30 } });
    t.join('Alex');
    t.join('Kim');
    t.send('creator', { type: 'startGame' });
    at(t, 'missionSelect');
    const deadline = t.view('creator')!.deadline;
    expect(deadline).toBe(t.ctx.now + 30_000);
    t.ctx.now += 10_000;
    handleDisconnect(t.room, t.token(1), t.ctx);
    t.join('Alex', t.token(1));
    expect(t.view('creator')!.deadline).toBe(deadline);
    t.wait();
    expect(t.phase()).toBe('playing');
    t.wait();
    expect(t.room.game!.trick).toHaveLength(1);
  });

  it('ends the discussion on time', () => {
    const t = reach('discussion');
    expect(t.view('creator')!.deadline).toBe(t.ctx.now + 180_000);
    t.wait();
    expect(t.phase()).toBe('vote');
  });
});

describe('away players', () => {
  it('the game waits, then a bot plays once the host says so, until the player returns', () => {
    const t = setup();
    t.start();
    at(t, 'playing');
    const seat = t.room.game!.turn;
    const token = t.token(seat);
    expect(t.send(t.room.hostToken, { type: 'seatToBot', seat }).replies).toMatchObject([{ code: 'NOT_NOW' }]);
    handleDisconnect(t.room, token, t.ctx);
    // If the host was the one who left, someone else takes over first.
    while (!t.room.seats.some((s) => s!.connected && s!.token === t.room.hostToken)) t.wait();
    const before = t.room.game!.trick.length;
    t.ctx.now += 10 * 60_000;
    handleAlarm(t.room, t.ctx);
    expect(t.room.game!.trick).toHaveLength(before);

    const hand = t.room.game!.seats[seat]!.hand;
    t.send(t.room.hostToken, { type: 'seatToBot', seat });
    expect(t.room.game!.seats[seat]).toMatchObject({ isBot: true, hand });
    t.wait();
    expect(t.room.game!.trick).toHaveLength(before + 1);

    t.join('ignored', token);
    expect(t.room.game!.seats[seat]!.isBot).toBe(false);
    expect(t.room.seats[seat]).toMatchObject({ connected: true });
    expect(t.names()).not.toContain('ignored');
  });

  it('leaving keeps the seat for the same token, and a game with one person and bots finishes', () => {
    const t = setup();
    t.start();
    for (const seat of [1, 2, 3]) {
      const token = t.token(seat);
      expect(t.send(token, { type: 'leave' }).kick).toEqual([token]);
      t.send('creator', { type: 'seatToBot', seat: seat as 1 | 2 | 3 });
    }
    at(t, 'gameOver');
    expect(t.names().slice(0, 4)).toEqual(['Sam', 'Alex', 'Kim', 'Lee']);
  });

  it('bots wait a random time that does not depend on the game', () => {
    const delays = new Set<number>();
    const t = setup();
    t.start();
    for (const seat of [1, 2, 3] as const) {
      handleDisconnect(t.room, t.token(seat), t.ctx);
      t.send('creator', { type: 'seatToBot', seat });
    }
    for (const timer of t.room.timers) if (timer.kind === 'bot') delays.add(timer.at - t.ctx.now);
    expect(delays.size).toBe(3);
    for (const d of delays) expect(d >= TIMEOUTS.botMinMs && d < TIMEOUTS.botMaxMs).toBe(true);
  });
});

describe('spectators', () => {
  it('see only public information, cannot act, and get a seat back in the lobby', () => {
    const t = setup();
    t.start(3);
    const max = t.join('Max')!;
    expect(t.view(max)).toMatchObject({ you: { seat: null, isHost: false }, spectators: ['Max'], game: { you: null } });
    expect(t.send(max, { type: 'game', step: t.room.step, action: { type: 'ackRole' } }).replies).toMatchObject([{ code: 'NOT_NOW' }]);
    at(t, 'gameOver');
    t.send('creator', { type: 'backToLobby' });
    expect(t.names()).toEqual(['Sam', 'Alex', 'Kim', 'Max', null]);
    expect(t.view(max)).toMatchObject({ you: { seat: 3 }, spectators: [], game: null });
  });
});

describe('rematch', () => {
  it('keeps seats and settings, and moves the start one seat left', () => {
    const t = setup();
    t.start();
    const first = t.room.game!.firstLeader;
    at(t, 'gameOver');
    const step = t.room.step;
    t.send('creator', { type: 'startGame' });
    expect(t.room.game).toMatchObject({ phase: 'roleReveal', firstLeader: (first + 1) % 4 });
    expect(t.room.step).toBeGreaterThan(step);
    expect(t.names()).toEqual(['Sam', 'Alex', 'Kim', 'Lee', null]);
  });
});

describe('bots', () => {
  it('one person and three bots finish a game and a rematch', () => {
    const t = setup();
    t.join('Sam', 'creator');
    for (let i = 0; i < 3; i++) t.send('creator', { type: 'lobby.addBot' });
    expect(t.view('creator')!.seats.map((s) => s && [s.name, s.isBot])).toEqual([['Sam', false], ['Falcon', true], ['Badger', true], ['Magpie', true], null]);
    for (let game = 0; game < 2; game++) {
      expect(t.send('creator', { type: 'startGame' }).replies).toEqual([]);
      expect(t.room.memory).toEqual([]);
      at(t, 'gameOver');
      expect(t.room.memory).toHaveLength(t.room.game!.tricksPlayed);
    }
    // The bots' memory is a trick history, which nobody may be sent.
    expect(JSON.stringify(t.view('creator'))).not.toContain('memory');
  });

  it('give up their seat to people in the lobby, never become host, and stay bots', () => {
    const t = setup();
    const sam = t.join('Sam', 'creator');
    for (let i = 0; i < 4; i++) t.send(sam, { type: 'lobby.addBot' });
    expect(t.send(sam, { type: 'lobby.addBot' }).replies).toMatchObject([{ code: 'ROOM_FULL' }]);
    t.join('Alex');
    expect(t.names()).toEqual(['Sam', 'Falcon', 'Badger', 'Magpie', 'Alex']);
    t.send(sam, { type: 'lobby.kick', seat: 1 });
    t.send(sam, { type: 'startGame' });
    const max = t.join('Max')!;
    expect(t.send(sam, { type: 'seatToBot', seat: 1 }).replies).toMatchObject([{ code: 'NOT_NOW' }]);
    at(t, 'gameOver');
    t.send(sam, { type: 'lobby.addBot' });
    t.send(sam, { type: 'backToLobby' });
    expect(t.view(max)!.you.seat).toBe(4);
    t.send(sam, { type: 'leave' });
    expect(t.hostName()).toBe('Alex');
  });
});
