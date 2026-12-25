import { z } from 'zod';
import type { Action } from '@inside-job/engine';
import { CardSchema, ConfigSchema, SeatSchema, TokenSchema } from './common.js';

export const ActionSchema: z.ZodType<Action> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ackRole') }),
  z.object({ type: z.literal('chooseMission'), missionId: z.string().max(40) }),
  z.object({ type: z.literal('playCard'), card: CardSchema, wager: z.boolean() }),
  z.object({ type: z.literal('readyToVote') }),
  z.object({ type: z.literal('castVote'), targets: z.array(SeatSchema).max(2) }),
]);

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hello'), nickname: z.string().max(64), playerToken: TokenSchema.optional() }),
  z.object({ type: z.literal('leave') }),
  // `step` is the one from the view the player acted on, so late and repeated actions are refused.
  z.object({ type: z.literal('game'), step: z.number().int(), action: ActionSchema }),
  // The rest are for the host.
  z.object({ type: z.literal('lobby.addBot') }),
  z.object({ type: z.literal('lobby.kick'), seat: SeatSchema }),
  z.object({ type: z.literal('lobby.moveSeat'), from: SeatSchema, to: SeatSchema }),
  z.object({ type: z.literal('lobby.setConfig'), config: ConfigSchema }),
  /** Start from the lobby, or a rematch once a game is over. */
  z.object({ type: z.literal('startGame') }),
  z.object({ type: z.literal('backToLobby') }),
  /** Let a bot play for someone who is away. */
  z.object({ type: z.literal('seatToBot'), seat: SeatSchema }),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;
