import { d1Rooms, roomHandler } from '@rutmus/web-games-sdk/server'

// The host authenticates users. Never trust a seat sent by a browser.
export function counter(db, authorize) {
  return counterWithStore(d1Rooms(db), authorize)
}

// The browser demonstration reuses these rules with an in-memory store.
export function counterWithStore(store, authorize) {
  return roomHandler(store, {
    authorize,
    view: (state) => ({ count: state.count }),
    move(state, seat, action) {
      if (seat !== 'player' || action !== 'increment') return null
      return { ...state, count: state.count + 1 }
    },
  })
}
// Apply the exported schema once, then provision a room from trusted server code:
// await d1Rooms(db).create('demo', {count:0})
// const handle = counter(db, async request => await authorizedSeat(request))
// return handle(request,'demo')
