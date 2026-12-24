# smash-analysis

Game analysis for Smash 64 replays. It takes a `Replay` from `@hopskipnfall/rmgr` and works out
what happened in the match. It has no drawing, colours, display text or storage.

Import from `src/index.js` only. The library imports nothing but itself and the replay parser; the
linter enforces both rules.
