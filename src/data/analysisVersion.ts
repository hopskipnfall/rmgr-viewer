/**
 * Version of everything `summarizeReplay()` computes. Persisted alongside
 * every cached game summary (see libraryStore.ts); a cached entry whose
 * version differs is stale. Desktop users opt in to recomputation.
 *
 * Bump this whenever a change alters summarizeReplay()'s output - a new
 * stat, a changed definition, a detector fix. demoSummaries.test.ts fails
 * until you do, and `npm run generate:demo-summaries` refuses to overwrite
 * changed output without a bump.
 */
// 19 - Record rules independently from fighter variants in each game summary.
// 20 - Read the ROM region for recordings without Remix gameplay settings.
// 21 - Neutral analysis also covers the Remix stages with Dream Land's layout,
//      and the omega stages with its ground (no platforms).
// 22 - Combos on games without Smash Remix's improved combo meter now carry
//      through grabs, wall bounces and techs, as Remix counts them.
export const ANALYSIS_VERSION = 22;
/** Reserved for desktop catalog rows with no computed counters. Never a detector version. */
export const INDEX_ONLY = -1;
// History:
// 1 - initial persistent library.
// 2 - GameSummary.lobbyNames (whole lobby, for rotating 3-4 player sessions).
// 3 - recovery classifier: Link's Spin Attack full-gravity switch at frame 12
//     (was 45) and death at the real bottom blast zone (-3500, was -6000).
// 4 - recovery classifier: Captain Falcon can reposition with an aerial
//     Falcon Punch's release burst before Falcon Dive.
// 5 - kill combos: a combo that leaves the victim in a "contestable" position
//     (stage/ledge still reachable) isn't a kill combo, even if they die.
// 6 - recovery classifier: checkLandsOnMainFloor now credits a trajectory
//     that passes over the stage's X span while still airborne, not just an
//     exact landing crossing (see docs/recovery-heuristics/README.md); the
//     stale Pikachu fast-dead-rejection table this invalidated was removed.
// 7 - RawCounters.microStats: granular/secondary stats not shown as top-level
//     numbers yet, starting with punished up/down/forward smash attempts
//     (see microStats.ts).
// 8 - microStats only tracks punish counts now, not attempt counts (each
//     MicroStatId maps to a number, not {attempted, punished}).
// 9 - microStats: added punished up tilt for Pikachu, Ness, Yoshi, and Link
//     (US+JP) as four new stat ids.
// 10 - edge-guard/ledge-trap/recovery classifiers: below-stage Dream Land zone
//     (affecting edgeGuard.ts, ledgeTrap.ts, and recoveryVerdicts.ts),
//     voluntary-chase filtering, mid-situation accidental-save detection,
//     same-side/hang ledge checks, trade/grab damage checks, Pikachu underside
//     wall/ceiling collision, and non-Pikachu below-diagonal not-implemented gating.
// 11 - neutralHits & combos: pulled action-state predicates from @rmg-k/rmgr,
//     fixed actionable-state checks (ShieldStun/Down vs Teeter), Kirby/Puff
//     multi-jump vs attack classification, LandingAirN..Lw lag states,
//     platform grounded standing-hit detection, and attacker-side whiff-punish
//     verification.
// 12 - ledgeTrap/neutralHits/matchTimeline: buildRecoveryMap now projects
//     directly from computeEdgeGuardEvents instead of duplicating an outdated
//     edge-guard state machine, inheriting voluntary-chase filtering, capture
//     resets, forced-recovery states, and immediate Dead* resolution.
// 13 - recovery classifier: replaced Captain Falcon Dive and Kirby Final Cutter
//     curves with decomp-decoded TransN (joint1) motion, added +30 deg / j=0
//     aerial Falcon Punch and 240-frame delay search, fixed Kirby JumpAerialF5
//     velocity (40.0), SpecialAirHiFall constant meteor fall (-150.85), facing-away
//     j=0 ledge gating, and enabled Kirby dead verdicts.
// 14 - recovery classifier & verdicts: gate committed aerial Up-B states
//     (SpecialAirHi*) across Fox, DK, Samus, Link, Captain Falcon, and Kirby
//     (matching Pikachu) and evaluate pre-input kinematics on frame-0 hitstun-
//     exit buffered Up-Bs.
// 15 - recovery classifier: SSB64 ECB diamond underside cliff-wall/ceiling
//     collision across all 9 supported characters (lifting the non-Pikachu
//     below-diagonal not-implemented gate), Fox 20-deg wall/ceiling slide,
//     Falcon underside overhang clear, and Yoshi's decomp-decoded 70-frame
//     double-jump curve.
// 16 - recovery classifier: added decomp-sourced Dream Land simulators for
//     Mario (US/JP) and Luigi (US/JP) modeling Super Jump Punch TransN motion,
//     30 Hz aerial Tornado, US/JP region physics, underside ECB collision, and
//     committed SpecialAirHi (0x0e2) gating.
// 17 - recovery classifier: added decomp-sourced Dream Land simulator for
//     Ness (US/JP) modeling JumpAerialF/B TransN double-jump curves, PK Thunder 1
//     projectile loop + stage collision, PK Thunder 2 wall-slide/bounce physics,
//     underside ECB collision, and JumpAerialF/B + SpecialAirHi* gating.
// 18 - neutralHits & neutralMoves: attacker/victim move attribution (melee,
//     trades, command grabs, character-filtered projectiles), sharpened opening
//     causes (trade, missed-z-cancel, roll-punish, shield-punish incl. dizzy,
//     decomp-table stuffed-startup vs whiff-punish vs unsafe-hit incl.
//     DashAttack/Jab phases and strict actionable stop, ledge-punish,
//     tech-chase, air-hit vs 30f jump-punish), orthogonal isReversal gating +
//     reversal counters, stageGeometry zone/corner tagging, and per-move
//     opening counters.

/**
 * Matches replays by the versions in their file header. An unset field matches any value.
 *
 * For format v6+ files, `recorderSchemaVersion` holds `header.familyVersion` (v6 removed
 * the v5-only `recorderSchemaVersion` header field). Always pair `recorderSchemaVersion`
 * with `formatVersion` in `KNOWN_BAD_VERSIONS` entries so a v5 rule cannot accidentally
 * match v6 files with the same family version.
 */
export interface VersionMatcher {
  formatVersion?: number;
  recorderSchemaVersion?: number;
}

/**
 * Replay encodings later found to have been written incorrectly. Cached
 * entries from a matching file are always treated as stale, so a fixed
 * re-export of the same game replaces them on import.
 */
export const KNOWN_BAD_VERSIONS: readonly VersionMatcher[] = [];

export interface VersionedEntry {
  analysisVersion: number;
  formatVersion: number;
  recorderSchemaVersion: number;
}

/**
 * True only for a KNOWN_BAD_VERSIONS match - the replay itself was parsed from a broken encoding,
 * so the cached summary may hold genuinely wrong data. Distinct from isStale(): a plain
 * analysisVersion mismatch just means a newer stat definition exists, not that the old numbers are
 * wrong - callers that can tolerate slightly outdated stats (e.g. project import - see
 * projectFile.ts) should check this instead of isStale() to decide what's safe to show.
 */
export function isKnownBadEncoding(
  entry: VersionedEntry,
  knownBad: readonly VersionMatcher[] = KNOWN_BAD_VERSIONS,
): boolean {
  return knownBad.some(
    (m) =>
      (m.formatVersion !== undefined ||
        m.recorderSchemaVersion !== undefined) &&
      (m.formatVersion === undefined ||
        m.formatVersion === entry.formatVersion) &&
      (m.recorderSchemaVersion === undefined ||
        m.recorderSchemaVersion === entry.recorderSchemaVersion),
  );
}

/** True if this entry needs recomputing: either a newer stat definition exists, or isKnownBadEncoding(). */
export function isStale(
  entry: VersionedEntry,
  knownBad: readonly VersionMatcher[] = KNOWN_BAD_VERSIONS,
): boolean {
  if (entry.analysisVersion !== ANALYSIS_VERSION) return true;
  return isKnownBadEncoding(entry, knownBad);
}
