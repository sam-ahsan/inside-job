# Inside Job

A real-time browser game for 3–5 players: win missions by taking tricks while one hidden Insider works against you. It runs on Cloudflare Workers with one Durable Object per room.

The rules and design are in [INSIDE_JOB_DESIGN.md](INSIDE_JOB_DESIGN.md). What was copied from President, and what was changed, is in [docs/REUSE.md](docs/REUSE.md).

**Status:** M3. Three to five players, any mix of people and bots, can play the full standard game. The look is a placeholder; the real theme, sound and help panel come next.

## Run it locally

You need Node 22 and pnpm.

| Command | What it does |
| --- | --- |
| `pnpm install` | Installs everything |
| `pnpm dev` | Worker on port 8788 and Vite on port 5174. Open http://localhost:5174 |
| `pnpm serve:lan` | Builds and serves on your Wi-Fi, and prints a URL for phones |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | Code checks and unit/Worker tests |
| `PROPERTY_GAMES=3000 pnpm test` | The same, with more random games per player count (default 1,000) |
| `pnpm sim 4 1000` | Bot-only games: win rates and thinking time. Arguments: players, games, then `standard` or `random` for the Agents and for the Insider |
| `pnpm e2e` | Playwright browser tests (first run `pnpm --filter @inside-job/e2e exec playwright install chromium`) |
| `pnpm deploy:dry` | Builds and validates the Worker bundle without deploying |

`TIMER_SCALE` (via `wrangler dev --var` or `apps/server/.dev.vars`) multiplies every timeout, for testing.

## Layout

```
packages/engine    Pure rules, missions, per-player views and bots. No I/O, clock or ambient randomness (enforced by ESLint).
packages/protocol  zod schemas for every message and the PlayerView.
packages/room      Pure room logic: seats, host, running a game, deadlines, views.
apps/server        Worker router and RoomDO: sockets, storage, the alarm.
apps/web           React SPA, built into apps/server/public.
e2e                Playwright tests against `wrangler dev`.
```
