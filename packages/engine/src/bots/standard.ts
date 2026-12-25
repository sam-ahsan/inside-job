import { printedSuit } from '../cards.js';
import type { CardId } from '../cards.js';
import { missionById, missionSucceeds } from '../missions.js';
import type { Mission } from '../missions.js';
import { winningIndex } from '../trick.js';
import type { PlayedCard } from '../trick.js';
import type { Action, SeatId } from '../types.js';
import type { GameView, OwnView } from '../view.js';
import { deduce } from './memory.js';
import type { BotMemory, Deductions } from './memory.js';

/**
 * Tricks a bot plays out in its head for one decision. The number is the same for both roles, so
 * thinking time says nothing about them, and it keeps a decision to a few milliseconds.
 */
export const PLAYOUTS = 500;

/** A wager has to be this much better than the best play without one. */
const WAGER_MARGIN = 0.15;

/** One thing the bot could do: play `card` for `mission`. */
interface Option {
  mission: Mission;
  card: CardId;
  wager: boolean;
  /** What the play costs whatever happens, such as looking like the Insider. */
  cost: number;
}

/** A small fast generator for imagined deals. The real deal never comes from this. */
function fastRandom(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

/**
 * What a bot does now, or null if it has nothing to do. It gets the same view as a person in its
 * seat, plus a memory of public events. `seed` is a fresh random number.
 */
export function botAction(view: GameView, memory: BotMemory, seed: number): Action | null {
  const { you } = view;
  if (!you) return null;
  const { done } = view.seats[you.seat]!;
  const random = fastRandom(seed);
  switch (view.phase) {
    case 'roleReveal':
      return done ? null : { type: 'ackRole' };
    case 'missionSelect': {
      if (!you.missionOffer) return null;
      const options = you.missionOffer.flatMap((id) => optionsFor(view, you, missionById(id), you.hand, deduce(view, memory)));
      return { type: 'chooseMission', missionId: best(options, view, you, memory, random).mission.id };
    }
    case 'playing': {
      if (!you.legal.length) return null;
      const options = optionsFor(view, you, missionById(view.activeMission!), you.legal, deduce(view, memory));
      const { card, wager } = best(options, view, you, memory, random);
      return { type: 'playCard', card, wager };
    }
    case 'discussion':
      return done ? null : { type: 'readyToVote' };
    case 'vote': {
      if (done) return null;
      // Agents name their main suspect. The Insider backs whoever looks worst to everyone else.
      const { suspicion } = deduce(view, memory);
      const top = Math.max(...you.voteTargets.map((s) => suspicion[s]!));
      const suspects = you.voteTargets.filter((s) => suspicion[s]! > top - 1e-9);
      return { type: 'castVote', targets: [suspects[random(suspects.length)]!] };
    }
    case 'trickResult':
    case 'gameOver':
      return null;
  }
}

function optionsFor(view: GameView, you: OwnView, mission: Mission, cards: CardId[], known: Deductions): Option[] {
  return cards.flatMap((card) => {
    const cost = you.role === 'insider' ? exposure(view, you, card, known) : 0;
    const plain = { mission, card, wager: false, cost };
    // A wager on a card that is already trump changes nothing.
    return you.canWager && printedSuit(card) !== mission.trump ? [plain, { ...plain, wager: true }] : [plain];
  });
}

/** What it costs the Insider to be seen playing this card. */
function exposure(view: GameView, you: OwnView, card: CardId, known: Deductions): number {
  if (known.proven[you.seat]) return 0;
  const suit = printedSuit(card);
  const led = view.trick[0] && printedSuit(view.trick[0].card);
  const breaks = led !== undefined && suit !== led && you.hand.some((c) => printedSuit(c) === led);
  // Nearly at the threshold, being found out hardly matters any more.
  const farOff = 1 - view.seats[you.seat]!.intel / view.revealThreshold;
  return (breaks ? 0.3 + farOff : 0) + (known.voids[you.seat]!.has(suit) ? 0.6 + farOff : 0);
}

/** Play every option out in the same imagined deals and take the one with the best average. */
function best(options: Option[], view: GameView, you: OwnView, memory: BotMemory, random: (n: number) => number): Option {
  if (options.length === 1) return options[0]!;
  const known = deduce(view, memory);
  const totals = options.map(() => 0);
  const worlds = Math.max(6, Math.floor(PLAYOUTS / options.length));
  for (let w = 0; w < worlds; w++) {
    const world = imagine(view, you, known, random);
    options.forEach((o, i) => {
      totals[i]! += playOut(o, view, you, world, known, random);
    });
  }
  let pick = 0;
  const score = (i: number) => totals[i]! / worlds - options[i]!.cost - (options[i]!.wager ? WAGER_MARGIN : 0);
  options.forEach((_, i) => {
    if (score(i) > score(pick)) pick = i;
  });
  return options[pick]!;
}

interface World {
  /** Players still to act in this trick, in order, with a possible hand. */
  rest: { seat: SeatId; hand: CardId[]; insider: boolean }[];
}

/** Deal the unseen cards at random, keeping to what the Agents have shown they don't hold. */
function imagine(view: GameView, you: OwnView, known: Deductions, random: (n: number) => number): World {
  const n = view.seats.length;
  const pool = known.unseen.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  let suspect = -1;
  if (you.role !== 'insider') {
    let r = random(1_000_000) / 1_000_000;
    suspect = known.suspicion.findIndex((p) => (r -= p) < 0);
  }
  const rest: World['rest'] = [];
  for (let k = 1; k < n - view.trick.length; k++) {
    const seat = ((you.seat + k) % n) as SeatId;
    const insider = seat === suspect;
    const hand: CardId[] = [];
    const skipped: CardId[] = [];
    while (hand.length < view.seats[seat]!.cardCount && pool.length) {
      const card = pool.pop()!;
      (!insider && known.voids[seat]!.has(printedSuit(card)) ? skipped : hand).push(card);
    }
    pool.push(...skipped);
    rest.push({ seat, hand: hand.length ? hand : skipped.slice(0, 1), insider });
  }
  return { rest };
}

/** Finish the trick after `option` and score the result for this bot. */
function playOut(option: Option, view: GameView, you: OwnView, world: World, known: Deductions, random: (n: number) => number): number {
  const { mission } = option;
  const trick: PlayedCard[] = [...view.trick, { seat: you.seat, card: option.card, wagered: option.wager }];
  const led = printedSuit(trick[0]!.card);
  world.rest.forEach(({ seat, hand, insider }, i) => {
    const following = insider ? [] : hand.filter((c) => printedSuit(c) === led);
    const legal = following.length ? following : hand;
    let card = legal[random(legal.length)]!;
    if (i === world.rest.length - 1) {
      // The last to play knows how the trick will end: the Insider takes it, an Agent completes the mission.
      const good = legal.find((c) => {
        const full = [...trick, { seat, card: c, wagered: false }];
        return insider ? winningIndex(full, mission.trump) === full.length - 1 : missionSucceeds(mission, full);
      });
      if (good) card = good;
    }
    trick.push({ seat, card, wagered: false });
  });
  const winner = trick[winningIndex(trick, mission.trump)]!.seat;
  const tokens = 1 + trick.filter((p) => p.wagered).length;
  return value(view, you, known, { winner, tokens, succeeded: missionSucceeds(mission, trick), wager: option.wager });
}

function value(view: GameView, you: OwnView, known: Deductions, r: { winner: SeatId; tokens: number; succeeded: boolean; wager: boolean }): number {
  const needed = view.missionTarget - view.missionsCompleted;
  const left = view.maxTricks - view.tricksPlayed;
  const iWon = r.winner === you.seat;
  const intel = view.seats[r.winner]!.intel + r.tokens - (iWon && r.wager ? 1 : 0);
  const reaches = intel >= view.revealThreshold;

  if (you.role === 'insider') {
    if (iWon && reaches) return 5;
    if (r.succeeded && needed === 1) return -5;
    // Missions only matter while the Agents can still get there.
    const failure = needed > left ? 0 : needed <= 2 ? 1 : 0.4;
    return (r.succeeded ? 0 : failure) + (iWon ? 0.4 * r.tokens : r.wager ? -0.4 : 0);
  }

  const danger = iWon ? 0 : known.suspicion[r.winner]! * (reaches ? 5 : 0.3 + intel / view.revealThreshold);
  const success = needed > left ? 0 : needed === 1 ? 4 : 1;
  // Taking the trick yourself keeps the token from the Insider.
  return (r.succeeded ? success : 0) - danger + (iWon ? 0.15 : 0) - (r.wager && !iWon ? 0.1 : 0);
}
