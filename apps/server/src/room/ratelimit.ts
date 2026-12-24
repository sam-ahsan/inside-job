export interface Bucket {
  tokens: number;
  last: number;
  strikes: number;
}

export const RATE_PER_SEC = 10;
export const MAX_STRIKES = 3;

export function newBucket(now: number): Bucket {
  return { tokens: RATE_PER_SEC, last: now, strikes: 0 };
}

/** Token bucket: 10 messages per second, burst 10. Returns false when the message should be dropped. */
export function take(b: Bucket, now: number): boolean {
  b.tokens = Math.min(RATE_PER_SEC, b.tokens + ((now - b.last) / 1000) * RATE_PER_SEC);
  b.last = now;
  if (b.tokens >= 1) {
    b.tokens -= 1;
    return true;
  }
  b.strikes += 1;
  return false;
}
