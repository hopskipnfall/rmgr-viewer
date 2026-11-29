# Captain Falcon

Recovery move: **Falcon Dive** (grab special), with an optional aerial **Falcon Punch** (0 deg or
+30 deg release angle, with or without a jump remaining) used to reposition beforehand.

## Rigor tier

**Decomp physics.** Base physics (gravity, air speed, air control), Falcon Punch's charge/release
physics (`ftcaptainspecialn.c`), and Falcon Dive's 64-frame aerial root-motion curve
(`1661_FTCaptainAnimFalconDiveEnd2.c` `joint1` TransN `TRAY`/`TRAZ` with `size = 1.05`, per
`ftdata.c:4368` and `ftPhysicsApplyAirVelTransNAll`) all come directly from the SSB64 decomp and
match real US and JP replays to within 0.0005 units per frame.

Because Falcon's simulator does not yet model Dream Land's solid underside cliff walls (pending
#105), positions where neither stage nor ledge is found still report "not enough information" rather
than "dead" so cliff wall-riding recoveries cannot produce false death verdicts.

## JP region variant

Falcon has real physics differences between US and JP versions (terminal velocity, jump height, and
Dive air-drift multipliers differ) — the two regions use separate attribute tables, not a shared
one. The TransN animation curve and Falcon Punch constants are identical across regions.

## Caveats

- "Dead" verdicts remain gated behind "not enough information" until Dream Land underside
  cliff-wall collision is wired into Falcon's simulator.

## Corpus validation status

Validated across 1,369 Dream Land replays (6,981 US + JP Falcon recovery spans, including 601
`dead-if-ledge-occupied` and 6,380 `reaches-stage` spans): 0 clean counterexamples. See the
[top-level README](README.md#current-results).
