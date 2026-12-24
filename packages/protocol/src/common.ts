import { z } from 'zod';
import { MAX_PLAYERS } from '@inside-job/engine';
import type { SeatId } from '@inside-job/engine';

export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O/1/I/L
export const ROOM_CODE_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/;
export const NICKNAME_MAX = 16;

export const SeatSchema = z.number().int().min(0).max(MAX_PLAYERS - 1) as unknown as z.ZodType<SeatId>;
export const TokenSchema = z.string().regex(/^[0-9a-f]{32}$/);

/** Trim, strip control/format characters, collapse whitespace, cap at 16 characters. */
export function sanitizeNickname(raw: string): string {
  return Array.from(raw.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim())
    .slice(0, NICKNAME_MAX)
    .join('')
    .trim();
}

export const ErrorCodes = [
  'BAD_MESSAGE',
  'BAD_NICKNAME',
  'NOT_JOINED',
  'NOT_HOST',
  'NOT_NOW',
  'ROOM_FULL',
  'ROOM_NOT_FOUND',
  'RATE_LIMITED',
  'KICKED',
] as const;
export type ErrorCode = (typeof ErrorCodes)[number];
