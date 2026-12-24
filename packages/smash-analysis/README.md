# smash-analysis

Game analysis for Smash 64 replays. It takes a `Replay` from `@hopskipnfall/rmgr` and works out
what happened in the match. It has no drawing, colours, display text or storage.

Import from `src/index.js` only. The library imports nothing but itself and the replay parser; the
linter enforces both rules.

## Calling it

```ts
import { analyzeMatch, readReplay } from "./src/index.js";

const replay = await readReplay(bytes); // parses the .rmgr file
const { supported, events, stats, desync } = analyzeMatch(replay);
```

Use `readReplay` rather than the parser's `parseReplay`: it counts combos the way Smash Remix does
for every game.

The result is plain data that survives `JSON.stringify` unchanged.

- `supported` says, for each part, whether it applies to this match. If not, it gives a reason:
  `"not-1v1"`, `"stage"`, `"fighter"`, `"game"` or `"too-short"`. A part that does not apply is left
  out of the result.
- `events` is one list of everything that happened, sorted by `startFrameIndex`.
- `stats` holds each port's counters for the game.
- `desync` says whether the replay seems to have drifted from the game as it was played (see
  below).

The individual detectors (`computeNeutralHitEvents`, `computeKillCombos` and so on) are exported
too.

## Events

Every event has `kind`, `startFrameIndex`, `endFrameIndex` (both are indices into `replay.frames`,
both inclusive) and the ports involved, named by role. Ids such as `"bair"` or `"whiff-punish"`
are not display text; the caller words them.

### neutral-hit

An opening out of neutral, and how the exchange went.

```json
{
  "kind": "neutral-hit",
  "startFrameIndex": 397,
  "endFrameIndex": 639,
  "attackerPort": 0,
  "victimPort": 1,
  "hitType": "attack",
  "reason": "whiff-punish",
  "attackerMove": "bair",
  "totalDamageDealt": 59,
  "outcome": "reset"
}
```

It also carries the rest of what is known about the opening; see `NeutralHitEvent`.

### combo

A true combo: the combo meter never reset. Single hits are included, so filter on `hitCount` or
`attackCount` as needed. A combo that killed ends at the death; `comboEndFrameIndex` is the last
comboed frame.

```json
{
  "kind": "combo",
  "startFrameIndex": 397,
  "endFrameIndex": 439,
  "comboEndFrameIndex": 439,
  "attackerPort": 0,
  "victimPort": 1,
  "hitCount": 2,
  "attackCount": 1,
  "startDamage": 0,
  "endDamage": 20,
  "damageDealt": 20,
  "killed": false
}
```

### edge-guard

One fighter off the stage trying to get back while the other tries to stop them. The edge guard and
the recovery are the same event seen from two sides, so it appears once: `recoveringPort` recovers,
`edgeGuardingPort` guards. `outcome` is from the recovering player's side.

```json
{
  "kind": "edge-guard",
  "startFrameIndex": 1035,
  "endFrameIndex": 1212,
  "recoveringPort": 1,
  "edgeGuardingPort": 0,
  "outcome": "recovery-failure",
  "category": "contestable",
  "entryVerdict": "dead-if-ledge-occupied",
  "jumpVerdict": "dead-if-ledge-occupied",
  "damageDealt": 0,
  "edgeGuarderHeldLedge": true,
  "edgeGuarderWasHit": false,
  "missedLedgeHog": false,
  "accidentalSave": false
}
```

`entryVerdict` and `jumpVerdict` say whether the stage or ledge could still be reached, at the
start and after a jump: `"reaches-stage"`, `"dead-if-ledge-occupied"` or `"dead"`. They are absent
when not computed.

### ledge-trap

One fighter on the ledge getting up while the other tries to keep them there. `outcome` is from the
ledge player's side: `"getup-success"`, `"getup-failure"` or `"unresolved"`.

```json
{
  "kind": "ledge-trap",
  "startFrameIndex": 1911,
  "endFrameIndex": 2071,
  "ledgePort": 0,
  "trapPort": 1,
  "outcome": "getup-success",
  "damageAtEntry": 65,
  "isUnder100": true
}
```

### stock-loss

```json
{
  "kind": "stock-loss",
  "startFrameIndex": 1212,
  "endFrameIndex": 1212,
  "port": 1,
  "opponentPort": 0
}
```

### combo-gap

A window in which the victim could have acted: between two combos (`source: "combo"`), or after a
roll before getting hit (`source: "roll"`).

```json
{
  "kind": "combo-gap",
  "startFrameIndex": 440,
  "endFrameIndex": 442,
  "attackerPort": 0,
  "victimPort": 1,
  "source": "combo",
  "actionableFrameIndices": [440, 441, 442],
  "actionableFrameCount": 3,
  "anchorWorldX": -290.9,
  "anchorWorldY": 104.3,
  "anchorFacingRight": true
}
```

## Desync check

A replay converted from a Project64k recording can drift from the original match partway through,
and then no longer shows what happened. A heuristic looks for the signs of that: the fighters stop
trading hits, die at low percent or with nobody to cause it, and so on.

```json
{
  "verdict": "desync",
  "regionStart": 4210,
  "firstFire": 4210,
  "signals": ["low_damage_death", "long_quiet_end"],
  "frameCount": 9000
}
```

`verdict` is `"good"` or `"desync"`. The suspect stretch runs from `regionStart` to the end. It is
a warning, not proof. The constants in `desyncHeuristic.ts` come from a frozen, scored version and
are not to be tuned here.

## How a match ends

A recording stops the moment the last stock is lost, before the stock count shows it. The match
result says who lost it, so that stock gets its `stock-loss` event on the last frame, and an edge
guard or ledge trap still going on is settled by it.

If the match ended some other way in the middle of one, such as on time, its `outcome` is
`"unresolved"`. The `stats` counters have no such case: they count it as a failed recovery or
getup. They also count any ledge trap still going on at the end as a failed getup, even when it was
the trapping player who lost the last stock.

## What is supported

| Part                                   | Needs                                                  |
| -------------------------------------- | ------------------------------------------------------ |
| Combos, combo gaps, stock losses       | 1v1                                                    |
| Neutral hits, edge guards, ledge traps | 1v1 on a stage with Dream Land's ground                |
| Reachability verdicts                  | The above, and the recovering fighter is one of the 12 |
| `stats`                                | 1v1; the counters that need the stage are left out     |
| `desync`                               | Smash 64 (not Remix or 19XX), 1v1, at least 30 seconds |

"Dream Land's ground" means Dream Land, the stages with the same collision and blast zone, and the
flat stages with the same ground, ledges and blast zone. Verdicts and move names cover the original
12 fighters (US and Japanese versions).

Edge-guard and recovery counters leave out situations that were hopeless from the start; the event
list includes them, with `category: "hopeless"`.

## Adding a stage or a fighter

A stage: `stageData.ts` holds every stage's collision and blast zone, generated from the game by
`scripts/extractStageGeometry.ts`. `stageGeometry.ts` decides which of them count as Dream Land
(`hasDreamLandLayout`, `hasDreamLandGround`). A stage of a different shape also needs its own
danger zone (`edgeGuard.ts`), opening zones (`neutralHits.ts`) and recovery physics
(`recoveryHeuristics.ts`).

A fighter: add their recovery physics to `recoveryHeuristics.ts` and to `SUPPORTED_CHARACTERS`,
their size to `characterSizes.ts`, their ledge reach to `ledgeGrabRange.ts`, and their moves to
`neutralMoves.ts`.

## Tests

`npm test` runs them; `npm run typecheck` checks the library without browser types.
