# Inside Job

A real-time browser game for 3–5 players: win missions by taking tricks while one hidden Insider works against you. It runs on Cloudflare Workers with one Durable Object per room.

The rules and design are in [INSIDE_JOB_DESIGN.md](INSIDE_JOB_DESIGN.md). What was copied from President, and what was changed, is in [docs/REUSE.md](docs/REUSE.md).

**Status:** M4. The full standard game for three to five players, any mix of people and bots, with its own look, sound and rules panel. It hasn't been deployed yet.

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

## Deploy to Cloudflare

Cloudflare builds and deploys from GitHub. There are no secrets or variables to set, and the database is created by the first deploy.

1. Push this repository to GitHub, with `main` as the default branch.
2. In the [Cloudflare dashboard](https://dash.cloudflare.com), open **Workers & Pages**, choose **Create application**, then **GitHub**, and pick the repository.
3. Fill in the build settings:

   | Setting | Value |
   | --- | --- |
   | Worker name | `inside-job` (it must match `name` in `apps/server/wrangler.jsonc`, or the build fails) |
   | Production branch | `main` |
   | Root directory | `apps/server` |
   | Build command | `pnpm -w build` |
   | Deploy command | `npx wrangler deploy` |

4. Choose **Save and Deploy**. The game is then at `https://inside-job.<your-subdomain>.workers.dev`.
5. Check it: `/api/health` should answer, and a room with two bots should play a full trick.

After that, every push to `main` deploys. If a build says a package is missing, put `pnpm install --frozen-lockfile &&` in front of the build command. Cloudflare's docs don't say where it installs packages when the root directory is a subfolder.

Bots think for about 1 ms per move, and up to about 4 ms on the first one, measured on a laptop. Cloudflare's free plan allows 10 ms of CPU per request. If the Worker's logs show "Exceeded CPU", lower `PLAYOUTS` in `packages/engine/src/bots/standard.ts`.

GitHub Actions (`.github/workflows/ci.yml`) only runs the checks. It doesn't deploy.

## Layout

```
packages/engine    Pure rules, missions, per-player views and bots. No I/O, clock or ambient randomness (enforced by ESLint).
packages/protocol  zod schemas for every message and the PlayerView.
packages/room      Pure room logic: seats, host, running a game, deadlines, views.
apps/server        Worker router and RoomDO: sockets, storage, the alarm.
apps/web           React SPA, built into apps/server/public.
e2e                Playwright tests against `wrangler dev`.
```
