# What we reuse from President

Audit of `~/dev/president` at commit `b04a865`, as asked for in section 2 of the design document. Paths are relative to that repo. President was not modified.

| Concern | Where in president | What we do |
|---|---|---|
| Build, lint, test, TS config | `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js` | Copied, with the same pinned versions. Card-manifest, simulator and slow-test scripts dropped until needed |
| Cloudflare config, deploy | `apps/server/wrangler.jsonc`, `.github/workflows/ci.yml` | Copied. Worker is `inside-job`, with its own `RoomDO` class and `v1` migration. CI also does a deploy dry run. Workers Builds deploys through the dashboard, as in president |
| Room codes, create/join, host | `apps/server/src/index.ts`, `apps/server/src/room/codes.ts`, `packages/room/src/logic.ts` | Router and codes copied. Lobby logic rewritten smaller, for 5 seats |
| Guest identity, reconnect | `hello()` in `packages/room/src/logic.ts`, `apps/web/src/lib/storage.ts` | Same design: a random 128-bit token per seat, kept in localStorage. Meets section 7: it is never broadcast, and a matching name gives no access |
| Room actor, storage, hibernation, alarm | `apps/server/src/room/RoomDO.ts` | Shell copied: hibernating sockets, one JSON row in SQLite, one alarm for a list of deadlines |
| Message envelope | `packages/protocol/src/{client,view}.ts` | Same style: flat `{ type, ... }` messages checked by zod, and `welcome` / `state` / `error` replies with full snapshots. No `reqId`; see "Stale and duplicate actions" |
| Per-player filtering | `packages/engine/src/view.ts`, `buildView` | Rewritten as `viewFor` in `packages/engine/src/view.ts` |
| Card, hand, table components | `apps/web/src/components/{Card,Hand,Pile,OpponentSeat}.tsx`, `cards/fanLayout.ts` | `fanLayout.ts` copied, with wider strips to tap. The rest is new. The PNG faces can't be used: they are French suits, and this game has four coloured suits numbered 1–13, drawn here as text-based pixel icons in `PixelIcon.tsx` |
| Theme, fonts, sound, animation | `apps/web/src/{index.css,theme.ts}`, `lib/sound.ts`, `components/ui.tsx` | Same approach (palette with a sync test, synthesized sounds, chunky buttons, both fonts) with a new palette. The fonts are served by us instead of Google. No WebGL background, CRT effect or deal animation |
| Rules panel | `apps/web/src/components/RulesEditor.tsx` | Copy the pattern in M2 |
| Bot scheduling | `schedule()` and `fireTimer()` in `packages/room/src/logic.ts` | Copy the pattern in M3, with a different source for the delay |
| Rules engine | `packages/engine` | Not reused. Its purity lint rules are |
| Practice mode in the browser | `apps/web/src/local/LocalRoom.ts` | Not reused. Solo play is a server room with bots |
| Text chat | None | None |

## Problems we don't carry over

Fixed in M0:

- **Room wipe.** `RoomDO` creates its table only in the constructor, but `deleteAll()` on expiry drops it. If the same code is used again before the object is evicted, the insert has no table. We recreate it after wiping.
- **Repeated alarms.** `handleAlarm` always runs the earliest timer, due or not. Cloudflare may deliver an alarm more than once, so a repeat could end a turn or delete a room early. We only run deadlines that are due.
- **Reply before save.** Replies to the sender go out before the state is written, and a failed write leaves the edited room in memory. We save first, and reload from storage if saving fails.
- **Ghost seats.** A seated socket that sends `hello` with an unknown token gets a second seat, and the first one still shows as connected. A seated socket now keeps its seat.
- **Missing host.** If the creator never joins their own room, nobody ever becomes host. Our deadline runs whenever the host is missing, including before they arrive, and someone else is there.
- **Loose view schemas.** zod's `z.object` drops unknown fields, so a leaked secret would vanish before a test saw it. Server message schemas are strict here, and the tests also check the raw text.

Fixed in M1:

- **Guessable deals.** Each deal comes from one 32-bit seed. A player can try all 4 billion against their own hand and learn every other hand. Here that would reveal the Insider too. We use a 256-bit seed with ChaCha20 as the generator, so seeing part of its output doesn't help either.
- **Past tricks in the view.** `played` and `lastCleared` show old cards. `viewFor` sends the current trick only, and the count of completed missions rather than which ones.

Fixed in M2:

- **Stale and duplicate actions.** President rejects an action whose `expectedVersion` isn't the latest room version, which also stops duplicates. But simultaneous votes would reject each other, and our `version` also moves when a connection drops. Game actions carry `step` instead, which changes only when the turn or phase does. A repeated confirmation or vote gets `ALREADY_DONE`, which the client ignores.
- **Automatic bots.** A player who is gone for 20 seconds is played by a bot. Here the game waits until the host hands the seat over, and the player takes it back by returning.
- **Bot delay from the deal seed.** The delay is derived from the secret seed, so timing carries information about it. Ours comes from separate randomness.

## Other differences

- Rooms are deleted 24 hours after the last activity, not 2 hours after the last person leaves.
- Ports are 8788, 5174 and 8798 (e2e), so both projects can run at once. The e2e suite never reuses a server that is already running.
