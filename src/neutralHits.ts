import {
  ActionStateId,
  getSeatedPorts,
  isAttackState,
  isCaptureState,
  isDeadOrRespawningState,
  isDownState,
  isGetUpAttackState,
  isJumpSquatState,
  isJumpState,
  isLandingState,
  isProneState,
  isRespawnState,
  isShieldState,
  isShieldStunState,
  isTechState,
  type PortIndex,
  type Replay,
  type StateFrame,
} from "@hopskipnfall/rmgr";
import { buildRecoveryMap, buildLedgeMap } from "./ledgeTrap.js";
import { isHitstunState } from "./edgeGuard.js";
import { computeRecoveryVerdictSpans } from "./recoveryVerdicts.js";
import {
  attributeOpeningMove,
  classifyActionStateToMove,
  findAllowedProjectileNearTarget,
  getMoveFirstActiveAfc,
  isMissedZCancelState,
  missedZCancelAerialMove,
  type NeutralMoveId,
} from "./neutralMoves.js";
import { stageGeometry, supportsNeutralAnalysis } from "./stageGeometry.js";

const PORTS: readonly PortIndex[] = [0, 1, 2, 3];

/** Duration of spawn invulnerability after dropping off the revival platform (120f = 2.0s). */
const POST_DROP_INVULNERABILITY_FRAMES = 120;

/** Frames of continuous mutual actionable state required to officially reset to neutral. */
export const NEUTRAL_RESET_FRAMES = 60; // 1.0 s at 60 fps

/**
 * Maximum consecutive mutual non-disadvantage frames (`isActionableState` for
 * both players on stage) for a counter-hit during an open interaction to count
 * as a true reversal rather than a fresh neutral opening after neutral settled.
 */
export const REVERSAL_MAX_ACTIONABLE_FRAMES = 20; // 0.33 s at 60 fps

/** Distance inward from the main stage edge (derived from `stageGeometry`) defining the corner zone. */
const CORNER_EDGE_MARGIN = 550;

/** Maximum horizontal distance between players for a cornered victim to count as actively pressured in the corner. */
const CORNER_PRESSURE_MAX_DX = 1800;

export type NeutralOpeningReason =
  | "missed-z-cancel"
  | "shield-pressure"
  | "shield-punish"
  | "roll-punish"
  | "whiff-punish"
  | "stuffed-startup"
  | "unsafe-hit"
  | "landing-lag"
  | "ledge-punish"
  | "tech-chase"
  | "jump-punish"
  | "air-hit"
  | "standing-hit"
  | "trade"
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

function isShieldBreakOrStunState(actionStateId: number): boolean {
  return (
    actionStateId >= ActionStateId.ShieldBreakFly &&
    actionStateId <= ActionStateId.Stun
  );
}

function isNonAttackLedgeState(actionStateId: number): boolean {
  return (
    (actionStateId >= ActionStateId.CliffCatch &&
      actionStateId <= ActionStateId.CliffClimbSlow3) ||
    (actionStateId >= ActionStateId.CliffEscapeQuick &&
      actionStateId <= ActionStateId.CliffEscapeSlow2)
  );
}

function classifyStageZone(
  replay: Replay,
  victim: StateFrame,
  attacker: StateFrame | undefined,
): { victimZone: NeutralOpeningZone; victimCornered: boolean } {
  const platforms = stageGeometry(replay.matchSettings?.stageId);
  const ground = platforms?.find((p) => p.kind === "ground");
  if (!platforms || !ground) {
    return { victimZone: "other", victimCornered: false };
  }

  if (isPostAirborne(victim)) {
    return { victimZone: "air", victimCornered: false };
  }

  const elevated = platforms.filter((p) => p.kind === "platform");
  if (elevated.length > 0) {
    let minPlatY = Infinity;
    let maxPlatY = -Infinity;
    for (const p of elevated) {
      if (p.y < minPlatY) minPlatY = p.y;
      if (p.y > maxPlatY) maxPlatY = p.y;
    }
    if (maxPlatY > minPlatY + 100 && victim.positionY >= maxPlatY - 100) {
      return { victimZone: "top-platform", victimCornered: false };
    }
    if (victim.positionY >= minPlatY - 100) {
      return { victimZone: "side-platform", victimCornered: false };
    }
  }

  const inCorner =
    victim.positionX <= ground.leftX + CORNER_EDGE_MARGIN ||
    victim.positionX >= ground.rightX - CORNER_EDGE_MARGIN;
  if (!inCorner) {
    return { victimZone: "center", victimCornered: false };
  }

  const victimCornered =
    attacker !== undefined &&
    Math.abs(attacker.positionX) < Math.abs(victim.positionX) &&
    Math.sign(victim.positionX) * (victim.positionX - attacker.positionX) > 0 &&
    Math.abs(victim.positionX - attacker.positionX) <= CORNER_PRESSURE_MAX_DX;

  return { victimZone: "corner", victimCornered };
}

function isForcedPostAttackLagState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.LandingLight ||
    actionStateId === ActionStateId.LandingHeavy ||
    actionStateId === ActionStateId.LandingSpecial ||
    actionStateId === ActionStateId.FallSpecial
  );
}

function countConsecutiveMoveFrames(
  replay: Replay,
  fromIndex: number,
  port: PortIndex,
  move: NeutralMoveId,
  goodName?: string,
): number {
  let count = 0;
  let nextAfc: number | undefined;
  let nextStateId: number | undefined;
  for (let k = 0; k < 60; k++) {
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
    if (nextAfc !== undefined && nextStateId !== undefined) {
      // Stop when actionFrameCounter restarted (back-to-back copy of the same
      // move) or across distinct jab phases (Jab1 -> Jab2 -> Attack13), while
      // keeping multi-phase specials (SpecialHiStart -> SpecialHi -> End) linked.
      if (
        (post.actionStateId === nextStateId &&
          post.actionFrameCounter > nextAfc) ||
        (move === "jab" && post.actionStateId !== nextStateId)
      ) {
        break;
      }
    }
    nextAfc = post.actionFrameCounter;
    nextStateId = post.actionStateId;
    count++;
  }
  return count;
}

/**
 * Estimates the victim's 0-indexed `actionFrameCounter` on `hitFrameIndex`
 * had their move not been interrupted. Real replays increment `actionFrameCounter`
 * each frame, so `victimPrevPost.actionFrameCounter + 1` is exact; synthetic
 * test fixtures that leave `actionFrameCounter` constant at 0 across frames
 * fall back to `framesInMove`.
 */
function resolveVictimMoveFrame(
  replay: Replay,
  hitFrameIndex: number,
  victimPort: PortIndex,
  victimPrevPost: StateFrame,
  framesInMove: number,
): number {
  const prev2 = replay.frames[hitFrameIndex - 2]?.ports[victimPort]?.state;
  if (
    prev2 &&
    prev2.actionStateId === victimPrevPost.actionStateId &&
    prev2.actionFrameCounter === victimPrevPost.actionFrameCounter
  ) {
    return framesInMove;
  }
  return victimPrevPost.actionFrameCounter + 1;
}

/**
 * Returns true if `attackerPort` experienced a **fresh** hit, shield-stun, or
 * capture within `[startFrame, endFrame]`. Leftover decaying hitstun or
 * shield-stun carried in from before `startFrame` is ignored so whiffed
 * follow-ups into a combo-ender aren't mislabeled as having connected.
 */
function attackerWasHitOrShielded(
  replay: Replay,
  attackerPort: PortIndex,
  startFrame: number,
  endFrame: number,
): boolean {
  for (let f = Math.max(1, startFrame); f <= endFrame; f++) {
    const attackerCurr = replay.frames[f]?.ports[attackerPort]?.state;
    const attackerPrev = replay.frames[f - 1]?.ports[attackerPort]?.state;
    if (!attackerCurr || !attackerPrev) continue;
    const freshDamage = attackerCurr.damagePercent > attackerPrev.damagePercent;
    const freshComboHit =
      attackerCurr.comboHitCount > attackerPrev.comboHitCount;
    // `hitstunCounter` shares a union slot with other action states' status vars,
    // so only interpret it as hitstun when `isHitstunState` is true.
    const currInHitstun = isHitstunState(
      attackerCurr.actionStateId,
      attackerCurr.hitstunCounter ?? 0,
    );
    const prevInHitstun = isHitstunState(
      attackerPrev.actionStateId,
      attackerPrev.hitstunCounter ?? 0,
    );
    const freshHitstun =
      currInHitstun &&
      (!prevInHitstun ||
        (attackerCurr.hitstunCounter ?? 0) >
          (attackerPrev.hitstunCounter ?? 0));
    const freshShieldStun =
      isShieldStunState(attackerCurr.actionStateId) &&
      (!isShieldStunState(attackerPrev.actionStateId) ||
        attackerCurr.actionFrameCounter < attackerPrev.actionFrameCounter);
    const freshCapture =
      isCaptureState(attackerCurr.actionStateId) &&
      !isCaptureState(attackerPrev.actionStateId);
    if (
      freshDamage ||
      freshComboHit ||
      freshHitstun ||
      freshShieldStun ||
      freshCapture
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Maximum victim actionable frames after a shield-hitting move (and its forced
 * landing lag) for a direct out-of-shield punish to remain `shield-pressure`.
 */
const MAX_SHIELD_PRESSURE_ACTIONABLE_FRAMES = 6;

/**
 * Returns the latest frame in `[startFrame, endFrame]` where `attackerPort`
 * freshly entered `ShieldStun` (or restarted `ShieldStun` on a multi-hit
 * move), or `-1` if none occurred.
 */
function findFreshShieldStunFrame(
  replay: Replay,
  attackerPort: PortIndex,
  startFrame: number,
  endFrame: number,
): number {
  for (let f = endFrame; f >= Math.max(0, startFrame); f--) {
    const curr = replay.frames[f]?.ports[attackerPort]?.state;
    if (!curr || !isShieldStunState(curr.actionStateId)) continue;
    if (f === 0) return f;
    const prev = replay.frames[f - 1]?.ports[attackerPort]?.state;
    if (
      !prev ||
      !isShieldStunState(prev.actionStateId) ||
      curr.actionFrameCounter < prev.actionFrameCounter
    ) {
      return f;
    }
  }
  return -1;
}

/**
 * When `victimPort` is in forced post-attack lag on `hitFrameIndex - 1`
 * (`LandingLight`/`LandingHeavy`/`FallSpecial`/`LandingSpecial`), traces
 * backward through that lag (allowing at most 2 bridging `Fall`/`FallAerial`
 * frames, stopping immediately on any actionable state) to find the preceding
 * single move swing `[startFrame, endFrame]`.
 */
function findPrecedingForcedLagMove(
  replay: Replay,
  hitFrameIndex: number,
  victimPort: PortIndex,
  goodName?: string,
): { move: NeutralMoveId; startFrame: number; endFrame: number } | null {
  let foundAttackEnd = -1;
  let foundAttackStart = -1;
  let lagMove: NeutralMoveId | undefined;
  let prevMoveAfc: number | undefined;
  let prevMoveStateId: number | undefined;
  let bridgeFallFrames = 0;

  for (let k = 1; k <= 35; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const post = replay.frames[f]?.ports[victimPort]?.state;
    if (!post) break;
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
        lagMove = mv;
        foundAttackStart = f;
        prevMoveAfc = post.actionFrameCounter;
        prevMoveStateId = post.actionStateId;
      } else if (
        mv !== lagMove ||
        (prevMoveStateId !== undefined &&
          prevMoveAfc !== undefined &&
          post.actionStateId === prevMoveStateId &&
          post.actionFrameCounter > prevMoveAfc) ||
        (mv === "jab" && post.actionStateId !== prevMoveStateId)
      ) {
        break;
      } else {
        foundAttackStart = f;
        prevMoveAfc = post.actionFrameCounter;
        prevMoveStateId = post.actionStateId;
      }
      continue;
    }

    if (foundAttackEnd !== -1) {
      break;
    }

    if (isForcedPostAttackLagState(post.actionStateId)) {
      continue;
    }

    // Allow up to 2 frames of airborne Fall immediately bridging AttackAir -> LandingLight/Heavy.
    if (
      (post.actionStateId === ActionStateId.Fall ||
        post.actionStateId === ActionStateId.FallAerial) &&
      bridgeFallFrames < 2
    ) {
      bridgeFallFrames++;
      continue;
    }

    // Victim entered an actionable neutral state — stop scanning.
    break;
  }

  if (
    foundAttackEnd === -1 ||
    !lagMove ||
    hitFrameIndex - foundAttackEnd > 30
  ) {
    return null;
  }
  return {
    move: lagMove,
    startFrame: foundAttackStart,
    endFrame: foundAttackEnd,
  };
}

/**
 * Maximum consecutive frames in `ShieldDrop` (`0x22`, `afc <= 10`) that count
 * as getting caught exiting shield rather than drifting airborne in neutral.
 */
const MAX_EARLY_SHIELD_DROP_FRAMES = 11;

/**
 * Maximum victim actionable frames after a whiffed move (and its forced lag)
 * when the attacker already committed to the punish (`punishStart <= lagEnd + 2`).
 */
const MAX_POST_WHIFF_IDLE_FRAMES = 6;
const MAX_POST_WHIFF_MOVEMENT_FRAMES = 4;

/**
 * Returns true if `victimPort` on `fromIndex` is in the early shield-drop
 * escape window (`ActionStateId.ShieldDrop` for `<= MAX_EARLY_SHIELD_DROP_FRAMES`
 * consecutive frames, i.e., `afc <= 10`). Longer falls in `ShieldDrop` remain
 * airborne neutral hits.
 */
function isEarlyShieldDrop(
  replay: Replay,
  fromIndex: number,
  victimPort: PortIndex,
): boolean {
  const post = replay.frames[fromIndex]?.ports[victimPort]?.state;
  if (!post || post.actionStateId !== ActionStateId.ShieldDrop) return false;
  let frames = 0;
  for (let k = 0; k <= MAX_EARLY_SHIELD_DROP_FRAMES; k++) {
    const f = fromIndex - k;
    if (f < 0) break;
    if (
      replay.frames[f]?.ports[victimPort]?.state?.actionStateId ===
      ActionStateId.ShieldDrop
    ) {
      frames++;
    } else {
      break;
    }
  }
  return frames <= MAX_EARLY_SHIELD_DROP_FRAMES;
}

/**
 * Returns true when `ShieldDrop` at `fromIndex` immediately followed attacker
 * shield pressure (`ShieldStun` within 12 frames before the shield drop began,
 * traversing only `Shield`/`ShieldOn`/`ShieldStun`).
 */
function shieldDropEscapedShieldStun(
  replay: Replay,
  fromIndex: number,
  victimPort: PortIndex,
): boolean {
  let sdStart = fromIndex;
  while (
    sdStart > 0 &&
    replay.frames[sdStart - 1]?.ports[victimPort]?.state?.actionStateId ===
      ActionStateId.ShieldDrop
  ) {
    sdStart--;
  }
  for (let f = sdStart - 1; f >= Math.max(0, sdStart - 12); f--) {
    const id = replay.frames[f]?.ports[victimPort]?.state?.actionStateId;
    if (id === undefined) break;
    if (isShieldStunState(id)) return true;
    if (isShieldState(id)) continue;
    break;
  }
  return false;
}

/**
 * Finds the start frame of `attackerPort`'s punishing move active on
 * `hitFrameIndex` (or `hitFrameIndex - 1` if the hitbox ended/landed on the
 * hit frame), falling back to `hitFrameIndex` for lingering projectiles/hits.
 */
function findAttackerPunishStart(
  replay: Replay,
  attackerPort: PortIndex,
  hitFrameIndex: number,
  goodName?: string,
): number {
  const curr = replay.frames[hitFrameIndex]?.ports[attackerPort]?.state;
  const prev = replay.frames[hitFrameIndex - 1]?.ports[attackerPort]?.state;
  const currMove = curr
    ? classifyActionStateToMove(curr.actionStateId, curr.characterId, goodName)
    : null;
  const prevMove = prev
    ? classifyActionStateToMove(prev.actionStateId, prev.characterId, goodName)
    : null;

  if (currMove) {
    const cnt = countConsecutiveMoveFrames(
      replay,
      hitFrameIndex,
      attackerPort,
      currMove,
      goodName,
    );
    return Math.max(0, hitFrameIndex - cnt + 1);
  }
  if (prevMove) {
    const cnt = countConsecutiveMoveFrames(
      replay,
      hitFrameIndex - 1,
      attackerPort,
      prevMove,
      goodName,
    );
    return Math.max(0, hitFrameIndex - cnt);
  }
  return hitFrameIndex;
}

function isPostAttackLagOrMissedZState(actionStateId: number): boolean {
  return (
    isForcedPostAttackLagState(actionStateId) ||
    isMissedZCancelState(actionStateId)
  );
}

/**
 * Advances past any forced post-attack lag (`LandingLight`/`LandingHeavy`/
 * `LandingSpecial`/`FallSpecial`) or missed Z-cancel lag (`LandingAirN..X`)
 * immediately following `moveEnd` (allowing up to 2 bridging `Fall`/`FallAerial`
 * frames only when directly followed by landing lag). Returns the first
 * actionable frame index (`<= hitFrameIndex`).
 */
function skipLeadingPostAttackLag(
  replay: Replay,
  victimPort: PortIndex,
  moveEnd: number,
  hitFrameIndex: number,
): number {
  let cursor = moveEnd + 1;
  let bridgeFall = 0;
  while (cursor < hitFrameIndex && bridgeFall < 2) {
    const sid = replay.frames[cursor]?.ports[victimPort]?.state?.actionStateId;
    if (sid === ActionStateId.Fall || sid === ActionStateId.FallAerial) {
      bridgeFall++;
      cursor++;
    } else {
      break;
    }
  }
  const cursorSid =
    replay.frames[cursor]?.ports[victimPort]?.state?.actionStateId;
  if (
    cursor < hitFrameIndex &&
    cursorSid !== undefined &&
    isPostAttackLagOrMissedZState(cursorSid)
  ) {
    while (cursor < hitFrameIndex) {
      const sid =
        replay.frames[cursor]?.ports[victimPort]?.state?.actionStateId;
      if (sid !== undefined && isPostAttackLagOrMissedZState(sid)) {
        cursor++;
      } else {
        break;
      }
    }
    return cursor;
  }
  return moveEnd + 1;
}

/**
 * Returns true when `attackerPort` transitioned directly out of `ShieldStun`
 * (ending on `stunEnd`) into their punishing move at `hitFrameIndex`, without
 * wandering through neutral movement, rolls, ledge, or earlier attacks.
 * Double-jumps (`JumpAerial*`) are allowed only when `ShieldStun` transitioned
 * directly into `Fall`/`FallAerial` (shield pushed off a platform edge).
 * Frames spent waiting in shield or falling from shield pushback while the
 * victim is still locked in move/landing lag (`f <= victimLagEnd`) do not count
 * against the post-lag out-of-shield frame caps.
 */
function isDirectOutOfShieldPunish(
  replay: Replay,
  attackerPort: PortIndex,
  stunEnd: number,
  victimLagEnd: number,
  hitFrameIndex: number,
  goodName?: string,
): boolean {
  const punishStart = findAttackerPunishStart(
    replay,
    attackerPort,
    hitFrameIndex,
    goodName,
  );
  if (punishStart <= stunEnd + 1) return true;

  const firstPostStunId =
    replay.frames[stunEnd + 1]?.ports[attackerPort]?.state?.actionStateId;
  const pushedOffPlatform =
    firstPostStunId === ActionStateId.Fall ||
    firstPostStunId === ActionStateId.FallAerial;

  let postLagShieldFrames = 0;
  let postLagShieldDropFrames = 0;
  let postLagAirFrames = 0;
  let jumpSquatFrames = 0;
  let shieldOffFrames = 0;
  let idleFrames = 0;

  for (let f = stunEnd + 1; f < punishStart; f++) {
    const st = replay.frames[f]?.ports[attackerPort]?.state;
    if (!st) continue;
    const id = st.actionStateId;
    const afterVictimLag = f > victimLagEnd;

    if (
      id === ActionStateId.Shield ||
      id === ActionStateId.ShieldOn ||
      id === ActionStateId.ShieldStun
    ) {
      if (afterVictimLag && ++postLagShieldFrames > 10) return false;
    } else if (id === ActionStateId.ShieldDrop) {
      if (afterVictimLag && ++postLagShieldDropFrames > 15) return false;
    } else if (isJumpSquatState(id)) {
      if (++jumpSquatFrames > 8) return false;
    } else if (
      id === ActionStateId.JumpF ||
      id === ActionStateId.JumpB ||
      id === ActionStateId.Fall ||
      id === ActionStateId.FallAerial ||
      (pushedOffPlatform && isJumpActionState(id, st.characterId))
    ) {
      if (afterVictimLag && ++postLagAirFrames > 8) return false;
    } else if (id === ActionStateId.ShieldOff) {
      if (++shieldOffFrames > 12) return false;
    } else if (id === ActionStateId.Idle) {
      if (++idleFrames > 2) return false;
    } else {
      return false;
    }
  }
  return true;
}

/**
 * Classifies Rule 3 (`shield-pressure`), returning the shield-hitting move
 * only when the victim was actually punished for hitting shield:
 * - Case A1: Victim is still in that same non-grab move swing on `i - 1`
 *   (having reached active frames and freshly putting the attacker in
 *   `ShieldStun`). If victim is inside a new move that did not hit shield,
 *   returns `null` so Rule 6 classifies the new move.
 * - Case A2: Victim is in forced post-attack lag on `i - 1` immediately after
 *   a move that freshly put the attacker in `ShieldStun`. If that move did not
 *   hit shield, returns `null` so Rule 7 classifies its whiff lag.
 * - Case B: Victim is in a non-move, non-roll, non-shield state on `i - 1`
 *   with `<= MAX_SHIELD_PRESSURE_ACTIONABLE_FRAMES` actionable frames since
 *   their most recent move (and its forced or missed-Z landing lag) ended,
 *   without rolling or shielding in between, that move (or its immediate
 *   projectile) caused fresh `ShieldStun`, and the attacker punished directly
 *   out of shield.
 */
function classifyUnsafeShieldPressure(
  replay: Replay,
  hitFrameIndex: number,
  victimPort: PortIndex,
  attackerPort: PortIndex,
  victimPrevPost: StateFrame,
  victimCurrPost: StateFrame | undefined,
  goodName?: string,
): NeutralMoveId | null {
  // Case A1: Victim actively inside a move on hitFrameIndex - 1.
  const prevMove = classifyActionStateToMove(
    victimPrevPost.actionStateId,
    victimPrevPost.characterId,
    goodName,
  );
  if (prevMove) {
    if (prevMove === "grab") return null;
    const framesInMove = countConsecutiveMoveFrames(
      replay,
      hitFrameIndex - 1,
      victimPort,
      prevMove,
      goodName,
    );
    const firstActiveAfc = getMoveFirstActiveAfc(
      prevMove,
      victimPrevPost.characterId,
      victimPrevPost.actionStateId,
      goodName,
    );
    const victimMoveFrame = resolveVictimMoveFrame(
      replay,
      hitFrameIndex,
      victimPort,
      victimPrevPost,
      framesInMove,
    );
    if (victimMoveFrame < firstActiveAfc) return null;
    const moveStart = Math.max(0, hitFrameIndex - framesInMove);
    const freshStun = findFreshShieldStunFrame(
      replay,
      attackerPort,
      moveStart,
      hitFrameIndex - 1,
    );
    if (freshStun !== -1) {
      const vAtStun = replay.frames[freshStun]?.ports[victimPort]?.state;
      const elapsedAtStun = freshStun - moveStart;
      if (
        elapsedAtStun >= firstActiveAfc - 1 ||
        (vAtStun !== undefined &&
          vAtStun.actionFrameCounter >= firstActiveAfc - 1)
      ) {
        return prevMove;
      }
    }
    return null;
  }

  // Never preempt Rule 4 (roll-punish) or Rule 5 (shield-punish, including early ShieldDrop).
  if (
    isShieldRollActionState(victimPrevPost.actionStateId) ||
    (victimCurrPost !== undefined &&
      isShieldRollActionState(victimCurrPost.actionStateId))
  ) {
    return null;
  }
  if (
    isShieldBreakOrStunState(victimPrevPost.actionStateId) ||
    isShieldState(victimPrevPost.actionStateId) ||
    isShieldStunState(victimPrevPost.actionStateId) ||
    isEarlyShieldDrop(replay, hitFrameIndex - 1, victimPort)
  ) {
    return null;
  }

  // Case A2: Victim in forced post-attack lag on hitFrameIndex - 1.
  if (isForcedPostAttackLagState(victimPrevPost.actionStateId)) {
    const lagMove = findPrecedingForcedLagMove(
      replay,
      hitFrameIndex,
      victimPort,
      goodName,
    );
    if (lagMove) {
      if (
        lagMove.move !== "grab" &&
        findFreshShieldStunFrame(
          replay,
          attackerPort,
          lagMove.startFrame,
          Math.min(hitFrameIndex - 1, lagMove.endFrame + 2),
        ) !== -1
      ) {
        return lagMove.move;
      }
      return null;
    }
  }

  // Case B: Victim just exited a shield-hitting move and ate an immediate OoS punish.
  let moveEnd = -1;
  let lastMove: NeutralMoveId | undefined;
  let lastMoveCharId = victimPrevPost.characterId;
  for (let k = 1; k <= 35; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const post = replay.frames[f]?.ports[victimPort]?.state;
    if (!post) break;
    if (
      isHitstunState(post.actionStateId, post.hitstunCounter ?? 0) ||
      isCaptureState(post.actionStateId) ||
      isShieldRollActionState(post.actionStateId) ||
      isShieldState(post.actionStateId) ||
      isShieldBreakOrStunState(post.actionStateId)
    ) {
      return null;
    }
    const mv = classifyActionStateToMove(
      post.actionStateId,
      post.characterId,
      goodName,
    );
    if (mv) {
      moveEnd = f;
      lastMove = mv;
      lastMoveCharId = post.characterId;
      break;
    }
  }
  if (moveEnd === -1 || !lastMove || lastMove === "grab") return null;

  const framesInMove = countConsecutiveMoveFrames(
    replay,
    moveEnd,
    victimPort,
    lastMove,
    goodName,
  );
  const moveStart = Math.max(0, moveEnd - framesInMove + 1);

  const cursor = skipLeadingPostAttackLag(
    replay,
    victimPort,
    moveEnd,
    hitFrameIndex,
  );
  const victimLagEnd = cursor - 1;
  const victimActionableFrames = hitFrameIndex - cursor;
  if (victimActionableFrames > MAX_SHIELD_PRESSURE_ACTIONABLE_FRAMES) {
    return null;
  }

  let freshStun = findFreshShieldStunFrame(
    replay,
    attackerPort,
    moveStart,
    Math.min(hitFrameIndex - 1, moveEnd + 2),
  );
  if (freshStun === -1) {
    for (let f = hitFrameIndex - 1; f > moveEnd + 2; f--) {
      if (findFreshShieldStunFrame(replay, attackerPort, f, f) !== -1) {
        const projAttr = findAllowedProjectileNearTarget(
          replay,
          f,
          lastMoveCharId,
          attackerPort,
        );
        if (projAttr && projAttr.move === lastMove) {
          freshStun = f;
          break;
        }
      }
    }
  }
  if (freshStun === -1) return null;

  let stunEnd = freshStun;
  while (stunEnd + 1 < hitFrameIndex) {
    const nextAtt = replay.frames[stunEnd + 1]?.ports[attackerPort]?.state;
    if (!nextAtt || !isShieldStunState(nextAtt.actionStateId)) break;
    stunEnd++;
  }

  if (
    !isDirectOutOfShieldPunish(
      replay,
      attackerPort,
      stunEnd,
      victimLagEnd,
      hitFrameIndex,
      goodName,
    )
  ) {
    return null;
  }

  return lastMove;
}

/**
 * Classifies immediate post-whiff punishes right before catch-all `air-hit` /
 * `standing-hit`: when a victim whiffed a move (no fresh connection) and is hit
 * within `<= 6` pure-`Idle` frames (or `<= 4` frames of initial turn/walk/dash/
 * crouch/fall) after the move and its forced/missed-Z lag ended, AND the
 * attacker had already committed to their punishing attack/grab before or
 * within 2 frames of that lag ending (`punishStart <= victimLagEnd + 2`).
 */
function classifyImmediatePostWhiff(
  replay: Replay,
  hitFrameIndex: number,
  victimPort: PortIndex,
  attackerPort: PortIndex,
  goodName?: string,
): NeutralMoveId | null {
  let moveEnd = -1;
  let lastMove: NeutralMoveId | undefined;
  for (let k = 1; k <= 25; k++) {
    const f = hitFrameIndex - k;
    if (f < 0) break;
    const post = replay.frames[f]?.ports[victimPort]?.state;
    if (!post) break;
    const id = post.actionStateId;
    if (
      isHitstunState(id, post.hitstunCounter ?? 0) ||
      isCaptureState(id) ||
      isShieldRollActionState(id) ||
      isShieldState(id) ||
      isShieldStunState(id) ||
      isShieldBreakOrStunState(id) ||
      id === ActionStateId.ShieldDrop ||
      isNonAttackLedgeState(id) ||
      isTechState(id) ||
      isDownState(id) ||
      isJumpSquatState(id) ||
      isJumpActionState(id, post.characterId)
    ) {
      return null;
    }
    const mv = classifyActionStateToMove(id, post.characterId, goodName);
    if (mv) {
      moveEnd = f;
      lastMove = mv;
      break;
    }
  }
  if (moveEnd === -1 || !lastMove) return null;

  const framesInMove = countConsecutiveMoveFrames(
    replay,
    moveEnd,
    victimPort,
    lastMove,
    goodName,
  );
  const moveStart = Math.max(0, moveEnd - framesInMove + 1);

  const cursor = skipLeadingPostAttackLag(
    replay,
    victimPort,
    moveEnd,
    hitFrameIndex,
  );
  const victimLagEnd = cursor - 1;
  const actFrames = hitFrameIndex - cursor;
  if (actFrames < 1) return null;

  let idleOnly = true;
  for (let f = cursor; f < hitFrameIndex; f++) {
    if (
      replay.frames[f]?.ports[victimPort]?.state?.actionStateId !==
      ActionStateId.Idle
    ) {
      idleOnly = false;
      break;
    }
  }
  const maxAct = idleOnly
    ? MAX_POST_WHIFF_IDLE_FRAMES
    : MAX_POST_WHIFF_MOVEMENT_FRAMES;
  if (actFrames > maxAct) return null;

  if (
    attackerWasHitOrShielded(
      replay,
      attackerPort,
      moveStart,
      Math.min(hitFrameIndex, moveEnd + 2),
    )
  ) {
    return null;
  }

  const punishStart = findAttackerPunishStart(
    replay,
    attackerPort,
    hitFrameIndex,
    goodName,
  );
  if (punishStart > victimLagEnd + 2) return null;

  return lastMove;
}

/**
 * Resolves which player came out ahead on a simultaneous neutral trade without
 * favoring the lower port:
 * 1. Higher immediate damage dealt on the trade frame.
 * 2. Longer hitstun inflicted on the opponent on the trade frame.
 * 3. Net follow-up damage dealt over the next 30 frames (or who becomes
 *    actionable first while the opponent is still in hitstun).
 * 4. Higher opponent total damage percent (closer to KO), breaking rare
 *    identical-percent mirror trades by frame parity.
 */
function resolveTradeWinner(
  replay: Replay,
  frameIndex: number,
  portA: PortIndex,
  portB: PortIndex,
  postA: StateFrame,
  postB: StateFrame,
): { winnerPort: PortIndex; loserPort: PortIndex } {
  const prevA = replay.frames[frameIndex - 1]?.ports[portA]?.state;
  const prevB = replay.frames[frameIndex - 1]?.ports[portB]?.state;
  const dmgAToB = prevB
    ? Math.max(0, postB.damagePercent - prevB.damagePercent)
    : 0;
  const dmgBToA = prevA
    ? Math.max(0, postA.damagePercent - prevA.damagePercent)
    : 0;
  if (dmgAToB !== dmgBToA) {
    return dmgAToB > dmgBToA
      ? { winnerPort: portA, loserPort: portB }
      : { winnerPort: portB, loserPort: portA };
  }

  const stunOnB = isHitstunState(postB.actionStateId, postB.hitstunCounter ?? 0)
    ? (postB.hitstunCounter ?? 0)
    : 0;
  const stunOnA = isHitstunState(postA.actionStateId, postA.hitstunCounter ?? 0)
    ? (postA.hitstunCounter ?? 0)
    : 0;
  if (stunOnB !== stunOnA) {
    return stunOnB > stunOnA
      ? { winnerPort: portA, loserPort: portB }
      : { winnerPort: portB, loserPort: portA };
  }

  let firstActionable: PortIndex | null = null;
  let lastA = postA;
  let lastB = postB;
  const endIdx = Math.min(replay.frames.length - 1, frameIndex + 30);
  for (let f = frameIndex + 1; f <= endIdx; f++) {
    const pA = replay.frames[f]?.ports[portA]?.state;
    const pB = replay.frames[f]?.ports[portB]?.state;
    if (!pA || !pB) break;
    lastA = pA;
    lastB = pB;
    if (firstActionable === null) {
      const aAct = isActionableState(pA.actionStateId, pA.hitstunCounter);
      const bAct = isActionableState(pB.actionStateId, pB.hitstunCounter);
      if (aAct !== bAct) {
        firstActionable = aAct ? portA : portB;
      }
    }
  }
  const followAToB = Math.max(0, lastB.damagePercent - postB.damagePercent);
  const followBToA = Math.max(0, lastA.damagePercent - postA.damagePercent);
  if (followAToB !== followBToA) {
    return followAToB > followBToA
      ? { winnerPort: portA, loserPort: portB }
      : { winnerPort: portB, loserPort: portA };
  }
  if (firstActionable !== null) {
    return firstActionable === portA
      ? { winnerPort: portA, loserPort: portB }
      : { winnerPort: portB, loserPort: portA };
  }

  if (postB.damagePercent !== postA.damagePercent) {
    return postB.damagePercent > postA.damagePercent
      ? { winnerPort: portA, loserPort: portB }
      : { winnerPort: portB, loserPort: portA };
  }

  return frameIndex % 2 === 0
    ? { winnerPort: portA, loserPort: portB }
    : { winnerPort: portB, loserPort: portA };
}

/**
 * Classifies why a neutral opening occurred on `victimPort` at `hitFrameIndex`.
 * Evaluated strictly in physical-cause priority order:
 * 1. Simultaneous Trade (attacker also took a fresh hit/damage on `hitFrameIndex`)
 * 2. Missed Z-Cancel (`LandingAirN..X` `0x0d6-0x0db` on `hitFrameIndex - 1` or `hitFrameIndex`)
 * 3. Unsafe Shield Pressure (victim's shield-hitting move punished in move/forced lag, or directly out of shield within 6 actionable frames without starting a new move, roll, or shield)
 * 4. Roll Punish (`RollF`/`RollB` on `hitFrameIndex - 1` or `hitFrameIndex`)
 * 5. Shield Punish (shield break / dizzy, grabbed while shielding, caught dropping shield in `ShieldOff`, caught in early `ShieldDrop`, or shield-poked)
 * 6. Active Attack Interrupted (`stuffed-startup` before character move's first active frame, `unsafe-hit` if the swing freshly connected and was punished in endlag, otherwise `whiff-punish`)
 * 7. Whiff Punish in Forced Post-Attack Lag (Z-canceled aerial landing lag or Up-B special fall/landing lag;
 *    stops immediately if the victim entered any actionable neutral state after the move ended)
 * 8. Jump Squat Stuffed (`JumpSquat`/`ShieldJumpSquat` interrupted)
 * 9. Landing Lag (empty `LandingLight`/`LandingHeavy` or `LandingSpecial` on `hitFrameIndex - 1`)
 * 10. Ledge Punish (ledge hang or non-attack ledge getup on `hitFrameIndex - 1`)
 * 11. Tech Chase (`Tech`/`TechF`/`TechB`, missed-tech prone, or non-attack floor getup on `hitFrameIndex - 1`)
 * 12. Jump Punish (active jump state or jump initiated within 30f without attacking) vs immediate post-whiff `whiff-punish` vs Caught Airborne (`air-hit`)
 * 13. Immediate post-whiff `whiff-punish` (attacker committed by lagEnd + 2 within 6 Idle / 4 movement frames) vs Standing Hit / Grab (grounded movement or idle in neutral)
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
  const attackerCurrPost =
    replay.frames[hitFrameIndex]?.ports[attackerPort]?.state;
  if (!victimPrevPost) return { reason: "unknown" };

  const { victimZone, victimCornered } = classifyStageZone(
    replay,
    victimPrevPost,
    attackerPrevPost,
  );
  const spatial = { victimZone, victimCornered };
  const isVictimAirborneAtHit = isPostAirborne(victimPrevPost);

  // Rule 1: Simultaneous same-frame trade (attacker also took a fresh hit on hitFrameIndex)
  if (
    attackerPrevPost &&
    attackerCurrPost &&
    (attackerCurrPost.comboHitCount > attackerPrevPost.comboHitCount ||
      attackerCurrPost.damagePercent > attackerPrevPost.damagePercent ||
      (isCaptureState(attackerCurrPost.actionStateId) &&
        !isCaptureState(attackerPrevPost.actionStateId)))
  ) {
    const tradedVictimMove =
      attributeOpeningMove(
        replay,
        hitFrameIndex,
        victimPort,
        attackerPort,
        isCaptureState(attackerCurrPost.actionStateId) ? "grab" : "attack",
      )?.move ??
      classifyActionStateToMove(
        victimPrevPost.actionStateId,
        victimPrevPost.characterId,
        goodName,
      ) ??
      undefined;
    return {
      reason: "trade",
      reasonDetail: "Simultaneous trade",
      victimMove: tradedVictimMove,
      ...spatial,
    };
  }

  // Rule 2: Missed Z-Cancel (LandingAirN..X 0x0d6-0x0db directly on hitFrameIndex - 1 or hitFrameIndex)
  const missedZStateId = isMissedZCancelState(victimPrevPost.actionStateId)
    ? victimPrevPost.actionStateId
    : victimCurrPost && isMissedZCancelState(victimCurrPost.actionStateId)
      ? victimCurrPost.actionStateId
      : null;
  if (missedZStateId !== null) {
    let aerialMove = missedZCancelAerialMove(missedZStateId) ?? undefined;
    let aerialEnd = -1;
    let bridgeFallFrames = 0;
    for (let m = 1; m <= 45; m++) {
      const f = hitFrameIndex - m;
      if (f < 0) break;
      const prev = replay.frames[f]?.ports[victimPort]?.state;
      if (!prev) break;
      if (
        isHitstunState(prev.actionStateId, prev.hitstunCounter ?? 0) ||
        isCaptureState(prev.actionStateId)
      ) {
        break;
      }
      if (isMissedZCancelState(prev.actionStateId)) {
        continue;
      }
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
        if (!aerialMove || aerialMove === mv) {
          aerialMove = mv;
          aerialEnd = f;
        }
        break;
      }
      if (
        (prev.actionStateId === ActionStateId.Fall ||
          prev.actionStateId === ActionStateId.FallAerial) &&
        bridgeFallFrames < 2
      ) {
        bridgeFallFrames++;
        continue;
      }
      break;
    }

    let hitShieldBeforeMissedZ = false;
    let punishedOutOfShield = false;
    if (aerialEnd !== -1 && aerialMove) {
      const aerialFrames = countConsecutiveMoveFrames(
        replay,
        aerialEnd,
        victimPort,
        aerialMove,
        goodName,
      );
      const aerialStart = Math.max(0, aerialEnd - aerialFrames + 1);
      const freshStun = findFreshShieldStunFrame(
        replay,
        attackerPort,
        aerialStart,
        Math.min(hitFrameIndex - 1, aerialEnd + 2),
      );
      if (freshStun !== -1) {
        hitShieldBeforeMissedZ = true;
        let stunEnd = freshStun;
        while (stunEnd + 1 < hitFrameIndex) {
          const nextAtt =
            replay.frames[stunEnd + 1]?.ports[attackerPort]?.state;
          if (!nextAtt || !isShieldStunState(nextAtt.actionStateId)) break;
          stunEnd++;
        }
        punishedOutOfShield = isDirectOutOfShieldPunish(
          replay,
          attackerPort,
          stunEnd,
          hitFrameIndex - 1,
          hitFrameIndex,
          goodName,
        );
      }
    }
    return {
      reason: "missed-z-cancel",
      reasonDetail: hitShieldBeforeMissedZ
        ? punishedOutOfShield
          ? "Missed Z-cancel on shield (punished out of shield)"
          : "Missed Z-cancel on shield"
        : "Punished during missed Z-cancel landing lag",
      victimMove: aerialMove,
      ...spatial,
    };
  }

  // Rule 3: Unsafe Shield Pressure (victim's shield-hitting move punished in
  // move/forced lag, or immediately out of shield without starting a new move,
  // roll, or shield).
  const shieldPressureMove = classifyUnsafeShieldPressure(
    replay,
    hitFrameIndex,
    victimPort,
    attackerPort,
    victimPrevPost,
    victimCurrPost,
    goodName,
  );
  if (shieldPressureMove) {
    return {
      reason: "shield-pressure",
      reasonDetail: "Attacked into shield (punished out of shield)",
      victimMove: shieldPressureMove,
      ...spatial,
    };
  }

  // Rule 4: Roll Punish (caught directly during RollF/RollB)
  if (
    isShieldRollActionState(victimPrevPost.actionStateId) ||
    (victimCurrPost !== undefined &&
      isShieldRollActionState(victimCurrPost.actionStateId))
  ) {
    return {
      reason: "roll-punish",
      reasonDetail: "Caught during shield roll",
      ...spatial,
    };
  }

  // Rule 5: Shield Punish (shield break / dizzy, grabbed while shielding, caught dropping shield in ShieldOff, caught in early ShieldDrop, or shield-poked)
  if (isShieldBreakOrStunState(victimPrevPost.actionStateId)) {
    return {
      reason: "shield-punish",
      reasonDetail: "Punished after shield break (dizzy)",
      ...spatial,
    };
  }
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
        : "Grabbed while shielding"
      : droppingShield
        ? "Caught dropping shield (ShieldOff lag)"
        : "Shield-poked";
    return {
      reason: "shield-punish",
      reasonDetail,
      ...spatial,
    };
  }
  if (isEarlyShieldDrop(replay, hitFrameIndex - 1, victimPort)) {
    const wasGrabbed =
      victimCurrPost !== undefined &&
      isCaptureState(victimCurrPost.actionStateId);
    const escapedShieldStun = shieldDropEscapedShieldStun(
      replay,
      hitFrameIndex - 1,
      victimPort,
    );
    const reasonDetail = wasGrabbed
      ? "Grabbed while shield-dropping"
      : escapedShieldStun
        ? "Caught escaping shield pressure (shield drop)"
        : "Caught shield-dropping";
    return {
      reason: "shield-punish",
      reasonDetail,
      ...spatial,
    };
  }

  // Rule 6: Victim actively inside an attack/grab on hitFrameIndex - 1.
  // Compare the victim's elapsed action frame against the decomp first-active
  // frame for that character and move first (a move cannot have connected before
  // reaching its first active frame). Once past startup, separate moves that
  // freshly connected and were punished in endlag (`unsafe-hit`) from missed
  // swings (`whiff-punish`).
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
    const firstActiveAfc = getMoveFirstActiveAfc(
      prevMove,
      victimPrevPost.characterId,
      victimPrevPost.actionStateId,
      goodName,
    );
    const victimMoveFrame = resolveVictimMoveFrame(
      replay,
      hitFrameIndex,
      victimPort,
      victimPrevPost,
      framesInMove,
    );
    if (victimMoveFrame < firstActiveAfc) {
      return {
        reason: "stuffed-startup",
        reasonDetail: "Interrupted during attack startup",
        victimMove: prevMove,
        ...spatial,
      };
    }
    const moveStart = Math.max(0, hitFrameIndex - framesInMove);
    const moveConnected = attackerWasHitOrShielded(
      replay,
      attackerPort,
      moveStart,
      hitFrameIndex,
    );
    if (moveConnected) {
      const attackerStillInHitstun =
        attackerPrevPost !== undefined &&
        isHitstunState(
          attackerPrevPost.actionStateId,
          attackerPrevPost.hitstunCounter ?? 0,
        );
      return {
        reason: "unsafe-hit",
        reasonDetail: attackerStillInHitstun
          ? "Hit by lingering attack during move"
          : "Punished in move endlag after connecting",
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

  // Rule 7: Whiff Punish in forced post-attack lag (Z-canceled aerial LandingLight/Heavy
  // or Up-B FallSpecial/LandingSpecial). Stops immediately on any actionable neutral state
  // so attacks followed by idle/walk/dash/shield/jump aren't misattributed as whiff-punishes.
  if (isForcedPostAttackLagState(victimPrevPost.actionStateId)) {
    const lagMove = findPrecedingForcedLagMove(
      replay,
      hitFrameIndex,
      victimPort,
      goodName,
    );
    if (lagMove) {
      const checkEnd = Math.min(hitFrameIndex, lagMove.endFrame + 2);
      if (
        !attackerWasHitOrShielded(
          replay,
          attackerPort,
          lagMove.startFrame,
          checkEnd,
        )
      ) {
        const isUpBLag =
          victimPrevPost.actionStateId === ActionStateId.LandingSpecial ||
          victimPrevPost.actionStateId === ActionStateId.FallSpecial;
        return {
          reason: "whiff-punish",
          reasonDetail: isUpBLag
            ? "Whiff-punished in Up-B recovery lag"
            : "Whiff-punished during Z-cancel landing lag",
          victimMove: lagMove.move,
          ...spatial,
        };
      }
    }
  }

  // Rule 8: Stuffed Jump Squat (0x014/0x015)
  if (isJumpSquatState(victimPrevPost.actionStateId)) {
    return {
      reason: "stuffed-startup",
      reasonDetail:
        victimPrevPost.actionStateId === ActionStateId.ShieldJumpSquat
          ? "Caught jumping out of shield (jump squat)"
          : "Caught during jump squat",
      ...spatial,
    };
  }

  // Rule 9: Landing Lag — empty landing lag (LandingLight/Heavy) or Up-B LandingSpecial
  // directly on hitFrameIndex - 1 (without a preceding whiffed attack caught by Rule 7).
  if (victimPrevPost.actionStateId === ActionStateId.LandingSpecial) {
    return {
      reason: "landing-lag",
      reasonDetail: "Punished during Up-B landing lag",
      victimMove: "special-hi",
      ...spatial,
    };
  }
  if (isLandingLagActionState(victimPrevPost.actionStateId)) {
    return {
      reason: "landing-lag",
      reasonDetail: "Punished during empty landing lag",
      ...spatial,
    };
  }

  // Rule 10: Ledge Hang / Non-Attack Ledge Getup (CliffCatch/CliffWait/CliffClimb/CliffEscape)
  if (isNonAttackLedgeState(victimPrevPost.actionStateId)) {
    const hanging =
      victimPrevPost.actionStateId === ActionStateId.CliffCatch ||
      victimPrevPost.actionStateId === ActionStateId.CliffWait;
    return {
      reason: "ledge-punish",
      reasonDetail: hanging
        ? "Hit while hanging on ledge"
        : "Punished during ledge getup",
      ...spatial,
    };
  }

  // Rule 11: Tech Chase / Knockdown / Non-Attack Floor Getup
  // (DownAttackD/U are handled earlier in Rule 6 as `getup-attack`.)
  if (
    isTechState(victimPrevPost.actionStateId) ||
    (isDownState(victimPrevPost.actionStateId) &&
      !isGetUpAttackState(victimPrevPost.actionStateId))
  ) {
    const ts = victimPrevPost.actionStateId;
    const reasonDetail = isTechState(ts)
      ? ts === ActionStateId.Tech
        ? "Tech-in-place chased"
        : "Tech roll chased"
      : isProneState(ts)
        ? "Punished after missed tech"
        : "Punished during floor getup";
    return {
      reason: "tech-chase",
      reasonDetail,
      ...spatial,
    };
  }

  // Rule 12: Airborne neutral hit — distinguish active/recent jump (<= 30f without attacking)
  // from immediate post-whiff airborne punishes and longer airborne drift/fall (`air-hit`).
  if (isVictimAirborneAtHit) {
    let recentJump = isJumpActionState(
      victimPrevPost.actionStateId,
      victimPrevPost.characterId,
    );
    if (!recentJump) {
      for (let k = 2; k <= 30; k++) {
        const f = hitFrameIndex - k;
        if (f < 0) break;
        const post = replay.frames[f]?.ports[victimPort]?.state;
        if (!post) break;
        if (
          isHitstunState(post.actionStateId, post.hitstunCounter ?? 0) ||
          isCaptureState(post.actionStateId)
        ) {
          break;
        }
        if (
          classifyActionStateToMove(
            post.actionStateId,
            post.characterId,
            goodName,
          )
        ) {
          break;
        }
        if (
          isJumpActionState(post.actionStateId, post.characterId) ||
          isJumpSquatState(post.actionStateId)
        ) {
          recentJump = true;
          break;
        }
        if (!isPostAirborne(post)) {
          break;
        }
      }
    }

    let towardOpp = 0;
    if (attackerPrevPost) {
      towardOpp =
        Math.sign(attackerPrevPost.positionX - victimPrevPost.positionX) *
        victimPrevPost.velocityX;
    }

    if (recentJump) {
      const reasonDetail =
        towardOpp > 5
          ? "Advancing jump anti-aired"
          : towardOpp < -5
            ? "Retreating jump caught"
            : "Jump intercepted without attacking";
      return {
        reason: "jump-punish",
        reasonDetail,
        ...spatial,
      };
    }

    const postWhiffAirMove = classifyImmediatePostWhiff(
      replay,
      hitFrameIndex,
      victimPort,
      attackerPort,
      goodName,
    );
    if (postWhiffAirMove) {
      return {
        reason: "whiff-punish",
        reasonDetail: "Aerial whiff-punished right after recovery",
        victimMove: postWhiffAirMove,
        ...spatial,
      };
    }

    const reasonDetail =
      towardOpp > 5
        ? "Caught advancing in the air"
        : towardOpp < -5
          ? "Caught retreating in the air"
          : "Caught airborne in neutral";
    return {
      reason: "air-hit",
      reasonDetail,
      ...spatial,
    };
  }

  // Rule 13: Immediate post-whiff grounded punish, otherwise grounded neutral hit / grab.
  const postWhiffMove = classifyImmediatePostWhiff(
    replay,
    hitFrameIndex,
    victimPort,
    attackerPort,
    goodName,
  );
  if (postWhiffMove) {
    return {
      reason: "whiff-punish",
      reasonDetail: "Whiff-punished right after attack recovery",
      victimMove: postWhiffMove,
      ...spatial,
    };
  }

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
  if (!supportsNeutralAnalysis(replay.matchSettings?.stageId)) return events;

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
    isTrade: boolean = false,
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
      reason: isTrade ? "trade" : classification.reason,
      reasonDetail: isTrade
        ? "Simultaneous trade"
        : classification.reasonDetail,
      attackerMove: moveAttr?.move,
      attackerProjectileKind: moveAttr?.projectileKind,
      victimMove: classification.victimMove,
      isReversal: isReversal || undefined,
      victimZone: classification.victimZone,
      victimCornered: classification.victimCornered || undefined,
      firstContactPort: attackerPort,
      winnerPort: isReversal ? attackerPort : null,
      totalHitsA: isTrade || attackerPort === portA ? 1 : 0,
      totalHitsB: isTrade || attackerPort === portB ? 1 : 0,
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
      // We are in True Neutral — check for fresh opening hit/grab (or simultaneous trade)
      if (!inDisadvantage) {
        const aOpened = aHitB || aGrabbedB;
        const bOpened = bHitA || bGrabbedA;
        const prevPostA = replay.frames[i - 1]?.ports[portA]?.state;
        const prevPostB = replay.frames[i - 1]?.ports[portB]?.state;
        const aTookDamage =
          prevPostA !== undefined &&
          postA.damagePercent > prevPostA.damagePercent;
        const bTookDamage =
          prevPostB !== undefined &&
          postB.damagePercent > prevPostB.damagePercent;
        const isSimultaneousTrade =
          (aOpened && (bOpened || aTookDamage)) ||
          (bOpened && (aOpened || bTookDamage));
        if (isSimultaneousTrade) {
          const { winnerPort, loserPort } = resolveTradeWinner(
            replay,
            i,
            portA,
            portB,
            postA,
            postB,
          );
          const winnerGrabbed = winnerPort === portA ? aGrabbedB : bGrabbedA;
          active = openInteraction(
            i,
            frameNumber,
            winnerPort,
            loserPort,
            winnerGrabbed ? "grab" : "attack",
            postA,
            postB,
            false,
            true,
          );
        } else if (aOpened) {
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
        } else if (bOpened) {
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
          // Defender landed a counter-hit. Check whether the defender ALSO took
          // fresh damage on this exact frame (a same-frame trade where only the
          // attacker's comboHitCount incremented).
          const prevVic = replay.frames[i - 1]?.ports[vic]?.state;
          const vicAlsoDamaged =
            prevVic !== undefined &&
            vicPost.damagePercent > prevVic.damagePercent;

          // Only treat a counter-hit as a true reversal when it happened out of
          // disadvantage or a scramble (<= REVERSAL_MAX_ACTIONABLE_FRAMES of
          // mutual non-disadvantage play, or while actively in/exiting an
          // edge-guard or ledge-trap). Otherwise neutral had already settled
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

          if (vicAlsoDamaged && isTrueReversal) {
            // In-exchange simultaneous trade during disadvantage/scramble.
            active.totalHitsA++;
            active.totalHitsB++;
            active.lastHitFrameIndex = i;
            active.consecutiveActionableFrames = 0;
          } else {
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
              const damageAttDealt =
                att === portA ? totalDamageA : totalDamageB;
              const damageVicDealt =
                att === portA ? totalDamageB : totalDamageA;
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

            if (vicAlsoDamaged) {
              // Settled neutral trade: resolve trade winner fairly instead of
              // forcing credit to the counter-hitter.
              const { winnerPort, loserPort } = resolveTradeWinner(
                replay,
                i,
                portA,
                portB,
                postA,
                postB,
              );
              const winnerGrabbed =
                winnerPort === portA ? aGrabbedB : bGrabbedA;
              active = openInteraction(
                i,
                frameNumber,
                winnerPort,
                loserPort,
                winnerGrabbed ? "grab" : "attack",
                postA,
                postB,
                false,
                true,
              );
            } else {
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
            }

            lastACombo = postA.comboHitCount;
            lastBCombo = postB.comboHitCount;
            lastAInCapture = aInCapture;
            lastBInCapture = bInCapture;
            continue;
          }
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
  if (
    opponents.length === 0 ||
    !supportsNeutralAnalysis(replay.matchSettings?.stageId)
  ) {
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
