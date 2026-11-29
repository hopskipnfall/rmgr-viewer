# Luigi

Recovery move: **Super Jump Punch** (up-B), with an optional aerial **Luigi Tornado** (down-B) and
double jump when 1 jump remains.

## Rigor tier

**Decomp physics.** Luigi shares the `ftmario/` special-move code and aerial animations with Mario
while using his own `FTAttributes` table and frame-timing script (`221_LuigiMain.c`, `ftmario.h`,
`ftmariospecialhi.c`, `ftmariospeciallw.c`, `637_FTMarioAnimSuperJumpPunchAir.c`,
`639_FTMarioAnimMarioTornadoAir.c`):

- **Base air physics & ECB:** `gravity = 2.1`, `tvel_base = 42.0`, `tvel_fast = 67.5`,
  `air_accel = 0.025`, `air_speed_max_x = 22.5` (US) / `26.0` (JP), `air_friction = 0.15`,
  `map_coll = { top: 370, center: 250, width: 150 }`, `cliffcatch = { 400, 360 }`,
  double-jump vertical velocity `77.4` (`jumpaerial_vel_x = 0.35`).
- **Super Jump Punch (`SpecialHi` `0x0e1` / `SpecialAirHi` `0x0e2`):** 6-frame low-gravity windup
  (`0.5` gravity, initial `vx /= 1.5`, `vy = 0`, 1 frame longer than Mario before `flag1 = 1`),
  stick-angle steering locking `TransN.rotate.z` in `[-18°, +18°]` (evaluated in a 5-angle fast
  pass and refined across all 61 discrete `0.6°` N64 stick angles and 1-frame pre-jump/pre-Tornado/
  SJP delay strides before emitting `dead` or `dead-if-ledge-occupied`), 33-frame `joint1`
  (`TransN`) root-motion travel scaled by `attr->size * 0.95` (`dLuigiMain_translate_scales[1]` is
  `(1, 1, 1)`, verified to `<= 0.0005` units/frame against US and JP replays), followed by
  `FallSpecial` (`is_fall_accelerate == FALSE` → terminal velocity `tvel_fast = 67.5`, horizontal
  drift cap `0.6 * air_speed_max_x`). Both `0x0e1` (grounded SJP carried offstage) and `0x0e2` are
  gated as committed Up-B states. Super Jump Punch turns Luigi around on launch
  (`ftParamSetStickLR`), so verdicts are facing-independent.
- **Luigi Tornado (`SpecialAirLw`, `0x0e4`):** Identical 82-frame state machine and 30 Hz B-mash
  rise logic to Mario Tornado, but Luigi's lower gravity (`2.1` vs `2.4`) yields `+1,281` net height
  over the 82 frames (peaking at `+1,804`). Evaluated with toward, neutral, and under-lip outward
  stick drift in Pass 2, with floor-landing-only map collision (`mpCommonProcFighterLanding` — no
  cliff catch during Tornado). Because `SpecialAirLw` has `ProcInterrupt = NULL` for all 82 frames,
  `0x0e4` is gated as a committed aerial Down-B state (frames mid-Tornado wait for `Fall`, while a
  frame-0 Tornado buffered directly out of hitstun classifies the pre-input state).

## JP region variant

Luigi has two recovery-relevant US vs JP differences in `221_LuigiMain.c`:

- **`attr->size`:** `1.12` (US) vs `1.0` (JP) — US Luigi's Super Jump Punch travels 12% farther
  vertically and horizontally than JP Luigi's.
- **`air_speed_max_x`:** `22.5` (US) vs `26.0` (JP) — JP Luigi has faster horizontal air drift in
  both normal air states (`26.0` vs `22.5`) and `FallSpecial` (`15.6` vs `13.5`).

## Caveats

- **Unobservable Tornado charge flag (`is_expend_tornado`):** In SSB64, Luigi automatically
  recharges his rising aerial Tornado on landing or spawn (`mpcommon.c`, `ftmanager.c`, unlike
  Melee's grounded down-B charge) and expends it at frame 42 of `SpecialAirLw`. Because `.rmgr`
  `StateFrame` snapshots do not record `is_expend_tornado`, `classify()` assumes Tornado is still
  available on every evaluated frame, erring on the safe side for `"dead"` and
  `"dead-if-ledge-occupied"` verdicts.
- **30 Hz B-mash & discrete stick model:** Tornado rise is evaluated at the physical hardware
  maximum (30 Hz B taps), and Pass 2 searches all 61 discrete `0.6°` SJP angles, 1-frame delay
  steps, and discrete toward/neutral/outward drift controls (rather than arbitrary partial-stick
  time-varying profiles).

## Corpus validation status

Validated across 1,369 Dream Land replays (51 US + JP Luigi games):

- **Edge-guard situations:** 37 US + 193 JP (230 total) — **0 wrong**.
- **All recovery verdict spans:** 103 US + 531 JP (634 total: 11 `dead`, 7
  `dead-if-ledge-occupied`, 616 `reaches-stage`) — **0 wrong**.

See the [top-level README](README.md#current-results).
