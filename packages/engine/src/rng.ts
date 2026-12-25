/**
 * The game's only source of randomness: the ChaCha20 stream cipher as a random generator.
 *
 * A 256-bit seed and a cryptographic generator are deliberate. Players know this code and see
 * part of its output (their own hand), so with a small seed or a simple generator they could
 * work out every other hand and who the Insider is.
 */
export interface RngState {
  /** Eight unsigned 32-bit words. Secret: it never leaves the server. */
  seed: number[];
  counter: number;
}

export const SEED_WORDS = 8;

export function newRng(seed: readonly number[]): RngState {
  if (seed.length !== SEED_WORDS) throw new Error(`the seed must be ${SEED_WORDS} words`);
  return { seed: seed.map((w) => w >>> 0), counter: 0 };
}

const rotl = (x: number, n: number) => (x << n) | (x >>> (32 - n));

/** One ChaCha20 block (RFC 8439): 16 unsigned words. */
export function chachaBlock(key: readonly number[], counter: number, nonce: readonly number[] = [0, 0, 0]): number[] {
  const start = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574, ...key, counter, ...nonce];
  const x = start.slice();
  const quarter = (a: number, b: number, c: number, d: number) => {
    x[a] = (x[a]! + x[b]!) | 0;
    x[d] = rotl(x[d]! ^ x[a]!, 16);
    x[c] = (x[c]! + x[d]!) | 0;
    x[b] = rotl(x[b]! ^ x[c]!, 12);
    x[a] = (x[a]! + x[b]!) | 0;
    x[d] = rotl(x[d]! ^ x[a]!, 8);
    x[c] = (x[c]! + x[d]!) | 0;
    x[b] = rotl(x[b]! ^ x[c]!, 7);
  };
  for (let round = 0; round < 10; round++) {
    quarter(0, 4, 8, 12);
    quarter(1, 5, 9, 13);
    quarter(2, 6, 10, 14);
    quarter(3, 7, 11, 15);
    quarter(0, 5, 10, 15);
    quarter(1, 6, 11, 12);
    quarter(2, 7, 8, 13);
    quarter(3, 4, 9, 14);
  }
  return x.map((v, i) => (v + start[i]!) >>> 0);
}

/** A uniform integer in [0, n). Advances `rng`. */
export function randomInt(rng: RngState, n: number): number {
  const limit = 2 ** 32 - (2 ** 32 % n);
  for (;;) {
    const word = chachaBlock(rng.seed, rng.counter++)[0]!;
    // Skip the uneven top end so every result is equally likely.
    if (word < limit) return word % n;
  }
}

/** Fisher–Yates shuffle into a new array. Advances `rng`. */
export function shuffle<T>(items: readonly T[], rng: RngState): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
