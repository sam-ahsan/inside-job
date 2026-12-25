import { printedSuit } from './cards.js';
import type { CardId } from './cards.js';
import { canWager, followingCards, legalCards, voteTargets } from './legal.js';
import { missionById, missionSucceeds } from './missions.js';
import type { MissionId } from './missions.js';
import { randomInt } from './rng.js';
import { setupFor } from './setup.js';
import { winningIndex } from './trick.js';
import type { Action, ApplyResult, EndReason, EngineErrorCode, GameEvent, GameState, SeatId, Side } from './types.js';

const fail = (code: EngineErrorCode, message: string): ApplyResult => ({ ok: false, error: { code, message } });

/** Run `change` on a copy, so callers' states are never modified. */
function update(state: GameState, change: (s: GameState, events: GameEvent[]) => void): ApplyResult {
  const next = JSON.parse(JSON.stringify(state)) as GameState;
  const events: GameEvent[] = [];
  change(next, events);
  return { ok: true, state: next, events };
}

const allSeats = (s: GameState): SeatId[] => s.seats.map((_, i) => i as SeatId);

/** One player's action. The caller must have established that `seat` is who they say they are. */
export function applyAction(state: GameState, seat: SeatId, action: Action): ApplyResult {
  switch (action.type) {
    case 'ackRole':
      if (state.phase !== 'roleReveal') return fail('WRONG_PHASE', 'The game has already started');
      if (state.ready.includes(seat)) return fail('ALREADY_DONE', 'You already confirmed');
      return update(state, (s) => {
        s.ready.push(seat);
        if (s.ready.length === s.seats.length) startTrick(s);
      });

    case 'chooseMission':
      if (state.phase !== 'missionSelect') return fail('WRONG_PHASE', 'No mission to choose now');
      if (state.leader !== seat) return fail('NOT_YOUR_TURN', "It isn't your turn");
      if (!state.missionOffer!.includes(action.missionId)) return fail('NOT_OFFERED', "That mission isn't one of your two");
      return update(state, (s, events) => chooseMission(s, action.missionId, events));

    case 'playCard': {
      if (state.phase !== 'playing') return fail('WRONG_PHASE', "You can't play a card now");
      if (state.turn !== seat) return fail('NOT_YOUR_TURN', "It isn't your turn");
      if (!state.seats[seat]!.hand.includes(action.card)) return fail('CARD_NOT_IN_HAND', "You don't have that card");
      if (!legalCards(state, seat).includes(action.card)) return fail('MUST_FOLLOW_SUIT', 'You must follow the led suit');
      if (action.wager && !canWager(state, seat)) return fail('CANNOT_WAGER', "You can't wager now");
      return update(state, (s, events) => playCard(s, action.card, action.wager, events));
    }

    case 'readyToVote':
      if (state.phase !== 'discussion') return fail('WRONG_PHASE', 'There is no discussion now');
      if (state.ready.includes(seat)) return fail('ALREADY_DONE', 'You are already ready');
      return update(state, (s, events) => {
        s.ready.push(seat);
        endDiscussionIfReady(s, events);
      });

    case 'castVote': {
      if (state.phase !== 'vote') return fail('WRONG_PHASE', 'There is no vote now');
      if (state.votes[seat]) return fail('ALREADY_DONE', 'You already voted');
      const [target, ...extra] = action.targets;
      if (target === undefined || extra.length || !voteTargets(state, seat).includes(target)) return fail('BAD_VOTE', "You can't vote for that");
      return update(state, (s, events) => {
        s.votes[seat] = [target];
        events.push({ type: 'voted', seat });
        endVoteIfComplete(s, events);
      });
    }
  }
}

/**
 * The current phase's time ran out: move on without the players. Choices are random, and a card
 * follows suit where possible and carries no wager whatever the role, so it gives nothing away.
 */
export function applyTimeout(state: GameState): ApplyResult {
  switch (state.phase) {
    case 'missionSelect':
      return update(state, (s, events) => chooseMission(s, s.missionOffer![randomInt(s.rng, 2)]!, events));
    case 'playing':
      return update(state, (s, events) => {
        const cards = followingCards(s, s.turn);
        playCard(s, cards[randomInt(s.rng, cards.length)]!, false, events);
      });
    case 'trickResult':
      return update(state, afterTrick);
    case 'discussion':
      return update(state, startVote);
    case 'vote':
      return update(state, (s, events) => {
        for (const seat of allSeats(s)) s.votes[seat] ??= [];
        endVoteIfComplete(s, events);
      });
    case 'roleReveal':
    case 'gameOver':
      return fail('WRONG_PHASE', 'Nothing is being timed now');
  }
}

/** Hand a seat to a bot or back. A bot isn't waited for in the discussion. */
export function setBot(state: GameState, seat: SeatId, isBot: boolean): ApplyResult {
  return update(state, (s, events) => {
    s.seats[seat]!.isBot = isBot;
    if (s.phase === 'discussion') endDiscussionIfReady(s, events);
  });
}

// ---------------------------------------------------------------------------------------------
// Tricks

function startTrick(s: GameState): void {
  s.phase = 'missionSelect';
  s.ready = [];
  s.turn = s.leader;
  s.activeMission = null;
  s.trick = [];
  s.trickResult = null;
  // At most 11 tricks draw 22 of the 24 missions, so the deck can't run out.
  s.missionOffer = [s.missionDeck.pop()!, s.missionDeck.pop()!];
}

function chooseMission(s: GameState, missionId: MissionId, events: GameEvent[]): void {
  s.activeMission = missionId;
  s.discardedMissions.push(s.missionOffer!.find((id) => id !== missionId)!);
  s.missionOffer = null;
  s.phase = 'playing';
  events.push({ type: 'missionChosen', seat: s.leader, missionId });
}

function playCard(s: GameState, card: CardId, wagered: boolean, events: GameEvent[]): void {
  const seat = s.turn;
  const player = s.seats[seat]!;
  if (!followingCards(s, seat).includes(card)) {
    s.suitBreaks.push({ trick: s.tricksPlayed + 1, seat, card, led: printedSuit(s.trick[0]!.card) });
  }
  player.hand = player.hand.filter((c) => c !== card);
  if (wagered) player.intel -= 1;
  s.trick.push({ seat, card, wagered });
  events.push({ type: 'cardPlayed', seat, card, wagered });
  if (s.trick.length === s.seats.length) resolveTrick(s, events);
  else s.turn = ((seat + 1) % s.seats.length) as SeatId;
}

/** Design section 3.4, steps 1–5. The rest follows in `afterTrick`, once the table has seen it. */
function resolveTrick(s: GameState, events: GameEvent[]): void {
  const mission = missionById(s.activeMission!);
  const { seat: winner } = s.trick[winningIndex(s.trick, mission.trump)]!;
  const missionSucceeded = missionSucceeds(mission, s.trick);
  const tokens = 1 + s.trick.filter((p) => p.wagered).length;
  const player = s.seats[winner]!;
  s.supply -= 1;
  player.intel += tokens;
  if (missionSucceeded) s.completedMissions.push(mission.id);
  s.tricksPlayed += 1;
  s.trickResult = { winner, missionSucceeded, tokens };
  s.phase = 'trickResult';
  events.push({ type: 'trickResolved', result: { ...s.trickResult } });
  if (!player.revealed && player.intel >= setupFor(s.seats.length).revealThreshold) {
    player.revealed = true;
    events.push({ type: 'roleRevealed', seat: winner, role: player.role });
  }
}

/** Design section 3.4, steps 6–8: end the game, go to the final vote, or lead the next trick. */
function afterTrick(s: GameState, events: GameEvent[]): void {
  const { missionTarget, revealThreshold, maxTricks } = setupFor(s.seats.length);
  // The Insider's win comes first, even if the Agents hit their target on the same trick.
  if (s.seats.some((p) => p.role === 'insider' && p.intel >= revealThreshold)) return endGame(s, 'intel', 'insider', events);
  if (s.completedMissions.length >= missionTarget) return endGame(s, 'missions', 'agents', events);
  if (s.tricksPlayed < maxTricks) {
    s.leader = s.trickResult!.winner;
    return startTrick(s);
  }
  s.phase = 'discussion';
  s.activeMission = null;
  s.trick = [];
  s.trickResult = null;
  endDiscussionIfReady(s, events);
}

// ---------------------------------------------------------------------------------------------
// Final vote

function endDiscussionIfReady(s: GameState, events: GameEvent[]): void {
  if (allSeats(s).every((seat) => s.seats[seat]!.isBot || s.ready.includes(seat))) startVote(s, events);
}

function startVote(s: GameState, events: GameEvent[]): void {
  s.phase = 'vote';
  s.ready = [];
  abstainWithoutTargets(s);
  endVoteIfComplete(s, events);
}

/**
 * [Ruling] A player with nobody to vote for abstains automatically. Only the Insider can be in
 * that position, once every Agent is revealed, so by then it gives nothing away.
 */
function abstainWithoutTargets(s: GameState): void {
  for (const seat of allSeats(s)) if (voteTargets(s, seat).length === 0) s.votes[seat] = [];
}

function endVoteIfComplete(s: GameState, events: GameEvent[]): void {
  if (!allSeats(s).every((seat) => s.votes[seat])) return;
  const count = (seat: SeatId) => Object.values(s.votes).filter((v) => v.includes(seat)).length;
  const insider = allSeats(s).find((seat) => s.seats[seat]!.role === 'insider')!;
  // Strictly the most votes, so any tie for most goes to the Insider.
  const caught = allSeats(s).every((seat) => seat === insider || count(insider) > count(seat));
  endGame(s, 'vote', caught ? 'agents' : 'insider', events);
}

function endGame(s: GameState, reason: EndReason, side: Side, events: GameEvent[]): void {
  s.phase = 'gameOver';
  s.activeMission = null;
  s.trick = [];
  s.trickResult = null;
  s.outcome = { reason, side, winners: allSeats(s).filter((seat) => (s.seats[seat]!.role === 'insider') === (side === 'insider')) };
  events.push({ type: 'gameOver', outcome: { ...s.outcome } });
}
