import { z } from 'zod';
import { SeatSchema, TokenSchema } from './common.js';

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hello'), nickname: z.string().max(64), playerToken: TokenSchema.optional() }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.literal('lobby.kick'), seat: SeatSchema }),
  z.object({ type: z.literal('lobby.moveSeat'), from: SeatSchema, to: SeatSchema }),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;
