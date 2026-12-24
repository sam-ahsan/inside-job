import { describe, expect, it } from 'vitest';
import { ClientMessageSchema, ServerMessageSchema, sanitizeNickname } from '../src/index.js';

describe('nicknames', () => {
  it('trims, collapses whitespace, strips control characters and caps the length', () => {
    expect(sanitizeNickname('  Sam \n  A ')).toBe('Sam A');
    expect(sanitizeNickname('\u200b\u202e')).toBe('');
    expect(sanitizeNickname('x'.repeat(40))).toHaveLength(16);
  });
});

describe('messages', () => {
  it('rejects unknown types, seats off the table and malformed tokens', () => {
    expect(ClientMessageSchema.safeParse({ type: 'nope' }).success).toBe(false);
    expect(ClientMessageSchema.safeParse({ type: 'lobby.kick', seat: 5 }).success).toBe(false);
    expect(ClientMessageSchema.safeParse({ type: 'hello', nickname: 'Sam', playerToken: 'abc' }).success).toBe(false);
    expect(ClientMessageSchema.safeParse({ type: 'hello', nickname: 'Sam' }).success).toBe(true);
  });

  it('rejects a server view that carries an extra field', () => {
    const seat = { seat: 0, name: 'Sam', connected: true, isHost: true };
    const msg = (s: object) => ({
      type: 'state',
      events: [],
      view: { code: 'ABCDE', version: 1, phase: 'lobby', seats: [s, null, null, null, null], you: { seat: 0, isHost: true } },
    });
    expect(ServerMessageSchema.safeParse(msg(seat)).success).toBe(true);
    expect(ServerMessageSchema.safeParse(msg({ ...seat, token: 'secret' })).success).toBe(false);
  });
});
