# Multiplayer and authentication

The SDK handles versioned snapshots and moves. Your server owns player identity, authorization, provisioning, rules, expiration and rate limits. The SDK has no user directory, login route, token issuer or bundled credentials.

## Try the room counter

A room holds one shared game state. Imagine two people watching the same scoreboard. The **player** can add a point. The **spectator** can only watch. The **version** identifies the state a person saw when they made a move.

[Open the counter](https://rutmus.github.io/web-games-sdk/server/) and press the buttons in order. Both people start at score 0, version 0.

| Action              | What the room checks                                               | Result              | Score / version |
| ------------------- | ------------------------------------------------------------------ | ------------------- | --------------- |
| 1. Add 1 as player  | The player can score and sent version 0.                           | `200` accepted      | 1 / 1           |
| 2. Try as spectator | Version 1 is current, but this role cannot score.                  | `422` invalid move  | 1 / 1           |
| 3. Replay old move  | The player sent version 0 again. The room is already at version 1. | `409` stale version | 1 / 1           |

The counter makes the score and version move together. In a board game, moving a piece could advance the version without changing the score. If two tabs submit moves against the same version, only one can update the room. The other tab should read the new state before the player tries again.

[The demo](https://github.com/rutmus/web-games-sdk/blob/main/examples/server/demo.js) runs two clients in one browser tab. Their `request` functions pass Fetch requests directly to the same handler and `memoryRooms()` store. Reloading clears the room. Opening a second tab creates an independent room.

### Connect real players

- Host the handler in a server route such as a Cloudflare Worker. Have both clients use the same room path on your game’s origin. Remove the demo’s custom `request` function so the client uses the network.
- On each request, verify the session and look up the player's seat on the server. The demo supplies fixed roles locally so anyone can test both.
- The [worker example](https://github.com/rutmus/web-games-sdk/blob/main/examples/server/worker.mjs) uses the same move rules with `d1Rooms(db)`. You can also implement `RoomStore` on your own database.
- Use `room.subscribe` on each device to refresh its view. Send a move with the version from that view. The server computes the new score.

## Request flow

1. The game signs a player in through its own server. Construct `roomClient` with a same-origin path. Browser requests allow same-origin cookies. An optional `headers()` callback can supply fresh headers on every request.
2. `read()` sends a GET. `act(action, version)` POSTs JSON containing the action and the version the player saw. The client blocks redirects and omits the referrer.
3. `roomHandler` checks the method, room ID and any supplied Origin, then loads the current record. It calls `authorize(request, id, state)` on every read and write. Return the authenticated seat or null.
4. For a move, the handler checks content type, the 16 KiB request limit and version. `move` validates the action and turn. The store must check the version and write atomically.
5. `view(state, seat)` selects what that seat may see. The response contains only `{ version, state: view }` and uses `Cache-Control: no-store`.

See [client](https://github.com/rutmus/web-games-sdk/blob/main/src/client.ts), [server](https://github.com/rutmus/web-games-sdk/blob/main/src/server.ts) and the [D1 example](https://github.com/rutmus/web-games-sdk/blob/main/examples/server/worker.mjs).

## Server

```ts
import { memoryRooms, roomHandler } from '@rutmus/web-games-sdk/server'

type State = { count: number; ownerId: string }
const rooms = memoryRooms<State>()

// Provision rooms only from trusted server code.
export function newCounter(id: string, ownerId: string) {
  return rooms.create(id, { count: 0, ownerId })
}

export function counterRoute(verifiedUser: (request: Request) => Promise<string | null>) {
  return roomHandler(rooms, {
    async authorize(request, id, state) {
      const user = await verifiedUser(request)
      return user && user === state.ownerId ? 'owner' : null
    },
    view: (state) => ({ count: state.count }),
    move: (state, seat, action) =>
      seat === 'owner' && action === 'increment' ? { ...state, count: state.count + 1 } : null,
  })
}
```

Pass the resulting function a Fetch `Request` and a validated room ID from your router. IDs accept 1–64 letters, digits, underscores or dashes. Implement `verifiedUser` with your own session verifier. Check expiration, revocation and room membership. Never accept a claimed seat, display name or local guest ID as proof of identity. Apply CSRF protection for cookie sessions and enforce endpoint quotas. A missing Origin is allowed for non-browser clients, so the Origin check alone cannot authorize a move.

Use `memoryRooms()` for local development. For D1, apply the exported `schema` once and use `d1Rooms<State>(env.DB)`. Keep bindings server-side. Separate games by database or namespace their server-side room IDs. Other backends implement `RoomStore` with `create`, `read` and atomic `replace` operations.

## Client

```ts
import { roomClient } from '@rutmus/web-games-sdk'

const room = roomClient<{ count: number }, 'increment'>('/rooms/demo')
const current = await room.read()
const next = await room.act('increment', current.version)
console.log(next.state.count)

const stop = room.subscribe(
  (snapshot) => console.log(snapshot.state.count),
  (error) => console.warn('Room refresh failed'),
)
// Call stop() when leaving the room.
```

If your host uses short-lived bearer credentials, provide `headers: () => ({ Authorization: 'Bearer ' + currentAccessToken() })` as an option. Keep token issuance, refresh and storage in the host. The SDK does not persist these headers. Never put secrets into room IDs, links, logs, analytics or saves.

Subscriptions poll serially, back off on transient failures and stop on 401, 403, 404 or 410. The default interval is 1,200 ms. `stop()` aborts in-flight reads. Writes never retry automatically. On 409, reload and let the player choose again. A 422 means the rules rejected the move.

## One-on-one matchmaking

Use `@rutmus/web-games-sdk/matchmaking` on the server. Run the exported `matchSchema` once in a migration for each game's D1 database. Each game needs its own database. Keep the existing snapshot handler for games that don't need a queue.

- Give each tab a random seat secret such as `crypto.randomUUID()`. Keep it in session storage for reloads and send it to your own server over HTTPS. Hash it there with `await seatKey(secret)`. Enforce request limits on the server.
- Call `runMatch(db, {action, code, mode}, playerHash, name, rules)`. Supply trusted modes, an initial `turnMs` and a pure `start(starter, mode, previous)` factory. Use `find` to claim the oldest waiting opponent in a mode, or `create` and `join` for a five-minute private invitation. A single D1 batch handles the claim and fallback insert. The starter is a seat index.
- Poll with the seat secret and code. A public queue seat expires after 20 seconds without a heartbeat. Stop polling on cancellation or expiry. Treat a null row as unavailable. Use `seatOf(row, playerHash)` and your game rules to return only that player's view. **Never return the database row, seat hashes or hidden game state.**
- In `play(row, game, seat, now)`, handle moves, departures and expired turn clocks. Validate stale commands, mutate the game and set `row.deadline` or call `finishMatch(row, reason, now)`. Return true to commit. The callback may run again after a version conflict. Use `changed` for notifications after commit.
- Each seat may vote once with `rematch` during the two-minute result window. Two votes flip the starter and call `start` with the previous game. Use `validate` to reject stale round IDs. Send `leave` to withdraw a pending offer or cancel a search.

In the browser, import `inviteLink`, `invitation`, `roomCode` and `shareInvite` from `@rutmus/web-games-sdk/pvp`. Use a trusted canonical URL. Call sharing from a button press and keep the code visible for manual copying.

```ts
const url = inviteLink('https://example.org/play', code)
const result = await shareInvite({ code, url, title: 'Join my game' })
```

Sharing tries the native sheet, then copies the link if unavailable. Cancelling the sheet leaves the clipboard alone. Use `via: 'code'` or `via: 'link'` for explicit copy buttons.
