import { z } from 'zod';
import { MAX_PLAYERS, SUITS } from '@inside-job/engine';
import type { GameEvent, GameView } from '@inside-job/engine';
import { CardSchema, ConfigSchema, ErrorCodes, SeatSchema } from './common.js';

// Every object is strict: a field the schema doesn't name is an error, not something silently
// dropped. That way a secret that slips into a view fails tests instead of being hidden by them.

const RoleSchema = z.enum(['agent', 'insider']);
const Count = z.number().int().nonnegative();
const TrickResultSchema = z.strictObject({ winner: SeatSchema, missionSucceeded: z.boolean(), tokens: Count });
const OutcomeSchema = z.strictObject({
  reason: z.enum(['intel', 'missions', 'vote']),
  side: z.enum(['agents', 'insider']),
  winners: z.array(SeatSchema),
});

export const GameViewSchema: z.ZodType<GameView> = z.strictObject({
  phase: z.enum(['roleReveal', 'missionSelect', 'playing', 'trickResult', 'discussion', 'vote', 'gameOver']),
  config: ConfigSchema,
  seats: z.array(
    z.strictObject({ isBot: z.boolean(), intel: Count, cardCount: Count, role: RoleSchema.nullable(), revealed: z.boolean(), done: z.boolean() }),
  ),
  you: z
    .strictObject({
      seat: SeatSchema,
      role: RoleSchema,
      hand: z.array(CardSchema),
      legal: z.array(CardSchema),
      canWager: z.boolean(),
      missionOffer: z.array(z.string()).nullable(),
      voteTargets: z.array(SeatSchema),
      vote: z.array(SeatSchema).nullable(),
    })
    .nullable(),
  dealer: SeatSchema,
  leader: SeatSchema,
  turn: SeatSchema,
  activeMission: z.string().nullable(),
  missionsCompleted: Count,
  missionTarget: Count,
  revealThreshold: Count,
  tricksPlayed: Count,
  maxTricks: Count,
  supply: Count,
  trick: z.array(z.strictObject({ seat: SeatSchema, card: CardSchema, wagered: z.boolean() })),
  trickResult: TrickResultSchema.nullable(),
  gameOver: z
    .strictObject({
      outcome: OutcomeSchema,
      hands: z.array(z.array(CardSchema)),
      votes: z.array(z.array(SeatSchema)).nullable(),
      suitBreaks: z.array(z.strictObject({ trick: Count, seat: SeatSchema, card: CardSchema, led: z.enum(SUITS) })),
    })
    .nullable(),
});

export const SeatViewSchema = z.strictObject({
  seat: SeatSchema,
  name: z.string(),
  connected: z.boolean(),
  /** Added by the host. `game.seats` also marks bots standing in for a person. */
  isBot: z.boolean(),
  isHost: z.boolean(),
});

export const PlayerViewSchema = z.strictObject({
  code: z.string(),
  /** Goes up with every broadcast. */
  version: Count,
  /** Changes when the game moves to a new turn or phase. Send it with each game action. */
  step: Count,
  /** One entry per seat; null = empty. In a game the players fill the first seats, in turn order. */
  seats: z.array(SeatViewSchema.nullable()).length(MAX_PLAYERS),
  you: z.strictObject({
    /** Null for a spectator. */
    seat: SeatSchema.nullable(),
    isHost: z.boolean(),
  }),
  spectators: z.array(z.string()),
  config: ConfigSchema,
  /** Null in the lobby. */
  game: GameViewSchema.nullable(),
  /** When the current turn or phase times out (epoch ms), or null. */
  deadline: z.number().nullable(),
  serverNow: z.number(),
});

const GameEventSchema: z.ZodType<GameEvent> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('missionChosen'), seat: SeatSchema, missionId: z.string() }),
  z.strictObject({ type: z.literal('cardPlayed'), seat: SeatSchema, card: CardSchema, wagered: z.boolean() }),
  z.strictObject({ type: z.literal('trickResolved'), result: TrickResultSchema }),
  z.strictObject({ type: z.literal('roleRevealed'), seat: SeatSchema, role: RoleSchema }),
  z.strictObject({ type: z.literal('voted'), seat: SeatSchema }),
  z.strictObject({ type: z.literal('gameOver'), outcome: OutcomeSchema }),
]);

/** Sent to everyone alike, so an event never carries a secret. */
export const RoomEventSchema = z.union([
  GameEventSchema,
  z.strictObject({ type: z.literal('hostChanged'), seat: SeatSchema }),
  z.strictObject({ type: z.literal('gameStarted') }),
]);

export const ServerMessageSchema = z.discriminatedUnion('type', [
  // Only ever sent to the socket that said hello: the token is that player's secret.
  z.strictObject({ type: z.literal('welcome'), playerToken: z.string(), seat: SeatSchema.nullable() }),
  z.strictObject({ type: z.literal('state'), view: PlayerViewSchema, events: z.array(RoomEventSchema) }),
  z.strictObject({ type: z.literal('error'), code: z.enum(ErrorCodes), message: z.string() }),
]);

export type SeatView = z.infer<typeof SeatViewSchema>;
export type PlayerView = z.infer<typeof PlayerViewSchema>;
export type RoomEvent = z.infer<typeof RoomEventSchema>;
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
