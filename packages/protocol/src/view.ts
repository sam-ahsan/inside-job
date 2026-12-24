import { z } from 'zod';
import { MAX_PLAYERS } from '@inside-job/engine';
import { ErrorCodes, SeatSchema } from './common.js';

// Every object is strict: a field the schema doesn't name is an error, not something silently
// dropped. That way a secret that slips into a view fails tests instead of being hidden by them.

export const SeatViewSchema = z.strictObject({
  seat: SeatSchema,
  name: z.string(),
  connected: z.boolean(),
  isHost: z.boolean(),
});

export const PlayerViewSchema = z.strictObject({
  code: z.string(),
  /** Goes up with every broadcast. */
  version: z.number().int(),
  phase: z.enum(['lobby']),
  /** One entry per seat; null = empty. */
  seats: z.array(SeatViewSchema.nullable()).length(MAX_PLAYERS),
  you: z.strictObject({ seat: SeatSchema, isHost: z.boolean() }),
});

export const RoomEventSchema = z.discriminatedUnion('type', [z.strictObject({ type: z.literal('hostChanged'), seat: SeatSchema })]);

export const ServerMessageSchema = z.discriminatedUnion('type', [
  // Only ever sent to the socket that said hello: the token is that player's secret.
  z.strictObject({ type: z.literal('welcome'), playerToken: z.string(), seat: SeatSchema }),
  z.strictObject({ type: z.literal('state'), view: PlayerViewSchema, events: z.array(RoomEventSchema) }),
  z.strictObject({ type: z.literal('error'), code: z.enum(ErrorCodes), message: z.string() }),
]);

export type SeatView = z.infer<typeof SeatViewSchema>;
export type PlayerView = z.infer<typeof PlayerViewSchema>;
export type RoomEvent = z.infer<typeof RoomEventSchema>;
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
