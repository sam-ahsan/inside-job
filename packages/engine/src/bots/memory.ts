import { DECK, printedSuit } from '../cards.js';
import type { CardId, Suit } from '../cards.js';
import type { MissionId } from '../missions.js';
import { setupFor } from '../setup.js';
import type { PlayedCard } from '../trick.js';
import type { SeatId } from '../types.js';
import type { GameView } from '../view.js';

/** A finished trick, as everyone at the table saw it. */
export interface SeenTrick {
  missionId: MissionId;
  plays: PlayedCard[];
  winner: SeatId;
  missionSucceeded: boolean;
}

/**
 * What a careful player would remember of the game so far. It lives on the server for the bots,
 * and is never sent to anyone: people have to rely on their own memory.
 */
export type BotMemory = SeenTrick[];

/** Add the trick on the table. `view` must be the spectator's, so only public facts get in. */
export function remember(memory: BotMemory, view: GameView): BotMemory {
  if (view.you) throw new Error('bots may only remember what everyone can see');
  if (!view.trickResult) return memory;
  const { winner, missionSucceeded } = view.trickResult;
  return [...memory, { missionId: view.activeMission!, plays: view.trick, winner, missionSucceeded }];
}

export interface Deductions {
  /** How likely each seat is to be the Insider, from this player's side; 0 for themselves. */
  suspicion: number[];
  /** Suits each seat has shown they don't hold, if they are an Agent. */
  voids: Set<Suit>[];
  /** Seats that played a suit after not following it. Only the Insider can do that. */
  proven: boolean[];
  /** Cards this player hasn't seen: other hands and the undealt cards. */
  unseen: CardId[];
}

/** How often we expect the Insider to break suit when they could follow. */
const BREAK_RATE = 0.15;

/**
 * How much more (or less) often the Insider does these than an Agent, measured in bot games and
 * toned down, since people vary. The leader picks both the mission and the first card, so a lead
 * says the most.
 */
const TELLS = { ledFailure: 1.35, ledSuccess: 0.65, wonFailure: 1.2, wager: 1.25 };

/** Work out what the plays so far say about each player. */
export function deduce(view: GameView, memory: BotMemory): Deductions {
  const n = view.seats.length;
  const { handSize } = setupFor(n);
  const me = view.you?.seat ?? null;
  const tricks = [
    ...memory.map((t) => ({ plays: t.plays, result: t as SeenTrick | null })),
    // A finished trick still on the table is already in the memory.
    ...(view.trick.length && !view.trickResult ? [{ plays: view.trick, result: null }] : []),
  ];
  const mine = [...(view.you?.hand ?? []), ...tricks.flatMap((t) => t.plays.filter((p) => p.seat === me).map((p) => p.card))];
  const unseen = new Set<CardId>(DECK.filter((c) => !mine.includes(c)));
  const unseenOf = (suit: Suit) => [...unseen].filter((c) => printedSuit(c) === suit).length;

  const logOdds = Array.from({ length: n }, () => 0);
  const voids = Array.from({ length: n }, () => new Set<Suit>());
  const proven = Array.from({ length: n }, () => false);

  tricks.forEach(({ plays, result }, index) => {
    const led = printedSuit(plays[0]!.card);
    plays.forEach(({ seat, card }, i) => {
      const suit = printedSuit(card);
      if (voids[seat]!.has(suit)) proven[seat] = true;
      if (i > 0 && suit === led) logOdds[seat]! += Math.log(1 - BREAK_RATE);
      if (i > 0 && suit !== led && !voids[seat]!.has(led)) {
        // Chance that an honest player had none of the suit, given the cards we can't see.
        const total = unseen.size;
        const ofSuit = unseenOf(led);
        let honest = 1;
        for (let k = 0; k < handSize - index; k++) honest *= Math.max(0, total - ofSuit - k) / Math.max(1, total - k);
        honest = Math.max(honest, 0.01);
        logOdds[seat]! += Math.log((honest + (1 - honest) * BREAK_RATE) / honest);
        if (result) logOdds[seat]! += Math.log((result.winner === seat ? 1.4 : 1) * (result.missionSucceeded ? 0.8 : 1.25));
        voids[seat]!.add(led);
      }
      if (seat !== me) unseen.delete(card);
    });
    for (const p of plays) if (p.wagered) logOdds[p.seat]! += Math.log(TELLS.wager);
    if (result) {
      logOdds[plays[0]!.seat]! += Math.log(result.missionSucceeded ? TELLS.ledSuccess : TELLS.ledFailure);
      if (!result.missionSucceeded) logOdds[result.winner]! += Math.log(TELLS.wonFailure);
    }
  });

  const candidates = view.seats.map((s, seat) => seat !== me && !s.revealed);
  const someoneProven = candidates.some((c, seat) => c && proven[seat]);
  const weights = candidates.map((c, seat) => (!c || (someoneProven && !proven[seat]) ? 0 : Math.exp(logOdds[seat]!)));
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  return { suspicion: weights.map((w) => w / sum), voids, proven, unseen: [...unseen] };
}
