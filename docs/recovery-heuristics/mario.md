# Mario

Recovery move: **Super Jump Punch** (up-B), with an optional aerial **Mario Tornado** (down-B) and
double jump when 1 jump remains.

## Rigor tier

**Decomp physics.** Every constant and curve comes directly from the SSB64 decompilation
(`203_MarioMain.c`, `ftmario.h`, `ftmariospecialhi.c`, `ftmariospeciallw.c`,
`637_FTMarioAnimSuperJumpPunchAir.c`, `639_FTMarioAnimMarioTornadoAir.c`):

- **Base air physics & ECB:** `gravity = 2.4`, `tvel_base = 44.0`, `tvel_fast = 70.0`,
  `air_accel = 0.025`, `air_speed_max_x = 30.0`, `air_friction = 0.2`,
  `map_coll = { top: 320, center: 190, width: 150 }`, `cliffcatch = { 400, 360 }`,
  double-jump vertical velocity `73.8` (`jumpaerial_vel_x = 0.35`).
- **Super Jump Punch (`SpecialHi` `0x0e1` / `SpecialAirHi` `0x0e2`):** 5-frame low-gravity windup
  (`0.5` gravity, initial `vx /= 1.5`, `vy = 0`), stick-angle steering locking `TransN.rotate.z` in
  `[-18°, +18°]` (evaluated in a 5-angle fast pass and refined across all 61 discrete `0.6°` N64
  stick angles and 1-frame pre-jump/pre-Tornado/SJP delay strides before emitting `dead` or
  `dead-if-ledge-occupied`), 33-frame `joint1` (`TransN`) root-motion travel scaled by
  `attr->size * 0.95` (verified to `<= 0.0005` units/frame against US and JP replays), followed by
  `FallSpecial` (`is_fall_accelerate == FALSE` → terminal velocity `tvel_fast = 70.0`, horizontal
  drift cap `0.6 * air_speed_max_x = 18.0`). Both `0x0e1` (grounded SJP carried offstage) and
  `0x0e2` are gated as committed Up-B states. Super Jump Punch turns Mario around on launch
  (`ftParamSetStickLR`), so verdicts are facing-independent.
- **Mario Tornado (`SpecialAirLw`, `0x0e4`):** 82-frame aerial move (`vy = -7.0`, `|vx| <= 17.0` on
  entry), with `flag3 = 1` B-mash rise (`+22.0` clamped to `40.0`) on frames `0..41` simulated at
  SSB64's hardware-maximum 30 Hz cadence (every 2 frames plus frame 41, yielding `+1,047` net height
  over the 82 frames, peaking at `+1,737`), horizontal acceleration `stick_x * 0.03` clamped to
  `17.0` (dropping by `2.0`/frame from frame 42 onward, evaluated with toward, neutral, and
  under-lip outward stick inputs in Pass 2), and floor-landing-only map collision
  (`mpCommonProcFighterLanding` — no cliff catch during Tornado). Verified to `<= 0.0001`
  units/frame against real replays. Because `SpecialAirLw` has `ProcInterrupt = NULL` for all 82
  frames, `0x0e4` is gated as a committed aerial Down-B state (frames mid-Tornado wait for `Fall`,
  while a frame-0 Tornado buffered directly out of hitstun classifies the pre-input state).

## JP region variant

US Mario has `attr->size = 1.12` while JP Mario has `attr->size = 1.0` (`203_MarioMain.c`). Because
`ftPhysicsGetAirVelTransN` scales `TransN` displacement by `TopN.scale` (`attr->size`), US Mario's
Super Jump Punch travels 12% farther vertically and horizontally than JP Mario's. All other recovery
physics constants are identical between US and JP.

## Caveats

- **Unobservable Tornado charge flag (`is_expend_tornado`):** In SSB64, Mario gets one rising
  aerial Tornado per airtime (`is_expend_tornado` resets on landing or spawn and flips `TRUE` at
  frame 42 of `SpecialAirLw`). Because `.rmgr` `StateFrame` snapshots do not record this internal
  flag, `classify()` always assumes Tornado is still available. This errs on the safe side for
  `"dead"` and `"dead-if-ledge-occupied"` verdicts, at the cost of occasionally crediting a
  Tornado-assisted recovery on a frame where the player had already spent Tornado earlier in the
  same airtime.
- **30 Hz B-mash & discrete stick model:** Tornado rise is evaluated at the physical hardware
  maximum (30 Hz B taps), and Pass 2 searches all 61 discrete `0.6°` SJP angles, 1-frame delay
  steps, and discrete toward/neutral/outward drift controls (rather than arbitrary partial-stick
  time-varying profiles). A player mashing slower will gain less height than the 30 Hz upper bound.

## Corpus validation status

Validated across 1,369 Dream Land replays (116 US + JP Mario games):

- **Edge-guard situations:** 163 US + 360 JP (523 total) — **0 wrong**.
- **All recovery verdict spans:** 495 US + 1,042 JP (1,537 total: 32 `dead`, 29
  `dead-if-ledge-occupied`, 1,476 `reaches-stage`) — **0 wrong**.

See the [top-level README](README.md#current-results).
