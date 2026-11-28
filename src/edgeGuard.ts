import type { PortIndex, Replay } from "@rmg-k/rmgr";
import { getSeatedPorts } from "@rmg-k/rmgr";
import {
  DREAM_LAND_RIGHT_SLOPE,
  DREAM_LAND_STAGE_ID,
} from "./stageGeometry.js";

// ---------------------------------------------------------------------------
// Zone geometry (Dream Land only)
// ---------------------------------------------------------------------------
//
// The danger zone is defined by a diagonal boundary: a line from (2916, 58)
// to (3570, 4158), mirrored across X=0 for the left side, plus below-stage
// space: directly underneath Dream Land's solid underside hull
// (|x| <= 2318, y < -1072) and deep below the cliff wall (y < -1400).
//
// Linear interpolation: at positionY y (clamped to [Y_LO, Y_HI]) the X
// threshold is lerp(X_LO, X_HI, t) where t = (y - Y_LO) / (Y_HI - Y_LO).
// Points below Y_LO or above Y_HI use the nearest endpoint threshold.
// Keeping the narrow strip beside the cliff wall (2318 < |x| <= 2916) inside
// down to y = -1400 avoids false triggers on deep ledge hangs (DK CliffWait
// sits at ~-948) and routine fast-fall ledge-drop-jumps (measured down to
// ~-1318 in real replays), while still catching straight-down spikes and
// under-stage recoveries.

const ZONE_Y_LO = 58;
const ZONE_Y_HI = 4158;
const ZONE_X_AT_Y_LO = 2916;
const ZONE_X_AT_Y_HI = 3570;
const DREAM_LAND_LEDGE_HALF_X = DREAM_LAND_RIGHT_SLOPE[0]!.x; // 2318
const ZONE_Y_BOTTOM =
  DREAM_LAND_RIGHT_SLOPE[DREAM_LAND_RIGHT_SLOPE.length - 1]!.y; // -1072
const ZONE_Y_CLIFF_BOTTOM = -1400;

function xThresholdAtY(y: number): number {
  const t = Math.max(0, Math.min(1, (y - ZONE_Y_LO) / (ZONE_Y_HI - ZONE_Y_LO)));
  return ZONE_X_AT_Y_LO + t * (ZONE_X_AT_Y_HI - ZONE_X_AT_Y_LO);
}

/**
 * Original diagonal-only boundary (`|x| > xThresholdAtY(y)`). Used by
 * `recoveryVerdicts.ts` to gate characters whose simulators do not yet
 * model Dream Land's underside wall/ceiling collision.
 */
export function isOutsideDiagonalZone(x: number, y: number): boolean {
  return Math.abs(x) > xThresholdAtY(y);
}

export function isOutsideZone(x: number, y: number): boolean {
  const absX = Math.abs(x);
  if (absX > xThresholdAtY(y)) return true;
  if (y < ZONE_Y_BOTTOM && absX <= DREAM_LAND_LEDGE_HALF_X) return true;
  return y < ZONE_Y_CLIFF_BOTTOM;
}

/**
 * The zone boundary's right-hand side in world units (mirror x for the left),
 * for drawing it - the same numbers isOutsideZone uses. null off Dream Land,
 * where no edge-guard situations are computed.
 */
export function recoveryZoneBoundary(stageId: number | undefined): {
  xAtLow: number;
  yLow: number;
  xAtHigh: number;
  yHigh: number;
  xLedgeHalf: number;
  yBottom: number;
  yCliffBottom: number;
} | null {
  if (stageId !== DREAM_LAND_STAGE_ID) return null;
  return {
    xAtLow: ZONE_X_AT_Y_LO,
    yLow: ZONE_Y_LO,
    xAtHigh: ZONE_X_AT_Y_HI,
    yHigh: ZONE_Y_HI,
    xLedgeHalf: DREAM_LAND_LEDGE_HALF_X,
    yBottom: ZONE_Y_BOTTOM,
    yCliffBottom: ZONE_Y_CLIFF_BOTTOM,
  };
}

// ---------------------------------------------------------------------------
// Ledge action-state IDs (CliffCatch / CliffWait / CliffQuick / CliffSlow)
// ---------------------------------------------------------------------------

const LEDGE_STATES = new Set([
  0x054, // CliffCatch
  0x055, // CliffWait
  0x056, // CliffQuick
  0x059, // CliffSlow
]);

// Full 0x054-0x063 ledge-action range (matches ledgeTrap.ts LEDGE_ACTION_STATES,
// defined locally to avoid a circular import since ledgeTrap imports from here).
const ALL_LEDGE_STATES = new Set([
  0x054, 0x055, 0x056, 0x057, 0x058, 0x059, 0x05a, 0x05b, 0x05c, 0x05d, 0x05e,
  0x05f, 0x060, 0x061, 0x062, 0x063,
]);

// Airborne forced-recovery / helpless / knockback states that unmistakably
// indicate a player is recovering even without an observed preceding hitstun
// frame (e.g. direct FallSpecial after an offstage up-B, or replay/fixture
// start mid-tumble). WallBounce (0x038) is omitted because isHitstunState
// always treats it as hitstun, so a port is never actionable there.
const FORCED_RECOVERY_STATES = new Set([
  0x039, // Tumble
  0x03a, // FallSpecial
  0x042, // CeilingBonk
]);

// Action states that indicate a player is dead or going through the respawn
// sequence. Don't open a new situation while either player is in one of these
// — the dead player's position is frozen at their blast-zone KO point and
// will almost always be outside the zone, producing false entries the frame
// after a stock is lost.
export const DEAD_OR_RESPAWNING_STATES = new Set([
  0x000, // DeadD
  0x001, // DeadS
  0x002, // DeadU
  0x003, // ScreenKO
  0x004, // ScreenKOWait
  0x005, // Entry (spawn platform descent)
  0x007, // Revive1
  0x008, // Revive2
  0x009, // ReviveWait
]);

// Frames at 60 fps that a player must stay grounded and out of hitstun (or a
// grab) to count as "recovered to stage."
const RECOVERY_GROUNDED_FRAMES = 30; // 0.5 s × 60 fps

// Grabbed/held/thrown states. Found via a real bug report: a player who lands
// and is immediately grabbed, thrown, and killed was resolving as
// "recovery-success" — grab/throw action states aren't hitstun
// (isHitstunState doesn't cover them, they're a separate state family), so
// the 0.5s grounded-and-safe clock kept running straight through the grab and
// resolved success before the resulting stock loss ever registered. Treated
// identically to hitstun below: resets the streak AND the "touched ground"
// progress, same "require a fresh landing" reasoning that already applied to
// hitstun. There isn't a single canonical export for this set in the
// codebase yet (neutralHits.ts/ledgeTrap.ts/renderer.ts/combos.ts each have
// their own copy) — this one can't import theirs without a circular
// dependency (they import from edgeGuard.ts already), so it's defined here
// too, same values.
const CAPTURE_STATES = new Set([
  0x0ab, // CapturePulled
  0x0ac, // CaptureWait
  0x0ad, // CaptureDamage
  0x0ae,
  0x0af,
  0x0b0, // Yoshi egg lay capture
  0x0b1,
  0x0b2,
  0x0b3, // CaptureFalconDive (Captain Falcon & J Falcon Up-B grab)
  0x0b4,
  0x0b5,
  0x0b6, // CaptureCargo / CommandGrabHold
  0x0b7,
  0x0b8,
  0x0b9, // CapturePulled / ThrowTransition
  0x0ba, // DamageThrown / Thrown
  0x0bb,
  0x0bc,
]);

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type EdgeGuardEventKind =
  "situation-entered" | "recovery-success" | "recovery-failure";

/** A single logged event in the edge-guard / recovery timeline. */
export interface EdgeGuardEvent {
  /** Frame number (from `PostFrameUpdate.frame`, same as `replay.frames[i].frame`). */
  readonly frame: number;
  /** Frame index into `replay.frames` (i.e. array index, not the frame number). */
  readonly frameIndex: number;
  readonly kind: EdgeGuardEventKind;
  /** Which port is "recovering" in this situation. */
  readonly recoveringPort: PortIndex;
  /** Which port is "edge-guarding" in this situation. */
  readonly edgeGuardingPort: PortIndex;
}

// ---------------------------------------------------------------------------
// Computation
// ---------------------------------------------------------------------------

/**
 * Returns true if the character is currently in hitstun from taking damage.
 * Note: hitstunCounter can hold residual non-zero values during attack or
 * idle states in recorder memory, so we gate it on true damage action states.
 */
export function isHitstunState(
  actionStateId: number,
  hitstunCounter: number,
): boolean {
  if (actionStateId >= 0x025 && actionStateId <= 0x037 && hitstunCounter > 0)
    return true;
  if (
    actionStateId === 0x038 ||
    (actionStateId === 0x039 && hitstunCounter > 0)
  )
    return true;
  return false;
}

interface SituationState {
  recoveringPort: PortIndex;
  edgeGuardingPort: PortIndex;
  /** Frame index when the situation opened. */
  enteredFrameIndex: number;
  /**
   * Frames since the recovering player last took a hit while grounded or
   * after having touched the ground. The clock starts on the first grounded +
   * actionable frame and is only reset by a hit — a voluntary jump after
   * landing does NOT reset it, since leaving the ground intentionally is
   * evidence of control, not danger.
   */
  safeFrameStreak: number;
  /** Whether the recovering player has touched the ground at least once. */
  hasTouchedGround: boolean;
  /** Stocks the recovering port had when the situation opened (to detect death). */
  recoveringStocksAtEntry: number;
  /** Stocks the edge-guarding port had when the situation opened. */
  edgeGuardingStocksAtEntry: number;
}

/**
 * Precomputes all edge-guard / recovery events for a replay.
 *
 * Scoped to Dream Land 2-player matches only — returns `[]` for anything else.
 *
 * Follows the same precompute-everything-up-front pattern as
 * `computeNeutralHitsPerStock`: the viewer allows arbitrary seek order, so
 * incremental tracking would need a full recompute from scratch on every
 * backwards jump anyway.
 */
export function computeEdgeGuardEvents(replay: Replay): EdgeGuardEvent[] {
  const events: EdgeGuardEvent[] = [];

  // Only meaningful on Dream Land, 2-player matches.
  if (replay.matchSettings?.stageId !== DREAM_LAND_STAGE_ID) return events;
  const seated = getSeatedPorts(replay);
  if (seated.length !== 2) return events;

  const [portA, portB] = seated as [PortIndex, PortIndex];

  let situation: SituationState | null = null;
  const lastHitstunFrame: Partial<Record<PortIndex, number>> = {
    [portA]: -1,
    [portB]: -1,
  };
  // Tracks whether each port has been put in danger (hitstun or grab/throw)
  // since their last safe grounded onstage, ledge, or respawn frame. Starts
  // false so voluntary high-altitude offstage chases do not open phantom
  // edge-guard situations; real recoveries open via prior hitstun/capture,
  // FORCED_RECOVERY_STATES (e.g. Tumble / FallSpecial), or deep offstage drops.
  const inDanger: Record<PortIndex, boolean> = {
    [portA]: false,
    [portB]: false,
  } as Record<PortIndex, boolean>;

  // Depth threshold below which even a player with jumps remaining who was
  // never hit (e.g. a deep offstage chase gone wrong) is treated as needing
  // to recover. Sits well below Dream Land's -1072 hull bottom so routine
  // ledgestalls and multi-jump ledge dips (~-1080 to -1130) do not open
  // phantom edge-guards.
  const VOLUNTARY_DEEP_OFFSTAGE_Y = -1500;

  for (let i = 0; i < replay.frames.length; i++) {
    const frame = replay.frames[i];
    if (!frame) continue;

    const postA = frame.ports[portA]?.state;
    const postB = frame.ports[portB]?.state;
    if (!postA || !postB) continue;

    const frameNumber = frame.frame;

    const aInHitstun = isHitstunState(
      postA.actionStateId,
      postA.hitstunCounter,
    );
    const bInHitstun = isHitstunState(
      postB.actionStateId,
      postB.hitstunCounter,
    );
    const aInCapture = CAPTURE_STATES.has(postA.actionStateId);
    const bInCapture = CAPTURE_STATES.has(postB.actionStateId);
    const aDead = DEAD_OR_RESPAWNING_STATES.has(postA.actionStateId);
    const bDead = DEAD_OR_RESPAWNING_STATES.has(postB.actionStateId);
    const aOnLedge = ALL_LEDGE_STATES.has(postA.actionStateId);
    const bOnLedge = ALL_LEDGE_STATES.has(postB.actionStateId);

    if (aInHitstun) lastHitstunFrame[portA] = i;
    if (bInHitstun) lastHitstunFrame[portB] = i;

    if (aDead || aOnLedge) {
      inDanger[portA] = false;
    } else if (aInHitstun || aInCapture) {
      inDanger[portA] = true;
    } else if (
      postA.grounded &&
      !isOutsideZone(postA.positionX, postA.positionY)
    ) {
      inDanger[portA] = false;
    }

    if (bDead || bOnLedge) {
      inDanger[portB] = false;
    } else if (bInHitstun || bInCapture) {
      inDanger[portB] = true;
    } else if (
      postB.grounded &&
      !isOutsideZone(postB.positionX, postB.positionY)
    ) {
      inDanger[portB] = false;
    }

    // -----------------------------------------------------------------------
    // If a situation is active, check resolution conditions first.
    // -----------------------------------------------------------------------

    if (situation !== null) {
      const { recoveringPort, edgeGuardingPort } = situation;
      const recoveringPost = recoveringPort === portA ? postA : postB;
      const edgeGuardingPost = edgeGuardingPort === portA ? postA : postB;
      const recoveringInHitstun =
        recoveringPort === portA ? aInHitstun : bInHitstun;
      // See CAPTURE_STATES' own comment above -- a grab/throw isn't hitstun but must be treated
      // the same way for the grounded-safety-clock logic below.
      const recoveringUnsafe =
        recoveringInHitstun || CAPTURE_STATES.has(recoveringPost.actionStateId);

      // Resolution: recovering player has entered a Dead*/respawn action
      // state → recovery failure (edge-guard success). Checked ahead of the
      // stocksRemaining comparison below: the recorder can keep emitting the
      // scripted death-animation (e.g. DeadU's star-KO arc) for well over a
      // hundred frames before stocksRemaining actually decrements, so
      // resolving on the stock-count change alone let the situation (and its
      // rendered trajectory) drag on long after the player was already
      // dead - confirmed against a real replay
      // (260822222803-kusora_JPN-nue-22.rmgr) where the recovering player
      // entered DeadU at frame 4228 but stocksRemaining didn't drop until
      // frame 4409, rendering ~180 frames of a corpse coasting through its
      // death animation as if still attempting to recover.
      if (DEAD_OR_RESPAWNING_STATES.has(recoveringPost.actionStateId)) {
        events.push({
          frame: frameNumber,
          frameIndex: i,
          kind: "recovery-failure",
          recoveringPort,
          edgeGuardingPort,
        });
        situation = null;
        continue;
      }

      // Resolution: recovering player lost a stock → recovery failure (edge-guard success).
      if (recoveringPost.stocksRemaining < situation.recoveringStocksAtEntry) {
        events.push({
          frame: frameNumber,
          frameIndex: i,
          kind: "recovery-failure",
          recoveringPort,
          edgeGuardingPort,
        });
        situation = null;
        continue;
      }

      // Resolution: edge-guarder has entered a Dead*/respawn action state →
      // recovering player survived. Same death-animation-lag reasoning as
      // the recovering-player check above, applied symmetrically.
      if (DEAD_OR_RESPAWNING_STATES.has(edgeGuardingPost.actionStateId)) {
        events.push({
          frame: frameNumber,
          frameIndex: i,
          kind: "recovery-success",
          recoveringPort,
          edgeGuardingPort,
        });
        situation = null;
        continue;
      }

      // Resolution: edge-guarder lost a stock while offstage → recovering player survived.
      if (
        edgeGuardingPost.stocksRemaining < situation.edgeGuardingStocksAtEntry
      ) {
        events.push({
          frame: frameNumber,
          frameIndex: i,
          kind: "recovery-success",
          recoveringPort,
          edgeGuardingPort,
        });
        situation = null;
        continue;
      }

      // Resolution: ledge-grab.
      if (LEDGE_STATES.has(recoveringPost.actionStateId)) {
        events.push({
          frame: frameNumber,
          frameIndex: i,
          kind: "recovery-success",
          recoveringPort,
          edgeGuardingPort,
        });
        situation = null;
        continue;
      }

      // Resolution: grounded + actionable for 0.5 s.
      if (recoveringPost.grounded && !recoveringUnsafe) {
        situation.hasTouchedGround = true;
      }
      if (recoveringUnsafe) {
        situation.safeFrameStreak = 0;
        // A hit (or a grab -- see CAPTURE_STATES above) also undoes any
        // earlier "touched ground" progress, not just the streak - otherwise
        // a player launched again right after landing (e.g. onto a side
        // platform, immediately re-hit or grabbed) stays "touched" from that
        // earlier landing, and once THIS hitstun/grab happens to end - even
        // while still airborne and falling toward the blast zone, nowhere
        // near safe - the 0.5s clock silently resumes and can resolve
        // "recovery-success" without them ever having actually landed
        // again. Require a fresh landing before the clock can restart.
        situation.hasTouchedGround = false;
      } else if (situation.hasTouchedGround) {
        situation.safeFrameStreak++;
        if (situation.safeFrameStreak >= RECOVERY_GROUNDED_FRAMES) {
          events.push({
            frame: frameNumber,
            frameIndex: i,
            kind: "recovery-success",
            recoveringPort,
            edgeGuardingPort,
          });
          situation = null;
          continue;
        }
      }

      // Situation remains open — keep going.
      continue;
    }

    // -----------------------------------------------------------------------
    // No active situation: check whether one is opening this frame.
    //
    // A recovery situation begins when a player is outside the danger zone,
    // actionable (not in hitstun, capture, or ledge states), AND either was
    // put in danger since their last safe grounded/ledge frame, is in a
    // forced-recovery/helpless state, or has dropped deep below the stage
    // (genuine deep recovery / SD).
    //
    // If an actionable player voluntarily jumps offstage at normal altitude
    // (e.g. chasing an opponent to edge-guard), they are NOT marked as
    // recovering unless they get hit or drop deep below the stage.
    // -----------------------------------------------------------------------

    // Don't open a situation while either player is dead or respawning.
    if (aDead || bDead) continue;

    const aOutside = isOutsideZone(postA.positionX, postA.positionY);
    const bOutside = isOutsideZone(postB.positionX, postB.positionY);

    if (!aOutside && !bOutside) continue;

    const aActionable = !aInHitstun;
    const bActionable = !bInHitstun;

    const aForced =
      inDanger[portA] || FORCED_RECOVERY_STATES.has(postA.actionStateId);
    const bForced =
      inDanger[portB] || FORCED_RECOVERY_STATES.has(postB.actionStateId);
    const aDeepOffstage =
      (postA.positionY < ZONE_Y_BOTTOM && postA.jumpsRemaining === 0) ||
      postA.positionY < VOLUNTARY_DEEP_OFFSTAGE_Y;
    const bDeepOffstage =
      (postB.positionY < ZONE_Y_BOTTOM && postB.jumpsRemaining === 0) ||
      postB.positionY < VOLUNTARY_DEEP_OFFSTAGE_Y;

    const aEligible =
      aOutside &&
      aActionable &&
      !aOnLedge &&
      !aInCapture &&
      (aForced || aDeepOffstage);
    const bEligible =
      bOutside &&
      bActionable &&
      !bOnLedge &&
      !bInCapture &&
      (bForced || bDeepOffstage);

    let recoveringPort: PortIndex | null = null;

    if (aEligible && bEligible) {
      // Both outside, actionable, and eligible: prefer a port that was put in
      // danger / forced-recovery over a voluntary deep chase, then tie-break
      // by whichever was hit into hitstun most recently.
      if (aForced !== bForced) {
        recoveringPort = aForced ? portA : portB;
      } else {
        recoveringPort =
          (lastHitstunFrame[portA] ?? -1) >= (lastHitstunFrame[portB] ?? -1)
            ? portA
            : portB;
      }
    } else if (aEligible) {
      if (!bInHitstun) {
        recoveringPort = portA;
      }
    } else if (bEligible) {
      if (!aInHitstun) {
        recoveringPort = portB;
      }
    }

    if (recoveringPort === null) continue;

    const edgeGuardingPort: PortIndex =
      recoveringPort === portA ? portB : portA;
    const recoveringPost = recoveringPort === portA ? postA : postB;
    const edgeGuardingPost = edgeGuardingPort === portA ? postA : postB;

    situation = {
      recoveringPort,
      edgeGuardingPort,
      enteredFrameIndex: i,
      safeFrameStreak: 0,
      hasTouchedGround: false,
      recoveringStocksAtEntry: recoveringPost.stocksRemaining,
      edgeGuardingStocksAtEntry: edgeGuardingPost.stocksRemaining,
    };

    events.push({
      frame: frameNumber,
      frameIndex: i,
      kind: "situation-entered",
      recoveringPort,
      edgeGuardingPort,
    });
  }

  // If a situation is still open when the replay ends, the match ended
  // mid-situation - a stock match ends the instant the last stock is lost,
  // so the recording can stop before the loser's action state ever flips to
  // a Dead* state or their stocksRemaining decrements. Don't assume it was
  // the recovering player who lost (the old behavior): consult
  // matchResult.placements (-1 = eliminated) for who actually lost the
  // match, since either side's last stock could be the one that ended it -
  // confirmed against a real replay (260923150538-nue-Jon-6.rmgr) where the
  // edge-guarder died at the final frame and the recovering player won, but
  // the old code always resolved these as "recovery-failure" regardless.
  if (situation !== null) {
    const lastFrame = replay.frames[replay.frames.length - 1];
    if (lastFrame !== undefined) {
      const placements = replay.matchResult?.placements;
      const recoveringEliminated =
        placements?.[situation.recoveringPort] === -1;
      const edgeGuardingEliminated =
        placements?.[situation.edgeGuardingPort] === -1;
      // Default to "recovery-failure" (matches pre-existing behavior) unless
      // matchResult clearly shows it was the edge-guarder who lost instead.
      const kind: EdgeGuardEventKind =
        edgeGuardingEliminated && !recoveringEliminated
          ? "recovery-success"
          : "recovery-failure";
      events.push({
        frame: lastFrame.frame,
        frameIndex: replay.frames.length - 1,
        kind,
        recoveringPort: situation.recoveringPort,
        edgeGuardingPort: situation.edgeGuardingPort,
      });
    }
  }

  return events;
}

// ---------------------------------------------------------------------------
// Per-port aggregate statistics (derived from pre-computed events)
// ---------------------------------------------------------------------------

export interface EdgeGuardStats {
  /** Situations where this port was the one recovering. */
  recoverySituations: number;
  recoverySuccesses: number;
}

/**
 * Derives per-port recovery statistics from a pre-computed event list. O(n)
 * but cheap — called on perspective changes, not every frame.
 *
 * (Edge-guard-side stats used to live here too, as a plain "opponent died"
 * kill rate, but that metric was retired in favor of Edge Guard Effectiveness
 * -- see edgeGuardEffectivenessScore in classifiedSituations.ts, which scores
 * every in-scope situation directly off the classifier's own category and
 * already excludes "hopeless" situations on its own terms, so no separate
 * exclusion set is needed for it.)
 *
 * `excludeEnteredFrameIndices` drops entire situations (both from the
 * denominator and the numerator) by their `situation-entered` frameIndex —
 * used to exclude situations the recovery classifier confirmed were
 * "dead" (unsurvivable by any simulated strategy) at entry, per
 * docs/superpowers/specs/2026-09-10-classifier-aware-recovery-stats.md.
 * Deliberately does NOT exclude "reaches-stage" verdicts here: that verdict
 * only proves one input sequence works, not that the situation was trivial
 * or unaffected by matchup-specific edge-guard pressure -- confirmed against
 * real data (2026-09-11): in one 30-game sample, 20.7% of "reaches-stage"
 * situations still ended in a real kill. Situations with no classifier opinion (wrong stage,
 * unsupported character, etc.) are never excluded, matching prior behavior.
 * Relies on situations never overlapping (edgeGuard.ts only ever has one
 * open at a time), so the most recently seen "situation-entered" frameIndex
 * always identifies the situation a following resolution event belongs to.
 */
export function computeEdgeGuardStats(
  events: readonly EdgeGuardEvent[],
  port: PortIndex,
  excludeEnteredFrameIndices?: ReadonlySet<number>,
): EdgeGuardStats {
  let recoverySituations = 0;
  let recoverySuccesses = 0;
  let currentEnteredFrameIndex: number | null = null;

  for (const ev of events) {
    if (ev.kind === "situation-entered") {
      currentEnteredFrameIndex = ev.frameIndex;
      if (excludeEnteredFrameIndices?.has(ev.frameIndex)) continue;
      if (ev.recoveringPort === port) recoverySituations++;
    } else if (ev.kind === "recovery-success") {
      if (
        currentEnteredFrameIndex !== null &&
        excludeEnteredFrameIndices?.has(currentEnteredFrameIndex)
      )
        continue;
      if (ev.recoveringPort === port) recoverySuccesses++;
    }
  }

  return {
    recoverySituations,
    recoverySuccesses,
  };
}

// ---------------------------------------------------------------------------
// Zone geometry export (re-exported for the renderer to draw the overlay)
// ---------------------------------------------------------------------------

export {
  ZONE_Y_LO,
  ZONE_Y_HI,
  ZONE_X_AT_Y_LO,
  ZONE_X_AT_Y_HI,
  DREAM_LAND_STAGE_ID as EDGE_GUARD_STAGE_ID,
};
