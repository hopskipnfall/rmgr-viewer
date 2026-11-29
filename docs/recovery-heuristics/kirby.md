# Kirby

Recovery move: **Final Cutter** (up-B), plus **JumpAerialF5** when 1 jump remains.

## Rigor tier

**Decomp physics.** Base air physics, Kirby's 5th aerial jump velocity (`40.0` from
`dFTKirbyJumpAerialFVelocities[3]` in `ftcommonjumpaerial.c`), Final Cutter's 59-frame vertical
root-motion curve (`1418_FTKirbyAnimFinalCutter.c` `joint1` TransN `TRAY` with `TopN.scale = 0.8`
per `ftkirbyspecialhi.c:170`, climbing +1,680 units and ending at `-150.8502` units/frame), and
`SpecialAirHiFall`'s constant `-150.8502` downward velocity with no gravity
(`ftkirbyspecialhi.c:184-196, 298-312`) all come directly from the SSB64 decomp and match real
replays to within 0.0003 units per frame.

The simulator searches plain freefall (no up-B), activation delays before Final Cutter, pre-jump
delay (including the exact apex frame when rising), and legal horizontal stick steering toward the
ledge so near-cliff recoveries do not overshoot horizontally during Final Cutter's 59-frame
duration.

## JP region variant

No physics differences between regions for Kirby's recovery (`ftKirbySpecialAirHiProcPhysics`
overrides `TopN.scale` to `0.8` identically in US and JP).

## Caveats

- With 1 jump remaining, `JumpAerialF5` turns Kirby around (`ftcommonjumpaerial.c:244-250`), so
  verdicts are facing-independent. With 0 jumps remaining, Final Cutter cannot turn Kirby around
  (`ftcommonspecialair.c:161-188`) and has zero horizontal root motion (`TRAX = TRAZ = 0`), so
  "reaches stage" and "dead" are facing-independent, while a ledge-only recovery while facing away
  reports "not enough information" (turning around via Neutral-B first is not modeled, matching
  Samus and Donkey Kong).

## Corpus validation status

Validated across 1,369 Dream Land replays (430 US + JP Kirby recovery spans, including 56 `dead`,
20 `dead-if-ledge-occupied`, and 354 `reaches-stage` spans): 0 clean counterexamples. See the
[top-level README](README.md#current-results).
