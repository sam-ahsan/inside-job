# Inside Job Online: Design Document

Audience: Claude Code, implementing in a new repo at `~/dev/inside-job`.
Reference project: `~/dev/president` (deployed, working).

## 0. Read this first

Inside Job is a **trick-taking card game with one hidden traitor**. Each trick has a public mission. Agents want missions to succeed; the Insider wants to win tricks and collect intel, and is secretly exempt from following suit. 3–5 players, about 20 minutes.

**The author of this document did not have access to `~/dev/president`.** Everything here about its internals is an assumption. So:

1. Before writing code, complete the audit in section 2 and write the result to `docs/REUSE.md`.
2. **On infrastructure** (framework, build, deploy, folder layout, message envelope, styling), the president repo wins over this document.
3. **On game rules and secrecy** (sections 3–7), this document wins.
4. Do not modify `~/dev/president`. Copy what you need. No shared package or monorepo.

Items marked **[Ruling]** are gaps in the published rules that this document resolves. Keep each one in a single named function or constant so it is easy to change.

### Scope

| In v1 | Later milestone | Out |
|---|---|---|
| 3–5 players, guest + room code | Special roles (M5) | Accounts, matchmaking |
| Full standard rules with wagering | Risky mode (M5) | Built-in voice |
| Bots to fill seats | 2-player "Larry" variant (M6, optional) | Rankings, stats |
| Reconnect, rematch | | Blank/custom role |

Assume players talk over Discord or in person. The game depends on table talk.

## 1. Success criteria

- Four people open a link, enter names, and start within a minute.
- Nobody can learn a hidden role, hand or discarded mission from the UI, network traffic, error messages or timing.
- A refresh or dropped connection returns the player to the same seat and state.
- It runs on the same Cloudflare plan and deploy flow as President, at no cost for a friends-sized group.

## 2. Audit of `~/dev/president`

Fill in this table in `docs/REUSE.md`, with file paths, then follow it.

| Concern | Find in president | Expected action |
|---|---|---|
| Build, lint, test, TS config | root configs | Copy |
| Cloudflare config and deploy script | `wrangler.*`, CI | Copy; new Worker name, new Durable Object class and migration |
| Room codes, create/join, host rights | lobby/server code | Copy |
| Guest identity and reconnect | session token handling | Copy; verify against section 7 |
| Room actor, persistence, hibernation, alarms | Durable Object | Copy the shell, replace the game calls |
| Message envelope and validation | shared protocol types | Copy the envelope, replace the payloads |
| **Per-player state filtering** | snapshot/broadcast code | **Rewrite** per section 7. President only hides hands; this game hides much more |
| Card, hand and table components | client UI | Adapt: new suits, wager marker, disabled state |
| Pixel theme, fonts, sound, animation | client styles | Copy the system, re-skin |
| Configurable rules panel | lobby UI | Copy the pattern, new options |
| Bot scheduling | server/bot code | Copy the scheduling, new strategy |
| Rules engine | game logic | Do not reuse; write new |

Also note any bugs or regrets you find there, and do not carry them over.

**Fallback if something is missing:** one Worker serving static assets and the API; one SQLite-backed Durable Object per room, addressed by room code; WebSocket Hibernation API; Durable Object alarms for timers (never `setTimeout`, which does not survive hibernation).

## 3. Standard rules (normative)

### 3.1 Components

- 52 cards: 4 suits (blue, green, yellow, pink), values 1–13.
- 24 standard missions, plus 4 risky missions (M5 only). Each has a condition and a trump suit.
- 14 intel tokens.

### 3.2 Setup by player count

| | 3p | 4p | 5p |
|---|---|---|---|
| Roles | 1 Insider + 2 Agents | 1 + 3 | 1 + 4 |
| Cards dealt each | 13 | 12 | 10 |
| Cards left when tricks end | 2 | 2 | 1 |
| Maximum tricks | 11 | 10 | 9 |
| Missions for Agents to win | 9 | 7 | 6 |
| Intel for Insider to win (`revealThreshold`) | 6 | 5 | 4 |

- Undealt cards are removed unseen.
- Each player starts with 1 intel token, visible to all. The rest form the supply.
- The first dealer is random. The first leader sits to the dealer's left. In a rematch, the previous first leader becomes dealer, so the start moves one seat left.

Invariant: starting tokens + maximum tricks = 14 at every player count, so the supply cannot run out. Assert this.

### 3.3 One trick

1. **Mission.** The leader privately draws two missions and picks one. It becomes public. The other is discarded and stays secret.
2. **Lead.** The leader plays any card. Its printed suit is the led suit.
3. **Follow.** Others play clockwise, one card each. Agents must follow the led suit if they can; otherwise any card is legal. **The Insider may always play any card.**
4. **Wager (optional, same action as the card).** A player may put 1 of their intel tokens on the card they play. Not allowed for the leader, for a player whose role is revealed, or for a player with no tokens. Following suit is judged on the printed suit. A wager on a card already in trump is allowed.
5. **Resolve** (3.4).

A wagered card counts as the trump suit both for winning the trick and for the mission. Its value does not change.

**Trick winner:** the highest trump by effective suit; if no trump was played, the highest card of the led suit. Two trumps can tie on value because of wagers; the later-played one wins.

### 3.4 Resolution order

Implement exactly in this order:

1. Determine the winner.
2. Evaluate the mission using effective suits.
3. The winner takes 1 token from the supply plus all wagered tokens. This happens whether or not the mission succeeded.
4. If the mission succeeded, add 1 to completed missions.
5. If the winner has at least `revealThreshold` tokens and is unrevealed, reveal their role publicly.
6. Check for a win:
   - Insider at or above the threshold: **Insider wins**, even if the Agents hit their target on the same trick.
   - Otherwise, completed missions at target: **Agents win**.
7. A revealed Agent plays on, but can no longer wager or be voted for. They stay revealed even if their token count later changes. They can still vote.
8. If hands are down to the "cards left" number, go to the final vote. Otherwise the trick winner leads the next trick.

### 3.5 Final vote

- Open discussion, then everyone votes simultaneously and secretly.
- You cannot vote for yourself or for a revealed player.
- Votes are revealed together. Strictly most votes on the Insider: **Agents win**. Anyone else, or any tie for most: **Insider wins**.
- **[Ruling]** A player with no legal target abstains automatically. This can happen to the Insider in a 3-player game when both Agents are revealed.

### 3.6 Table talk

Players may not state what is or isn't in their hand, may not describe the discarded mission, and may not look back through played cards. They may discuss played cards from memory and accuse anyone at any time.

The software enforces only the part it can: **no trick history in the UI or in client state.** Show the talk rules in the help panel.

## 4. Missions

### 4.1 Status of the mission list

The rulebook shows only some mission cards; the full list is not published in it. **The deck below is a stand-in.** Rows marked ✔ match cards seen in the rulebook. The rest are original designs, informed by the kinds of missions reviewers describe. Keep the deck as pure data so the owner can replace it from a physical copy without touching logic.

### 4.2 Rule types

```ts
type Pos = 1 | 2 | 3 | 'last';           // play order within the trick

type MissionRule =
  | { kind: 'wins'; pos: Pos }                       // that card wins the trick
  | { kind: 'extreme'; pos: Pos; dir: 'high' | 'low' } // strictly beats every other value
  | { kind: 'monotonic'; dir: 'up' | 'down' }        // strict, each vs the previous
  | { kind: 'range'; min: number; max: number }      // every card
  | { kind: 'parity'; parity: 'even' | 'odd' }       // every card
  | { kind: 'sameSuit'; a: Pos; b: Pos }             // effective suits
  | { kind: 'trumpCount'; min: number; max: number } // effective suits
  | { kind: 'trumpWins' }
  | { kind: 'wagered'; anyOf: Pos[] };               // risky missions

interface Mission { id: string; text: string; trump: Suit; rule: MissionRule; risky?: true }
```

- `extreme` and `monotonic` compare printed numbers across all suits. Equal values fail the mission.
- `extreme` is about numbers only and is independent of who wins the trick.
- In a 3-player game, `3` and `last` are the same card. That is fine.

### 4.3 Standard deck (24, six per trump suit)

| Trump | Missions |
|---|---|
| Blue | Each card higher than the previous ✔ · Third card wins · Last card is the highest · Second card is the lowest · Even numbers only · No trump played |
| Green | First card wins · First card is the highest · Last card is the lowest · Only 1–7 · First and last cards share a suit · Exactly one trump played |
| Yellow | Each card lower than the previous ✔ · Second card wins ✔ · Third card is the highest · Only 7–13 ✔ · Second and third cards share a suit · At least two trumps played |
| Pink | Last card wins · Second card is the highest ✔ · First card is the lowest · Third card is the lowest ✔ · Odd numbers only · A trump card wins |

### 4.4 Risky missions (4, used in M5)

| Trump | Condition |
|---|---|
| Green | Second card carries an intel token |
| Yellow | Third card carries an intel token |
| Pink | Last card carries an intel token |
| Blue | Second or third card carries an intel token |

When risky missions are in the deck, a drawn risky mission must be chosen. If both are risky, the leader picks either.

### 4.5 Balance check already done

A rough simulation of this deck (600 games per setting, no wagering, players estimating success by random sampling) with **no Insider** had Agents reaching their target before the last trick in 83% / 94% / 79% of games at 3 / 4 / 5 players. So the targets are reachable with this deck.

With an Insider who grabbed every trick possible, that Insider usually won. The simulated Agents barely tried to deny tricks or act on suspicion, so do not read it as a real win rate. It does show two things:

- Agent bots must actively deny tricks to suspicious players, not only chase missions.
- "Each higher" and "each lower" succeeded only about 5–15% of the time at 5 players. They come from the real game, so keep them, but look here first if 5-player games feel unfair.

## 5. Special roles and risky mode (M5)

Host-configured, 4–5 players only. Each special role replaces a standard Agent, except Prof. No, who replaces the Insider. All players see which roles are in the game before the deal.

| Role | Side | Public from start | Behaviour |
|---|---|---|---|
| Bugged Agent | Agents | Yes | If they ever hold more than 1 token, the Insider side wins immediately |
| Paranoid Agent | Agents | No | Casts two votes, for two different players. If revealed, may stack both on one |
| Risky Agent | Agents | No | Forces risky missions into the deck. If revealed by intel, Agents win immediately |
| Sleeper Agent | Agents, then Insider | No | Wins with Agents while unrevealed. If revealed, switches to the Insider side and cannot vote. Must follow suit |
| The Decoy | Neutral | No | Wins only by getting the most votes; then everyone else loses. If tied for most with the Insider, both win |
| The Accomplice | Neutral | Yes | Before trick 1, picks a partner and privately sees their role. Wins if the partner wins. Holds no tokens and cannot vote. If they win a trick: no token is taken from the supply, the partner loses 1 token, and wagered tokens return to the supply |
| Tim Shady | Neutral | No | Wins only if the player to his right loses. If revealed, takes 1 token from that player and cannot vote |
| Prof. No | Insider | No | Need not follow suit. `revealThreshold` becomes 4 (4p) or 3 (5p). **No** revealed player may vote. Wins immediately if everyone else is revealed; loses immediately if revealed |

Notes and rulings:

- "Right" means the previous seat in turn order.
- A publicly revealed role cannot wager or be voted for, so the Bugged Agent and Accomplice never wager. The Bugged Agent starts with 1 token, so winning any trick loses the game for the Agents.
- Allow at most 2 special roles. Reject Bugged + Accomplice, and any two neutrals. The rulebook advises against both; for neutrals it also prevents a circular win condition (Tim Shady to the left of an Accomplice who picked him).
- **[Ruling]** The Accomplice's choice of partner is public; the partner's role is shown only to the Accomplice.
- **[Ruling]** The Decoy tying with a non-Insider is an ordinary tie: the Insider side wins.
- **[Ruling]** If the Sleeper is revealed on the trick that completes the Agents' target, the reveal happens first, so the Sleeper loses.
- **[Ruling]** Anywhere the rules say "the Insider wins", Prof. No takes that place when in play. He has no intel win.
- **[Ruling]** The reveal threshold applies to every role, including the lower Prof. No numbers.

Win-check order with special roles (step 6 of 3.4), first match ends the game:

1. Insider at threshold; or Bugged Agent above 1 token; or Prof. No is the only unrevealed player: **Insider side wins**
2. Prof. No revealed; or Risky Agent revealed; or missions at target: **Agents win**

Then compute individual winners: Agents and Insider sides, then Sleeper (by current side), then the Decoy, then Accomplice and Tim Shady from the outcome of the player they depend on.

**Risky mode** is a separate toggle that adds the 4 risky missions without the Risky Agent. Allowed at 3–5 players.

## 6. Engine

Pure TypeScript in its own module, with no Cloudflare, network, clock or DOM imports. All randomness comes from an RNG stored in the state and seeded by the server with `crypto.getRandomValues`.

```ts
applyAction(state: GameState, seat: number, action: Action): Result<{ state; events }>
legalCards(state, seat): CardId[]
viewFor(state, viewer: number | 'spectator'): PlayerView
```

### 6.1 Phases

```
lobby → roleReveal → [accomplicePick] → missionSelect → playing → trickResult
                                             ↑                        │
                                             └──── next trick ────────┤
                        gameOver ←──── early win ─────────────────────┤
                        gameOver ← vote ← discussion ←─ cards used up ┘
```

- `roleReveal`: each player confirms they have seen their role; continues when all have.
- `trickResult`: the completed trick stays visible for about 4 seconds, then the server advances by alarm. The cards then leave client state for good.
- `discussion`: 3 minutes by default. Ends early when all humans are ready.
- `gameOver`: reveals all roles, votes and remaining hands, plus a **"Caught breaking suit"** list showing each time the Insider played off-suit while able to follow. Record this server-side as it happens.

### 6.2 Core state

```ts
interface GameState {
  config: GameConfig;
  phase: Phase;
  rng: RngState;                         // secret
  seats: {
    playerId: string; name: string; isBot: boolean;
    role: Role;                          // secret unless revealed
    revealed: boolean;
    hand: CardId[];                      // secret
    intel: number;
  }[];
  dealer: number; firstLeader: number; leader: number; turn: number;
  missionDeck: MissionId[];              // secret
  missionOffer: [MissionId, MissionId] | null; // leader only
  discardedMissions: MissionId[];        // secret
  activeMission: MissionId | null;
  completedMissions: MissionId[];
  trick: { seat: number; card: CardId; wagered: boolean }[];
  tricksPlayed: number;
  supply: number;
  votes: Record<number, number[]>;       // secret until all are in
  suitBreaks: { trick: number; seat: number; card: CardId; led: Suit }[]; // secret
  outcome: { reason: EndReason; winners: number[] } | null;
}
```

### 6.3 Actions

| Action | Phase | Who |
|---|---|---|
| `ackRole` | roleReveal | each seat |
| `pickPartner { seat }` | accomplicePick | Accomplice |
| `chooseMission { missionId }` | missionSelect | leader |
| `playCard { cardId, wager }` | playing | current turn |
| `readyToVote` | discussion | each seat |
| `castVote { targets }` | vote | eligible seats; final once sent |

### 6.4 Config

| Option | Default |
|---|---|
| Wagering | On (turn off for a first game) |
| Discussion timer | 3 min; 1–10 or none |
| Turn timer | Off; 30/60/90 s |
| Risky mode | Off |
| Special roles | None |
| Fill empty seats with bots | Off |

On a turn timeout the server picks a random mission, or a random card that **follows suit where possible**, with no wager, whatever the role. An unsubmitted vote counts as an abstention.

## 7. Secrecy (the highest-risk part)

The client must never receive a secret and merely hide it. `viewFor` builds a new object from an allow-list; never copy the state and delete fields.

| Data | Who may receive it |
|---|---|
| Own role, own hand, own legal cards | That player only |
| Mission offer | Leader only. Others see "choosing a mission" |
| Discarded missions, RNG, undealt cards, `suitBreaks` | Nobody until game over (RNG never) |
| Another player's role | Everyone once revealed; the Accomplice for their partner |
| Votes | Counts of who has voted only, until all are in |
| Previous tricks | Nobody. The UI must not offer them |
| Token counts, mission progress, active mission, current trick, cards-in-hand counts | Everyone |

Subtle leaks to prevent:

- **Off-suit plays.** Never tell the table that a play broke suit, or that a player "had no" suit. Same animation, sound and log text for every play.
- **Rejections.** Illegal-play errors go only to the sender.
- **Timing.** Never auto-play a player's only legal card. Bots wait a random delay unrelated to their role.
- **Logs.** Do not write roles or hands to Worker logs in production.
- **Paranoid Agent.** The second ballot appears only on that player's own screen. Others see a plain "voted".
- **Identity.** The reconnect token is a random secret tied to a seat, never included in any broadcast. Joining with the same display name must not give access to a seat.
- **Spectators.** They get the public view only.

## 8. Server and protocol

Use President's envelope. If there is none, use the following.

- Client to server: `{ type, reqId, payload }`, validated by schema.
- Server to client: a full `PlayerView` after each change, with a monotonically increasing `version`, plus a short `events` list for animation. Views are small; do not build diffs.
- Events are filtered per viewer by the same allow-list rule as views.
- The server derives the seat from the socket's session. Never trust a seat sent by the client.
- Ignore duplicate `reqId`s and reject actions for the wrong phase or turn.
- Persist state before broadcasting. The room must survive hibernation and eviction in every phase.
- One alarm slot exists per Durable Object: store a list of pending deadlines and always schedule the earliest.
- Delete room storage after 24 hours without activity.

**Disconnects.** Mark the seat as away and wait. The host may hand the seat to a bot, which inherits hand and role; the player takes over again on return. The host is never shown the role. If the host leaves, host rights pass to the next connected human.

**Rematch.** Same room, seats and config; rotate the dealer (3.2).

## 9. Client

Reuse President's pixel look and feel with a spy theme. **Make original art, icons and card text.** Do not copy the published game's artwork, logo, characters or card layouts.

### Screens

1. **Home:** create or join by code; name.
2. **Lobby:** seats, bots, settings, shareable link.
3. **Role reveal:** press and hold to see your role and goal, so it is safe with people nearby.
4. **Table:** described below.
5. **Discussion and vote:** token and mission totals, timer, pick a player, confirm.
6. **Game over:** votes revealed together, then roles, winners, suit-break list, rematch.

### Table

- Top: missions completed / target, tricks remaining, intel threshold.
- Centre: active mission with a large trump icon; cards in play order, numbered 1, 2, 3…, since many missions depend on position.
- Around: other players with token count, leader marker, turn marker, revealed role if any.
- Bottom: own hand sorted by suit, a wager toggle beside the play button, and a small role peek button.
- A live mission hint is allowed only when certain from **public** cards: "still possible", "failed" or "complete". It must not use hands.

### Interaction

- Play takes two steps (select, then confirm), because a misplay can expose the Insider.
- Agents see illegal cards dimmed. For the Insider every card is playable, with a small private marker on cards that break suit.
- Suits differ by icon as well as colour.
- Must work on a phone at 375 px wide, with 13 cards in hand.
- Respect reduced-motion settings; sound can be muted.

## 10. Bots

Bots use `viewFor` for their own seat only, never raw state. They may remember public events, as a person could.

**Card and mission choice.** For each legal option, deal the unseen cards at random to the other players many times, play out the trick, and estimate `P(mission succeeds)` and `P(each seat wins)`.

- Agent score: mission success, minus a penalty for each seat's win chance weighted by suspicion and by how close that seat is to the threshold.
- Insider score: own win chance and mission failure, minus a cost for breaking suit. The cost is high early and falls as the threshold gets close.
- Wager only when it clearly raises the score.

**Suspicion.** One score per seat:

- **Proof:** a seat that played off-suit on a led suit and later plays a card of that suit is certainly exempt from following suit, since hands never gain cards.
- Raise suspicion for off-suit plays that sank a mission or won a trick.
- Lower it slightly for plays that rescued a mission.

Vote for the highest suspicion. An Insider bot votes for the most suspected other player. Cap the sampling so a decision stays well under the Worker CPU limit.

## 11. Two-player variant (M6, optional)

A shared dummy, Larry, is the third seat. Standard roles only, no risky missions (Larry cannot wager, so some could not succeed).

- Deal 10 cards to each player; the other 32 form Larry's stack. Roles: 2 Agents and 1 Insider across the two players and Larry. Larry's role is hidden from both.
- Tokens: 1 each, 3 for Larry. 9 tricks. Agents need 7 missions; the reveal threshold is 6, including for Larry.
- Order is always leader, Larry, other player. The non-leader controls Larry: draw 3 from his stack, play 1, return 1 to the top, discard 1. Larry must follow suit if one of the 3 can, even when an Insider controls him.
- Next leader: the trick winner, or Larry's controller if Larry won. Larry never leads. The non-leader always controls him.
- Vote: each player accuses the other or Larry. If any Agent accused an Agent, the Insider wins; otherwise the Agents win. Ties do not matter.

## 12. Tests

**Rules, from the rulebook's examples**

1. Trump yellow, mission "only 7–13": pink 8, pink 10, yellow 7, pink 12. The yellow 7 wins and the mission succeeds.
2. Trump yellow, mission "second card wins": green 13, green 5 with a wager, yellow 5, green 4. The third player wins (later tie), takes 2 tokens, and the mission fails.

**Rules, other**

3. An Agent able to follow is rejected when playing off-suit; the Insider is accepted.
4. A wager is rejected from the leader, a revealed player, and a player with no tokens.
5. A wagered card still must follow the printed suit, and counts as trump for `sameSuit` and `trumpCount`.
6. Insider threshold and Agent target on the same trick: Insider wins.
7. An Agent at the threshold is revealed, cannot wager or be voted for, and can still vote.
8. Tied vote: Insider wins. A player with no legal target abstains without blocking the vote.
9. Each mission rule has a passing, failing and equal-value case, at 3, 4 and 5 cards.
10. Each special role and each ruling in section 5 has a test (M5).

**Properties, over thousands of random games at every player count**

- Tokens always total 14: supply + players + wagered.
- No card is duplicated; hands stay in step.
- Every game ends within the maximum number of tricks.
- The same seed and actions give the same result.

**Secrecy**

- For each random state and viewer, change every secret that viewer should not know and assert that `viewFor` output is identical.
- Assert the same for events and error messages.
- An off-suit play by the Insider and by an Agent with no card of that suit give identical output to every other player.

**Integration**

- Disconnect and reconnect in every phase, including after the Durable Object restarts.
- One end-to-end game with four browser contexts.

## 13. Milestones

Commit at each one and stop for review after M0, M2 and M4.

| | Deliverable | Done when |
|---|---|---|
| **M0** | Audit and `docs/REUSE.md`; skeleton deployed | A new Worker URL serves an empty lobby |
| **M1** | Engine, missions, `viewFor` | Section 12 rules (1–9), property and secrecy tests pass |
| **M2** | Room server and plain UI | Four browsers finish a full game, including a refresh mid-trick |
| **M3** | Bots | One human and three bots finish a game; 1,000 bot-only games run without error |
| **M4** | Pixel UI, sound, phone layout, help panel | Playable on a phone at 375 px; deployed for friends |
| **M5** | Special roles and risky mode | Test 10 passes; invalid role combinations are blocked in the lobby |
| **M6** | Two-player variant | Only if the owner asks |

## 14. Questions for the owner

Use the default if there is no answer; none of these block M0–M3.

1. Do you own the physical game? If so, replace the stand-in deck in 4.3 with the real 24 missions. *Default: keep the stand-in.*
2. Should the last trick be viewable for longer than 4 seconds? *Default: no, matching the rulebook.*
3. Is a text chat needed? *Default: include it only if President already has one.*

## Sources

- Rulebook: https://thamesandkosmos.com/manuals/full/InsideJobRulebook_WEB_682484-02-301122.pdf (read page by page; automated text extraction scrambles the special roles, so check against the page images)
