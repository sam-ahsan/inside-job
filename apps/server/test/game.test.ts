import { env } from 'cloudflare:workers';
import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { randomAction } from '@inside-job/engine';
import type { RoomState } from '@inside-job/room';
import { createRoom, TestClient } from './client.js';

const randomInt = (n: number) => Math.floor(Math.random() * n);
const NAMES = ['Sam', 'Alex', 'Kim', 'Lee'];

async function startGame() {
  const { code, playerToken } = await createRoom();
  const clients: TestClient[] = [];
  const tokens: string[] = [];
  for (const [i, name] of NAMES.entries()) {
    const c = await TestClient.connect(code);
    const w = await c.hello(name, i === 0 ? playerToken : undefined);
    if (w.type !== 'welcome') throw new Error('no welcome');
    clients.push(c);
    tokens.push(w.playerToken);
  }
  clients[0]!.send({ type: 'startGame' });
  for (const c of clients) await c.until((x) => x.view?.game);
  return { code, clients, tokens };
}

/** What must be the same after a reconnect: everything but presence, clocks and versions. */
const memory = (c: TestClient) => JSON.stringify([c.view!.step, c.view!.you, c.view!.game]);

/** Skip ahead: make the coming trick the last one, with nobody close to an early win. */
async function skipToLastTrick(code: string) {
  await runInDurableObject(env.ROOMS.getByName(code), (_, state) => {
    const { json } = state.storage.sql.exec<{ json: string }>('SELECT json FROM room').one();
    const room = JSON.parse(json) as RoomState;
    room.game!.tricksPlayed = 9;
    room.game!.completedMissions = [];
    for (const s of room.game!.seats) s.intel = 1;
    state.storage.sql.exec('UPDATE room SET json = ?', JSON.stringify(room));
  });
}

/** Play until everyone sees the end. `onPhase` runs the first time each phase comes up. */
async function playOut(clients: TestClient[], onPhase?: (phase: string) => Promise<void>) {
  // The server allows each socket 10 messages a second.
  const nextSend = clients.map(() => 0);
  const seen = new Set<string>();
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    const step = Math.max(...clients.map((c) => c.view!.step));
    for (const c of clients) await c.until((x) => x.view!.step >= step);
    const { phase } = clients[0]!.view!.game!;
    if (!seen.has(phase) && clients.every((c) => c.view!.game!.phase === phase)) {
      seen.add(phase);
      await onPhase?.(phase);
    }
    if (clients.every((c) => c.view!.game!.phase === 'gameOver')) return seen;
    let acted = false;
    for (const [i, c] of clients.entries()) {
      const { step: at, game, version } = c.view!;
      const action = randomAction(game!, randomInt);
      if (!action) continue;
      acted = true;
      await new Promise((r) => setTimeout(r, nextSend[i]! - Date.now()));
      nextSend[i] = Date.now() + 110;
      const errors = c.errors().length;
      c.send({ type: 'game', step: at, action });
      await c.until((x) => x.view!.version > version || x.errors().length > errors);
    }
    if (!acted) await clients[0]!.until((x) => x.view!.step > step || x.view!.game!.phase === 'gameOver');
  }
  throw new Error('the game did not finish');
}

it('plays a full game, restarting the object and reconnecting a player in every phase', async () => {
  const { code, clients, tokens } = await startGame();
  const seen = await playOut(clients, async (phase) => {
    // A finished trick moves on by itself within milliseconds here, so there is nothing to compare.
    const timed = phase === 'trickResult';
    if (phase === 'missionSelect') await skipToLastTrick(code);
    await evictDurableObject(env.ROOMS.getByName(code));
    for (const i of [0, 1, 2, 3]) {
      const before = memory(clients[i]!);
      const own = clients[i]!.view!.game!.you;
      clients[i]!.close();
      const again = await TestClient.connect(code);
      expect(await again.hello(NAMES[i]!, tokens[i])).toMatchObject({ type: 'welcome', seat: i });
      await again.until((c) => c.view);
      if (!timed && phase !== 'missionSelect') expect(memory(again)).toBe(before);
      if (phase === 'missionSelect') expect(again.view!.game!.you).toEqual(own);
      clients[i] = again;
    }
  });
  expect([...seen].sort()).toEqual(['discussion', 'gameOver', 'missionSelect', 'playing', 'roleReveal', 'trickResult', 'vote']);
});

it('never sends a player anything secret, in views, events or errors', async () => {
  const { clients, tokens } = await startGame();
  const hands = clients.map((c) => c.view!.game!.you!.hand);
  // Before any card is played, no other player's card appears anywhere in the raw traffic.
  for (const [i, c] of clients.entries()) {
    const raw = c.raw.join();
    for (const [j, hand] of hands.entries()) if (i !== j) for (const card of hand) expect(raw).not.toContain(`"${card}"`);
  }
  await playOut(clients);
  for (const [i, c] of clients.entries()) {
    const raw = c.raw.join();
    for (const [j, token] of tokens.entries()) if (i !== j) expect(raw).not.toContain(token);
    expect(raw).not.toMatch(/"(rng|seed|missionDeck|discardedMissions)"/);
    // Until the game is over, a role shows only for yourself or someone publicly revealed.
    for (const m of c.messages) {
      if (m.type !== 'state' || !m.view.game || m.view.game.phase === 'gameOver') continue;
      for (const s of m.view.game.seats) if (!s.revealed) expect(s.role).toBeNull();
      expect(m.view.game.gameOver).toBeNull();
    }
  }
});

it('an illegal play is answered only to the player who tried it', async () => {
  const { clients } = await startGame();
  const before = clients.map((c) => c.raw.length);
  const { step, game } = clients[1]!.view!;
  clients[1]!.send({ type: 'game', step, action: { type: 'playCard', card: game!.you!.hand[0]!, wager: false } });
  await clients[1]!.until((c) => c.errors().includes('WRONG_PHASE'));
  for (const i of [0, 2, 3]) expect(clients[i]!.raw).toHaveLength(before[i]!);
});
