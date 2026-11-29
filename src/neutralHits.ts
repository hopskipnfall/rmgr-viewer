import {
  ActionStateId,
  getSeatedPorts,
  isAttackState,
  isCaptureState,
  isDeadOrRespawningState,
  isDownState,
  isJumpSquatState,
  isJumpState,
  isLandingState,
  isRespawnState,
  isShieldState,
  isShieldStunState,
  type PortIndex,
  type Replay,
  type StateFrame,
} from "@rmg-k/rmgr";
import { buildRecoveryMap, buildLedgeMap } from "./ledgeTrap.js";
import { isHitstunState } from "./edgeGuard.js";
import { computeRecoveryVerdictSpans } from "./recoveryVerdicts.js";
import {
  attributeOpeningMove,
  classifyActionStateToMove,
  isMissedZCancelState,
  missedZCancelAerialMove,
  type NeutralMoveId,
} from "./neutralMoves.js";
import { DREAM_LAND_STAGE_ID } from "./stageGeometry.js";

const PORTS: readonly PortIndex[] = [0, 1, 2, 3];

/** Duration of spawn invulnerability after dropping off the revival platform (120f = 2.0s). */
const POST_DROP_INVULNERABILITY_FRAMES = 120;

/** Frames of continuous mutual actionable state required to officially reset to neutral. */
export const NEUTRAL_RESET_FRAMES = 60; // 1.0 s at 60 fps

/**
 * Maximum consecutive mutual actionable frames on stage for a counter-hit
 * during an open interaction to count as a true reversal from disadvantage
 * (rather than a fresh neutral opening after neutral had already settled).
 */
export const REVERSAL_MAX_ACTIONABLE_FRAMES = 20; // 0.33 s at 60 fps

/** Dream Land horizontal threshold (world units) beyond which a grounded/low player is in the corner. */
const DREAM_LAND_CORNER_X = 1750;

export type NeutralOpeningReason =
  | "missed-z-cancel"
  | "shield-pressure"
  | "shield-punish"
  | "roll-punish"
  | "whiff-punish"
  | "stuffed-startup"
  | "landing-lag"
  | "jump-punish"
  | "standing-hit"
  | "reversal"
  | "unknown";

export type NeutralOpeningZone =
  "center" | "corner" | "side-platform" | "top-platform" | "air" | "other";

export type NeutralInteractionOutcome =
  "reset" | "ko" | "reversal" | "incomplete";

export interface NeutralOpeningClassification {
  readonly reason: NeutralOpeningReason;
  readonly reasonDetail?: string;
  readonly victimMove?: NeutralMoveId;
  readonly victimZone?: NeutralOpeningZone;
  readonly victimCornered?: boolean;
}

export interface NeutralHitEvent {
  readonly frame: number;
  readonly frameIndex: number;
  readonly endFrame?: number;
  readonly endFrameIndex?: number;
  readonly kind: "neutral-hit";
  readonly attackerPort: PortIndex;
  readonly victimPort: PortIndex;
  readonly hitType: "attack" | "grab";
  readonly reason: NeutralOpeningReason;
  readonly reasonDetail?: string;
  /** Canonical move used by `attackerPort` to open this exchange. */
  readonly attackerMove?: NeutralMoveId;
  /** Raw Weapon/Item kind name when `attackerMove` came from a projectile/item. */
  readonly attackerProjectileKind?: string;
  /** Victim's move involved in getting opened up (whiffed move, unsafe shield pressure, missed Z-cancel aerial, stuffed attack, Up-B landing lag). */
  readonly victimMove?: NeutralMoveId;
  /** True when the opening reversed an active disadvantage or scramble. */
  readonly isReversal?: boolean;
  /** Stage zone where the victim was caught (Dream Land geometry; "other" elsewhere). */
  readonly victimZone?: NeutralOpeningZone;
  /** True when the victim was backed into the corner with the opponent between them and center (Dream Land). */
  readonly victimCornered?: boolean;
  readonly winnerPort?: PortIndex | null;
  readonly totalHitsLanded?: number;
  /** Hits landed before any situation conversion (the original neutral opening), and hits landed
   * during one (edge-guard/ledge-trap) -- splits totalHitsLanded so the UI can attribute hits to
   * the right phase instead of one combined count next to the opening reason. situationHits is 0
   * (not undefined) when there was no conversion. preSituationHits + situationHits ===
   * totalHitsLanded. */
  readonly preSituationHits?: number;
  readonly situationHits?: number;
  readonly totalDamageDealt?: number;
  readonly damageTakenDuringAdvantage?: number;
  readonly convertedToEdgeGuard?: boolean;
  readonly convertedToLedgeTrap?: boolean;
  readonly convertedToKill?: boolean;
  readonly outcome?: NeutralInteractionOutcome;
  readonly openingEndFrameIndex?: number;
  readonly lastHitFrameIndex?: number;
  readonly edgeGuardStartFrameIndex?: number;
  readonly edgeGuardEndFrameIndex?: number;
  readonly ledgeTrapStartFrameIndex?: number;
  readonly ledgeTrapEndFrameIndex?: number;
  readonly killFrameIndex?: number;
}

/** Action states corresponding to airborne states. */
const AIRBORNE_STATES = new Set<number>([
  ActionStateId.JumpF,
  ActionStateId.JumpB,
  ActionStateId.JumpAerialF,
  ActionStateId.JumpAerialB,
  ActionStateId.Fall,
  ActionStateId.FallAerial,
  ActionStateId.Pass,
  ActionStateId.ShieldDrop,
  ActionStateId.DamageAir1,
  ActionStateId.DamageAir2,
  ActionStateId.DamageAir3,
  ActionStateId.WallBounce,
  ActionStateId.Tumble,
  ActionStateId.FallSpecial,
  ActionStateId.Nair,
  ActionStateId.Fair,
  ActionStateId.Bair,
  ActionStateId.Uair,
  ActionStateId.Dair,
]);

/** Check if an action state is an attack (jab, tilt, smash, aerial, grab, special). */
export function isAttackActionState(
  actionStateId: number,
  characterId?: number,
): boolean {
  return isAttackState(actionStateId, { characterId });
}

/** Check if an action state is a landing lag state. */
export function isLandingLagActionState(actionStateId: number): boolean {
  return isLandingState(actionStateId);
}

/** Check if an action state is a jump state. */
export function isJumpActionState(
  actionStateId: number,
  characterId?: number,
): boolean {
  return isJumpState(actionStateId, { characterId });
}

/** Check if an action state is an airborne state. */
export function isAirborneActionState(
  actionStateId: number,
  characterId?: number,
): boolean {
  return (
    AIRBORNE_STATES.has(actionStateId) ||
    (isJumpState(actionStateId, { characterId }) &&
      !isJumpSquatState(actionStateId))
  );
}

/**
 * Checks whether a state frame represents an airborne fighter.
 * Uses the engine's `grounded` flag when available (so players standing on
 * elevated platforms like Dream Land's y=907 are treated as grounded, not
 * airborne), falling back to action-state/Y heuristics for synthetic frames.
 */
function isPostAirborne(post: {
  grounded?: boolean;
  actionStateId: number;
  characterId?: number;
  positionY: number;
}): boolean {
  if (typeof post.grounded === "boolean") {
    return (
      !post.grounded ||
      isAirborneActionState(post.actionStateId, post.characterId)
    );
  }
  return (
    isAirborneActionState(post.actionStateId, post.characterId) ||
    Math.abs(post.positionY) > 5
  );
}

/**
 * Returns true if the player is in a fully actionable state (can move/shield/attack/jump).
 * Excludes hitstun, grab capture, tumble with hitstun, knockdown/prone, shield stun, and dead/respawn states.
 */
export function isActionableState(
  actionStateId: number,
  hitstunCounter: number,
): boolean {
  if (isHitstunState(actionStateId, hitstunCounter)) return false;
  if (isCaptureState(actionStateId)) return false;
  if (isDeadOrRespawningState(actionStateId)) return false;
  if (isDownState(actionStateId)) return false;
  if (isShieldStunState(actionStateId)) return false;
  if (actionStateId === ActionStateId.Tumble && hitstunCounter > 0)
    return false;
  return true;
}

/**
 * Builds a boolean lookup map indicating if angel (spawn/respawn) invincibility is active on each frame.
 */
export function buildAngelMap(
  replay: Replay,
  portA: PortIndex,
  portB: PortIndex,
): boolean[] {
  const map: boolean[] = new Array(replay.frames.length).fill(false);
  for (const p of [portA, portB]) {
    let inPlatform = false;
    for (let i = 0; i < replay.frames.length; i++) {
      const f = replay.frames[i];
      if (!f) continue;
      const post = f.ports[p]?.state;
      if (!post) continue;

      const isPlat = isRespawnState(post.actionStateId);
      if (isPlat) {
        inPlatform = true;
        map[i] = true;
      } else if (inPlatform) {
        inPlatform = false;
        const end = Math.min(
          replay.frames.length,
          i + POST_DROP_INVULNERABILITY_FRAMES,
        );
        for (let j = i; j < end; j++) {
          map[j] = true;
        }
      }
    }
  }
  return map;
}

function isShieldRollActionState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.RollF ||
    actionStateId === ActionStateId.RollB
  );
}

function classifyDreamLandZone(
  replay: Replay,
  victim: StateFrame,
  attacker: StateFrame | undefined,
): { victimZone: NeutralOpeningZone; victimCornered: boolean } {
  if (replay.matchSettings?.stageId !== DREAM_LAND_STAGE_ID) {
    return { victimZone: "other", victimCornered: false };
  }
  const victimCornered =
    attacker !== undefined &&
    Math.abs(victim.positionX) > DREAM_LAND_CORNER_X &&
    Math.abs(attacker.positionX) < Math.abs(victim.positionX) &&
    Math.sign(victim.positionX) * (victim.positionX - attacker.positionX) > 0;

  if (!isPostAirborne(victim)) {
    if (victim.positionY > 1400) {
      return { victimZone: "top-platform", victimCornered };
    }
    if (victim.positionY > 500) {
      return { victimZone: "side-platform", victimCornered };
    }
    if (Math.abs(victim.positionX) > DREAM_LAND_CORNER_X) {
      return { victimZone: "corner", victimCornered };
    }
    return { victimZone: "center", victimCornered };
  }
  return { victimZone: "air", victimCornered };
}

function countConsecutiveMoveFrames(
  replay: Replay,
  fromIndex: number,
  port: PortIndex,
  move: NeutralMoveId,
  goodName?: string,
): number {
  let count = 0;
  for (let k = 0; k < 20; k++) {
    const f = fromIndex - k;
    if (f < 0) break;
    const post = replay.frames[f]?.ports[port]?.state;
    if (!post) break;
    if (
      classifyActionStateToMove(
        post.actionStateId,
        post.characterId,
        goodName,
      ) !== move
    ) {
      break;
    }
    count++;
  }
  return count;
}

function attackerWasHitOrShielded(
  replay: Replay,
  attackerPort: PortIndex,
  startFrame: number,
  endFrame: number,
): boolean {
  for (let f = startFrame; f <= endFrame; f++) {
    const attackerCurr = replay.frames[f]?.ports[attackerPort]?.state;
    if (!attackerCurr) continue;
    const attackerPrev = replay.frames[f - 1]?.ports[attackerPort]?.state;
    if (
      (attackerPrev !== undefined &&
        attackerCurr.damagePercent > attackerPrev.damagePercent) ||
      isHitstunState(
        attackerCurr.actionStateId,
        attackerCurr.hitstunCounter ?? 0,
      ) ||
      isShieldStunState(attackerCurr.actionStateId) ||
      isCaptureState(attackerCurr.actionStateId)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Classifies why a neutral opening occurred on `victimPort` at `hitFrameIndex`.
 * Evaluated strictly in physical-cause priority order:
 * 1. Missed Z-Cancel (`LandingAirN..X` `0x0d6-0x0db`)
 * 2. Unsafe Shield Pressure (victim hit attacker's shield, punished OoS)
 * 3. Roll Punish (`RollF`/`RollB` punished during or right after roll)
 * 4. Shield Punish (shield-grabbed, caught dropping shield in `ShieldOff`, or shield-poked)
 * 5. Active Attack Interrupted (`stuffed-startup` within startup frames vs `whiff-punish` mid-swing)
 * 6. Whiff Punish (missed attack/grab within 30f, including Z-canceled whiffed aerials)
 * 7. Jump Squat Stuffed (`JumpSquat`/`ShieldJumpSquat` interrupted)
 * 8. Landing Lag (Up-B `LandingSpecial` lag or empty landing within 12f)
 * 9. Jump Punish (caught airborne without attacking, regardless of jump length)
 * 10. Standing Hit / Grab (grounded movement or idle in neutral)
 */
export function classifyNeutralOpening(
  replay: Replay,
  hitFrameIndex: number,
  victimPort: PortIndex,
  attackerPort: PortIndex,
): NeutralOpeningClassification {
  const goodName = replay.header?.goodName;
  const victimPrevPost =
    replay.frames[hitFrameIndex - 1]?.ports[victimPort]?.state;
  const attackerPrevPost =
    replay.frames[hitFrameIndex - 1]?.ports[attackerPort]?.state;
  const victimCurrPost = replay.frames[hitFrameIndex]?.ports[victimPort]?.state;
  if (!victimPrevPost) return { reason: "unknown" };

  const { victimZone, victimCornered } = classifyDreamLandZone(
    replay,
    victimPrevPost,
    attackerPrevPost,
  );
  const spatial = { victimZone, victimCornered };
  const isVictimAirborneAtHit = isPostAirborne(victimPrevPost);

  // Rule 1: Missed Z-Cancel (LandingAirN..X 0x0d6-0x0db at hit or within <= 4f before)
  for (let k = 1; k <= 5; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const post = replay.frames[f]?.ports[victimPort]?.state;
    if (!post) break;
    if (isMissedZCancelState(post.actionStateId)) {
      let aerialMove = missedZCancelAerialMove(post.actionStateId) ?? undefined;
      if (!aerialMove) {
        for (let m = k + 1; m <= 35; m++) {
          const prev =
            replay.frames[hitFrameIndex - m]?.ports[victimPort]?.state;
          if (!prev) break;
          const mv = classifyActionStateToMove(
            prev.actionStateId,
            prev.characterId,
            goodName,
          );
          if (
            mv === "nair" ||
            mv === "fair" ||
            mv === "bair" ||
            mv === "uair" ||
            mv === "dair"
          ) {
            aerialMove = mv;
            break;
          }
        }
      }
      return {
        reason: "missed-z-cancel",
        reasonDetail: "Punished during missed Z-cancel landing lag",
        victimMove: aerialMove,
        ...spatial,
      };
    }
    if (
      k > 1 &&
      (isAttackActionState(post.actionStateId, post.characterId) ||
        isShieldState(post.actionStateId) ||
        isShieldRollActionState(post.actionStateId))
    ) {
      break;
    }
  }

  // Rule 2: Unsafe Shield Pressure (victim's move/projectile caused ShieldStun within 45f)
  for (let k = 1; k <= 45; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const vPost = replay.frames[f]?.ports[victimPort]?.state;
    const aPost = replay.frames[f]?.ports[attackerPort]?.state;
    if (!vPost || !aPost) continue;
    if (
      isHitstunState(vPost.actionStateId, vPost.hitstunCounter ?? 0) ||
      isCaptureState(vPost.actionStateId)
    ) {
      break;
    }
    if (isShieldStunState(aPost.actionStateId)) {
      let victimMove: NeutralMoveId | undefined;
      for (let m = 0; m <= 12; m++) {
        const vp = replay.frames[f - m]?.ports[victimPort]?.state;
        if (!vp) break;
        const mv = classifyActionStateToMove(
          vp.actionStateId,
          vp.characterId,
          goodName,
        );
        if (mv) {
          victimMove = mv;
          break;
        }
      }
      return {
        reason: "shield-pressure",
        reasonDetail: "Attacked into shield (punished out of shield)",
        victimMove,
        ...spatial,
      };
    }
  }

  // Rule 3: Roll Punish (caught during or within 10f after RollF/RollB)
  if (isShieldRollActionState(victimPrevPost.actionStateId)) {
    return {
      reason: "roll-punish",
      reasonDetail: "Caught during shield roll",
      ...spatial,
    };
  }
  for (let k = 2; k <= 10; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const post = replay.frames[f]?.ports[victimPort]?.state;
    if (!post) break;
    if (isShieldRollActionState(post.actionStateId)) {
      return {
        reason: "roll-punish",
        reasonDetail: `Caught within ${((k - 1) / 60).toFixed(2)}s after shield roll`,
        ...spatial,
      };
    }
    if (
      isAttackActionState(post.actionStateId, post.characterId) ||
      isJumpActionState(post.actionStateId, post.characterId)
    ) {
      break;
    }
  }

  // Rule 4: Shield Punish (shield-grabbed, caught dropping shield in ShieldOff, or shield-poked)
  if (
    isShieldState(victimPrevPost.actionStateId) ||
    isShieldStunState(victimPrevPost.actionStateId)
  ) {
    const wasGrabbed =
      victimCurrPost !== undefined &&
      isCaptureState(victimCurrPost.actionStateId);
    const droppingShield =
      victimPrevPost.actionStateId === ActionStateId.ShieldOff;
    const reasonDetail = wasGrabbed
      ? droppingShield
        ? "Grabbed while dropping shield"
        : "Shield-grabbed"
      : droppingShield
        ? "Caught dropping shield (ShieldOff lag)"
        : "Shield-poked";
    return {
      reason: "shield-punish",
      reasonDetail,
      ...spatial,
    };
  }

  // Rule 5: Victim actively inside an attack/grab on hitFrameIndex - 1
  const prevMove = classifyActionStateToMove(
    victimPrevPost.actionStateId,
    victimPrevPost.characterId,
    goodName,
  );
  if (prevMove) {
    const framesInMove = countConsecutiveMoveFrames(
      replay,
      hitFrameIndex - 1,
      victimPort,
      prevMove,
      goodName,
    );
    const moveStart = Math.max(0, hitFrameIndex - framesInMove);
    const moveConnected = attackerWasHitOrShielded(
      replay,
      attackerPort,
      moveStart,
      hitFrameIndex - 1,
    );
    if (!moveConnected) {
      if (framesInMove <= 6) {
        return {
          reason: "stuffed-startup",
          reasonDetail: "Interrupted during attack startup",
          victimMove: prevMove,
          ...spatial,
        };
      }
      return {
        reason: "whiff-punish",
        reasonDetail: isVictimAirborneAtHit
          ? "Aerial beaten / whiff-punished"
          : "Whiff-punished during attack recovery",
        victimMove: prevMove,
        ...spatial,
      };
    }
  }

  // Rule 6: Whiff Punish — victim finished an attack/grab without connecting within 30f
  // Runs before empty landing-lag so a Z-canceled whiffed aerial or a grounded whiff shortly
  // after landing is attributed to the whiff rather than to landing lag.
  let foundAttackEnd = -1;
  let foundAttackStart = -1;
  let whiffMove: NeutralMoveId | undefined;
  for (let k = 1; k <= 35; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const post = replay.frames[f]?.ports[victimPort]?.state;
    if (!post) continue;
    if (
      isHitstunState(post.actionStateId, post.hitstunCounter ?? 0) ||
      isCaptureState(post.actionStateId)
    ) {
      break;
    }

    const mv = classifyActionStateToMove(
      post.actionStateId,
      post.characterId,
      goodName,
    );
    if (mv) {
      if (foundAttackEnd === -1) {
        foundAttackEnd = f;
        whiffMove = mv;
      }
      foundAttackStart = f;
    } else if (foundAttackEnd !== -1) {
      break;
    }
  }

  if (foundAttackEnd !== -1) {
    const framesSinceAttack = hitFrameIndex - foundAttackEnd;
    if (framesSinceAttack <= 30) {
      const checkEnd = Math.min(hitFrameIndex - 1, foundAttackEnd + 2);
      if (
        !attackerWasHitOrShielded(
          replay,
          attackerPort,
          foundAttackStart,
          checkEnd,
        )
      ) {
        return {
          reason: "whiff-punish",
          reasonDetail: `Attacked within ${(framesSinceAttack / 60).toFixed(2)}s of missed attack`,
          victimMove: whiffMove,
          ...spatial,
        };
      }
    }
  }

  // Rule 7: Stuffed Jump Squat (0x014/0x015)
  if (isJumpSquatState(victimPrevPost.actionStateId)) {
    return {
      reason: "stuffed-startup",
      reasonDetail: "Caught during jump squat",
      ...spatial,
    };
  }

  // Rule 8: Landing Lag — Up-B LandingSpecial (0x03b) or empty landing within 12f
  if (!isVictimAirborneAtHit) {
    for (let k = 1; k <= 6; k++) {
      const f = hitFrameIndex - k;
      if (f < 0) break;
      const post = replay.frames[f]?.ports[victimPort]?.state;
      if (!post) break;
      if (post.actionStateId === ActionStateId.LandingSpecial) {
        return {
          reason: "landing-lag",
          reasonDetail: "Punished during Up-B landing lag",
          victimMove: "special-hi",
          ...spatial,
        };
      }
      if (isHitstunState(post.actionStateId, post.hitstunCounter ?? 0)) break;
    }

    let framesSinceLanding = -1;
    for (let k = 1; k <= 12; k++) {
      const f = hitFrameIndex - k;
      if (f < 0) break;
      const post = replay.frames[f]?.ports[victimPort]?.state;
      if (!post) continue;
      if (isHitstunState(post.actionStateId, post.hitstunCounter ?? 0)) break;
      if (isLandingLagActionState(post.actionStateId) || isPostAirborne(post)) {
        framesSinceLanding = k;
        break;
      }
    }

    if (framesSinceLanding !== -1) {
      return {
        reason: "landing-lag",
        reasonDetail: `Attacked within ${(framesSinceLanding / 60).toFixed(2)}s of landing`,
        ...spatial,
      };
    }
  }

  // Rule 9: Jump Punish — caught airborne (empty jump / fall / platform exit)
  if (isVictimAirborneAtHit) {
    let reasonDetail = "Caught airborne in neutral";
    if (attackerPrevPost) {
      const towardOpp =
        Math.sign(attackerPrevPost.positionX - victimPrevPost.positionX) *
        victimPrevPost.velocityX;
      if (towardOpp > 5) {
        reasonDetail = "Advancing jump anti-aired";
      } else if (towardOpp < -5) {
        reasonDetail = "Retreating jump caught";
      }
    }
    return {
      reason: "jump-punish",
      reasonDetail,
      ...spatial,
    };
  }

  // Rule 10: Grounded neutral hit / grab
  const s = victimPrevPost.actionStateId;
  const reasonDetail =
    s === ActionStateId.RunBrake || s === ActionStateId.TurnRun
      ? "Caught in run skid / turnaround"
      : s === ActionStateId.Dash || s === ActionStateId.Run
        ? "Caught dashing / running in neutral"
        : s === ActionStateId.Walk1 ||
            s === ActionStateId.Walk2 ||
            s === ActionStateId.Walk3
          ? "Caught walking in neutral"
          : "Hit while grounded in neutral";

  return {
    reason: "standing-hit",
    reasonDetail,
    ...spatial,
  };
}

/**
 * Computes all neutral interactions and opening events in chronological order.
 * Tracks end-to-end advantage chains from first contact through follow-up hits,
 * situation conversions (offstage edge guard, ledge trap), and neutral reset (60F mutual actionable).
 */
export function computeNeutralHitEvents(replay: Replay): NeutralHitEvent[] {
  const events: NeutralHitEvent[] = [];
  const seated = getSeatedPorts(replay);
  if (seated.length !== 2) return events;

  const [portA, portB] = seated as [PortIndex, PortIndex];
  const recoveryMap = buildRecoveryMap(replay);
  const ledgeMap = buildLedgeMap(replay);
  const angelMap = buildAngelMap(replay, portA, portB);

  // Recovery verdict "dead" spans, per port -- used below to avoid tagging a neutral opening as
  // "converted to edge guard" when the classifier had already confirmed the victim was
  // unsurvivable at that point. Without this, EVERY hit that knocks someone offstage gets
  // credited as a meaningful edge-guard setup, even when the neutral hit itself already secured
  // the kill outright -- the "unhelpful neutral analysis commentary" the user flagged. See
  // docs/superpowers/specs/2026-09-10-classifier-aware-recovery-stats.md.
  const deadSpansByPort = new Map<
    PortIndex,
    { verdictFrameIndex: number; holdEndFrameIndex: number }[]
  >();
  for (const span of computeRecoveryVerdictSpans(replay)) {
    if (span.verdict !== "dead") continue;
    const list = deadSpansByPort.get(span.port) ?? [];
    list.push({
      verdictFrameIndex: span.verdictFrameIndex,
      holdEndFrameIndex: span.holdEndFrameIndex,
    });
    deadSpansByPort.set(span.port, list);
  }
  const isConfirmedHopeless = (port: PortIndex, frameIndex: number): boolean =>
    (deadSpansByPort.get(port) ?? []).some(
      (s) =>
        frameIndex >= s.verdictFrameIndex && frameIndex <= s.holdEndFrameIndex,
    );

  interface ActiveInteraction {
    frame: number;
    frameIndex: number;
    attackerPort: PortIndex;
    victimPort: PortIndex;
    hitType: "attack" | "grab";
    reason: NeutralOpeningReason;
    reasonDetail?: string;
    attackerMove?: NeutralMoveId;
    attackerProjectileKind?: string;
    victimMove?: NeutralMoveId;
    isReversal?: boolean;
    victimZone?: NeutralOpeningZone;
    victimCornered?: boolean;
    firstContactPort: PortIndex;
    winnerPort: PortIndex | null;
    totalHitsA: number;
    totalHitsB: number;
    damageAtEntryA: number;
    damageAtEntryB: number;
    stocksAtEntryA: number;
    stocksAtEntryB: number;
    convertedToEdgeGuard: boolean;
    convertedToLedgeTrap: boolean;
    convertedToKill: boolean;
    consecutiveActionableFrames: number;
    openingEndFrameIndex?: number;
    lastHitFrameIndex?: number;
    edgeGuardStartFrameIndex?: number;
    edgeGuardEndFrameIndex?: number;
    ledgeTrapStartFrameIndex?: number;
    ledgeTrapEndFrameIndex?: number;
    killFrameIndex?: number;
    /** Snapshot of the attacker's hit count at the moment they FIRST entered a tracked situation
     * (edge-guard or ledge-trap, whichever came first) -- undefined if no situation conversion has
     * happened (yet). Lets the UI show "N hits" for the original neutral opening separately from
     * "M hits" landed once the victim was already offstage/at the ledge, instead of one combined
     * total that visually attributes every hit to the opening reason. See splitHitsBySituation. */
    hitsBeforeSituation?: number;
  }

  /** Splits an interaction's total hit count into "before any situation conversion" (the original
   * neutral opening) and "during the situation" (edge-guard/ledge-trap), per the user (2026-09-11):
   * a combined "3 hits" badge next to "Jump Punish" wrongly implied all 3 hits happened during that
   * initial punish, when really 1 did and the other 2 landed later during the ledge-trap phase.
   * situationHits is 0 (not undefined) when no conversion happened, so callers can render it
   * unconditionally without a null check. */
  function splitHitsBySituation(
    active: ActiveInteraction,
    attackerIsPortA: boolean,
  ): { preSituationHits: number; situationHits: number } {
    const totalHits = attackerIsPortA ? active.totalHitsA : active.totalHitsB;
    if (active.hitsBeforeSituation === undefined) {
      return { preSituationHits: totalHits, situationHits: 0 };
    }
    return {
      preSituationHits: active.hitsBeforeSituation,
      situationHits: totalHits - active.hitsBeforeSituation,
    };
  }

  function openInteraction(
    frameIndex: number,
    frameNumber: number,
    attackerPort: PortIndex,
    victimPort: PortIndex,
    hitType: "attack" | "grab",
    postA: StateFrame,
    postB: StateFrame,
    isReversal: boolean,
  ): ActiveInteraction {
    const prevPostA = replay.frames[frameIndex - 1]?.ports[portA]?.state;
    const prevPostB = replay.frames[frameIndex - 1]?.ports[portB]?.state;
    const damageBeforeHitA = prevPostA
      ? prevPostA.damagePercent
      : postA.damagePercent;
    const damageBeforeHitB = prevPostB
      ? prevPostB.damagePercent
      : postB.damagePercent;

    const classification = classifyNeutralOpening(
      replay,
      frameIndex,
      victimPort,
      attackerPort,
    );
    const moveAttr = attributeOpeningMove(
      replay,
      frameIndex,
      attackerPort,
      victimPort,
      hitType,
    );

    return {
      frame: frameNumber,
      frameIndex,
      attackerPort,
      victimPort,
      hitType,
      reason: classification.reason,
      reasonDetail: classification.reasonDetail,
      attackerMove: moveAttr?.move,
      attackerProjectileKind: moveAttr?.projectileKind,
      victimMove: classification.victimMove,
      isReversal: isReversal || undefined,
      victimZone: classification.victimZone,
      victimCornered: classification.victimCornered || undefined,
      firstContactPort: attackerPort,
      winnerPort: isReversal ? attackerPort : null,
      totalHitsA: attackerPort === portA ? 1 : 0,
      totalHitsB: attackerPort === portB ? 1 : 0,
      damageAtEntryA: damageBeforeHitA,
      damageAtEntryB: damageBeforeHitB,
      stocksAtEntryA: postA.stocksRemaining,
      stocksAtEntryB: postB.stocksRemaining,
      convertedToEdgeGuard: false,
      convertedToLedgeTrap: false,
      convertedToKill: false,
      consecutiveActionableFrames: 0,
      openingEndFrameIndex: frameIndex + 30,
      lastHitFrameIndex: frameIndex,
    };
  }

  function pushFinalizedEvent(
    item: ActiveInteraction,
    endFrame: number,
    endFrameIndex: number,
    postADamage: number,
    postBDamage: number,
    winnerPort: PortIndex | null,
    convertedToKill: boolean,
    outcome: NeutralInteractionOutcome,
  ): void {
    const attIsA = item.attackerPort === portA;
    const totalDamageA = Math.max(0, postBDamage - item.damageAtEntryB);
    const totalDamageB = Math.max(0, postADamage - item.damageAtEntryA);
    events.push({
      frame: item.frame,
      frameIndex: item.frameIndex,
      endFrame,
      endFrameIndex,
      kind: "neutral-hit",
      attackerPort: item.attackerPort,
      victimPort: item.victimPort,
      hitType: item.hitType,
      reason: item.reason,
      reasonDetail: item.reasonDetail,
      attackerMove: item.attackerMove,
      attackerProjectileKind: item.attackerProjectileKind,
      victimMove: item.victimMove,
      isReversal: item.isReversal,
      victimZone: item.victimZone,
      victimCornered: item.victimCornered,
      winnerPort,
      totalHitsLanded: attIsA ? item.totalHitsA : item.totalHitsB,
      ...splitHitsBySituation(item, attIsA),
      totalDamageDealt: attIsA ? totalDamageA : totalDamageB,
      damageTakenDuringAdvantage: attIsA ? totalDamageB : totalDamageA,
      convertedToEdgeGuard: item.convertedToEdgeGuard,
      convertedToLedgeTrap: item.convertedToLedgeTrap,
      convertedToKill,
      outcome,
      openingEndFrameIndex: item.openingEndFrameIndex,
      lastHitFrameIndex: item.lastHitFrameIndex,
      edgeGuardStartFrameIndex: item.edgeGuardStartFrameIndex,
      edgeGuardEndFrameIndex: item.edgeGuardEndFrameIndex,
      ledgeTrapStartFrameIndex: item.ledgeTrapStartFrameIndex,
      ledgeTrapEndFrameIndex: item.ledgeTrapEndFrameIndex,
      killFrameIndex: item.killFrameIndex,
    });
  }

  let active: ActiveInteraction | null = null;
  let lastACombo: number | undefined;
  let lastBCombo: number | undefined;
  let lastAInCapture = false;
  let lastBInCapture = false;

  for (let i = 0; i < replay.frames.length; i++) {
    const frame = replay.frames[i];
    if (!frame) continue;
    const postA = frame.ports[portA]?.state;
    const postB = frame.ports[portB]?.state;
    if (!postA || !postB) continue;

    const frameNumber = frame.frame;
    const aInCapture = isCaptureState(postA.actionStateId);
    const bInCapture = isCaptureState(postB.actionStateId);

    const aHitB = postB.comboHitCount > (lastBCombo ?? 0) && !lastBInCapture;
    const aGrabbedB = bInCapture && !lastBInCapture;

    const bHitA = postA.comboHitCount > (lastACombo ?? 0) && !lastAInCapture;
    const bGrabbedA = aInCapture && !lastAInCapture;

    const inDisadvantage =
      recoveryMap[i] !== null ||
      ledgeMap[i] !== null ||
      angelMap[i] ||
      isDeadOrRespawningState(postA.actionStateId) ||
      isDeadOrRespawningState(postB.actionStateId);

    if (active === null) {
      // We are in True Neutral — check for fresh opening hit/grab
      if (!inDisadvantage) {
        if (aHitB || aGrabbedB) {
          active = openInteraction(
            i,
            frameNumber,
            portA,
            portB,
            aGrabbedB ? "grab" : "attack",
            postA,
            postB,
            false,
          );
        } else if (bHitA || bGrabbedA) {
          active = openInteraction(
            i,
            frameNumber,
            portB,
            portA,
            bGrabbedA ? "grab" : "attack",
            postA,
            postB,
            false,
          );
        }
      }
    } else {
      // Active interaction ongoing
      const att: PortIndex = active.attackerPort;
      const vic: PortIndex = active.victimPort;
      const attPost = att === portA ? postA : postB;
      const vicPost = vic === portA ? postA : postB;
      const attEntryStocks =
        att === portA ? active.stocksAtEntryA : active.stocksAtEntryB;
      const vicEntryStocks =
        vic === portA ? active.stocksAtEntryA : active.stocksAtEntryB;

      // 1. Check if a stock was lost
      if (vicPost.stocksRemaining < vicEntryStocks) {
        active.convertedToKill = true;
        active.killFrameIndex = i;
        active.winnerPort = att;
        pushFinalizedEvent(
          active,
          frameNumber,
          i,
          postA.damagePercent,
          postB.damagePercent,
          att,
          true,
          "ko",
        );
        active = null;
      } else if (attPost.stocksRemaining < attEntryStocks) {
        // Attacker lost stock (self-destruct or reversal KO)
        active.winnerPort = vic;
        active.killFrameIndex = i;
        pushFinalizedEvent(
          active,
          frameNumber,
          i,
          postA.damagePercent,
          postB.damagePercent,
          vic,
          true,
          "ko",
        );
        active = null;
      } else {
        // 2. Check situation conversions
        if (recoveryMap[i] === vic && !isConfirmedHopeless(vic, i)) {
          active.convertedToEdgeGuard = true;
          if (active.edgeGuardStartFrameIndex === undefined) {
            active.edgeGuardStartFrameIndex = i;
            if (active.hitsBeforeSituation === undefined) {
              active.hitsBeforeSituation =
                att === portA ? active.totalHitsA : active.totalHitsB;
            }
          }
          active.edgeGuardEndFrameIndex = i;
          active.winnerPort = att;
        } else if (recoveryMap[i] === att) {
          active.winnerPort = vic;
        }

        if (ledgeMap[i] === vic) {
          active.convertedToLedgeTrap = true;
          if (active.ledgeTrapStartFrameIndex === undefined) {
            active.ledgeTrapStartFrameIndex = i;
            if (active.hitsBeforeSituation === undefined) {
              active.hitsBeforeSituation =
                att === portA ? active.totalHitsA : active.totalHitsB;
            }
          }
          active.ledgeTrapEndFrameIndex = i;
          active.winnerPort = att;
        } else if (ledgeMap[i] === att) {
          active.winnerPort = vic;
        }

        // 3. Check follow-up hits, trades, or reversals
        const attHitVic =
          att === portA ? aHitB || aGrabbedB : bHitA || bGrabbedA;
        const vicHitAtt =
          vic === portA ? aHitB || aGrabbedB : bHitA || bGrabbedA;

        if (attHitVic && !vicHitAtt) {
          // Attacker lands another hit/grab
          if (att === portA) active.totalHitsA++;
          else active.totalHitsB++;
          active.lastHitFrameIndex = i;
          active.consecutiveActionableFrames = 0;
        } else if (attHitVic && vicHitAtt) {
          // Trade!
          active.totalHitsA++;
          active.totalHitsB++;
          active.lastHitFrameIndex = i;
          active.consecutiveActionableFrames = 0;
        } else if (!attHitVic && vicHitAtt) {
          // Defender landed a counter-hit. Only treat it as a true reversal when
          // it happened out of disadvantage or a scramble (<= REVERSAL_MAX_ACTIONABLE_FRAMES
          // of mutual actionable play, or while actively in/exiting an edge-guard or
          // ledge-trap). Otherwise both players had already settled back into neutral
          // and this is a fresh neutral opening.
          const recentSituation =
            recoveryMap[i] !== null ||
            ledgeMap[i] !== null ||
            (active.edgeGuardEndFrameIndex !== undefined &&
              i - active.edgeGuardEndFrameIndex <= 30) ||
            (active.ledgeTrapEndFrameIndex !== undefined &&
              i - active.ledgeTrapEndFrameIndex <= 30);
          const isTrueReversal =
            recentSituation ||
            active.consecutiveActionableFrames <=
              REVERSAL_MAX_ACTIONABLE_FRAMES;

          if (isTrueReversal) {
            pushFinalizedEvent(
              active,
              frameNumber,
              i,
              postA.damagePercent,
              postB.damagePercent,
              vic,
              false,
              "reversal",
            );
          } else {
            const totalDamageA = Math.max(
              0,
              postB.damagePercent - active.damageAtEntryB,
            );
            const totalDamageB = Math.max(
              0,
              postA.damagePercent - active.damageAtEntryA,
            );
            const damageAttDealt = att === portA ? totalDamageA : totalDamageB;
            const damageVicDealt = att === portA ? totalDamageB : totalDamageA;
            const winner =
              active.winnerPort ??
              (damageVicDealt > damageAttDealt ? vic : att);
            pushFinalizedEvent(
              active,
              frameNumber,
              i,
              postA.damagePercent,
              postB.damagePercent,
              winner,
              false,
              "reset",
            );
          }

          const isGrab: boolean = vic === portA ? aGrabbedB : bGrabbedA;
          active = openInteraction(
            i,
            frameNumber,
            vic,
            att,
            isGrab ? "grab" : "attack",
            postA,
            postB,
            isTrueReversal,
          );

          lastACombo = postA.comboHitCount;
          lastBCombo = postB.comboHitCount;
          lastAInCapture = aInCapture;
          lastBInCapture = bInCapture;
          continue;
        }

        // 4. Check neutral reset (60 consecutive mutual actionable frames)
        if (inDisadvantage) {
          active.consecutiveActionableFrames = 0;
        } else {
          const aActionable =
            isActionableState(postA.actionStateId, postA.hitstunCounter) &&
            postA.comboHitCount === 0 &&
            !aInCapture;
          const bActionable =
            isActionableState(postB.actionStateId, postB.hitstunCounter) &&
            postB.comboHitCount === 0 &&
            !bInCapture;

          if (aActionable && bActionable) {
            active.consecutiveActionableFrames++;
            if (active.consecutiveActionableFrames >= NEUTRAL_RESET_FRAMES) {
              const totalDamageA = Math.max(
                0,
                postB.damagePercent - active.damageAtEntryB,
              );
              const totalDamageB = Math.max(
                0,
                postA.damagePercent - active.damageAtEntryA,
              );
              const damageAttDealt =
                att === portA ? totalDamageA : totalDamageB;
              const damageVicDealt =
                att === portA ? totalDamageB : totalDamageA;

              if (active.winnerPort === null) {
                if (damageAttDealt > damageVicDealt) {
                  active.winnerPort = att;
                } else if (damageVicDealt > damageAttDealt) {
                  active.winnerPort = vic;
                } else {
                  active.winnerPort = att;
                }
              }

              const outcome = active.winnerPort === att ? "reset" : "reversal";
              pushFinalizedEvent(
                active,
                frameNumber,
                i,
                postA.damagePercent,
                postB.damagePercent,
                active.winnerPort,
                false,
                outcome,
              );
              active = null;
            }
          } else {
            active.consecutiveActionableFrames = 0;
          }
        }
      }
    }

    lastACombo = postA.comboHitCount;
    lastBCombo = postB.comboHitCount;
    lastAInCapture = aInCapture;
    lastBInCapture = bInCapture;
  }

  // If match ended with active interaction
  if (active !== null) {
    const att = active.attackerPort;
    const vic = active.victimPort;
    const endFrameIndex = replay.frames.length - 1;
    const lastFrame = replay.frames[endFrameIndex];
    const postADamage = lastFrame?.ports[portA]?.state?.damagePercent ?? 0;
    const postBDamage = lastFrame?.ports[portB]?.state?.damagePercent ?? 0;
    const totalDamageA = Math.max(0, postBDamage - active.damageAtEntryB);
    const totalDamageB = Math.max(0, postADamage - active.damageAtEntryA);
    const damageAttDealt = att === portA ? totalDamageA : totalDamageB;
    const damageVicDealt = att === portA ? totalDamageB : totalDamageA;
    const isKO: boolean = Boolean(
      replay.matchResult && replay.matchResult.placements[vic] === -1,
    );

    if (active.winnerPort === null) {
      if (damageAttDealt > damageVicDealt) {
        active.winnerPort = att;
      } else if (damageVicDealt > damageAttDealt) {
        active.winnerPort = vic;
      } else {
        active.winnerPort = att;
      }
    }

    const outcome = isKO
      ? "ko"
      : active.winnerPort === att
        ? "reset"
        : "reversal";

    pushFinalizedEvent(
      active,
      lastFrame?.frame ?? active.frame,
      endFrameIndex,
      postADamage,
      postBDamage,
      isKO ? att : (active.winnerPort ?? att),
      isKO,
      outcome,
    );
  }

  return events;
}

/**
 * For each seated port, how many neutral openings that port has taken in its *current* stock,
 * indexed the same way as `replay.frames` (so `result[port][frameIndex]` matches `replay.frames[frameIndex]`).
 * Resets to 0 starting the frame after `stocksRemaining` drops.
 */
export function computeNeutralHitsPerStock(
  replay: Replay,
): Partial<Record<PortIndex, readonly number[]>> {
  const result: Partial<Record<PortIndex, number[]>> = {};
  const seated = getSeatedPorts(replay);
  if (seated.length !== 2) return result;

  const events = computeNeutralHitEvents(replay);

  for (const port of PORTS) {
    const values: number[] = new Array(replay.frames.length).fill(0);
    if (!seated.includes(port)) {
      result[port] = values;
      continue;
    }

    let openingsTaken = 0;
    let eventIdx = 0;
    let lastStocks: number | undefined;

    // Filter events where `port` was the victim
    const victimEvents = events.filter((e) => e.victimPort === port);

    for (let i = 0; i < replay.frames.length; i++) {
      const post = replay.frames[i]?.ports[port]?.state;
      if (!post) {
        values[i] = openingsTaken;
        continue;
      }

      while (
        eventIdx < victimEvents.length &&
        victimEvents[eventIdx]!.frameIndex === i
      ) {
        openingsTaken++;
        eventIdx++;
      }

      values[i] = openingsTaken;

      const stockLost =
        lastStocks !== undefined && post.stocksRemaining < lastStocks;
      if (stockLost) {
        openingsTaken = 0;
      }

      lastStocks = post.stocksRemaining;
    }

    result[port] = values;
  }

  return result;
}

export interface NeutralHitsStats {
  /** Total completed stocks taken from opponent(s). */
  stocksTaken: number;
  /** Total neutral openings landed across all taken stocks. */
  totalHitsLanded: number;
  /** Average number of neutral openings per stock taken, or null if no stocks taken. */
  averageHitsPerStock: number | null;
}

/**
 * Computes the average number of neutral openings landed by `attackerPort`
 * before taking each stock from opponent(s). Grabs are counted as hits.
 * Multi-hit extensions within an interaction are consolidated into a single opening.
 */
export function computeNeutralHitsStats(
  replay: Replay,
  attackerPort: PortIndex,
): NeutralHitsStats {
  const seated = getSeatedPorts(replay);
  const opponents: PortIndex[] = (seated as PortIndex[]).filter(
    (p: PortIndex) => p !== attackerPort,
  );
  if (opponents.length === 0) {
    return { stocksTaken: 0, totalHitsLanded: 0, averageHitsPerStock: null };
  }

  const events = computeNeutralHitEvents(replay);
  const openingsLanded = events.filter((e) => e.attackerPort === attackerPort);

  let stocksTaken = 0;
  for (const opp of opponents) {
    let lastStocks: number | undefined;
    for (let i = 0; i < replay.frames.length; i++) {
      const post = replay.frames[i]?.ports[opp]?.state;
      if (!post) continue;
      if (lastStocks !== undefined && post.stocksRemaining < lastStocks) {
        stocksTaken++;
      }
      lastStocks = post.stocksRemaining;
    }
  }

  const totalHitsLanded = openingsLanded.length;
  const averageHitsPerStock =
    stocksTaken > 0 ? totalHitsLanded / stocksTaken : null;

  return {
    stocksTaken,
    totalHitsLanded,
    averageHitsPerStock,
  };
}
