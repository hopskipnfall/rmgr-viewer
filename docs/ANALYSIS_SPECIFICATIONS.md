# Super Smash Bros. (N64) Analysis Engine Specifications

This document defines the mathematical models, action state taxonomies, state machine transition conditions, and coordinate geometry used by `rmgr-viewer` to extract gameplay metrics and situational events from `.rmgr` replay streams.

---

## Table of Contents

1. [Core Engine Principles & Coordinate System](#1-core-engine-principles--coordinate-system)
2. [Edge Guarding & Offstage Recovery](#2-edge-guarding--offstage-recovery)
3. [Ledge Trapping & Ledge Getup](#3-ledge-trapping--ledge-getup)
4. [Neutral Analysis & Opening Classification](#4-neutral-analysis--opening-classification)
5. [Directional Influence (DI) Measurement & Physics](#5-directional-influence-di-measurement--physics)
6. [Kill Combos Engine](#6-kill-combos-engine)
7. [Angel Invincibility (Respawn Platform)](#7-angel-invincibility-respawn-platform)
8. [Character-Specific Analytical Modules](#8-character-specific-analytical-modules)
   - [Pikachu Quick Attack (Up-B) Trajectory](#81-pikachu-quick-attack-up-b-trajectory)
   - [Jigglypuff Forward Throw Follow-ups](#82-jigglypuff-forward-throw-follow-ups)
   - [Shield Pressure, Shield Breaks & Conversions](#83-shield-pressure-shield-breaks--conversions)
9. [Cross-Replay Aggregation & Historical Baselines](#9-cross-replay-aggregation--historical-baselines)
10. [Playback Engine & HUD System](#10-playback-engine--hud-system)

---

## 1. Core Engine Principles & Coordinate System

- **Tick Rate**: 60 Hz (1 frame = 16.666 ms).
- **Coordinate Space**: Units are standard N64 world units. Origin $(0, 0)$ is the stage center at ground level on neutral stages (e.g. Dream Land main platform surface).
- **Stage Scope**: Neutral analysis (openings, edge guards, recoveries, ledge traps) runs on Dream Land, the Smash Remix stages whose fixed collision and blast zone equal Dream Land's (`hasDreamLandLayout` in [`stageGeometry.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/stageGeometry.ts)), and the omega stages with Dream Land's ground, ledges and blast zone but no platforms (`hasDreamLandGround`). "Dream Land" below includes them; on omega stages nothing that needs a platform applies (no side- or top-platform opening zones, no PK Thunder platform collisions).
- **Replay Ingestion**: Replays provide sequential `PostFrameUpdate` structures containing:
  - `actionStateId` (uint16)
  - `positionX`, `positionY`, `positionZ` (float32)
  - `damagePercent` (float32 / int16)
  - `stocksRemaining` (uint8)
  - `hitstunCounter` (uint16)
  - `comboHitCount` (uint16), counted the way Smash Remix counts it (see [6.0](#60-combo-meter))
  - `controller` input bitmasks & analog stick coordinates $(X, Y) \in [-80, +80]$.

---

## 2. Edge Guarding & Offstage Recovery

Implemented in [`edgeGuard.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/edgeGuard.ts).

### 2.1 Danger Zone Geometry (Dream Land)

A player is defined as offstage in the **Danger Zone** when their horizontal position exceeds a linearly interpolated diagonal boundary:
$$\text{Threshold}(y) = X_{\text{LO}} + \left(\frac{\text{clamp}(y, Y_{\text{LO}}, Y_{\text{HI}}) - Y_{\text{LO}}}{Y_{\text{HI}} - Y_{\text{LO}}}\right) \cdot (X_{\text{HI}} - X_{\text{LO}})$$

- $Y_{\text{LO}} = 58$, $Y_{\text{HI}} = 4158$
- $X_{\text{LO}} = 2916$, $X_{\text{HI}} = 3570$
- Condition: $|positionX| > \text{Threshold}(positionY)$

### 2.2 Entry Conditions

A recovery situation opens on the first frame where:

1. One player is outside the danger zone ($|positionX| > \text{Threshold}(y)$).
2. The player is **actionable** (not in hitstun: `isHitstunState` is false).
3. Neither player is in a dead or respawning state:
   - `0x000`–`0x004` (DeadD, DeadS, DeadU, ScreenKO, ScreenKOWait)
   - `0x005` (Entry)
   - `0x007`–`0x009` (Revive1, Revive2, ReviveWait)

_Hitstun Gating Rule_: If a player is launched offstage in hitstun and dies without exiting hitstun, it is classified as a direct blastzone launch kill (not an edge-guard recovery situation). If hitstun ends offstage, the recovery situation initiates on that frame.

### 2.3 Resolution Conditions

- **Recovery Failure (Edge Guard Success)**:
  - Recovering player's `stocksRemaining` drops below their entry stock count.
- **Recovery Success (Edge Guard Failure)**:
  - Recovering player grabs the ledge (`0x054` CliffCatch, `0x055` CliffWait, `0x056` CliffQuick, `0x059` CliffSlow).
  - Recovering player reaches the stage surface and sustains grounded, actionable state without taking damage for $30\text{ consecutive frames}$ ($0.5\text{ s}$).
- **Edge-guarder dies first**: The situation stays open until the recovering player's own fate is known.
- **Recording ends first**:
  - Recovering player is out of the match: recovery failure.
  - Edge-guarder is out of the match and the recovering player has already touched the ground: recovery success.
  - Anything else is unresolved and counts for neither player.

---

## 3. Ledge Trapping & Ledge Getup

Implemented in [`ledgeTrap.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/ledgeTrap.ts).

### 3.1 Entry Conditions

Initiated when a player enters:

- `0x054` (`CliffCatch`) or `0x055` (`CliffWait`).
- The player hanging on ledge is marked as `ledgePort`; the opponent is `trapPort`.
- Stratified by entry damage: `<100%` vs `≥100%`.

### 3.2 Ledge Action State Taxonomy

- **Climb**: `0x056`–`0x058` (Quick $<100\%$), `0x059`–`0x05b` (Slow $\ge 100\%$).
- **Attack**: `0x05c`–`0x05d` (Quick $<100\%$), `0x05e`–`0x05f` (Slow $\ge 100\%$).
- **Roll / Escape**: `0x060`–`0x061` (Quick $<100\%$), `0x062`–`0x063` (Slow $\ge 100\%$).
- **Ledge Drop / Platform Pass**: Transitioning to airborne fall `0x01a` / `0x01b` or pass `0x021`.

### 3.3 Resolution Criteria

- **Ledge Getup Success (Ledge Trap Failure)**:
  - Ledge player lands on stage or platform and maintains non-hitstun state for $30\text{ consecutive grounded frames}$ ($0.5\text{ s}$).
  - Ledge player lands a hit on the trapper during or within 30 frames of getup execution.
  - Trapper loses a stock.
- **Ledge Getup Failure (Ledge Trap Success)**:
  - Ledge player takes damage / enters hitstun (`0x025`–`0x039`) or grab capture (`0x0ab`–`0x0bc`) before establishing safe neutral.
  - Ledge player loses a stock.
  - Ledge player is forced back offstage without establishing stage control.

---

## 4. Neutral Analysis & Opening Classification

Implemented in [`neutralHits.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/neutralHits.ts) and [`neutralMoves.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/neutralMoves.ts).

### 4.1 Advantage Hierarchy & Neutral Interaction Chains

Gameplay flows through a 5-tier advantage state machine:

```
[ Level 4: Stock Lost / Blastzone KO ]
                 ▲
[ Level 3: Offstage (Edge Guard Situation) ]
                 ▲
[ Level 2: Ledge (Ledge Trap Situation) ]
                 ▲
[ Level 1: Stage Advantage (Combos, Juggles, Tech Chases, Scramble) ]
                 ▲
[ Level 0: True Neutral (Equal Stage Positioning, Actionable) ]
```

An **End-to-End Neutral Interaction** begins on the first hit, grab, or simultaneous trade in Level 0 (True Neutral) and tracks the conversion sequence across all advantage levels until:

1. **Level 4 (KO)**: Defender loses a stock.
2. **Neutral Reset**: 60 consecutive mutual non-disadvantage frames ($1.0\text{ s}$ at 60 fps) elapse on stage (see §4.2).
3. **Reversal**: Defender lands a counter-hit or counter-grab while still in disadvantage — defined as either being inside (or within 30 frames of exiting) a tracked recovery/ledge situation, **or** having accumulated at most 20 consecutive mutual non-disadvantage frames (`consecutiveActionableFrames <= 20`, using the exact same `isActionableState` predicate as §4.2, which excludes hitstun, grab capture, knockdown, shield stun, and death/respawn, and resets whenever either player enters those states or a tracked situation). That closes the prior interaction as `outcome: "reversal"` (`winnerPort` = defender) and starts a new advantage phase marked with `isReversal: true` while still classifying the counter-hit's attacker move and underlying opening cause. If more than 20 consecutive mutual non-disadvantage frames elapsed before the counter-hit, neutral had already settled: the prior phase closes cleanly as `outcome: "reset"` (winner decided by tracked situation or damage dealt) and the new hit opens a normal non-reversal interaction.

Total hits landed across the entire interaction sequence accumulate all individual hits across combo chains ($0 \rightarrow 1 \rightarrow 2 \rightarrow \dots$).

### 4.2 The 1-Second (60-Frame) Neutral Reset Rule

Neutral officially resets when **60 consecutive frames** satisfy all of the following conditions:

1. **Zero damage/hits/grabs** occur.
2. **Both players pass `isActionableState`** (neither player in hitstun, grab capture, tumble with hitstun, knockdown/prone `0x032`–`0x037`, shield stun `0x09b`, or dead/respawning `0x000`–`0x009`; attack and landing states on stage still count as non-disadvantage).
3. **Neither player is in a tracked situation** (offstage recovery, ledge getup, or angel invincibility).

Follow-up hits landed before 60 consecutive non-disadvantage frames elapse extend the existing interaction rather than opening a new neutral event.

### 4.3 Disadvantage Exclusion

A hit or grab is only classified as the opening of a **Neutral Interaction** if neither player is currently in an active disadvantage state:

- Excludes frames where either player is in an active **Recovery Situation** (`buildRecoveryMap`).
- Excludes frames where either player is in an active **Ledge Getup Situation** (`buildLedgeMap`).
- Excludes active Respawn Angel Invincibility (`buildAngelMap`) and dead/respawning states.

### 4.4 Attacker Move Attribution & Spatial Context

Every neutral opening is attributed to a canonical move (`attackerMove`, e.g. `nair`, `fair`, `bair`, `uair`, `dair`, `utilt`, `grab`, `special-n`, `special-hi`, `special-lw`) via `attributeOpeningMove`:

- **Command grabs vs. normal grabs**: Capture states (`0x0ab`–`0x0bc`) inspect the attacker's state first to separate Falcon Dive (`SpecialHiCatch` → `special-hi`), Yoshi Egg Lay (`SpecialAirNCatch` → `special-n`), and Kirby Inhale (`special-n`) from standard `grab`.
- **Active melee & 1-frame trade fallback**: Inspects the attacker's action state on the hit frame `i` and `i - 1` (plus `i - 2` within melee range for late aerial landings), using `@rmg-k/rmgr`'s `getActionStateName` for character-specific specials and Kirby copy abilities (excluding spawn `Appear*` and multi-jump `JumpAerialF*` states).
- **Character-filtered projectiles & items**: Because `ItemUpdate` has no owner port, candidate projectiles are restricted to recognized `WPKind`/`ITKind` projectile types that the attacker's character family can actually spawn (Kirby additionally allows copyable neutral-B projectiles), ignoring stage items and unmapped kinds. When the attacker is distant (`> 900` units) or no melee attack is active, checks matching projectiles within `700` units on `i`/`i - 1` (with a `1200`-unit `0..3` frame lookback for exploding bombs/eggs and Pikachu Thunder) and records `attackerProjectileKind` for display labels.

Stage zones (`victimZone`) and corner pressure (`victimCornered`) are derived dynamically from [`stageGeometry.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/stageGeometry.ts):

- Airborne victims receive `victimZone: "air"` and `victimCornered: false`.
- Grounded victims on platforms receive `"top-platform"` or `"side-platform"` (`victimCornered: false`).
- Grounded victims on the main stage within **550 units** of `ground.leftX` or `ground.rightX` receive `victimZone: "corner"` (otherwise `"center"`). `victimCornered` is `true` only when `victimZone === "corner"`, the attacker is closer to stage center on the same side (`Math.sign(victim.x) * (victim.x - attacker.x) > 0`), and horizontal separation is `<= 1800` units.

### 4.5 Priority Classification Hierarchy

When a fresh opening lands in True Neutral (or as a reversal), `classifyNeutralOpening` evaluates the preceding frames in strict physical-cause priority order, recording both `reason` and (when applicable) `victimMove`:

1. **`trade` ("Trade")**: Both players take a fresh hit, damage, or grab on the exact same frame `i`. In `computeNeutralHitEvents`, the side that came out ahead is chosen without port-order bias (comparing immediate damage dealt on frame `i`, hitstun inflicted on frame `i`, 30-frame net follow-up damage / first actionable recovery, opponent damage percent, and a deterministic frame-parity tiebreak if completely identical), both traded moves are recorded (`attackerMove` and `victimMove`), and both hit counters initialize to `1`. Simultaneous trades occurring during an active disadvantage/scramble extend the existing interaction as an in-exchange trade, while trades after neutral has settled (>20 mutual non-disadvantage frames) close the prior interaction as `reset` and resolve the trade winner fairly via the same rules.
2. **`missed-z-cancel` ("Missed Z-Cancel")**: Victim was directly in a missed Z-cancel aerial landing state (`LandingAirN..X`, `0x0d6`–`0x0db`) on `i - 1` or `i`, with the specific aerial captured as `victimMove`. Outranks `shield-pressure` so an aerial that hits shield and misses its Z-cancel highlights the missed Z-cancel, checking fresh attacker `ShieldStun` scoped to that missed-Z aerial itself before noting `"Missed Z-cancel on shield"` (adding `"(punished out of shield)"` only when the attacker punished via a direct out-of-shield path).
3. **`shield-pressure` ("Unsafe Shield Pressure")**: Victim was punished specifically for attacking into the attacker's shield, verified in three cases: (a) victim is still inside that same non-grab move swing on `i - 1` (having reached active frames and freshly putting the attacker in `ShieldStun`), (b) victim is in forced post-attack lag (`LandingLight`/`LandingHeavy`/`FallSpecial`/`LandingSpecial`) immediately after a move that freshly put the attacker in `ShieldStun`, or (c) victim is in a non-move, non-roll, non-shield state on `i - 1` with `<= 6` actionable frames after their most recent shield-hitting move (and its forced or missed Z-cancel landing lag) ended without rolling or shielding in between, and the attacker punished directly out of shield (shield/shield-jump/shield-drop/short jump-fall/immediate `ShieldOff`, plus `Fall -> JumpAerial*` when `ShieldStun` transitioned directly into `Fall`/`FallAerial` off a platform edge, without wandering into neutral movement, rolls, ledge, or earlier attacks). Never looks past a newer move, roll, shield, or early `ShieldDrop` to blame an earlier hit on shield.
4. **`roll-punish` ("Roll Punish")**: Victim was caught directly during `RollF` or `RollB` on `i - 1` or `i`.
5. **`shield-punish` ("Shield Punish")**: Victim was in a shield-break/dizzy state (`ShieldBreakFly`–`Stun`, `0x09e`–`0x0a4`), shielding (`ShieldOn`/`Shield`/`ShieldOff`/`ShieldStun`), or in an early platform `ShieldDrop` (`0x022`, `<= 11` consecutive frames / `afc <= 10`) on `i - 1` — punished while dizzy after a shield break, grabbed while shielding or shield-dropping, caught dropping shield in `ShieldOff` lag, caught escaping shield pressure or shield-dropping through a platform, or shield-poked.
6. **Active attack interrupted (`stuffed-startup` vs. `unsafe-hit` vs. `whiff-punish`)**: Victim was actively inside an attack or grab on `i - 1` (bounding the move window at `actionFrameCounter` restarts and jab-phase transitions so back-to-back swings do not merge). Compares the victim's elapsed action frame (`prev.actionFrameCounter + 1`) against a per-character, per-move first-active-frame table extracted from `ssb-decomp-re` motion scripts (`getMoveFirstActiveAfc`, including per-phase `Jab2`/`Attack13`/`Attack100*` and `+1` `DashAttack` `ProcInterrupt` alignment):
   - **`stuffed-startup` ("Stuffed Startup")**: Interrupted strictly before the move's first active hitbox/projectile frame.
   - **`unsafe-hit` ("Unsafe Hit")**: The move reached its active frames, produced a fresh connection on the opponent during this swing (rising damage, `comboHitCount`, `hitstunCounter`, fresh `ShieldStun` entry/reset, or fresh capture — excluding leftover hitstun from earlier moves), and the victim was then punished in the move's remaining endlag (or hit by a lingering attack while the opponent was still in hitstun).
   - **`whiff-punish` ("Whiff Punish")**: Hit on or after the move's first active frame without connecting (active/recovery frames, or any multi-phase `*End`/`*Landing`/`*Loop`/`*Hold` special state).
7. **`whiff-punish` in forced post-attack lag**: Victim was on `i - 1` in forced post-attack lag (`LandingLight`/`LandingHeavy` Z-cancel landing lag, or `FallSpecial`/`LandingSpecial` Up-B lag) immediately preceded (up to 30 frames back, allowing at most 2 bridging `Fall` frames) by a victim attack that did not produce a fresh connection. Scanning stops immediately if the victim entered any actionable neutral state (`Wait`, `Walk`, `Dash`, `Run`, `Shield`, `JumpSquat`, etc.) after the move ended.
8. **`stuffed-startup` during Jump Squat**: Victim was in `JumpSquat` or `ShieldJumpSquat` (`0x014`, `0x015`) on `i - 1` (noting `"Caught jumping out of shield (jump squat)"` for `ShieldJumpSquat`).
9. **`landing-lag` ("Land Punish")**: Victim was directly in `LandingSpecial` (`0x03b`, attributed to `special-hi`) or empty-hop `LandingLight`/`LandingHeavy` (`0x01f`, `0x020`) on `i - 1` with no preceding whiffed attack.
10. **`ledge-punish` ("Ledge Punish")**: Victim was hanging on the ledge (`CliffCatch`/`CliffWait`) or performing a non-attack ledge getup (`CliffQuick`/`CliffSlow`/`CliffClimb*`/`CliffEscape*`) on `i - 1`.
11. **`tech-chase` ("Tech Chase")**: Victim was in a tech (`Tech`/`TechF`/`TechB`), missed-tech knockdown (`DownBound*`/`DownWait*`), or non-attack floor getup (`DownStand*`/`DownForward*`/`DownBack*`) state on `i - 1` (floor getup attacks `DownAttackD`/`DownAttackU` remain in Rule 6 as `getup-attack`).
12. **Airborne neutral hits (`jump-punish` vs. immediate post-whiff `whiff-punish` vs. `air-hit`)**:
    - **`jump-punish` ("Jump Punish")**: Victim was airborne on `i - 1` and either actively in a jump state (`JumpF`/`JumpB`/`JumpAerial*`) or had initiated `JumpSquat`/jump within the preceding 30 frames without attacking or touching ground.
    - **Immediate post-whiff `whiff-punish`**: If `!recentJump` and the victim exited a whiffed move (no fresh connection) `<= 4` frames earlier (without jumping, shielding, rolling, or grabbing ledge) and the attacker had already initiated their punishing move by `victimLagEnd + 2`, attributes the hit to `whiff-punish` on that move.
    - **`air-hit` ("Caught Airborne")**: Victim was airborne on `i - 1` without a jump initiation in the preceding 30 frames or an immediate post-whiff punish (e.g., prolonged `Fall`, extended shield-drop fall `> 11` frames, or long empty airtime). Keeps `jump-punish` specific to punished jumps while avoiding dumping airborne neutral hits into `unknown`.
13. **Immediate post-whiff grounded `whiff-punish` vs. `standing-hit` ("Standing Hit" / "Standing Grab")**: If the victim exited a whiffed move (and any forced or missed Z-cancel landing lag) with no fresh connection within `<= 6` pure-`Idle` frames (or `<= 4` frames of initial turn/walk/dash/crouch) without shielding, rolling, or jumping, and the attacker had already initiated their punishing move by `victimLagEnd + 2`, classifies as `whiff-punish` on that move; otherwise classifies as `standing-hit` (grounded neutral idle, walk, dash, run, skid, turn, or crouch).

`reversal` remains in the `NeutralOpeningReason` union only for backward compatibility with cached v17 and earlier summaries. Live v18 events represent reversals orthogonally via `isReversal: true` (preserving the underlying opening cause and move) and aggregate them in `openingsWonByReversal` / `openingsLostByReversal` for library and session views. **Note on metric definition change:** because v18 gates reversals to active disadvantage or `<= 20` consecutive mutual non-disadvantage frames (instead of any counter-hit before the 60-frame neutral reset), the library Reversal row measures true scramble/disadvantage reversals (~26% of openings on Dream Land vs. ~36% under the older 60-frame `reversal` reason) and is not directly comparable to v17 and earlier reversal percentages.

### 4.6 Lifecycle Resolution & Terminal Outcome

Every neutral or advantage interaction lifecycle concludes with one of three terminal outcomes:

- **`KO`**: The interaction converts to a stock loss for the victim (`convertedToKill: true`, `outcome: "ko"`).
- **`Reset`**: Disadvantage ends and both players safely remain in mutual non-disadvantage on-stage play for 60 consecutive frames ($1.0\text{ s}$) without hits (`convertedToKill: false`, `outcome: "reset"`), or the defender lands a fresh opening after more than 20 consecutive mutual non-disadvantage frames.
- **`Reversal`**: The defender lands a counter-hit while still in disadvantage (within a tracked recovery/ledge situation, within 30f of exiting one, or `<= 20` consecutive mutual non-disadvantage frames), closing the current attacker's advantage as a reversal (`outcome: "reversal"`) and starting a new advantage phase for the defender (`isReversal: true`).

---

## 5. Directional Influence (DI) Measurement & Physics

Implemented in [`di.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/di.ts).

### 5.1 Smash 64 DI Engine Mechanics

Unlike subsequent Smash titles where DI alters trajectory angle continuously or during launch velocity calculation, **Super Smash Bros. (N64) applies discrete coordinate displacement during hitlag**:

- DI occurs on the **final 1–2 frames of hitlag** prior to knockback launch.
- Stick displacement multiplier: **$2.1\text{ units}$ per clamped analog stick coordinate**.
- Coordinate clamping: Analog stick $X$ and $Y$ are clamped to $[-80, +80]$.
- Minimum activation threshold: Analog magnitude $r = \sqrt{x^2 + y^2} \ge 53$ and outside deadzone $(|x| > 30 \lor |y| > 30)$.

### 5.2 Hitlag Calculation Formula

$$\text{HitlagBase}(\text{damage}) = \left\lfloor \frac{\text{damage}}{3} \right\rfloor + \text{Bonus}$$

- Regional Bonus: $\text{Bonus}_U = 5$ frames (NTSC-U), $\text{Bonus}_J = 4$ frames (NTSC-J).
- Electric Modifier: Attacks with electric attribute (`0x037` DamageElec) apply $\lfloor \text{HitlagBase} \times 1.5 \rfloor$.
- Laying / Prone Target: Damage is halved before base hitlag calculation: $\lfloor \lceil\text{damage}/2\rceil / 3 \rfloor + \text{Bonus}$.

### 5.3 Directional Classification

Displacement angle $\theta = \operatorname{atan2}(\Delta y, \Delta x)$:

- **8-Way Cardinal**:
  - Neutral ($r < 53$)
  - Up ($67.5^\circ \le \theta < 112.5^\circ$)
  - Down ($-112.5^\circ \le \theta < -67.5^\circ$)
  - Left ($157.5^\circ \le \theta \le 180^\circ \lor -180^\circ \le \theta < -157.5^\circ$)
  - Right ($-22.5^\circ \le \theta < 22.5^\circ$)
  - Up-Right, Up-Left, Down-Right, Down-Left
- **Relative Direction**: Evaluated relative to the attacker's position (`Away`, `In`, `Up`, `Down`, `Up-Away`, `Up-In`, `Down-Away`, `Down-In`).

### 5.4 Collision Clipping Fallback & Cancellation Detection

- **Constrained Displacement**: If stage geometry (floor/wall collision) zeroes or clips $\Delta x$ or $\Delta y$, the visualizer falls back to the raw controller stick vector for direction determination.
- **DI Cancellation**: Detected when opposing directional inputs are entered across consecutive hitlag frames (e.g. Stick Left on frame $N$, Stick Right on frame $N+1$), resulting in net displacement cancellation ($\text{Net Distance} \ll \text{Gross Distance}$).

---

## 6. Kill Combos Engine

Implemented in [`combos.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/combos.ts).

### 6.0 Combo Meter

The original game zeroes a fighter's combo count on every frame its hitstun flag is clear, which includes wall bounces and grabs. Smash Remix's improved combo meter keeps counting there, and its recordings already contain that count. For every other game, `readReplay` ([`comboMeter.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/comboMeter.ts)) rebuilds `comboHitCount` and `comboDamage` with Remix's rule before anything else sees the replay. A combo survives while its victim is:

- in hitstun, including the hitstun after a wall bounce (`0x038`);
- grabbed, held, carried or thrown (`0x0AB`, `0x0AC`, `0x0B1`, `0x0B3`–`0x0BC`);
- shield broken or dizzy (`0x09F`–`0x0A4`), or in a tornado or barrel (`0x03C`, `0x03D`);
- lying down after a missed tech (`0x043`, `0x044`) or teching (`0x049`, `0x04A`, `0x051`), which Remix calls the tech chase combo meter and also has on by default.

A hit that lands on the frame hitstun or a tech runs out starts a new combo. Tech rolls last through frame 39 and techs in place through frame 25, for every fighter.

### 6.1 Qualification Criteria

A sequence is classified as a **Kill Combo** if:

1. Hit count $\ge 3$ consecutive hits (`comboHitCount >= 3`).
2. Combo chain directly results in stock loss:
   - **Direct KO**: Victim transitions to dead state (`0x000`–`0x004`) during hitstun.
   - **Offstage Lethal Gimp**: Combo ends offstage with victim in disadvantage/fall, and victim dies without ever:
     - Touching ground or platform on stage.
     - Grabbing the ledge (`0x054`, `0x055`).
     - Taking damage from any subsequent separate exchange.

---

## 7. Angel Invincibility (Respawn Platform)

Implemented in [`angelInvincibility.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/angelInvincibility.ts).

### 7.1 Lifecycle

- **Trigger**: Player descends and drops from revival platform (`0x007`–`0x009`).
- **Invincibility Duration**: $120\text{ frames}$ ($2.0\text{ s}$) from platform departure.
- **Avoid Success (Opponent)**: Opponent sustains zero damage until the 120-frame invincibility timer expires.
- **Avoid Failure / Hit Landed (Respawner)**: Respawner lands one or more hits on the opponent during the 120-frame window.

---

## 8. Character-Specific Analytical Modules

Implemented in [`characterMeta.ts`](https://github.com/hopskipnfall/rmgr-analysis-ts/blob/master/src/characterMeta.ts).

### 8.1 Pikachu Quick Attack (Up-B) Trajectory

- **State IDs**: `0x0e5` (`SpecialHi` - Zip 1) and `0x0e6` (`SpecialHiEnd` - Zip 2).
- **Extraction & Overlay Visualization**:
  - Trajectory vectors extracted per zip segment from velocity and position deltas.
  - Successive angle delta calculated to evaluate angle distinction requirements ($>38^\circ$ between Zip 1 and Zip 2).
  - Recovery approach trajectory segmented visually:
    - **Grey line**: Offstage approach trajectory prior to airborne jump initiation.
    - **White line**: Airborne jump states (`JumpAerialF`, `JumpAerialB`, `JumpF`, `JumpB`) from jump initiation until Up-B startup.
    - **Yellow line**: Active Quick Attack Up-B trajectory with electric aura effect.

### 8.2 Jigglypuff Forward Throw Follow-ups

- **State ID**: `0x0a9` (`ThrowF`).
- **Tracking**:
  - Detects throw release and monitors opponent damage and combo counter.
  - Follow-up success: Another hit lands during hitstun or within $30\text{ frames}$ ($0.5\text{ s}$) grace window.
  - Drop / Escaped: Opponent resets to neutral or lands without receiving follow-up attack.

### 8.3 Shield Pressure, Shield Breaks & Conversions

- **Qualification**: $\ge 2$ confirmed hits on opponent's shield (`0x033`–`0x036` ShieldStun, ShieldWait).
- **Outcomes**:
  1. **Shield Break**: Shield depleted into `0x037` (`ShieldBreakFly`) or `0x038` (`ShieldBreakFall`).
  2. **Shield Grab**: Attacker cancels pressure into a successful grab (`0x0a6` Grab, `0x0ab` Capture).
  3. **Shield Escape / Neither**: Defender safely rolls, spot-dodges, passes through platform, or resets without being broken or grabbed within 30 frames.

---

## 9. Cross-Replay Aggregation & Historical Baselines

Implemented in [`src/data/aggregate.ts`](file:///Users/ness/workspaces/rmgr-viewer/src/data/aggregate.ts) and [`src/data/identity.ts`](file:///Users/ness/workspaces/rmgr-viewer/src/data/identity.ts).

### 9.1 Identity Matching

- In-memory session identity matching aliases case-insensitively.
- Strict resolution hierarchy:
  1. Manual per-game port override.
  2. Single seated port matching configured alias set.
  3. Ambiguous (returns `null`).

### 9.2 Weighted Aggregation Formulas

For any metric $M$ across set of replays $G$:
$$\text{Overall Rate} = \frac{\sum_{g \in G} \text{Successes}_g}{\sum_{g \in G} \text{Situations}_g} \times 100\%$$
$$\text{Average Neutral Hits / Stock} = \frac{\sum_{g \in G} \text{Total Neutral Hits Taken}_g}{\sum_{g \in G} \text{Total Stocks Lost}_g}$$

### 9.3 Uneven Start Matches & 12 Character Battles (12CB / 12キャラ戦)

- **Uneven Start Detection**: Replays where seated players begin with unequal initial stock counts (captured from frame 0 post-data) are flagged as `isUnevenStockStart = true`.
- **Win/Loss Exclusion**: Uneven start matches are excluded from aggregate win/loss records and win rate percentage calculations to preserve pure competitive record tracking. Tooltips indicate this exclusion explicitly.
- **12 Character Battle (12CB) Recognition**:
  - Implemented in [`src/data/twelveCharacterBattle.ts`](file:///Users/ness/workspaces/rmgr-viewer/src/data/twelveCharacterBattle.ts).
  - Recognizes multi-game 12CB sets by verifying carry-over conditions:
    1. The winner of match $k$ carries over their remaining stocks $S_{\text{rem}} > 0$ and character to match $k+1$.
    2. The loser of match $k$ is eliminated on that character and counterpicks a new character starting with full stocks ($N=4$).
    3. The battle completes when a player exhausts all 12 roster characters ($12\text{ eliminations}$).
  - Computes remaining character count in reserve ($12 - \text{eliminations}$) and remaining stocks on the final surviving character.
  - Renders `⚔️ 12CB` series pills in session headers, sectional set outcome banners, and match index badges (`12CB Match X/Y`).

### 9.4 Home Page Comparative Filtering & Matchup Baseline Deltas ($\Delta\%$)

- **Library Filters**: Interactive dropdowns for Opponent Name, My Character, and Opponent Character filter the library data.
- **Comparative Baseline ($\Delta\%$)**:
  - When filters are active, Stat Cards display filtered metrics with comparative deltas ($\Delta\%$) against the unfiltered baseline across all resolved games:
    $$\Delta = \text{Filtered Rate}\% - \text{Baseline Rate}\%$$
  - Match view stats compare user performance against matchup-specific or overall historical baselines. Deltas are suppressed when inspecting from opponent perspective.

---

## 10. Playback Engine & HUD System

Implemented in [`src/playback.ts`](file:///Users/ness/workspaces/rmgr-viewer/src/playback.ts), [`src/renderer.ts`](file:///Users/ness/workspaces/rmgr-viewer/src/renderer.ts), and [`src/match/matchView.ts`](file:///Users/ness/workspaces/rmgr-viewer/src/match/matchView.ts).

- **Delta Time Accumulator**: Supports exact speed scaling (`1.0x` = 60 FPS, `0.5x` = 30 FPS, `0.25x` = 15 FPS) without frame desynchronization.
- **Event Log Categorization**:
  - `Recovery`: Offstage recovery & edgeguard outcomes.
  - `Ledge`: Ledge getup & ledge trap outcomes.
  - `Angel`: Respawn invincibility outcomes.
  - `Neutral`: Openings scored (`kind: success`) & punishes taken (`kind: failure`).
  - `Character`: Character-specific techniques (Quick Attack, F-throw, Shield Pressure).
  - `Window Starts (Debug)`: Default-disabled filter for start-of-window markers (`"Recovering"`, `"Angel invincibility"`, etc.).
- **Match Camera**: `src/originalCamera.ts` ports the game's VS camera (decomp `gm/gmcamera.c`), stepped once per game frame, so the view depends only on the frame (a seek replays the previous 300 frames). It is drawn flat on the z=0 plane at 15:11, with extra world in the canvas margins. Character offsets and stage values, including Smash Remix 2.0.1's characters, stages and fixed-camera stages, are in `src/originalCameraData.ts`. Remix's "Bonus" camera setting is supported; its "Fixed" and "Scene" settings are not emulated and use normal tracking. Not modelled: tilt/perspective, hit and KO shake, the intro and pause cameras, the Zebes acid rule, widescreen, Special Zoom and giant/tiny sizes. The Quick Attack path overlay and scrubber hover preview use a padded bounding-box fit (`Camera.update`) instead.
- **Off-screen Magnifying Glass**: in the match view, a fighter outside the canvas gets the game's bubble on the edge of the view, with its trigger, position, size and pointer taken from the decomp (`src/renderer/characters/magnifier.ts`). The bubble is styled like the stage theme's platforms, with the player's colour in the pointer. Unlike the game, the inside is a second camera on the world around the fighter, `LENS_SPAN` units across, without labels or HUD, with the blast line drawn boldly, over the patch of the main view's background nearest the fighter.
