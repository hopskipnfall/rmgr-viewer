# Ness

Recovery move: **PK Thunder 1 → PK Thunder 2** (`SpecialAirHiStart` / `SpecialAirHiHold` →
`SpecialAirHiJibaku`), plus Ness's root-motion **double jump** (`JumpAerialF` / `JumpAerialB`) when
1 jump remains.

## Rigor tier

**Decomp physics.** Every attribute, animation curve, projectile rule, and collision threshold comes
directly from the SSB64 decompilation (`239_NessMain.c`, `ftness.h`, `ftnessspecialhi.c`,
`ftnessspeciallw.c`, `ftcommonjumpaerial.c`, `wpnesspkthunder.c`, `wpvars.h`,
`1676_FTNessAnimJumpAerialF.c`, `1677_FTNessAnimJumpAerialB.c`):

- **Base air physics & ECB:** `size = 1.05`, `gravity = 2.7`, `tvel_base = 55.0`,
  `air_accel = 0.04`, `air_speed_max_x = 28.0`, `air_friction = 0.4`,
  `map_coll = { top: 250, center: 140, width: 115 }`, `cliffcatch = { 280, 420 }`,
  `jumpaerial_vel_x = 0.35`.
- **Double jump (`JumpAerialF` `0x018` / `JumpAerialB` `0x019`):** 75-frame `joint1` (`TransN`)
  root-motion curves scaled by `1.05` plus simultaneous horizontal air drift (`ftNessJumpAerialProcPhysics`).
  `JumpAerialF` peaks at `+1,510.74` (exiting into `FallAerial` at `vy = -26.0812`), and
  `JumpAerialB` peaks at `+1,486.54` (exiting at `vy = -23.6906`); both match real replays to
  `<= 0.0001` units/frame. Ness does not turn around on double jump (`ftcommonjumpaerial.c:172`), so
  `JumpAerialF` vs `JumpAerialB` is chosen from `facingDirection` vs stick direction, and either can
  be interrupted on any frame into PK Thunder.
- **PK Thunder 1 (`SpecialAirHiStart` `0x0e8` → `SpecialAirHiHold` `0x0e9`):** 23-frame startup
  (`vy = 0`, `vx /= 2`, 25 frames of zero gravity followed by `0.5` gravity and `0.4` air friction
  with no horizontal drift), spawning PKT1 from joint 12 (`y + 236.25`) at `60.0` units/frame
  heading `+90°` with `6°/frame` maximum turning rate (`45° / 7.5` below `45°`). PKT1 collides with
  Dream Land's solid floor, cliff walls, and underside ceiling using its exact weapon ECB
  (`{ top: 100, center: 0, bottom: -100, width: 100 }`, `239_NessMain.c:91`) and triggers self-hit
  inside `|dx| < 250, |dy| < 370` around `(nessX, nessY + 150)` once `pkjibaku_delay = 30` expires.
- **PK Thunder 2 (`SpecialAirHiJibaku` `0x0ec` → `SpecialAirHiEnd` `0x0ea` → `FallSpecial`):**
  28-frame blast at initial speed `200.0` decelerating by `43/7` per frame (verified to
  `<= 0.0001` units/frame against replays), turning Ness toward the launch direction
  (`ftnessspecialhi.c:784`). Stage contact >155° enters `SpecialAirHiBound` (`0x0eb`, 28 frames,
  reflected velocity × `0.5`, `|vx| <= 28`), while cliff-wall contact ≤155° follows the exact
  `ftNessSpecialHiCollideWallPhysics` rotation (`ftnessspecialhi.c:472-501`) and ceiling contact
  ≤155° slides along the ceiling. Followed by 30 frames of `SpecialAirHiEnd` (`0.5` gravity, `0.4`
  friction) and `FallSpecial` (`drift = 16.8`, `gravity = 2.7`, `tvel_base = 55.0`).
- **PSI Magnet (`SpecialAirLw`, `ftnessspeciallw.c`):** Not included as a recovery enhancer —
  aerial PSI Magnet forces a 56-frame minimum sequence (`Start` 15f + `release_lag` 30f + `End` 11f)
  with 4 zero-gravity frames followed by `0.8` gravity and `0.4` friction (losing ~1,040 units of
  height while halving and decaying horizontal speed), strictly dominated by immediate double jump
  or PK Thunder (25 zero-gravity frames + `0.5` gravity).

## JP region variant

All recovery-relevant physics constants (attributes, `size = 1.05`, `JumpAerialF/B`, PKT1/PKT2
speed, turning, deceleration, wall-slide, bounce, and `FallSpecial`) are identical between US and
JP. The only region-gated recovery-adjacent constants in `ftness.h` are `FTNESS_PKTHUNDER_END_DELAY`
(`30` US vs `20` JP after a missed PKT1 despawns) and grounded `FTNESS_PKTHUNDER_LANDING_LAG`.

## Caveats

- **Mid-double-jump gating:** Like Yoshi, frames while Ness is already inside `JumpAerialF`
  (`0x018`) or `JumpAerialB` (`0x019`) return `null` because `StateFrame` velocities during
  root-motion animation do not represent remaining double-jump ascent.
- **Committed Up-B gating:** All five aerial PK Thunder states (`0x0e8` Start, `0x0e9` Hold, `0x0ea`
  End, `0x0eb` Bound, `0x0ec` Jibaku) are gated as committed (`ProcInterrupt` is `NULL`, `0x0e9`
  overwrites `jumps_used = jumps_max`, and neither elapsed startup frames nor PKT1's in-flight
  position are observable in `StateFrame`). Buffering `0x0e8` on frame 0 out of hitstun is still
  classified via pre-input kinematics in `recoveryVerdicts.ts`.
- **Facing-away non-PKT2 ledge-only:** PKT2 turns Ness around on launch, so almost all positions are
  facing-independent. In the rare case where only plain freefall or double jump (without PKT2)
  reaches the ledge while facing away, `classify()` returns `"not-implemented"` rather than assuming
  an unmodeled aerial PK Fire turnaround.

## Corpus validation status

Validated across 1,369 Dream Land replays (141 US + JP Ness games):

- **Edge-guard situations:** 42 US + 324 JP (366 total) — **0 wrong**.
- **All recovery verdict spans:** 81 US + 804 JP (885 total: 40 `dead`, 23
  `dead-if-ledge-occupied`, 822 `reaches-stage`) — **0 wrong**.

See the [top-level README](README.md#current-results).
