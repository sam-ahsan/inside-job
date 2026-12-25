import { env, exports } from 'cloudflare:workers';
import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { RoomState } from '@inside-job/room';
import type { RoomDO } from '../src/room/RoomDO.js';
import { createRoom, TestClient } from './client.js';

const stubFor = (code: string) => env.ROOMS.getByName(code);

async function hostAndGuest() {
  const { code, playerToken } = await createRoom();
  const host = await TestClient.connect(code);
  await host.hello('Sam', playerToken);
  const guest = await TestClient.connect(code);
  const w = await guest.hello('Alex');
  if (w.type !== 'welcome') throw new Error('no welcome');
  await host.until((c) => c.view?.seats[1]);
  await guest.until((c) => c.view);
  return { code, host, guest, hostToken: playerToken, guestToken: w.playerToken };
}

describe('rooms over HTTP', () => {
  it('creates a room and reports whether a code exists', async () => {
    const { code, playerToken } = await createRoom();
    expect(code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/);
    expect(playerToken).toMatch(/^[0-9a-f]{32}$/);
    expect(await (await exports.default.fetch(`http://x/api/rooms/${code}`)).json()).toEqual({ exists: true });
    expect(await (await exports.default.fetch('http://x/api/rooms/ZZZZZ')).json()).toEqual({ exists: false });
  });

  it('rejects bad codes, plain requests to the socket route, and missing rooms', async () => {
    expect((await exports.default.fetch('http://x/api/rooms/abc0O')).status).toBe(400);
    const { code } = await createRoom();
    expect((await exports.default.fetch(`http://x/api/rooms/${code}/ws`)).status).toBe(426);
    const c = await TestClient.connect('ZZZZY');
    await c.until((x) => x.closed);
    expect(c.errors()).toEqual(['ROOM_NOT_FOUND']);
  });
});

describe('lobby', () => {
  it('shows both players the same table, and never the other player token', async () => {
    const { host, guest, hostToken, guestToken } = await hostAndGuest();
    expect(host.view!.seats.slice(0, 2)).toEqual([
      { seat: 0, name: 'Sam', connected: true, isBot: false, isHost: true },
      { seat: 1, name: 'Alex', connected: true, isBot: false, isHost: false },
    ]);
    expect(guest.view).toMatchObject({ seats: host.view!.seats, you: { seat: 1, isHost: false } });
    expect(host.raw.join()).not.toContain(guestToken);
    expect(guest.raw.join()).not.toContain(hostToken);
  });

  it('a dropped player shows as away and returns to the same seat', async () => {
    const { code, host, guest, guestToken } = await hostAndGuest();
    guest.close();
    await host.until((c) => c.view?.seats[1]?.connected === false);
    const again = await TestClient.connect(code);
    expect(await again.hello('Alex', guestToken)).toEqual({ type: 'welcome', playerToken: guestToken, seat: 1 });
    await host.until((c) => c.view?.seats[1]?.connected === true);
  });

  it('survives eviction: open sockets keep working and seats are kept', async () => {
    const { code, host, guest } = await hostAndGuest();
    await evictDurableObject(stubFor(code));
    host.send({ type: 'lobby.moveSeat', from: 1, to: 4 });
    const v = await guest.until((c) => c.view?.you.seat === 4 && c.view);
    expect(v.seats.map((s) => s?.name ?? null)).toEqual(['Sam', null, null, null, 'Alex']);
  });

  it('a kicked player is told and disconnected', async () => {
    const { host, guest } = await hostAndGuest();
    host.send({ type: 'lobby.kick', seat: 1 });
    await guest.until((c) => c.closed);
    expect(guest.errors()).toEqual(['KICKED']);
    await host.until((c) => c.view?.seats[1] === null);
  });

  it('answers bad messages only to their sender', async () => {
    const { host, guest } = await hostAndGuest();
    const before = host.raw.length;
    guest.send('not json');
    guest.send({ type: 'lobby.kick', seat: 0 });
    await guest.until((c) => c.errors().length === 2);
    expect(guest.errors()).toEqual(['BAD_MESSAGE', 'NOT_HOST']);
    expect(host.raw).toHaveLength(before);
  });

  it('drops floods', async () => {
    const { guest } = await hostAndGuest();
    for (let i = 0; i < 30; i++) guest.send('x');
    await guest.until((c) => c.closed);
    expect(guest.closed!.code).toBe(4429);
  });
});

describe('expiry', () => {
  it('wipes an expired room, after which the same object can host a new one', async () => {
    const { code, host } = await hostAndGuest();
    await runInDurableObject(stubFor(code), async (room: RoomDO, state) => {
      const sql = state.storage.sql;
      const saved = JSON.parse(sql.exec<{ json: string }>('SELECT json FROM room').one().json) as RoomState;
      for (const t of saved.timers) t.at = 0;
      (room as unknown as { room: RoomState }).room = saved;
      await room.alarm();
    });
    await host.until((c) => c.closed);
    expect(host.closed!.code).toBe(4410);
    expect(await stubFor(code).exists()).toBe(false);
    expect(await stubFor(code).init(code)).toMatchObject({ playerToken: expect.any(String) });
  });
});
