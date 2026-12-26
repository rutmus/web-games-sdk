# Local match history

Use `createMatchHistory<MoveLog>(gameId)` from `@rutmus/web-games-sdk/history` once per game. Call `record` for a completed round after validating its result. Supply a unique, stable id for that round and seat. Use a fresh id for a rematch. Keep credentials, player names and live private information out of the log.

```ts
const results = createMatchHistory<number[]>('my-game')
await results.record({
  id: roundId,
  source: 'cpu',
  difficulty: 'easy',
  variant: 'quick',
  played: Date.now(),
  duration: 93,
  outcome: 'draw',
  moves: 3,
  replay: [2, 5, 8],
})
const summary = matchStats(await results.list(), { source: 'public' })
```

Times are Unix milliseconds for played and seconds for duration. Use null for unknown duration. Summaries omit replay data. Load a log on demand with `replay(id)`. Import older completed rounds with `importMatches`. Keep mixed historical totals separate when attribution is unknown. A repeated id is ignored. The sources cpu, public, private and local are independent. Store local outcomes from player one's perspective. The win rate is a fraction computed from all matching games, including draws. Draws and losses end a streak.

IndexedDB stores summaries and logs together in a transaction, with per-round local storage as a fallback. No built-in expiry or upload. Records stay in this browser profile, subject to storage limits and browser clearing. If storage fails, temporary results remain in memory. The optional React view reports this condition.

Import `MatchHistoryPanel` from `@rutmus/web-games-sdk/history-react`. Pass history, difficulties, variants, local (to include same-device games) and a renderBoard callback accepting the log, move number from zero to moves, and summary. The callback must render a read-only frame. Supply game styles via the --log-\* CSS variables. Language follows the page. Legacy CPU and mixed online pairs are [wins, games].

Set `friends={false}` and leave `local` unset to show only Computer and public Online. This also hides legacy mixed online totals and the combined streak. To exclude those rounds from storage, only call `record` for CPU and public results. Changing the view preserves existing history.
