// Bot-only games: win rates and thinking time. pnpm sim [players] [games] [agents] [insider]
import { simulate } from '../src/bots/sim.js';
import type { BotKind } from '../src/bots/sim.js';

const first = Number(process.env.SEED ?? 0);
const [players = '4', games = '300', agents = 'standard', insider = 'standard'] = process.argv.slice(2);
const kinds = { agents: agents as BotKind, insider: insider as BotKind };
const ends: Record<string, number> = {};
const times: number[] = [];
let caughtBreaking = 0;
for (let seed = first; seed < first + Number(games); seed++) {
  const s = simulate(Number(players), seed, kinds, (decide) => {
    const start = performance.now();
    const action = decide();
    times.push(performance.now() - start);
    return action;
  });
  const key = `${s.outcome!.side} by ${s.outcome!.reason}`;
  ends[key] = (ends[key] ?? 0) + 1;
  caughtBreaking += s.suitBreaks.length;
}
times.sort((a, b) => a - b);
const at = (q: number) => times[Math.floor(q * (times.length - 1))]!.toFixed(2);
const percent = (x: number) => `${((100 * x) / Number(games)).toFixed(0)}%`;
const agentsWon = Object.entries(ends).reduce((sum, [k, v]) => sum + (k.startsWith('agents') ? v : 0), 0);
console.log(
  `${players}p, ${games} games, agents ${agents} vs insider ${insider}: agents win ${percent(agentsWon)}`,
  Object.fromEntries(Object.entries(ends).sort().map(([k, v]) => [k, percent(v)])),
  `suit breaks/game ${(caughtBreaking / Number(games)).toFixed(1)}; ms per decision p50 ${at(0.5)} p99 ${at(0.99)} max ${at(1)}`,
);
