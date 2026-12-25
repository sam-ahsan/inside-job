import { describe, expect, it } from 'vitest';
import { applyAction, applyTimeout, DEFAULT_CONFIG, legalCards, newGame, printedSuit, setBot, setupFor, TOTAL_INTEL, voteTargets } from '../src/index.js';
import type { GameState, SeatId } from '../src/index.js';
import { errorOf, humans, must, play, rig, seedOf } from './helpers.js';

const next = (s: GameState) => must(applyTimeout(s)).state;

describe('setup', () => {
  it.each([3, 4, 5])('deals %i players in', (n) => {
    const s = newGame({ bots: humans(n), config: DEFAULT_CONFIG, seed: seedOf(3) });
    const { handSize, maxTricks } = setupFor(n);
    expect(s.seats.map((p) => p.hand.length)).toEqual(humans(n).map(() => handSize));
    expect(new Set(s.seats.flatMap((p) => p.hand)).size).toBe(n * handSize);
    expect(s.seats.filter((p) => p.role === 'insider')).toHaveLength(1);
    expect(s.leader).toBe((s.dealer + 1) % n);
    // The supply can't run out.
    expect(n + maxTricks).toBe(TOTAL_INTEL);
    expect(s.supply).toBe(maxTricks);
    expect(handSize - maxTricks).toBe({ 3: 2, 4: 2, 5: 1 }[n]);
  });

  it('a rematch starts one seat to the left', () => {
    const first = newGame({ bots: humans(4), config: DEFAULT_CONFIG, seed: seedOf(3) });
    const second = newGame({ bots: humans(4), config: DEFAULT_CONFIG, seed: seedOf(4), dealer: first.firstLeader });
    expect(second.firstLeader).toBe((first.firstLeader + 1) % 4);
  });

  it('starts once everyone has seen their role, then offers the leader two missions', () => {
    let s = newGame({ bots: humans(3), config: DEFAULT_CONFIG, seed: seedOf(3) });
    for (const seat of [2, 0] as SeatId[]) s = must(applyAction(s, seat, { type: 'ackRole' })).state;
    expect(s.phase).toBe('roleReveal');
    expect(errorOf(applyAction(s, 0, { type: 'ackRole' }))).toBe('ALREADY_DONE');
    s = must(applyAction(s, 1, { type: 'ackRole' })).state;
    expect(s.phase).toBe('missionSelect');

    const [a, b] = s.missionOffer!;
    const other = ((s.leader + 1) % 3) as SeatId;
    expect(errorOf(applyAction(s, other, { type: 'chooseMission', missionId: a }))).toBe('NOT_YOUR_TURN');
    expect(errorOf(applyAction(s, s.leader, { type: 'chooseMission', missionId: s.missionDeck[0]! }))).toBe('NOT_OFFERED');
    s = must(applyAction(s, s.leader, { type: 'chooseMission', missionId: b })).state;
    expect(s).toMatchObject({ phase: 'playing', activeMission: b, discardedMissions: [a], missionOffer: null });
  });
});

describe("the rulebook's examples", () => {
  it('1: the yellow 7 wins and "only 7–13" succeeds', () => {
    const s = play(rig({ mission: 'yellow-7-13', hands: ['P8 B1', 'P10 B2', 'Y7 B3', 'P12 B4'] }), 'P8 P10 Y7 P12');
    expect(s.trickResult).toEqual({ winner: 2, missionSucceeded: true, tokens: 1 });
    expect(s.completedMissions).toEqual(['yellow-7-13']);
    expect(next(s)).toMatchObject({ phase: 'missionSelect', leader: 2, turn: 2, trick: [], trickResult: null });
  });

  it('2: a later equal trump beats the wagered second card, and takes its token', () => {
    const s = play(rig({ mission: 'yellow-second-wins', hands: ['G13 B1', 'G5 B2', 'Y5 B3', 'G4 B4'] }), 'G13 G5* Y5 G4');
    expect(s.trickResult).toEqual({ winner: 2, missionSucceeded: false, tokens: 2 });
    expect(s.seats.map((p) => p.intel)).toEqual([1, 0, 3, 1]);
    expect(s.completedMissions).toEqual([]);
  });
});

describe('following suit', () => {
  const hands = ['G13 B1', 'G5 B2', 'B9 P3', 'G4 B4'];

  it('an Agent who can follow must; one who cannot may play anything', () => {
    const s = play(rig({ hands }), 'G13');
    expect(legalCards(s, 1)).toEqual(['G5']);
    expect(errorOf(applyAction(s, 1, { type: 'playCard', card: 'B2', wager: false }))).toBe('MUST_FOLLOW_SUIT');
    expect(legalCards(play(s, 'G5'), 2)).toEqual(['B9', 'P3']);
  });

  it('the Insider may break suit, which is recorded only if they could have followed', () => {
    const broke = play(rig({ hands }), 'G13 G5 B9 B4');
    expect(broke.suitBreaks).toEqual([{ trick: 1, seat: 3, card: 'B4', led: 'green' }]);
    const void_ = play(rig({ hands: ['G13 B1', 'G5 B2', 'B9 P3', 'P4 B4'] }), 'G13 G5 B9 B4');
    expect(void_.suitBreaks).toEqual([]);
  });

  it('a wager does not excuse an Agent from the printed suit', () => {
    // Trump is yellow, and a wagered B2 would count as yellow, but it is still not green.
    const s = play(rig({ hands }), 'G13');
    expect(errorOf(applyAction(s, 1, { type: 'playCard', card: 'B2', wager: true }))).toBe('MUST_FOLLOW_SUIT');
  });

  it('a wagered card counts as trump for the mission', () => {
    const green = ['G13 B1', 'G5 B2', 'G6 P3', 'G4 B4'];
    const wins = (mission: string, cards: string) => play(rig({ mission, hands: green }), cards).trickResult!.missionSucceeded;
    expect(wins('yellow-second-third-suit', 'G13 G5 G6 G4')).toBe(true);
    expect(wins('yellow-second-third-suit', 'G13 G5* G6 G4')).toBe(false);
    expect(wins('yellow-two-trumps', 'G13 G5* G6 G4*')).toBe(true);
    expect(wins('yellow-two-trumps', 'G13 G5* G6 G4')).toBe(false);
  });
});

describe('turns and wagers', () => {
  const hands = ['G13 B1', 'G5 B2', 'G9 P3', 'G4 B4'];
  const wager = (s: GameState, seat: SeatId, card: 'G13' | 'G5') => errorOf(applyAction(s, seat, { type: 'playCard', card, wager: true }));

  it('rejects playing out of turn or a card you do not hold', () => {
    const s = rig({ hands });
    expect(errorOf(applyAction(s, 1, { type: 'playCard', card: 'G5', wager: false }))).toBe('NOT_YOUR_TURN');
    expect(errorOf(applyAction(s, 0, { type: 'playCard', card: 'G5', wager: false }))).toBe('CARD_NOT_IN_HAND');
  });

  it('refuses a wager from the leader, a revealed player, a player with no tokens, and when wagering is off', () => {
    expect(wager(rig({ hands }), 0, 'G13')).toBe('CANNOT_WAGER');
    expect(wager(play(rig({ hands }), 'G13'), 1, 'G5')).toBeNull();
    const revealed = play(rig({ hands }), 'G13');
    revealed.seats[1]!.revealed = true;
    expect(wager(revealed, 1, 'G5')).toBe('CANNOT_WAGER');
    expect(wager(play(rig({ hands, intel: [1, 0, 1, 1] }), 'G13'), 1, 'G5')).toBe('CANNOT_WAGER');
    expect(wager(play(rig({ hands, config: { wagering: false } }), 'G13'), 1, 'G5')).toBe('CANNOT_WAGER');
  });
});

describe('reveals and early wins', () => {
  const six = ['a', 'b', 'c', 'd', 'e', 'f'];

  it('the Insider at the threshold wins, even if the Agents hit their target on the same trick', () => {
    const s = rig({ mission: 'yellow-7-13', hands: ['P8 B1', 'P10 B2', 'P9 B3', 'P12 B4'], intel: [1, 1, 1, 4] });
    s.completedMissions = [...six];
    const done = play(s, 'P8 P10 P9 P12');
    expect(done.completedMissions).toHaveLength(7);
    expect(done.phase).toBe('trickResult');
    expect(done.seats[3]!.revealed).toBe(true);
    expect(next(done)).toMatchObject({ phase: 'gameOver', outcome: { reason: 'intel', side: 'insider', winners: [3] } });
  });

  it('the Agents win on reaching their target', () => {
    const s = rig({ mission: 'yellow-7-13', hands: ['P8 B1', 'P10 B2', 'P13 B3', 'P12 B4'] });
    s.completedMissions = [...six];
    expect(next(play(s, 'P8 P10 P13 P12')).outcome).toEqual({ reason: 'missions', side: 'agents', winners: [0, 1, 2] });
  });

  it('an Agent at the threshold is revealed and plays on, but cannot be voted for', () => {
    const s = play(rig({ hands: ['P8 B1', 'P10 B2', 'P13 B3', 'P12 B4'], intel: [1, 1, 4, 1] }), 'P8 P10 P13 P12');
    expect(s.seats.map((p) => p.revealed)).toEqual([false, false, true, false]);
    expect(next(s).phase).toBe('missionSelect');
    expect(voteTargets(s, 0)).toEqual([1, 3]);
    expect(voteTargets(s, 2)).toEqual([0, 1, 3]);
  });

  it('wagered tokens count towards the threshold', () => {
    // Trump is yellow, so both wagers beat the pink 13. Seat 3 spends one token and takes three.
    const cards = (intel: number) => play(rig({ hands: ['P8 B1', 'P10 B2', 'P13 B3', 'P12 B4'], intel: [1, 1, 1, intel] }), 'P8 P10* P13 P12*');
    expect(cards(2).seats[3]).toMatchObject({ intel: 4, revealed: false });
    expect(cards(3).seats[3]).toMatchObject({ intel: 5, revealed: true });
  });
});

describe('the final vote', () => {
  /** The last trick of a 4-player game has been played. */
  const discussion = (o: Parameters<typeof rig>[0] = {}) => {
    const s = rig({ hands: ['P8 B1 B5', 'P10 B2 B6', 'P13 B3 B7', 'P12 B4 B8'], ...o });
    s.tricksPlayed = 9;
    return next(play(s, 'P8 P10 P13 P12'));
  };
  const vote = (s: GameState, votes: [SeatId, SeatId][]) =>
    votes.reduce((acc, [seat, target]) => must(applyAction(acc, seat, { type: 'castVote', targets: [target] })).state, s);

  it('follows the last trick, and starts early once every human is ready', () => {
    let s = discussion();
    expect(s).toMatchObject({ phase: 'discussion', trick: [], activeMission: null });
    s = must(setBot(s, 3, true)).state;
    for (const seat of [0, 1, 2] as SeatId[]) {
      expect(s.phase).toBe('discussion');
      s = must(applyAction(s, seat, { type: 'readyToVote' })).state;
    }
    expect(s.phase).toBe('vote');
  });

  it('handing the last undecided seat to a bot also starts the vote', () => {
    let s = discussion();
    for (const seat of [0, 1, 2] as SeatId[]) s = must(applyAction(s, seat, { type: 'readyToVote' })).state;
    expect(must(setBot(s, 3, true)).state.phase).toBe('vote');
  });

  it('strictly most votes on the Insider: the Agents win', () => {
    const s = vote(next(discussion()), [[0, 3], [1, 3], [2, 0], [3, 0]]);
    expect(s.outcome!.side).toBe('insider'); // 2–2 tie
    expect(vote(next(discussion()), [[0, 3], [1, 3], [2, 3], [3, 0]]).outcome).toEqual({ reason: 'vote', side: 'agents', winners: [0, 1, 2] });
    expect(vote(next(discussion()), [[0, 1], [2, 1], [1, 3], [3, 0]]).outcome!.side).toBe('insider');
  });

  it('votes are final, and never for yourself, a revealed player, nobody or two people', () => {
    const s = next(discussion());
    s.seats[1]!.revealed = true;
    for (const targets of [[0], [1], [], [2, 3], [4]] as SeatId[][]) expect(errorOf(applyAction(s, 0, { type: 'castVote', targets }))).toBe('BAD_VOTE');
    expect(errorOf(applyAction(vote(s, [[0, 3]]), 0, { type: 'castVote', targets: [2] }))).toBe('ALREADY_DONE');
    // A revealed player still votes.
    expect(vote(s, [[1, 3]]).votes[1]).toEqual([3]);
  });

  it('a player with no legal target abstains without blocking the vote', () => {
    // The end of a 3-player game in which both Agents have been revealed.
    const s = rig({ players: 3 });
    s.seats[0]!.revealed = s.seats[1]!.revealed = true;
    s.phase = 'discussion';
    const v = next(s);
    expect(v.votes).toEqual({ 2: [] });
    expect(vote(v, [[0, 2], [1, 2]]).outcome!.side).toBe('agents');
  });

  it('missing votes are abstentions, and no votes at all is a win for the Insider', () => {
    expect(next(vote(next(discussion()), [[0, 3]])).outcome!.side).toBe('agents');
    expect(next(next(discussion())).outcome!.side).toBe('insider');
  });
});

describe('timeouts', () => {
  it('plays a card that follows suit and never wagers, even for the Insider', () => {
    for (let i = 0; i < 30; i++) {
      const s = play(rig({ hands: ['G13 B1', 'G5 B2', 'G9 P3', 'G4 B4 B7 P7'] }), 'G13 G5 G9');
      s.rng.seed[1] = i;
      const { state, events } = must(applyTimeout(s));
      expect(events[0]).toEqual({ type: 'cardPlayed', seat: 3, card: 'G4', wagered: false });
      expect(state.suitBreaks).toEqual([]);
    }
  });

  it('picks one of the two offered missions, and nothing is timed before the game or after it', () => {
    let s = newGame({ bots: humans(3), config: DEFAULT_CONFIG, seed: seedOf(3) });
    expect(errorOf(applyTimeout(s))).toBe('WRONG_PHASE');
    for (const seat of [0, 1, 2] as SeatId[]) s = must(applyAction(s, seat, { type: 'ackRole' })).state;
    const offer = s.missionOffer!;
    s = next(s);
    expect(offer).toContain(s.activeMission);
    s = next(s);
    expect(printedSuit(s.trick[0]!.card)).toBeTruthy();
  });
});
