import type { Suit } from './cards.js';
import { valueOf } from './cards.js';
import { effectiveSuit, winningIndex } from './trick.js';
import type { PlayedCard } from './trick.js';

/** Play order within the trick. With 3 players, 3 and 'last' are the same card. */
export type Pos = 1 | 2 | 3 | 'last';

export type MissionRule =
  | { kind: 'wins'; pos: Pos } // that card wins the trick
  | { kind: 'extreme'; pos: Pos; dir: 'high' | 'low' } // strictly beats every other value
  | { kind: 'monotonic'; dir: 'up' | 'down' } // strict, each vs the previous
  | { kind: 'range'; min: number; max: number } // every card
  | { kind: 'parity'; parity: 'even' | 'odd' } // every card
  | { kind: 'sameSuit'; a: Pos; b: Pos } // effective suits
  | { kind: 'trumpCount'; min: number; max: number } // effective suits
  | { kind: 'trumpWins' };

export type MissionId = string;

export interface Mission {
  id: MissionId;
  text: string;
  trump: Suit;
  rule: MissionRule;
}

const m = (id: MissionId, trump: Suit, text: string, rule: MissionRule): Mission => ({ id, trump, text, rule });

/**
 * The standard deck: 24 missions, six per trump suit. This is a stand-in (design section 4).
 * To use another deck, change only this list.
 */
export const MISSIONS: readonly Mission[] = [
  m('blue-up', 'blue', 'Each card is higher than the previous one', { kind: 'monotonic', dir: 'up' }),
  m('blue-third-wins', 'blue', 'The third card wins', { kind: 'wins', pos: 3 }),
  m('blue-last-high', 'blue', 'The last card is the highest', { kind: 'extreme', pos: 'last', dir: 'high' }),
  m('blue-second-low', 'blue', 'The second card is the lowest', { kind: 'extreme', pos: 2, dir: 'low' }),
  m('blue-even', 'blue', 'Even numbers only', { kind: 'parity', parity: 'even' }),
  m('blue-no-trump', 'blue', 'No trump is played', { kind: 'trumpCount', min: 0, max: 0 }),

  m('green-first-wins', 'green', 'The first card wins', { kind: 'wins', pos: 1 }),
  m('green-first-high', 'green', 'The first card is the highest', { kind: 'extreme', pos: 1, dir: 'high' }),
  m('green-last-low', 'green', 'The last card is the lowest', { kind: 'extreme', pos: 'last', dir: 'low' }),
  m('green-1-7', 'green', 'Only numbers from 1 to 7', { kind: 'range', min: 1, max: 7 }),
  m('green-first-last-suit', 'green', 'The first and last cards share a suit', { kind: 'sameSuit', a: 1, b: 'last' }),
  m('green-one-trump', 'green', 'Exactly one trump is played', { kind: 'trumpCount', min: 1, max: 1 }),

  m('yellow-down', 'yellow', 'Each card is lower than the previous one', { kind: 'monotonic', dir: 'down' }),
  m('yellow-second-wins', 'yellow', 'The second card wins', { kind: 'wins', pos: 2 }),
  m('yellow-third-high', 'yellow', 'The third card is the highest', { kind: 'extreme', pos: 3, dir: 'high' }),
  m('yellow-7-13', 'yellow', 'Only numbers from 7 to 13', { kind: 'range', min: 7, max: 13 }),
  m('yellow-second-third-suit', 'yellow', 'The second and third cards share a suit', { kind: 'sameSuit', a: 2, b: 3 }),
  m('yellow-two-trumps', 'yellow', 'At least two trumps are played', { kind: 'trumpCount', min: 2, max: 5 }),

  m('pink-last-wins', 'pink', 'The last card wins', { kind: 'wins', pos: 'last' }),
  m('pink-second-high', 'pink', 'The second card is the highest', { kind: 'extreme', pos: 2, dir: 'high' }),
  m('pink-first-low', 'pink', 'The first card is the lowest', { kind: 'extreme', pos: 1, dir: 'low' }),
  m('pink-third-low', 'pink', 'The third card is the lowest', { kind: 'extreme', pos: 3, dir: 'low' }),
  m('pink-odd', 'pink', 'Odd numbers only', { kind: 'parity', parity: 'odd' }),
  m('pink-trump-wins', 'pink', 'A trump card wins', { kind: 'trumpWins' }),
];

const BY_ID = new Map(MISSIONS.map((x) => [x.id, x]));

export function missionById(id: MissionId): Mission {
  const mission = BY_ID.get(id);
  if (!mission) throw new Error(`unknown mission ${id}`);
  return mission;
}

/**
 * What the cards on the table already settle about the mission, for `players` players. It uses
 * nothing but those public cards, so it is safe to show: 'open' means it could still go either way.
 */
export function missionOutlook(mission: Mission, trick: readonly PlayedCard[], players: number): 'open' | 'failed' | 'complete' {
  const { rule, trump } = mission;
  const left = players - trick.length;
  if (left === 0) return missionSucceeds(mission, trick) ? 'complete' : 'failed';
  if (trick.length === 0) return 'open';
  const at = (pos: Pos) => (pos === 'last' ? players : pos) - 1;
  const played = (i: number) => i < trick.length;
  const values = trick.map((p) => valueOf(p.card));
  const suits = trick.map((p) => effectiveSuit(p, trump));
  const failedIf = (failed: boolean) => (failed ? 'failed' : 'open');
  switch (rule.kind) {
    case 'wins':
      return failedIf(played(at(rule.pos)) && winningIndex(trick, trump) !== at(rule.pos));
    case 'extreme': {
      const i = at(rule.pos);
      if (!played(i)) return failedIf(values.includes(rule.dir === 'high' ? 13 : 1));
      return failedIf(values.some((v, k) => k !== i && (rule.dir === 'high' ? v >= values[i]! : v <= values[i]!)));
    }
    case 'monotonic': {
      const step = rule.dir === 'up' ? 1 : -1;
      const end = values.at(-1)! + step * left;
      return failedIf(values.some((v, k) => k > 0 && (v - values[k - 1]!) * step <= 0) || end > 13 || end < 1);
    }
    case 'range':
      return failedIf(values.some((v) => v < rule.min || v > rule.max));
    case 'parity':
      return failedIf(values.some((v) => v % 2 !== (rule.parity === 'even' ? 0 : 1)));
    case 'sameSuit': {
      const [a, b] = [at(rule.a), at(rule.b)];
      if (!played(a) || !played(b)) return 'open';
      return suits[a] === suits[b] ? 'complete' : 'failed';
    }
    case 'trumpCount': {
      const n = suits.filter((s) => s === trump).length;
      if (n > rule.max || n + left < rule.min) return 'failed';
      return n >= rule.min && n + left <= rule.max ? 'complete' : 'open';
    }
    case 'trumpWins':
      return suits.includes(trump) ? 'complete' : 'open';
  }
}

/** Whether a completed trick fulfils the mission. */
export function missionSucceeds({ rule, trump }: Pick<Mission, 'rule' | 'trump'>, trick: readonly PlayedCard[]): boolean {
  const index = (pos: Pos) => (pos === 'last' ? trick.length : pos) - 1;
  const values = trick.map((p) => valueOf(p.card));
  const suits = trick.map((p) => effectiveSuit(p, trump));
  switch (rule.kind) {
    case 'wins':
      return winningIndex(trick, trump) === index(rule.pos);
    case 'extreme': {
      const at = index(rule.pos);
      const mine = values[at]!;
      return values.every((v, i) => i === at || (rule.dir === 'high' ? mine > v : mine < v));
    }
    case 'monotonic':
      return values.every((v, i) => i === 0 || (rule.dir === 'up' ? v > values[i - 1]! : v < values[i - 1]!));
    case 'range':
      return values.every((v) => v >= rule.min && v <= rule.max);
    case 'parity':
      return values.every((v) => v % 2 === (rule.parity === 'even' ? 0 : 1));
    case 'sameSuit':
      return suits[index(rule.a)] === suits[index(rule.b)];
    case 'trumpCount': {
      const n = suits.filter((s) => s === trump).length;
      return n >= rule.min && n <= rule.max;
    }
    case 'trumpWins':
      return suits[winningIndex(trick, trump)] === trump;
  }
}
