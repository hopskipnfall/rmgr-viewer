# Ness

Recovery move: **PK Thunder 1 → PK Thunder 2** (`SpecialAirHiStart` / `SpecialAirHiHold` →
`SpecialAirHiJibaku`), plus Ness's root-motion **double jump** (`JumpAerialF` / `JumpAerialB`) when
1 jump remains.

## Rigor tier

**Decomp physics + two-tier conservative search.** Every physics attribute, animation curve,
projectile rule, and collision threshold comes directly from the SSB64 decompilation
(`239_NessMain.c`, `ftness.h`, `ftnessspecialhi.c`, `ftnessspeciallw.c`, `ftcommonjumpaerial.c`,
`wpnesspkthunder.c`, `wpvars.h`, `1676_FTNessAnimJumpAerialF.c`, `1677_FTNessAnimJumpAerialB.c`):

- **Base air physics & ECB:** `size = 1.05`, `gravity = 2.7`, `tvel_base = 55.0`,
  `air_accel = 0.04`, `air_speed_max_x = 28.0`, `air_friction = 0.4`,
  `map_coll = { top: 250, center: 140, width: 115 }`, `cliffcatch = { 280, 420 }`,
  `jumpaerial_vel_x = 0.35`.
- **Double jump (`JumpAerialF` `0x018` / `JumpAerialB` `0x019`):** 75-frame `joint1` (`TransN`)
  root-motion curves scaled by `1.05` plus simultaneous horizontal air drift (`ftNessJumpAerialProcPhysics`).
  `JumpAerialF` peaks at `+1,510.74` (exiting into `FallAerial` at `vy = -26.0812`), and
  `JumpAerialB` peaks at `+1,486.54` (exiting at `vy = -23.6906`). Recorded `velocityY` matches the
  curves to `<= 0.0001` units/frame on every double-jump frame in replays (see the `vel_damage_air`
  caveat below for residual knockback position deltas after `Damage`/`Tumble`). Ness does not turn
  around on double jump (`ftcommonjumpaerial.c:172`), and `ftCommonJumpAerialSetStatus` selects
  `JumpAerialF` whenever `stick_x * lr >= -10` (`ftcommon.h:60`), so the search also evaluates
  starting frame 0 at `stick_x * lr = -10` to trigger the taller `JumpAerialF` curve while facing
  away before holding full drift from frame 1 onward. Either jump can be interrupted on any frame
  (`0..74`) into PK Thunder.
- **PK Thunder 1 (`SpecialAirHiStart` `0x0e8` → `SpecialAirHiHold` `0x0e9`):** 23-frame startup
  (`vy = 0`, `vx /= 2`, 25 frames of zero gravity followed by `0.5` gravity and `0.4` air friction
  with no horizontal drift), spawning PKT1 from joint 12 (`y + 236.25`) at `60.0` units/frame
  heading `+90°` with `6°/frame` maximum turning rate (`45° / 7.5` below `45°`) and full
  `WPPKTHUNDER_LIFETIME = 160` frames (`wpvars.h:58`). PKT1 collides with Dream Land's main floor,
  three pass-through platforms (descending, `mpProcessCheckTestFloorCollisionAdjNew`), cliff walls
  (including the `0 <= y < 100` diamond lip), and underside ceiling using its weapon ECB
  (`{ top: 100, center: 0, bottom: -100, width: 100 }`, `239_NessMain.c:91`), and triggers self-hit
  inside `|dx| < 250, |dy| < 370` around `(nessX, nessY + 150)` once `pkjibaku_delay = 30` expires.
  When PKT1 collides with the stage without self-hitting, `SpecialAirHiHold` waits
  `max(30, hitFrame + END_DELAY)` frames before transitioning to `SpecialAirHiEnd` → `FallSpecial`.
- **PK Thunder 2 (`SpecialAirHiJibaku` `0x0ec` → `SpecialAirHiEnd` `0x0ea` → `FallSpecial`):**
  28-frame blast at initial speed `200.0` decelerating by `43/7` per frame (verified to
  `<= 0.0001` units/frame against replays), setting `fp->lr = sign(dist_x)` (`ftnessspecialhi.c:784`).
  Stage contact >155° enters `SpecialAirHiBound` (`0x0eb`, 28 frames, reflected velocity × `0.5`,
  `|vx| <= 28`, setting `fp->lr = (vx < 0 ? +1 : -1)` per `ftnessspecialhi.c:835`), while cliff-wall
  contact ≤155° follows the exact `ftNessSpecialHiCollideWallPhysics` rotation
  (`ftnessspecialhi.c:472-501`) and ceiling contact ≤155° slides along the ceiling. Followed by 30
  frames of `SpecialAirHiEnd` (`0.5` gravity, `0.4` friction) and `FallSpecial` (`drift = 16.8`,
  `gravity = 2.7`, `tvel_base = 55.0`), checking actual post-Jibaku / post-Bound `fp->lr` for ledge
  grabs.
- **Two-tier conservative search:** Because PKT1 steering is a continuous 160-frame optimal-control
  problem, a finite template sample cannot prove `dead` on its own. Instead:
  - **Tier 1 (constructive witness):** Runs physically legal 6°/f steering templates (a coarse fast
    pass followed by 1-frame delay and 1-frame DJ-interrupt refinement with no angle/frame
    deduplication, including the `stick_x * lr = -10` forward double jump when facing away). Emits
    `"reaches-stage"` whenever a concrete stick sequence reaches the stage, and never emits `"dead"`
    or `"dead-if-ledge-occupied"` alone.
  - **Tier 2A (conservative continuous-angle upper bound):** Sweeps every 1-frame pre-PKT delay
    (`0..180`), every 1-frame pre-jump delay (`0..120`), every DJ-interrupt frame (`0..74`), all
    three cardinal drift directions (`inward`, `neutral`, `outward`), both `JumpAerialF` (including
    the `stick_x * lr = -10` threshold) and `JumpAerialB`, the full 160-frame Hold lifetime, and
    **all continuous launch angles `theta in [-pi, +pi]`** partitioned into 360 1-degree intervals
    with adaptive interval branch-and-bound (exact convex-polygon self-hit-box gates, exact
    monotone Jibaku + End + `[-80, +80]` `FallSpecial` interval arithmetic, exact ceiling/wall
    `Bound` interval proofs, and bisection down to `0.015625°` with conservative fallback), plus
    missed-PKT1 `FallSpecial` in both directions. The PKT1 self-hit gates use only proven kinematic
    necessary conditions: flat-ceiling survival on frames `1..15`, exact global minimum vertical
    displacement `PKT1_MIN_DY[h]`, and the exact minimum chord length for all `1 <= h <= 60`
    (proved directly for all `h * 6° <= 360°` by projecting `P_h` onto the midpoint heading
    `phi_bar`: `|phi_j - phi_bar| <= |j - (h+1)/2| * 6° <= 177° < 180°`, so
    `||P_h|| >= sum cos(phi_j - phi_bar) >= sum cos((j - (h+1)/2) * 6°) = ||P_h^{arc}||`).
    `"dead"` is returned **only** when Tier 2A rules out both stage and ledge; `"dead-if-ledge-occupied"`
    is returned **only** when Tier 2A rules out the stage and a constructive path reaches the ledge
    facing the stage. Note that Tier 2A proves continuous-angle and `FallSpecial`-stick coverage over
    this discrete pre-PKT/DJ cardinal-drift space; arbitrary mid-flight partial-stick modulation
    during freefall or double jump is not modeled as a continuous control set.
  - **Tier 2B (dense constructive fallback):** When Tier 2A cannot rule out recovery, evaluates a
    denser grid of legal steering templates on both loop orientations (without deduplication) to
    resolve borderline stage/ledge recoveries; any remaining unresolved state returns
    `"not-implemented"` rather than guessing `"dead"` or `"dead-if-ledge-occupied"`.
- **PSI Magnet (`SpecialAirLw`, `ftnessspeciallw.c`):** Not included as a recovery enhancer —
  aerial PSI Magnet forces a 56-frame minimum sequence (`Start` 15f + `release_lag` 30f + `End` 11f)
  with 4 zero-gravity frames followed by `0.8` gravity and `0.4` friction (losing ~1,040 units of
  height while halving and decaying horizontal speed), strictly dominated by immediate double jump
  or PK Thunder (25 zero-gravity frames + `0.5` gravity).

## JP region variant

All attributes (`239_NessMain.c`), `size = 1.05`, `JumpAerialF/B`, PKT1/PKT2 speed/turning/decel,
wall-slide, bounce, and `FallSpecial` are identical between US and JP. The only modeled
region-gated constant in `ftness.h` is `FTNESS_PKTHUNDER_END_DELAY` (`30` frames US vs `20` frames
JP after a missed PKT1 despawns).

## Caveats

- **Mid-double-jump gating:** Like Yoshi, frames while Ness is already inside `JumpAerialF`
  (`0x018`) or `JumpAerialB` (`0x019`) return `null` because `StateFrame` velocities during
  root-motion animation do not represent remaining double-jump ascent.
- **Residual knockback velocity (`vel_damage_air`):** Immediately after `Damage`/`Tumble`, SSB64
  continues decaying `fp->physics.vel_damage_air` at `1.7` units/frame along the knockback angle
  (`ftmain.c:1776`, typically ~5 frames of residual displacement) alongside normal air physics and
  `TransN`. Because `.rmgr` `StateFrame` records only `vel_air` (shared across all characters), any
  upward residual `vel_damage_air` on the verdict frame is omitted from every path (not just double
  jumps), which makes the simulation slightly lower than in-game height on freshly hitstun-exiting
  frames (no corpus verdict changed when adding the full residual displacement back).
- **Committed Up-B gating:** All five aerial PK Thunder states (`0x0e8` Start, `0x0e9` Hold, `0x0ea`
  End, `0x0eb` Bound, `0x0ec` Jibaku) are gated as committed (`ProcInterrupt` is `NULL`, `0x0e9`
  overwrites `jumps_used = jumps_max`, and neither elapsed startup frames nor PKT1's in-flight
  position are observable in `StateFrame`). Buffering `0x0e8` on frame 0 out of hitstun is still
  classified via pre-input kinematics in `recoveryVerdicts.ts`.
- **Borderline `"not-implemented"` band:** Because Tier 2A relaxes PKT1 stage collision outside the
  flat underside ceiling, a small set of borderline states (especially under Dream Land's overhang
  or near the outer horizontal limit where no Tier 1/2B template witnesses recovery) return
  `"not-implemented"` rather than risking an unproved `"dead"` or `"dead-if-ledge-occupied"`.

## Corpus validation status

Checked against 1,369 Dream Land replays (141 US + JP Ness games):

- **Edge-guard situations:** 42 US + 324 JP (366 total: 3 `dead`, 3 `dead-if-ledge-occupied`,
  359 `reaches-stage`, 1 `not-implemented`) — **0 replay contradictions**.
- **All recovery verdict spans:** 80 US + 801 JP (881 total: 33 `dead`, 15
  `dead-if-ledge-occupied`, 833 `reaches-stage`) — **0 replay contradictions**, and every emitted
  `dead` and `dead-if-ledge-occupied` verdict is backed by the Tier 2A continuous-angle interval
  branch-and-bound pass.

See the [top-level README](README.md#current-results).
