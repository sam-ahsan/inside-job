import { createCipheriv } from 'node:crypto';
import { expect, it } from 'vitest';
import { chachaBlock, newRng, randomInt } from '../src/index.js';

it('matches the ChaCha20 block in RFC 8439 section 2.3.2', () => {
  const key = Array.from({ length: 8 }, (_, i) => (4 * i) | ((4 * i + 1) << 8) | ((4 * i + 2) << 16) | ((4 * i + 3) << 24));
  const block = chachaBlock(key, 1, [0x09000000, 0x4a000000, 0]);
  expect(block.slice(0, 4)).toEqual([0xe4e7f110, 0x15593bd1, 0x1fdd0f50, 0xc47120a3]);
});

it("matches Node's ChaCha20 for a high-bit key", () => {
  const seed = [0xffffffff, 0x80000000, 3, 4, 0xdeadbeef, 6, 7, 0xfffffffe];
  const key = Buffer.alloc(32);
  seed.forEach((w, i) => key.writeUInt32LE(w, i * 4));
  const iv = Buffer.alloc(16);
  iv.writeUInt32LE(5, 0);
  const out = createCipheriv('chacha20', key, iv).update(Buffer.alloc(64));
  expect(chachaBlock(seed, 5)).toEqual(Array.from({ length: 16 }, (_, i) => out.readUInt32LE(i * 4)));
});

it('draws every value about equally often', () => {
  const rng = newRng([1, 2, 3, 4, 5, 6, 7, 8]);
  const counts = [0, 0, 0, 0, 0];
  for (let i = 0; i < 10_000; i++) counts[randomInt(rng, 5)]! += 1;
  for (const c of counts) expect(Math.abs(c - 2000)).toBeLessThan(200);
});
