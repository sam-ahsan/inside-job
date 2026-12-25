import { describe, expect, it } from 'vitest';
import { botAction, deduce, remember, viewFor, voteTargets } from '../src/index.js';
import type { BotMemory, GameState, SeatId } from '../src/index.js';
import { simulate } from '../src/bots/sim.js';
import { play, rig } from './helpers.js';

const GAMES = Number(process.env.BOT_GAMES ?? 25);

/** What a bot in `seat` does in several tries with different random numbers. */
const choices = (s: GameState, seat: SeatId, memory: BotMemory = []) => Array.from({ length: 10 }, (_, i) => botAction(viewFor(s, seat), memory, i * 7919));
const seen = (missionId: string, cards: string, winner: number, missionSucceeded: boolean): BotMemory[number] => ({
  missionId,
  winner: winner as SeatId,
  missionSucceeded,
  plays: cards.split(' ').map((c, i) => ({ seat: i as SeatId, card: c as never, wagered: false })),
});

describe('memory', () => {
  it('takes in finished tricks from the public view, and refuses a private one', () => {
    const s = play(rig({ hands: ['P8 B1', 'P10 B2', 'Y7 B3', 'P12 B4'] }), 'P8 P10 Y7 P12');
    expect(remember([], viewFor(s, 'spectator'))).toEqual([seen('yellow-7-13', 'P8 P10 Y7 P12', 2, true)]);
    expect(() => remember([], viewFor(s, 0))).toThrow();
  });
});

describe('suspicion', () => {
  const s = rig({});

  it('starts even, and is zero for yourself and revealed players', () => {
    expect(deduce(viewFor(s, 0), []).suspicion).toEqual([0, 1 / 3, 1 / 3, 1 / 3]);
    const r = rig({});
    r.seats[2]!.revealed = true;
    expect(deduce(viewFor(r, 0), []).suspicion).toEqual([0, 0.5, 0, 0.5]);
  });

  it('rises for a player who did not follow suit early in the game', () => {
    const { suspicion, proven } = deduce(viewFor(s, 0), [seen('blue-even', 'P2 P4 G6 P8', 3, true)]);
    expect(suspicion[2]).toBeGreaterThan(0.6);
    expect(proven).toEqual([false, false, false, false]);
  });

  it('is certain once a player plays a suit they did not follow before', () => {
    const memory = [seen('blue-even', 'P2 P4 G6 P8', 3, true), seen('blue-even', 'G2 G4 P6 G8', 3, true)];
    expect(deduce(viewFor(s, 0), memory).suspicion).toEqual([0, 0, 1, 0]);
  });
});

describe('decisions', () => {
  // A wager can win the trick and keep the mission alive, so some of these need it off.
  const noWagers = { wagering: false };

  it('an Agent playing last completes the mission', () => {
    const s = play(rig({ mission: 'yellow-7-13', roles: ['insider', 'agent', 'agent', 'agent'], hands: ['P8 B1', 'P10 B2', 'P9 B3', 'P2 P3 P12 B4'] }), 'P8 P10 P9');
    for (const a of choices(s, 3)) expect(a).toMatchObject({ card: 'P12' });
  });

  it('an Agent gives up a mission to stop a proven Insider reaching the threshold', () => {
    // Seat 2 is proven, one intel short, and winning. G4 would complete the mission but let them
    // win the game; G13 is odd, so it fails the mission, but it takes the trick.
    const s = play(rig({ config: noWagers, mission: 'blue-even', roles: ['agent', 'agent', 'insider', 'agent'], intel: [1, 1, 4, 1], hands: ['G8 B1', 'G2 B3', 'G10 B5', 'G4 G13 B7'] }), 'G8 G2 G10');
    const memory = [seen('blue-even', 'P2 P4 Y6 P8', 3, true), seen('blue-even', 'Y2 Y4 P6 Y8', 3, true)];
    for (const a of choices(s, 3, memory)) expect(a).toMatchObject({ card: 'G13' });
    // With no reason to suspect anyone in particular and no danger, it completes the mission.
    s.seats[2]!.intel = 1;
    s.supply += 3;
    for (const a of choices(s, 3)) expect(a).toMatchObject({ card: 'G4' });
  });

  it('the Insider takes the trick that wins the game, even by breaking suit', () => {
    const s = play(rig({ config: noWagers, mission: 'yellow-7-13', intel: [1, 1, 1, 4], hands: ['P8 B1', 'P10 B2', 'P9 B3', 'P2 Y3 B4'] }), 'P8 P10 P9');
    for (const a of choices(s, 3)) expect(a).toMatchObject({ card: 'Y3' });
  });

  it('wagers when that wins the game', () => {
    const s = play(rig({ mission: 'yellow-7-13', intel: [1, 1, 1, 4], hands: ['P8 B1', 'P10 B2', 'P9 B3', 'P2 B4'] }), 'P8 P10 P9');
    for (const a of choices(s, 3)) expect(a).toMatchObject({ card: 'P2', wager: true });
  });

  it('the Insider does not break suit for little gain early on', () => {
    const s = play(rig({ mission: 'yellow-7-13', hands: ['P8 B1', 'P10 B2', 'P9 B3', 'P2 Y3 B4'] }), 'P8 P10 P9');
    for (const a of choices(s, 3)) expect(a).toMatchObject({ card: 'P2' });
  });

  it('votes go to the main suspect, and the Insider votes along', () => {
    const s = rig({ roles: ['agent', 'agent', 'agent', 'insider'] });
    s.phase = 'vote';
    const memory = [seen('blue-even', 'P2 P4 G6 P8', 3, true)];
    for (const seat of [0, 1, 3] as SeatId[]) for (const a of choices(s, seat, memory)) expect(a).toEqual({ type: 'castVote', targets: [2] });
    for (const a of choices(s, 2, memory)) expect(voteTargets(s, 2)).toContain((a as { targets: SeatId[] }).targets[0]);
  });
});

describe('bot-only games', () => {
  it.each([3, 4, 5])('%i bots always finish', (n) => {
    for (let seed = 0; seed < GAMES; seed++) expect(simulate(n, seed, { agents: 'standard', insider: 'standard' }).outcome).not.toBeNull();
  }, 300_000);

  it('are much better than random players on either side', () => {
    const wins = (agents: 'standard' | 'random', insider: 'standard' | 'random', side: string) => {
      let won = 0;
      for (let seed = 0; seed < 20; seed++) if (simulate(4, seed, { agents, insider }).outcome!.side === side) won += 1;
      return won;
    };
    expect(wins('standard', 'random', 'agents')).toBeGreaterThanOrEqual(17);
    expect(wins('random', 'standard', 'insider')).toBeGreaterThanOrEqual(17);
  }, 60_000);
});
