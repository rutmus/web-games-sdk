import { roomClient } from '@rutmus/web-games-sdk'
import { memoryRooms } from '@rutmus/web-games-sdk/server'
import { counterWithStore } from './worker.mjs'

// This runs entirely in one tab. Only a real server can authenticate a player.
const store = memoryRooms()
await store.create('demo', { count: 0 })
function localSeat(seat) {
  const handle = counterWithStore(store, () => seat)
  return roomClient('/rooms/demo', {
    request: (path, init) => handle(new Request(new URL(path, location.origin), init), 'demo'),
  })
}

const player = localSeat('player')
const spectator = localSeat('spectator')
const count = document.querySelector('output')
const status = document.querySelector('[role="status"]')
const buttons = document.querySelectorAll('button')
let snapshot = await player.read()

async function tryMove(client, version) {
  for (const button of buttons) button.disabled = true
  try {
    snapshot = await client.act('increment', version)
    count.textContent = snapshot.state.count
    status.textContent = '200 · Player move accepted. Room version ' + snapshot.version + '.'
  } catch (error) {
    status.textContent =
      error.status === 422
        ? '422 · Only the player can change the count.'
        : error.status === 409
          ? '409 · That move used an older room version.'
          : 'Could not apply this move. Reload to start over.'
  } finally {
    for (const button of buttons) button.disabled = false
    document.querySelector('#stale').disabled = snapshot.version === 0
  }
}
document.querySelector('#add').onclick = () => tryMove(player, snapshot.version)
document.querySelector('#watch').onclick = () => tryMove(spectator, snapshot.version)
document.querySelector('#stale').onclick = () => tryMove(player, snapshot.version - 1)
