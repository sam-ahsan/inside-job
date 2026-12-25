import { DECK, sortCards } from './cards.js';
import { MISSIONS } from './missions.js';
import { newRng, randomInt, shuffle } from './rng.js';
import type { GameConfig, GameState, Role, SeatId } from './types.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 5;
export const TOTAL_INTEL = 14;
export const STARTING_INTEL = 1;

export interface Setup {
  handSize: number;
  maxTricks: number;
  /** Missions the Agents need. */
  missionTarget: number;
  /** Intel at which a player is revealed, and the Insider wins. */
  revealThreshold: number;
}

const SETUPS: Record<number, Setup> = {
  3: { handSize: 13, maxTricks: 11, missionTarget: 9, revealThreshold: 6 },
  4: { handSize: 12, maxTricks: 10, missionTarget: 7, revealThreshold: 5 },
  5: { handSize: 10, maxTricks: 9, missionTarget: 6, revealThreshold: 4 },
};

export function setupFor(players: number): Setup {
  const s = SETUPS[players];
  if (!s) throw new Error(`the game needs ${MIN_PLAYERS}–${MAX_PLAYERS} players, not ${players}`);
  return s;
}

export interface NewGame {
  /** Seats in turn order; which are bots. */
  bots: readonly boolean[];
  config: GameConfig;
  /** Eight random 32-bit words from a cryptographic source. */
  seed: readonly number[];
  /** Rematch: the previous game's first leader. Omit for a random dealer. */
  dealer?: SeatId;
}

export function newGame({ bots, config, seed, dealer }: NewGame): GameState {
  const n = bots.length;
  const { handSize } = setupFor(n);
  const rng = newRng(seed);
  const dealt = shuffle(DECK, rng);
  const roles = shuffle<Role>(bots.map((_, i) => (i === 0 ? 'insider' : 'agent')), rng);
  const missionDeck = shuffle(MISSIONS.map((x) => x.id), rng);
  const from = dealer ?? (randomInt(rng, n) as SeatId);
  const first = ((from + 1) % n) as SeatId;
  return {
    config: { ...config },
    phase: 'roleReveal',
    rng,
    // The rest of the deck is never recorded: undealt cards are out of the game unseen.
    seats: bots.map((isBot, i) => ({
      isBot,
      role: roles[i]!,
      revealed: false,
      hand: sortCards(dealt.slice(i * handSize, (i + 1) * handSize)),
      intel: STARTING_INTEL,
    })),
    dealer: from,
    firstLeader: first,
    leader: first,
    turn: first,
    missionDeck,
    missionOffer: null,
    discardedMissions: [],
    activeMission: null,
    completedMissions: [],
    trick: [],
    trickResult: null,
    tricksPlayed: 0,
    supply: TOTAL_INTEL - n * STARTING_INTEL,
    ready: [],
    votes: {},
    suitBreaks: [],
    outcome: null,
  };
}
