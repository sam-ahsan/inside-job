import { ROOM_CODE_ALPHABET } from '@inside-job/protocol';

/** 5 characters from a 31-symbol alphabet with no 0/O/1/I/L: about 28.6 million codes. */
export function generateRoomCode(): string {
  const bytes = new Uint8Array(5);
  let code = '';
  while (code.length < 5) {
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      // Rejection sampling keeps the distribution uniform: 248 = 31 * 8.
      if (b < 248 && code.length < 5) code += ROOM_CODE_ALPHABET[b % 31];
    }
  }
  return code;
}

export function random32(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}

/** Unguessable 128-bit token as 32 hex characters. */
export function generateToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
