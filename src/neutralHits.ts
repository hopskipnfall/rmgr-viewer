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
  isShieldStunState,
  type PortIndex,
  type Replay,
} from "@rmg-k/rmgr";
import { buildRecoveryMap, buildLedgeMap } from "./ledgeTrap.js";
import { isHitstunState } from "./edgeGuard.js";
import { computeRecoveryVerdictSpans } from "./recoveryVerdicts.js";

const PORTS: readonly PortIndex[] = [0, 1, 2, 3];

/** Duration of spawn invulnerability after dropping off the revival platform (120f = 2.0s). */
const POST_DROP_INVULNERABILITY_FRAMES = 120;

/** Frames of continuous mutual actionable state required to officially reset to neutral. */
export const NEUTRAL_RESET_FRAMES = 60; // 1.0 s at 60 fps

export type NeutralOpeningReason =
  | "shield-pressure"
  | "landing-lag"
  | "whiff-punish"
  | "jump-punish"
  | "standing-hit"
  | "reversal"
  | "unknown";

export type NeutralInteractionOutcome =
  "reset" | "ko" | "reversal" | "incomplete";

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

/**
 * Classifies why a neutral opening occurred on `victimPort` at `hitFrameIndex`.
 * Evaluated strictly in order:
 * 1. Unsafe Shield Pressure (victim attacked into attacker's shield, punished out of shield)
 * 2. Land Punish (attacked within 0.5s = 30F of landing on the ground)
 * 3. Whiff Punish (attacked within 0.5s = 30F of an attack ending without hitting)
 * 4. Jump Punish (jumped without attacking and attacked within 0.5s = 30F)
 * 5. Standing Hit / Grab (attacked while grounded in neutral)
 * 6. Unknown (fallback)
 */
export function classifyNeutralOpening(
  replay: Replay,
  hitFrameIndex: number,
  victimPort: PortIndex,
  attackerPort: PortIndex,
): { reason: NeutralOpeningReason; reasonDetail?: string } {
  const victimPrevPost =
    replay.frames[hitFrameIndex - 1]?.ports[victimPort]?.state;
  if (!victimPrevPost) return { reason: "unknown" };
  const isVictimAirborneAtHit = isPostAirborne(victimPrevPost);

  // Rule 1: Unsafe Shield Pressure
  // Check if victim attacked into attacker's shield within preceding 45 frames (0.75s)
  let victimAttackedIntoShield = false;
  for (let k = 1; k <= 45; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const vPost = replay.frames[f]?.ports[victimPort]?.state;
    const aPost = replay.frames[f]?.ports[attackerPort]?.state;
    if (!vPost || !aPost) continue;

    if (isAttackActionState(vPost.actionStateId, vPost.characterId)) {
      if (isShieldStunState(aPost.actionStateId)) {
        victimAttackedIntoShield = true;
        break;
      }
    }
  }

  if (victimAttackedIntoShield) {
    return {
      reason: "shield-pressure",
      reasonDetail: "Attacked into shield (punished out of shield)",
    };
  }

  // Rule 2: Land Punish — Attacked on ground within 0.5s (30 frames) of landing from the air
  if (!isVictimAirborneAtHit) {
    let framesSinceLanding = -1;
    for (let k = 1; k <= 30; k++) {
      const f = hitFrameIndex - k;
      if (f < 0) break;
      const post = replay.frames[f]?.ports[victimPort]?.state;
      if (!post) continue;

      if (isLandingLagActionState(post.actionStateId) || isPostAirborne(post)) {
        framesSinceLanding = k;
        break;
      }
    }

    if (framesSinceLanding !== -1) {
      return {
        reason: "landing-lag",
        reasonDetail: `Attacked within ${(framesSinceLanding / 60).toFixed(2)}s of landing`,
      };
    }
  }

  // Rule 3: Whiff Punish — Attacked immediately after attacking and missing (within 0.5s = 30 frames of attack ending)
  let foundAttackEnd = -1;
  let foundAttackStart = -1;

  for (let k = 1; k <= 45; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const post = replay.frames[f]?.ports[victimPort]?.state;
    if (!post) continue;

    if (isAttackActionState(post.actionStateId, post.characterId)) {
      if (foundAttackEnd === -1) {
        foundAttackEnd = f;
      }
      foundAttackStart = f;
    } else if (foundAttackEnd !== -1) {
      break;
    }
  }

  let attackHadHit = false;
  if (foundAttackEnd !== -1) {
    const checkEnd = Math.min(hitFrameIndex - 1, foundAttackEnd + 2);
    for (let f = foundAttackStart; f <= checkEnd; f++) {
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
        attackHadHit = true;
        break;
      }
    }
  }

  if (foundAttackEnd !== -1 && !attackHadHit) {
    const framesSinceAttack = hitFrameIndex - foundAttackEnd;
    if (framesSinceAttack <= 30) {
      return {
        reason: "whiff-punish",
        reasonDetail: `Attacked within ${(framesSinceAttack / 60).toFixed(2)}s of missed attack`,
      };
    }
  }

  // Rule 4: Jump Punish — Jumped from ground or platform (without using an attack) and attacked within 0.5s (30 frames)
  let foundJumpStart = -1;
  let usedAttackDuringJump = false;

  for (let k = 1; k <= 45; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const post = replay.frames[f]?.ports[victimPort]?.state;
    if (!post) continue;

    if (isAttackActionState(post.actionStateId, post.characterId)) {
      usedAttackDuringJump = true;
    }

    if (isJumpActionState(post.actionStateId, post.characterId)) {
      foundJumpStart = f;
    } else if (foundJumpStart !== -1) {
      break;
    }
  }

  if (foundJumpStart !== -1 && !usedAttackDuringJump) {
    const framesSinceJump = hitFrameIndex - foundJumpStart;
    if (framesSinceJump <= 30) {
      return {
        reason: "jump-punish",
        reasonDetail: `Attacked within ${(framesSinceJump / 60).toFixed(2)}s of jumping without attacking`,
      };
    }
  }

  // Rule 5: Got hit with an attack while standing / grounded neutral
  if (!isVictimAirborneAtHit) {
    return {
      reason: "standing-hit",
      reasonDetail: "Hit while grounded in neutral",
    };
  }

  return {
    reason: "unknown",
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
  const recoveryMap = buildRecoveryMap(replay, portA, portB);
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
        const prevPostA = replay.frames[i - 1]?.ports[portA]?.state;
        const prevPostB = replay.frames[i - 1]?.ports[portB]?.state;
        const damageBeforeHitA = prevPostA
          ? prevPostA.damagePercent
          : postA.damagePercent;
        const damageBeforeHitB = prevPostB
          ? prevPostB.damagePercent
          : postB.damagePercent;

        if (aHitB || aGrabbedB) {
          const { reason, reasonDetail } = classifyNeutralOpening(
            replay,
            i,
            portB,
            portA,
          );
          active = {
            frame: frameNumber,
            frameIndex: i,
            attackerPort: portA,
            victimPort: portB,
            hitType: aGrabbedB ? "grab" : "attack",
            reason,
            reasonDetail,
            firstContactPort: portA,
            winnerPort: null,
            totalHitsA: 1,
            totalHitsB: 0,
            damageAtEntryA: damageBeforeHitA,
            damageAtEntryB: damageBeforeHitB,
            stocksAtEntryA: postA.stocksRemaining,
            stocksAtEntryB: postB.stocksRemaining,
            convertedToEdgeGuard: false,
            convertedToLedgeTrap: false,
            convertedToKill: false,
            consecutiveActionableFrames: 0,
            openingEndFrameIndex: i + 30,
            lastHitFrameIndex: i,
          };
        } else if (bHitA || bGrabbedA) {
          const { reason, reasonDetail } = classifyNeutralOpening(
            replay,
            i,
            portA,
            portB,
          );
          active = {
            frame: frameNumber,
            frameIndex: i,
            attackerPort: portB,
            victimPort: portA,
            hitType: bGrabbedA ? "grab" : "attack",
            reason,
            reasonDetail,
            firstContactPort: portB,
            winnerPort: null,
            totalHitsA: 0,
            totalHitsB: 1,
            damageAtEntryA: damageBeforeHitA,
            damageAtEntryB: damageBeforeHitB,
            stocksAtEntryA: postA.stocksRemaining,
            stocksAtEntryB: postB.stocksRemaining,
            convertedToEdgeGuard: false,
            convertedToLedgeTrap: false,
            convertedToKill: false,
            consecutiveActionableFrames: 0,
            openingEndFrameIndex: i + 30,
            lastHitFrameIndex: i,
          };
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
        const totalDamageA = Math.max(
          0,
          postB.damagePercent - active.damageAtEntryB,
        );
        const totalDamageB = Math.max(
          0,
          postA.damagePercent - active.damageAtEntryA,
        );
        events.push({
          frame: active.frame,
          frameIndex: active.frameIndex,
          endFrame: frameNumber,
          endFrameIndex: i,
          kind: "neutral-hit",
          attackerPort: active.attackerPort,
          victimPort: active.victimPort,
          hitType: active.hitType,
          reason: active.reason,
          reasonDetail: active.reasonDetail,
          winnerPort: active.winnerPort,
          totalHitsLanded:
            att === portA ? active.totalHitsA : active.totalHitsB,
          ...splitHitsBySituation(active, att === portA),
          totalDamageDealt: att === portA ? totalDamageA : totalDamageB,
          damageTakenDuringAdvantage:
            att === portA ? totalDamageB : totalDamageA,
          convertedToEdgeGuard: active.convertedToEdgeGuard,
          convertedToLedgeTrap: active.convertedToLedgeTrap,
          convertedToKill: true,
          outcome: "ko",
          openingEndFrameIndex: active.openingEndFrameIndex,
          lastHitFrameIndex: active.lastHitFrameIndex,
          edgeGuardStartFrameIndex: active.edgeGuardStartFrameIndex,
          edgeGuardEndFrameIndex: active.edgeGuardEndFrameIndex,
          ledgeTrapStartFrameIndex: active.ledgeTrapStartFrameIndex,
          ledgeTrapEndFrameIndex: active.ledgeTrapEndFrameIndex,
          killFrameIndex: active.killFrameIndex,
        });
        active = null;
      } else if (attPost.stocksRemaining < attEntryStocks) {
        // Attacker lost stock (self-destruct or reversal KO)
        active.winnerPort = vic;
        active.killFrameIndex = i;
        const totalDamageA = Math.max(
          0,
          postB.damagePercent - active.damageAtEntryB,
        );
        const totalDamageB = Math.max(
          0,
          postA.damagePercent - active.damageAtEntryA,
        );
        events.push({
          frame: active.frame,
          frameIndex: active.frameIndex,
          endFrame: frameNumber,
          endFrameIndex: i,
          kind: "neutral-hit",
          attackerPort: active.attackerPort,
          victimPort: active.victimPort,
          hitType: active.hitType,
          reason: active.reason,
          reasonDetail: active.reasonDetail,
          winnerPort: vic,
          totalHitsLanded:
            att === portA ? active.totalHitsA : active.totalHitsB,
          ...splitHitsBySituation(active, att === portA),
          totalDamageDealt: att === portA ? totalDamageA : totalDamageB,
          damageTakenDuringAdvantage:
            att === portA ? totalDamageB : totalDamageA,
          convertedToEdgeGuard: active.convertedToEdgeGuard,
          convertedToLedgeTrap: active.convertedToLedgeTrap,
          convertedToKill: true,
          outcome: "ko",
          openingEndFrameIndex: active.openingEndFrameIndex,
          lastHitFrameIndex: active.lastHitFrameIndex,
          edgeGuardStartFrameIndex: active.edgeGuardStartFrameIndex,
          edgeGuardEndFrameIndex: active.edgeGuardEndFrameIndex,
          ledgeTrapStartFrameIndex: active.ledgeTrapStartFrameIndex,
          ledgeTrapEndFrameIndex: active.ledgeTrapEndFrameIndex,
          killFrameIndex: active.killFrameIndex,
        });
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
          // Defender landed a counter-hit / reversal!
          // 1. Conclude the attacker's active interaction as a reversal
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
          events.push({
            frame: active.frame,
            frameIndex: active.frameIndex,
            endFrame: frameNumber,
            endFrameIndex: i,
            kind: "neutral-hit",
            attackerPort: active.attackerPort,
            victimPort: active.victimPort,
            hitType: active.hitType,
            reason: active.reason,
            reasonDetail: active.reasonDetail,
            winnerPort: vic,
            totalHitsLanded:
              att === portA ? active.totalHitsA : active.totalHitsB,
            ...splitHitsBySituation(active, att === portA),
            totalDamageDealt: damageAttDealt,
            damageTakenDuringAdvantage: damageVicDealt,
            convertedToEdgeGuard: active.convertedToEdgeGuard,
            convertedToLedgeTrap: active.convertedToLedgeTrap,
            convertedToKill: false,
            outcome: "reversal",
            openingEndFrameIndex: active.openingEndFrameIndex,
            lastHitFrameIndex: active.lastHitFrameIndex,
            edgeGuardStartFrameIndex: active.edgeGuardStartFrameIndex,
            edgeGuardEndFrameIndex: active.edgeGuardEndFrameIndex,
            ledgeTrapStartFrameIndex: active.ledgeTrapStartFrameIndex,
            ledgeTrapEndFrameIndex: active.ledgeTrapEndFrameIndex,
            killFrameIndex: active.killFrameIndex,
          });

          // 2. Open a new interaction starting from this reversal
          const isGrab: boolean = vic === portA ? aGrabbedB : bGrabbedA;
          const prevPostA = replay.frames[i - 1]?.ports[portA]?.state;
          const prevPostB = replay.frames[i - 1]?.ports[portB]?.state;
          const damageBeforeHitA = prevPostA
            ? prevPostA.damagePercent
            : postA.damagePercent;
          const damageBeforeHitB = prevPostB
            ? prevPostB.damagePercent
            : postB.damagePercent;

          active = {
            frame: frameNumber,
            frameIndex: i,
            attackerPort: vic,
            victimPort: att,
            hitType: isGrab ? "grab" : "attack",
            reason: "reversal",
            reasonDetail: "Reversal counter-hit from disadvantage",
            firstContactPort: vic,
            winnerPort: vic,
            totalHitsA: vic === portA ? 1 : 0,
            totalHitsB: vic === portB ? 1 : 0,
            damageAtEntryA: damageBeforeHitA,
            damageAtEntryB: damageBeforeHitB,
            stocksAtEntryA: postA.stocksRemaining,
            stocksAtEntryB: postB.stocksRemaining,
            convertedToEdgeGuard: false,
            convertedToLedgeTrap: false,
            convertedToKill: false,
            consecutiveActionableFrames: 0,
            openingEndFrameIndex: i + 30,
            lastHitFrameIndex: i,
          };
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
              // Neutral reset reached!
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
              events.push({
                frame: active.frame,
                frameIndex: active.frameIndex,
                endFrame: frameNumber,
                endFrameIndex: i,
                kind: "neutral-hit",
                attackerPort: active.attackerPort,
                victimPort: active.victimPort,
                hitType: active.hitType,
                reason: active.reason,
                reasonDetail: active.reasonDetail,
                winnerPort: active.winnerPort,
                totalHitsLanded:
                  att === portA ? active.totalHitsA : active.totalHitsB,
                ...splitHitsBySituation(active, att === portA),
                totalDamageDealt: damageAttDealt,
                damageTakenDuringAdvantage: damageVicDealt,
                convertedToEdgeGuard: active.convertedToEdgeGuard,
                convertedToLedgeTrap: active.convertedToLedgeTrap,
                convertedToKill: false,
                outcome,
                openingEndFrameIndex: active.openingEndFrameIndex,
                lastHitFrameIndex: active.lastHitFrameIndex,
                edgeGuardStartFrameIndex: active.edgeGuardStartFrameIndex,
                edgeGuardEndFrameIndex: active.edgeGuardEndFrameIndex,
                ledgeTrapStartFrameIndex: active.ledgeTrapStartFrameIndex,
                ledgeTrapEndFrameIndex: active.ledgeTrapEndFrameIndex,
                killFrameIndex: active.killFrameIndex,
              });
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
    const totalDamageA = Math.max(
      0,
      (lastFrame?.ports[portB]?.state?.damagePercent ?? 0) -
        active.damageAtEntryB,
    );
    const totalDamageB = Math.max(
      0,
      (lastFrame?.ports[portA]?.state?.damagePercent ?? 0) -
        active.damageAtEntryA,
    );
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

    events.push({
      frame: active.frame,
      frameIndex: active.frameIndex,
      endFrame: lastFrame?.frame ?? active.frame,
      endFrameIndex,
      kind: "neutral-hit",
      attackerPort: active.attackerPort,
      victimPort: active.victimPort,
      hitType: active.hitType,
      reason: active.reason,
      reasonDetail: active.reasonDetail,
      winnerPort: isKO ? att : (active.winnerPort ?? att),
      totalHitsLanded: att === portA ? active.totalHitsA : active.totalHitsB,
      ...splitHitsBySituation(active, att === portA),
      totalDamageDealt: damageAttDealt,
      damageTakenDuringAdvantage: damageVicDealt,
      convertedToEdgeGuard: active.convertedToEdgeGuard,
      convertedToLedgeTrap: active.convertedToLedgeTrap,
      convertedToKill: isKO,
      outcome,
      openingEndFrameIndex: active.openingEndFrameIndex,
      lastHitFrameIndex: active.lastHitFrameIndex,
      edgeGuardStartFrameIndex: active.edgeGuardStartFrameIndex,
      edgeGuardEndFrameIndex: active.edgeGuardEndFrameIndex,
      ledgeTrapStartFrameIndex: active.ledgeTrapStartFrameIndex,
      ledgeTrapEndFrameIndex: active.ledgeTrapEndFrameIndex,
      killFrameIndex: active.killFrameIndex,
    });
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
