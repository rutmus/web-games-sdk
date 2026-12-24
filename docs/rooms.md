# Multiplayer and authentication

The SDK handles versioned snapshots and moves. Your server owns player identity, authorization, provisioning, rules, expiration and rate limits. The SDK has no user directory, login route, token issuer or bundled credentials.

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
