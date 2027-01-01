import {
  isHitstunState,
  type RecoveryVerdictFrame,
  selectDisplayedInput,
} from "@hopskipnfall/rmgr-analysis/detectors";
import {
  characterSize,
  VARIANT_TO_BASE_ID,
} from "@hopskipnfall/rmgr-analysis/drawing";
export interface RecoveryJumpMark {
  readonly frame: number;
  readonly worldX: number;
  readonly worldY: number;
  readonly jumpsRemaining: number;
}
import type { Camera } from "../../camera.js";
import { getPlaybackFrame } from "../../playbackTimeline.js";
import type { PortIndex, Replay } from "@hopskipnfall/rmgr";
import {
  type BackgroundTheme,
  type CharacterAnimState,
  hexToRgba,
  isTurnState,
  isShieldState,
  isShieldStunState,
  isEggEncasedState,
  getAttackInfo,
  canAngleAttack,
  getFalconSpecialType,
  getPikachuSpecialType,
  getFoxSpecialType,
  getFoxFlightAngle,
  getYoshiSpecialType,
  getDKSpecialType,
  getNessSpecialType,
  getMarioSpecialType,
  getSamusSpecialType,
  getLinkSpecialType,
  shouldDrawLinkSpecial,
  getKirbySpecialType,
  getJigglypuffSpecialType,
  isTechRollState,
  isTechInPlaceState,
  isGroundTechInPlaceState,
  isRollState,
  isGetUpAttackState,
  isLedgeAttackState,
  isSlowLedgeAttackState,
  isTumbleState,
  isDownBoundState,
  isProneState,
  isTauntState,
  isSpecialState,
  isLandingState,
  isLightLandingState,
  isHeavyLandingState,
  isDizzyState,
  isSleepState,
  isClangState,
  isClangRecoilState,
  isIdleState,
  isWalkState,
  isDashOrRunState,
  isDashAttackState,
  isUtiltState,
  isDtiltState,
  isDsmashState,
  isFsmashState,
  isUsmashState,
  isCrouchState,
  isJumpSquatState,
  isShieldDropState,
  isShieldBreakFlyState,
  isVulnerableStunState,
  isReviveState,
  isQuickAttackLandingState,
  isTeeterState,
  isPikachuCharacter,
  isFalconCharacter,
  isMarioCharacter,
  isLuigiCharacter,
  isKirbyCharacter,
  isJigglypuffCharacter,
  isFoxCharacter,
  isYoshiCharacter,
  isYoshiShieldInvincibleState,
  isDonkeyKongCharacter,
  isLinkCharacter,
  isNessCharacter,
  isSamusCharacter,
  isBowserCharacter,
  getStartNameAlpha,
} from "../common/index.js";
import {
  getPlayerColor,
  PORT_LABELS,
  MAIN_PLAYER_COLOR,
  OPPONENT_COLOR,
} from "../../players.js";
import { actionStateName } from "../../lookups.js";
import {
  drawShieldBubble,
  drawShieldBreakPop,
  SHIELD_BREAK_POP_FRAMES,
} from "./shieldRenderer.js";
import {
  drawDizzyStars,
  drawSleepZzz,
  drawTumbleAura,
  drawMissedTechBounce,
  drawTechBreakfall,
  drawTechRollSpeedLines,
} from "./statusAuras.js";
import {
  drawPlayerNameTag,
  drawPlayerStateInfo,
  drawRecoveryJumpCount,
  drawChargeMeter,
} from "./hudRenderer.js";
import { drawAttackArc, type AttackPoseBounds } from "./attackArc.js";
import { launchedBodyTurn } from "./launchedBodyTurn.js";
import { drawYoshiEggShell } from "./yoshiEgg.js";
import {
  drawCharacterSkeleton,
  drawHeldOutlines,
  skeletonHeight,
} from "./skeleton.js";
import {
  getCharacterSkeleton,
  getArtPose,
  getSkeletonModePose,
  hasArtPoseForState,
  REMIX_ART_IDS,
  type CharacterSkeleton,
} from "./skeletonPose.js";
import { getAttackAnimationAngle } from "./attackAnimation.js";
import {
  drawPikachuPolygons,
  drawFalconPolygons,
  drawMarioPolygons,
  drawLuigiPolygons,
  drawKirbyPolygons,
  drawJigglypuffPolygons,
  drawFoxPolygons,
  drawYoshiPolygons,
  drawDonkeyKongPolygons,
  drawLinkPolygons,
  drawNessPolygons,
  drawSamusPolygons,
} from "../../characters/original/index.js";
import {
  drawBowserPolygons,
  drawFalcoPolygons,
  drawGanondorfPolygons,
  drawYoungLinkPolygons,
  drawDrMarioPolygons,
  drawWarioPolygons,
  drawDarkSamusPolygons,
  drawLucasPolygons,
  drawGigaBowserPolygons,
  drawMarthPolygons,
  drawRoyPolygons,
  drawMewtwoPolygons,
  drawSheikPolygons,
  drawPeachPolygons,
  drawSonicPolygons,
  drawSuperSonicPolygons,
  drawWolfPolygons,
  drawDededePolygons,
  drawBanjoPolygons,
  drawCrashPolygons,
  drawConkerPolygons,
  drawSandbagPolygons,
  drawPianoPolygons,
  drawMarinaPolygons,
  drawGoemonPolygons,
  drawPeppyPolygons,
  drawSlippyPolygons,
  drawMetalLuigiPolygons,
  drawDrLuigiPolygons,
  drawEbisumaruPolygons,
  drawDragonKingPolygons,
  drawLankyKongPolygons,
} from "../../characters/remix/index.js";
import {
  drawFalconSpecial,
  drawPikachuSpecial,
  drawFoxSpecial,
  drawYoshiSpecial,
  drawDKSpecial,
  drawNessSpecial,
  drawMarioSpecial,
  drawSamusSpecial,
  drawLinkSpecial,
  drawKirbySpecial,
  drawJigglypuffSpecial,
  DK_GIANT_PUNCH_STRIKE_START_FRAME,
  DK_WINDUP_SPIN_SPEED,
  type FalconSpecialAnchor,
  type DKSpecialAnchor,
} from "../../characters/specials/index.js";
import {
  createSilhouetteContext,
  getComboEscapeSilhouetteColors,
  getHitstunSilhouetteColors,
  getInvincibleSilhouetteColors,
  getClangSilhouetteColors,
  drawComboEscapeTextCallout,
  drawInvincibleSparkles,
} from "./comboEscapeGapRenderer.js";
import {
  drawReviveCloud,
  drawReviveCloudDissipating,
  CLOUD_DISSIPATE_FRAMES,
} from "./reviveCloud.js";

export interface ReviveCloudExit {
  exitFrame: number;
  worldX: number;
  worldY: number;
  characterId: number;
}

export interface ShieldBreakEvent {
  startFrame: number;
  worldX: number;
  worldY: number;
  characterId: number;
}

/**
 * Returns true if the character is currently in an invulnerable or invincible state:
 * - hurtboxState 2 (invincible) or 3 (intangible / invulnerable): dodges, rolls, ledge grab intangibility, tech, etc.
 * - specialHitStatus 2 (respawn invincibility) or 3 (wall-bounce, egg trap)
 * - isReviveState (on the revival angel platform)
 * - within the 120-frame spawn invulnerability window post-revive drop in schema 1 replays
 */
export function isInvincibleOrInvulnerable(
  post: {
    actionStateId: number;
    characterId?: number;
    actionFrameCounter?: number;
    hurtboxState?: number;
    specialHitStatus?: number;
  },
  framesSinceReviveExit?: number,
): boolean {
  if (post.hurtboxState === 2 || post.hurtboxState === 3) return true;
  if (post.specialHitStatus === 2 || post.specialHitStatus === 3) return true;
  if (isReviveState(post.actionStateId)) return true;
  if (
    isYoshiShieldInvincibleState(
      post.characterId,
      post.actionStateId,
      post.actionFrameCounter,
    )
  ) {
    return true;
  }
  if (
    post.specialHitStatus === undefined &&
    framesSinceReviveExit !== undefined &&
    framesSinceReviveExit >= 0 &&
    framesSinceReviveExit < 120
  ) {
    return true;
  }
  return false;
}

function supportsArtAttackPose(characterId: number): boolean {
  return (
    REMIX_ART_IDS.has(characterId) ||
    isMarioCharacter(characterId) ||
    isFoxCharacter(characterId) ||
    isDonkeyKongCharacter(characterId) ||
    isSamusCharacter(characterId) ||
    isLuigiCharacter(characterId) ||
    isLinkCharacter(characterId) ||
    isYoshiCharacter(characterId) ||
    isFalconCharacter(characterId) ||
    isKirbyCharacter(characterId) ||
    isPikachuCharacter(characterId) ||
    isJigglypuffCharacter(characterId) ||
    isNessCharacter(characterId)
  );
}

function computeAttackPoseBounds(
  joints: CharacterSkeleton,
  x: number,
  y: number,
  centerY: number,
  worldUnit: number,
  effectiveDir: number,
  characterId: number,
): AttackPoseBounds | null {
  if (joints.length === 0) return null;
  const standingCenterWorldY = worldUnit > 0 ? (y - centerY) / worldUnit : 0;
  // Sandbag (0x3c) has only 5 centerline spine joints inside a thick cylindrical sack
  // (~176u half-width) with no arms; pad horizontal extents so gloves and dash waves
  // sit cleanly in front of its body instead of overlapping its face.
  const bodyPad = characterId === 0x3c ? 185 : 0;
  const grabPad = characterId === 0x3c ? 265 : 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumX = 0;
  let sumY = 0;
  let frontTip = joints[0]!;
  let reachForward = 0;
  let reachBack = 0;
  let reachUp = 0;
  let reachDown = 0;
  let maxFrontX = 0;
  let maxBackX = 0;

  for (const joint of joints) {
    if (joint.x < minX) minX = joint.x;
    if (joint.x > maxX) {
      maxX = joint.x;
      frontTip = joint;
    }
    if (joint.y < minY) minY = joint.y;
    if (joint.y > maxY) maxY = joint.y;
    sumX += joint.x;
    sumY += joint.y;

    const dy = joint.y - standingCenterWorldY;
    const dist = Math.hypot(joint.x, dy);
    if (joint.x > 0) {
      if (dist > reachForward) reachForward = dist;
      if (joint.x > maxFrontX) maxFrontX = joint.x;
    } else if (joint.x < 0) {
      if (dist > reachBack) reachBack = dist;
      if (-joint.x > maxBackX) maxBackX = -joint.x;
    }
    if (dy > 0 && dist > reachUp) reachUp = dist;
    if (dy < 0 && dist > reachDown) reachDown = dist;
  }

  // Blend bounding-box midpoint with joint centroid so the circle stays centered on the
  // fighter's body without being pulled off-center by a single long tail/ear joint or dense limbs.
  const bboxCx = (minX + maxX) / 2;
  const bboxCy = (minY + maxY) / 2;
  const avgX = sumX / joints.length;
  const avgY = sumY / joints.length;
  const cx = 0.5 * bboxCx + 0.5 * avgX;
  const cy = 0.5 * bboxCy + 0.5 * avgY;

  const dists = joints
    .map((joint) => Math.hypot(joint.x - cx, joint.y - cy))
    .sort((a, b) => a - b);
  const p85 = dists[Math.floor((dists.length - 1) * 0.85)]!;
  // Using the second-farthest joint wraps outstretched bilateral limbs (e.g. Crash's
  // spinning arms or Ganondorf's kick) without exploding on a single long sword tip.
  const secondFarthest = dists[Math.max(0, dists.length - 2)]!;

  const frontParent =
    frontTip.parent >= 0 ? joints[frontTip.parent]! : frontTip;
  // Many fighters' *_hand_tip joints droop vertically below the wrist/fist joint
  // (e.g. DK jab1 l_hand_tip drops 142u below l_hand). Taking the higher of tip
  // and parent keeps the jab glove aligned with the outstretched punching arm.
  const frontTipWorldY = Math.max(frontTip.y, frontParent.y);

  // For grab gloves, ignore low foot/toe joints that stick out ahead of tucked
  // holding hands (e.g. Fox/DK/Falcon GrabPull/GrabWait) by filtering to the
  // upper body (y >= 28% of pose top).
  const grabMinY = maxY * 0.28;
  let grabTip = frontTip;
  let hasGrabTip = false;
  for (const joint of joints) {
    if (joint.y >= grabMinY && (!hasGrabTip || joint.x > grabTip.x)) {
      grabTip = joint;
      hasGrabTip = true;
    }
  }
  const grabParent = grabTip.parent >= 0 ? joints[grabTip.parent]! : grabTip;
  const grabTipWorldY = Math.max(grabTip.y, grabParent.y);

  return {
    centerX: x + effectiveDir * cx * worldUnit,
    centerY: y - cy * worldUnit,
    bodyRadius: Math.max(p85 * 0.85, secondFarthest * 0.82) * worldUnit,
    frontTipX: x + effectiveDir * (frontTip.x + bodyPad) * worldUnit,
    frontTipY: y - frontTipWorldY * worldUnit,
    grabTipX: x + effectiveDir * (grabTip.x + grabPad) * worldUnit,
    grabTipY: y - grabTipWorldY * worldUnit,
    reachForward: (reachForward + bodyPad) * worldUnit,
    reachBack: (reachBack + bodyPad) * worldUnit,
    reachUp: reachUp * worldUnit,
    reachDown: reachDown * worldUnit,
    maxFrontX: (maxFrontX + bodyPad) * worldUnit,
    maxBackX: (maxBackX + bodyPad) * worldUnit,
  };
}

function computeFalconSpecialAnchor(
  joints: CharacterSkeleton | null,
  isPosed: boolean,
  x: number,
  y: number,
  worldUnit: number,
  effectiveDir: number,
): FalconSpecialAnchor | null {
  if (!joints || joints.length !== 21) return null;
  const rSh = joints[9]!;
  const rHand = joints[11]!;
  const rTip = joints[12]!;
  const shoulderX = x + effectiveDir * rSh.x * worldUnit;
  const shoulderY = y - rSh.y * worldUnit;
  const handX = x + effectiveDir * rHand.x * worldUnit;
  const handY = y - rHand.y * worldUnit;
  if (!isPosed) {
    return { shoulderX, shoulderY, fistX: handX, fistY: handY, isPosed: false };
  }
  const tipX = x + effectiveDir * rTip.x * worldUnit;
  const tipY = y - rTip.y * worldUnit;
  const dx = tipX - handX;
  const dy = tipY - handY;
  const tipLen = Math.hypot(dx, dy);
  const fistX =
    tipLen > 6 * worldUnit
      ? handX + (dx / tipLen) * Math.min(tipLen * 0.5, 22 * worldUnit)
      : handX;
  const fistY =
    tipLen > 6 * worldUnit
      ? handY + (dy / tipLen) * Math.min(tipLen * 0.5, 22 * worldUnit)
      : handY;
  return { shoulderX, shoulderY, fistX, fistY, isPosed: true };
}

function computeDKSpecialAnchor(
  joints: CharacterSkeleton | null,
  isPosed: boolean,
  actionStateId: number,
  actionFrameCounter: number,
  x: number,
  y: number,
  worldUnit: number,
  effectiveDir: number,
): DKSpecialAnchor | null {
  if (!joints || joints.length !== 21) return null;
  const rSh = joints[9]!;
  const rElb = joints[10]!;
  const rHand = joints[11]!;
  const rTip = joints[12]!;
  const pivotX = x + effectiveDir * rSh.x * worldUnit;
  const pivotY = y - rSh.y * worldUnit;
  const elbX = x + effectiveDir * rElb.x * worldUnit;
  const elbY = y - rElb.y * worldUnit;
  const handX = x + effectiveDir * rHand.x * worldUnit;
  const handY = y - rHand.y * worldUnit;
  const tipX = x + effectiveDir * rTip.x * worldUnit;
  const tipY = y - rTip.y * worldUnit;

  // Match drawDkAttackPose's arm endpoint (hand + foreDir * fistExt)
  const fdx = handX - elbX;
  const fdy = handY - elbY;
  const fLen = Math.hypot(fdx, fdy);
  const fDirX = fLen > 1e-4 ? fdx / fLen : effectiveDir >= 0 ? 1 : -1;
  const fDirY = fLen > 1e-4 ? fdy / fLen : 0;
  const tipLen = Math.hypot(tipX - handX, tipY - handY);
  const fistExt =
    tipLen > 16 * worldUnit
      ? Math.min(tipLen * 0.65, 72 * worldUnit)
      : 34 * worldUnit;
  const endX = handX + fDirX * fistExt;
  const endY = handY + fDirY * fistExt;

  if (actionStateId === 0xe0 || actionStateId === 0xe1) {
    if (isPosed) {
      // Track DK's real right arm rotated in drawDkAttackPose
      const spinAngle =
        -effectiveDir * actionFrameCounter * DK_WINDUP_SPIN_SPEED;
      const c = Math.cos(spinAngle);
      const s = Math.sin(spinAngle);
      const vx = endX - pivotX;
      const vy = endY - pivotY;
      return {
        pivotX,
        pivotY,
        fistX: pivotX + vx * c - vy * s,
        fistY: pivotY + vx * s + vy * c,
        armRadius: Math.hypot(vx, vy),
      };
    }
  }

  if (actionStateId === 0xde || actionStateId === 0xdf || !isPosed) {
    if (actionStateId >= 0xde && actionStateId <= 0xe1) {
      const armRadius = Math.hypot(handX - pivotX, handY - pivotY) * 0.85;
      const rotAngle = -actionFrameCounter * DK_WINDUP_SPIN_SPEED;
      const dir = effectiveDir >= 0 ? 1 : -1;
      return {
        pivotX,
        pivotY,
        fistX: pivotX + dir * Math.cos(rotAngle) * armRadius,
        fistY: pivotY + Math.sin(rotAngle) * armRadius,
        armRadius,
      };
    }
    // Pre-strike startup on 0xe2..0xe5 before DK's punch pose activates at frame 9
    if (actionFrameCounter < DK_GIANT_PUNCH_STRIKE_START_FRAME) {
      return { pivotX, pivotY, fistX: pivotX, fistY: pivotY };
    }
    // Unposed fighters (e.g. Giant DK 0x1a) fall back to the forward haymaker offset
    return null;
  }

  // Active Giant Punch release (0xe2..0xe5, frames 9+): align to DK's outstretched right fist
  return { pivotX, pivotY, fistX: endX, fistY: endY };
}

function resolveArtIdleSkeleton(
  characterId: number,
  goodName?: string,
): CharacterSkeleton | null {
  // Polygon Luigi (0x12), Polygon Falcon (0x15), and Remix polygons (0x4d..0x60)
  // can have different joint counts or orders in IDLE_SKELETONS than the base
  // fighter whose polygon drawing function renders them.
  const lookupId =
    characterId === 0x12
      ? 0x04
      : characterId === 0x15
        ? 0x07
        : characterId >= 0x4d && characterId <= 0x60
          ? (VARIANT_TO_BASE_ID[characterId] ?? characterId)
          : characterId;
  return getCharacterSkeleton(lookupId, goodName);
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  rawBackgroundTheme: BackgroundTheme,
  isLight: boolean,
  getCharacterIconImage: (characterId: number) => HTMLImageElement | null,
  getFramesSinceSpawn: (replay: Replay, frameIndex: number) => number,
  getMostRecentRecoveryJump: (
    replay: Replay,
    port: PortIndex,
    frameIndex: number,
  ) => RecoveryJumpMark | null,
  camera: Camera,
  port: PortIndex,
  post: {
    positionX: number;
    positionY: number;
    facingDirection: 1 | -1;
    damagePercent: number;
    characterId: number;
    actionStateId: number;
    actionFrameCounter: number;
    hurtboxState?: number;
    specialHitStatus?: number;
    comboHitCount?: number;
    hitstunCounter?: number;
    stocksRemaining: number;
    jumpsRemaining: number;
    characterSpecific?: number;
    shieldHealth?: number;
    knockbackResist?: number;
  },
  perspectivePort?: PortIndex | null,
  replay?: Replay | null,
  frameIndex?: number,
  isPaused?: boolean,
  recoveryVerdict?: RecoveryVerdictFrame | null,
  suppressPauseHud?: boolean,
  comboEscapeState?: {
    isActionableFrame: boolean;
    actionableFrameCount: number;
    fadeAlpha: number;
    anchorWorldX?: number;
    anchorWorldY?: number;
    anchorFacingRight?: boolean;
  } | null,
  getMostRecentReviveExit?: (
    replay: Replay,
    port: PortIndex,
    frameIndex: number,
  ) => ReviveCloudExit | null,
  getMostRecentShieldBreak?: (
    replay: Replay,
    port: PortIndex,
    frameIndex: number,
  ) => ShieldBreakEvent | null,
  skeletonModeEnabled?: boolean,
  animationModeEnabled?: boolean,
  /** Leave out text and HUD, as inside the off-screen magnifying glass. */
  worldOnly?: boolean,
  holdAttackPoseUntilEnd?: boolean,
  portHud = false,
  labelScale = 1,
): void {
  // In daylight mode on mountain (cherry tree) theme, fighters are illuminated with
  // standard daylight colors rather than nocturnal moonlit skins.
  const backgroundTheme: BackgroundTheme =
    rawBackgroundTheme === "mountain" && isLight ? "grid" : rawBackgroundTheme;

  // positionY is the character's foot position, not their center - Teeter
  // samples land exactly on platform surface Y (see stageGeometry.ts), so
  // the marker's bottom edge (not its middle) belongs at y.
  const { x, y } = camera.worldToScreen(post.positionX, post.positionY);
  const color = getPlayerColor(port, perspectivePort);
  const goodName = replay?.header?.goodName;
  const size = characterSize(post.characterId, goodName);
  const worldUnit = camera.worldLengthToScreen(1);
  const idleSkeleton = resolveArtIdleSkeleton(post.characterId, goodName);
  const crouching = isCrouchState(post.actionStateId);
  const heightPx = camera.worldLengthToScreen(
    size.height * (crouching ? 0.5 : 1.0),
  );
  const halfWidth = camera.worldLengthToScreen(size.width) / 2;
  const centerY = y - heightPx / 2;
  const topY = y - heightPx;
  const noseY = centerY;

  const standingSkeleton = getCharacterSkeleton(post.characterId, goodName);
  const skeletonPose =
    skeletonModeEnabled && !isEggEncasedState(post.actionStateId)
      ? getSkeletonModePose(post, replay?.header?.goodName)
      : null;
  const skeleton = skeletonPose?.joints ?? null;
  const heldGun = skeletonPose?.heldGun;
  const skeletonPx = skeleton
    ? camera.worldLengthToScreen(skeletonHeight(skeleton))
    : 0;

  // Normal-art poses (all 12 original fighters: attacks, Fox blaster, ledge hangs,
  // grabs, holding, being held, throws, and specials). Whole-action poses have
  // activeFrames === null, so compare joints against the standing skeleton instead.
  // Backward jump states share the forward pose drawing, and Run (0x10) holds one
  // steady stride instead of alternating between two run poses, for legibility.
  const artPoseLookupId =
    post.actionStateId === 0x17
      ? 0x16
      : post.actionStateId === 0x19
        ? 0x18
        : post.actionStateId;
  const artPoseLookupFrame =
    artPoseLookupId === 0x10 ? 0 : post.actionFrameCounter;
  const artPose =
    !skeletonModeEnabled &&
    !isEggEncasedState(post.actionStateId) &&
    supportsArtAttackPose(post.characterId)
      ? getArtPose(
          artPoseLookupId === post.actionStateId &&
            artPoseLookupFrame === post.actionFrameCounter
            ? post
            : {
                ...post,
                actionStateId: artPoseLookupId,
                actionFrameCounter: artPoseLookupFrame,
              },
          goodName,
          holdAttackPoseUntilEnd,
        )
      : null;
  const isArtPose = Boolean(artPose && artPose.joints !== standingSkeleton);
  const artPoseJoints = isArtPose ? artPose!.joints : idleSkeleton;
  const artPoseStateId = isArtPose ? artPoseLookupId : undefined;

  // Smooth 3D-like yaw rotation around the vertical axis during turnaround (0 -> pi radians)
  // Every frame within the turn state is an intermediate distorted phase between +100% and -100%.
  // Frame 0: ~90% (initial turn inward) ... Midway: 0% (edge-on) ... Last Turn frame: ~90% (finishing turn) ... Next state: 100%
  let effectiveDir = post.facingDirection;
  let posedTurnYawScale: number | null = null;
  if (isTurnState(post.actionStateId) && !skeleton) {
    const turnTotalFrames = post.actionStateId === 0x013 ? 5 : 6;
    const progress = Math.min(
      1,
      Math.max(0, (post.actionFrameCounter + 1) / (turnTotalFrames + 1)),
    );
    const turnScale = Math.cos(progress * Math.PI);
    const signedScale =
      post.actionStateId === 0x012 && post.actionFrameCounter >= 5
        ? Math.abs(turnScale)
        : turnScale;
    if (isArtPose) {
      // Apply the 3D yaw flip on standing Turn (0x12), clamping away from 0 so posed art
      // never collapses to a zero-width sliver. TurnRun (0x13) already switches between
      // pre-flip and post-flip poses when facingDirection flips in the engine.
      if (post.actionStateId === 0x012) {
        const sign = signedScale < 0 ? -1 : 1;
        posedTurnYawScale = sign * Math.max(0.12, Math.abs(signedScale));
      }
    } else {
      effectiveDir = post.facingDirection * signedScale;
    }
  }
  const facingRight = effectiveDir >= 0;

  const hasPosedBlasterGun = Boolean(
    isArtPose && artPose?.heldGun !== undefined,
  );
  const artPosePx =
    isArtPose && artPose
      ? camera.worldLengthToScreen(skeletonHeight(artPose.joints))
      : 0;

  // Default label vertical position is generously above the character model
  let labelY = topY - 18;
  // A skeleton or posed drawing is drawn at true size, which can be taller than the art's box.
  if (skeleton) labelY = Math.min(labelY, y - skeletonPx - 18);
  else if (isArtPose) labelY = Math.min(labelY, y - artPosePx - 18);

  // Check shield state for label vertical offset
  const shielding = isShieldState(post.actionStateId);
  const shieldStun = isShieldStunState(post.actionStateId);
  if (shielding) {
    const health = post.shieldHealth !== undefined ? post.shieldHealth : 55;
    const healthRatio = Math.max(0, Math.min(1, health / 55));
    const radiusScale = 0.48 + 0.52 * healthRatio;
    const shieldRadius =
      (Math.max(halfWidth * 1.35, heightPx * 0.58) + 3) * radiusScale;
    labelY = Math.min(labelY, centerY - shieldRadius - (isPaused ? 30 : 16));
  }

  // Check attacks and specials for label offsets and rendering
  const attack = getAttackInfo(post.actionStateId, post.characterId);
  if (attack) {
    if (
      attack.type !== "getup-attack" &&
      (attack.direction === "up" || attack.direction === "neutral")
    ) {
      const baseRadius = Math.max(halfWidth, heightPx * 0.5);
      const topRadius =
        attack.type === "smash" ? baseRadius * 2.2 : baseRadius * 1.55;
      labelY = Math.min(labelY, centerY - topRadius - 16);
    }
  }

  const falconSpecial = getFalconSpecialType(
    post.characterId,
    post.actionStateId,
  );
  if (falconSpecial === "dive_reach" || falconSpecial === "dive_explosion") {
    labelY = Math.min(labelY, centerY - heightPx * 0.85 - 16);
  }

  const pikaSpecial = getPikachuSpecialType(
    post.characterId,
    post.actionStateId,
  );

  const foxSpecial = getFoxSpecialType(post.characterId, post.actionStateId);
  const flightAngle =
    foxSpecial === "firefox_fly"
      ? getFoxFlightAngle(replay, frameIndex, port, post)
      : null;
  if (
    foxSpecial === "shine_start" ||
    foxSpecial === "shine_loop" ||
    foxSpecial === "shine_hit" ||
    foxSpecial === "shine_end" ||
    foxSpecial === "firefox_charge"
  ) {
    labelY = Math.min(labelY, centerY - heightPx * 0.85 - 16);
  }

  const yoshiSpecial = getYoshiSpecialType(
    post.characterId,
    post.actionStateId,
  );

  const dkSpecial = getDKSpecialType(post.characterId, post.actionStateId);

  const nessSpecial = getNessSpecialType(post.characterId, post.actionStateId);
  if (nessSpecial === "pk_thunder_charge" || nessSpecial === "psi_magnet") {
    labelY = Math.min(labelY, centerY - heightPx * 0.9 - 16);
  }

  const marioSpecial = getMarioSpecialType(
    post.characterId,
    post.actionStateId,
  );

  const samusSpecial = getSamusSpecialType(
    post.characterId,
    post.actionStateId,
  );
  if (samusSpecial === "screw_attack") {
    labelY = Math.min(labelY, centerY - heightPx * 0.85 - 16);
  }

  const linkSpecial = getLinkSpecialType(post.characterId, post.actionStateId);
  if (linkSpecial === "spin_attack") {
    labelY = Math.min(labelY, centerY - heightPx * 0.85 - 16);
  }

  const kirbySpecial = getKirbySpecialType(
    post.characterId,
    post.actionStateId,
  );

  const puffSpecial = getJigglypuffSpecialType(
    post.characterId,
    post.actionStateId,
  );
  if (puffSpecial === "sing" || puffSpecial === "rest") {
    labelY = Math.min(labelY, centerY - heightPx * 0.85 - 16);
  }

  const isTechRoll = isTechRollState(post.actionStateId);
  const isTechInPlace = isTechInPlaceState(post.actionStateId);
  const isRoll = isRollState(post.actionStateId);
  const isTumble = isTumbleState(post.actionStateId);
  const isDownBound = isDownBoundState(post.actionStateId);
  const isProne = isProneState(post.actionStateId);
  const isGetUpAttack = isGetUpAttackState(post.actionStateId);
  const isLedgeAttack = isLedgeAttackState(post.actionStateId);
  const isInvulnerable =
    (isRoll || isTechInPlace || isProne) && post.hurtboxState === 0x03;

  const taunting = isTauntState(post.actionStateId);
  let triangleColor = color;

  if (taunting) {
    // Smoothly cycle through colors across the rainbow spectrum
    const hue = (post.actionFrameCounter * 10) % 360;
    triangleColor = `hsl(${hue}, 85%, 55%)`;
  } else if (isTechRoll) {
    // High-speed cyan/teal ghost appearance for tech roll
    triangleColor = hexToRgba("#06b6d4", 0.5);
  } else if (isRoll) {
    // Ethereal / semi-translucent ghost appearance for the entire roll state
    triangleColor = hexToRgba(color, 0.45);
  }

  const inHitstun = isHitstunState(
    post.actionStateId,
    post.hitstunCounter ?? 0,
  );
  const inCombo = inHitstun || (post.comboHitCount ?? 0) > 0;
  const comboHits = inHitstun ? (post.comboHitCount ?? 0) : 0;
  const isSpecial = isSpecialState(post.actionStateId);
  const isLanding = isLandingState(post.actionStateId);
  const isLightLanding = isLightLandingState(post.actionStateId);
  const isHeavyLanding = isHeavyLandingState(post.actionStateId);
  const isSpecialLandingLag =
    isPikachuCharacter(post.characterId) &&
    isQuickAttackLandingState(post.actionStateId);
  const isDizzy = isDizzyState(post.actionStateId);
  const isSleep = isSleepState(post.actionStateId);
  const isClang = isClangState(post.actionStateId);
  const isClangRecoil = isClangRecoilState(post.actionStateId);
  const isJumpSquat = isJumpSquatState(post.actionStateId);
  const isShieldDrop = isShieldDropState(post.actionStateId);
  const isOpponent =
    perspectivePort !== null &&
    perspectivePort !== undefined &&
    port !== perspectivePort;

  // A get-up attack's skeleton or posed drawing stands at true height, so its label stays above it.
  const posed =
    isArtPose || (skeleton !== null && skeleton !== standingSkeleton);
  if (isProne || (isGetUpAttack && !skeleton && !isArtPose)) {
    labelY = y - 28;
  } else if (
    !posed &&
    isGroundTechInPlaceState(post.actionStateId) &&
    post.actionFrameCounter <= 10
  ) {
    const t = Math.min(1.0, post.actionFrameCounter / 10);
    labelY = (y - 28) * (1 - t) + labelY * t;
  } else if (isDashAttackState(post.actionStateId)) {
    labelY = labelY + 6;
  } else if (
    isDtiltState(post.actionStateId) ||
    isDsmashState(post.actionStateId)
  ) {
    labelY = labelY + 8;
  } else if (isDizzy) {
    labelY = Math.min(labelY, topY - 36);
  }

  const hasYoshiSuperArmor =
    isYoshiCharacter(post.characterId) &&
    (post.knockbackResist !== undefined
      ? post.knockbackResist > 0
      : post.actionStateId === 0x018 || post.actionStateId === 0x019);

  const animState: CharacterAnimState = {
    taunting,
    inCombo,
    isRoll,
    isTechRoll,
    isTechInPlace,
    isTumble,
    isProne,
    isDownBound,
    isInvulnerable,
    isSpecial,
    isLanding: isLanding || isSpecialLandingLag,
    isHeavyLanding: isHeavyLanding || isSpecialLandingLag,
    isDizzy,
    isSleep,
    isOpponent,
    actionFrameCounter: post.actionFrameCounter,
    isSuperArmor: hasYoshiSuperArmor,
    animationEnabled: animationModeEnabled,
    isUtilt: isUtiltState(post.actionStateId),
  };

  // Revival Cloud Platform: fighter stands on a fluffy cumulus cloud during Revive1 (0x007), Revive2 (0x008), and ReviveWait (0x009).
  // When departing, the cloud dissipates at the platform world position over CLOUD_DISSIPATE_FRAMES.
  let framesSinceReviveExit: number | undefined;
  if (isReviveState(post.actionStateId)) {
    drawReviveCloud(ctx, x, y, halfWidth, post.actionFrameCounter, isLight);
  } else if (replay && frameIndex !== undefined && getMostRecentReviveExit) {
    const exit = getMostRecentReviveExit(replay, port, frameIndex);
    if (exit) {
      framesSinceReviveExit = frameIndex - exit.exitFrame;
      if (
        framesSinceReviveExit >= 0 &&
        framesSinceReviveExit < CLOUD_DISSIPATE_FRAMES
      ) {
        const cloudScreen = camera.worldToScreen(exit.worldX, exit.worldY);
        const cloudSize = characterSize(
          exit.characterId,
          replay?.header?.goodName,
        );
        const cloudHalfWidth = camera.worldLengthToScreen(cloudSize.width) / 2;
        drawReviveCloudDissipating(
          ctx,
          cloudScreen.x,
          cloudScreen.y,
          cloudHalfWidth,
          framesSinceReviveExit,
          isLight,
        );
      }
    }
  }

  ctx.save();
  if (skeleton || isArtPose) {
    // A skeleton or posed drawing shows true proportions at the tracked position, so it takes
    // the game's own turning of the whole body when launched, plus the teeter sway and
    // turnaround 3D yaw flip in normal art mode.
    const turn = launchedBodyTurn(post, port, replay, frameIndex);
    if (turn !== 0) {
      const pelvis = (skeleton ?? artPoseJoints)![0]!;
      const pivotX = x + effectiveDir * pelvis.x * worldUnit;
      const pivotY = y - pelvis.y * worldUnit;
      ctx.translate(pivotX, pivotY);
      ctx.rotate(turn);
      ctx.translate(-pivotX, -pivotY);
    }
    if (!skeleton && isTeeterState(post.actionStateId)) {
      const teeterAngle = Math.sin(post.actionFrameCounter * 0.28) * 0.14;
      ctx.translate(x, y);
      ctx.rotate(teeterAngle);
      ctx.translate(-x, -y);
    }
    if (!skeleton && posedTurnYawScale !== null) {
      ctx.translate(x, y);
      ctx.scale(posedTurnYawScale, 1);
      ctx.translate(-x, -y);
    }
  } else if (isDizzy) {
    // Exaggerated dizzy swaying / reeling from side to side around the feet pivot (x, y)
    // Classic Smash 64 FuraFura staggering motion
    const swayPeriod = 0.16;
    const swayAngle = Math.sin(post.actionFrameCounter * swayPeriod) * 0.18; // ~10.3 deg sway
    const swayX =
      Math.sin(post.actionFrameCounter * swayPeriod) * (halfWidth * 0.25);
    ctx.translate(x + swayX, y);
    ctx.rotate(swayAngle);
    ctx.translate(-x, -y);
  } else if (isSleep) {
    // Gentle breathing rhythmic bobbing while asleep
    const sleepBobY = Math.sin(post.actionFrameCounter * 0.08) * 2;
    ctx.translate(0, sleepBobY);
  } else if (isClang) {
    // Hitlag clash impact: 1-2px horizontal shudder and sharp backward recoil tilt
    const dir = facingRight ? 1 : -1;
    const shudderX = (post.actionFrameCounter % 2 === 0 ? 1 : -1) * 1.6 * dir;
    ctx.translate(x + shudderX, y);
    ctx.rotate(-dir * 0.16);
    ctx.translate(-x, -y);
  } else if (isClangRecoil) {
    // Backward recoil stagger that peaks on impact and eases upright as clang lag ends
    const dir = facingRight ? 1 : -1;
    const recoilStrength = Math.max(0.28, 1 - post.actionFrameCounter / 24);
    const staggerX = -dir * halfWidth * 0.14 * recoilStrength;
    ctx.translate(x + staggerX, y);
    ctx.rotate(-dir * 0.24 * recoilStrength);
    ctx.translate(-x, -y);
  } else if (isTumble) {
    // Dynamic cartwheel spin during tumble reeling
    const spinSpeed = 0.22;
    const spinAngle =
      post.actionFrameCounter * spinSpeed * (facingRight ? 1 : -1);
    ctx.translate(x, centerY);
    ctx.rotate(spinAngle);
    ctx.translate(-x, -centerY);
  } else if (isGroundTechInPlaceState(post.actionStateId)) {
    // Ground tech in place (0x051):
    // 3-phase breakfall recovery:
    // Phase 1 (f = 0..5): Impact absorption / slap flat against stage floor
    // Phase 2 (f = 6..13): Dynamic kip-up pop, snapping feet under with upward hop & stretch
    // Phase 3 (f = 14..20): Landing settle back into neutral standing stance
    const f = post.actionFrameCounter;
    let scaleX: number;
    let scaleY: number;
    let hopY: number;
    let tilt: number;
    const dir = facingRight ? 1 : -1;

    if (f <= 5) {
      // Floor impact slap: flat against floor
      const progress = f / 5;
      scaleY = 0.38 + 0.12 * progress; // 0.38 -> 0.50
      scaleX = 1.38 - 0.12 * progress; // 1.38 -> 1.26
      hopY = 0;
      tilt = dir * 0.08 * (1 - progress * 0.5);
    } else if (f <= 13) {
      // Explosive kip-up / spring off the deck
      const t = (f - 5) / 8; // 0 -> 1
      const ease = Math.sin(t * (Math.PI / 2));
      scaleY = 0.5 + 0.58 * ease; // 0.50 -> 1.08
      scaleX = 1.26 - 0.32 * ease; // 1.26 -> 0.94
      hopY = -Math.sin(t * Math.PI) * Math.min(6, heightPx * 0.1);
      tilt = dir * 0.04 * (1 - t);
    } else {
      // Settle from kip-up into stance (f >= 14)
      const t = Math.min(1.0, (f - 13) / 7); // 0 -> 1
      scaleY = 1.08 - 0.08 * t; // 1.08 -> 1.0
      scaleX = 0.94 + 0.06 * t; // 0.94 -> 1.0
      hopY = 0;
      tilt = 0;
    }

    ctx.translate(x, y + hopY);
    ctx.scale(scaleX, scaleY);
    if (tilt !== 0) {
      ctx.rotate(tilt);
    }
    ctx.translate(-x, -y);
  } else if (isProne) {
    // Flattened prone against stage floor at feet pivot (x, y)
    ctx.translate(x, y);
    ctx.scale(1.35, 0.35);
    ctx.translate(-x, -y);
  } else if (isGetUpAttack) {
    // Low spinning sweep pose:
    // Low crouched/flattened profile during active spin, then rising up to full stance during recovery
    const squishY =
      post.actionFrameCounter < 16
        ? 0.45 + Math.sin(post.actionFrameCounter * 0.5) * 0.08
        : 0.45 + 0.55 * Math.min(1.0, (post.actionFrameCounter - 16) / 10);
    const stretchX =
      post.actionFrameCounter < 16
        ? 1.25
        : 1.25 - 0.25 * Math.min(1.0, (post.actionFrameCounter - 16) / 10);
    const spinAngle =
      post.actionFrameCounter < 18
        ? post.actionFrameCounter * 0.42 * (facingRight ? 1 : -1)
        : 0;

    ctx.translate(x, y);
    ctx.scale(stretchX, squishY);
    ctx.translate(-x, -y);

    if (spinAngle !== 0) {
      ctx.translate(x, centerY);
      ctx.rotate(spinAngle);
      ctx.translate(-x, -centerY);
    }
  } else if (isLedgeAttack) {
    // Ledge vault lunge:
    // Fighter vaults upward and inward onto the stage platform
    const isSlow = isSlowLedgeAttackState(post.actionStateId);
    const vaultDuration = isSlow ? 20 : 12;
    const progress = Math.min(1.0, post.actionFrameCounter / vaultDuration);
    const easeOut = 1 - Math.pow(1 - progress, 3);
    const dir = facingRight ? 1 : -1;
    const vaultForward = dir * halfWidth * 0.6 * easeOut;
    const vaultUp = -heightPx * 0.35 * Math.sin(progress * Math.PI);
    const forwardTilt = dir * ((12 * Math.PI) / 180) * (1 - progress);

    ctx.translate(x + vaultForward, y + vaultUp);
    ctx.rotate(forwardTilt);
    ctx.translate(-x, -y);
  } else if (isIdleState(post.actionStateId)) {
    // Subtle organic breathing stance rhythm
    const breath = Math.sin(post.actionFrameCounter * 0.12);
    const bobY = breath * 1.5;
    const scaleX = 1 + breath * 0.025;
    const scaleY = 1 - breath * 0.025;
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-x, -y + bobY);
  } else if (isWalkState(post.actionStateId)) {
    // Walking stride bob & tilt
    const walkPhase = post.actionFrameCounter * 0.25;
    const walkBob = Math.abs(Math.sin(walkPhase)) * 2;
    const walkTilt = Math.sin(walkPhase) * 0.06 * (facingRight ? 1 : -1);
    ctx.translate(x, y);
    ctx.rotate(walkTilt);
    ctx.translate(-x, -y + walkBob);
  } else if (isDashOrRunState(post.actionStateId)) {
    // Dynamic running forward lean & stride bounce
    const runPhase = post.actionFrameCounter * 0.35;
    const runBounce = Math.abs(Math.sin(runPhase)) * 2.5;
    const runLean = 0.14 * (facingRight ? 1 : -1);
    ctx.translate(x, y);
    ctx.rotate(runLean);
    ctx.translate(-x, -y + runBounce);
  } else if (
    isDashAttackState(post.actionStateId) &&
    !(
      supportsArtAttackPose(post.characterId) &&
      hasArtPoseForState(post.characterId, post.actionStateId)
    )
  ) {
    // Dash attack: aggressive low sliding lunge / tackle along the ground
    // (only for fighters without custom dash-attack pose drawings).
    const dir = facingRight ? 1 : -1;
    const f = post.actionFrameCounter;
    // Strong forward lean during initial slide (frames 0..15), easing as friction slows the fighter (frames 16..30)
    const slideIntensity = f < 16 ? 1.0 : Math.max(0, 1.0 - (f - 16) / 14);
    const slideLean = dir * (0.24 * slideIntensity + 0.05); // ~14-16 deg forward lean
    const scaleY = 1.0 - 0.15 * slideIntensity; // Drop low to the ground
    const scaleX = 1.0 + 0.12 * slideIntensity; // Stretched along ground plane
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);
    ctx.rotate(slideLean);
    ctx.translate(-x, -y);
  } else if (
    isDtiltState(post.actionStateId) ||
    isDsmashState(post.actionStateId)
  ) {
    // Low crouching stance for down-tilt and down-smash along stage floor
    ctx.translate(x, y);
    ctx.scale(1.15, 0.78);
    ctx.translate(-x, -y);
  } else if (isFsmashState(post.actionStateId)) {
    // Forward smash: forward lunge commitment during surge phase
    const dir = facingRight ? 1 : -1;
    const f = post.actionFrameCounter;
    const lunge =
      f >= 3 && f <= 12 ? Math.sin(((f - 3) / 9) * Math.PI) * 0.12 : 0;
    ctx.translate(x, y);
    ctx.rotate(dir * lunge);
    ctx.translate(-x, -y);
  } else if (isUsmashState(post.actionStateId)) {
    // Up smash: upward recoil stretch during launch
    const f = post.actionFrameCounter;
    const stretch =
      f >= 3 && f <= 10 ? Math.sin(((f - 3) / 7) * Math.PI) * 0.1 : 0;
    ctx.translate(x, y);
    ctx.scale(1.0 - stretch * 0.5, 1.0 + stretch);
    ctx.translate(-x, -y);
  } else if (isCrouchState(post.actionStateId)) {
    // Compressed crouch stance
    ctx.translate(x, y);
    ctx.scale(1.15, 0.72);
    ctx.translate(-x, -y);
  } else if (isJumpSquat) {
    // Dynamic jumpsquat spring-compression (coiling downward in anticipation of liftoff)
    const f = post.actionFrameCounter;
    const compression = Math.min(1.0, 0.65 + f * 0.12);
    const scaleY = 1.0 - 0.32 * compression;
    const scaleX = 1.0 + 0.22 * compression;
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-x, -y);
  } else if (isShieldDrop) {
    // Platform drop-through from shield (0x022) squatting compression
    const f = post.actionFrameCounter;
    const compression = Math.min(1.0, 0.7 + f * 0.1);
    const scaleY = 1.0 - 0.3 * compression;
    const scaleX = 1.0 + 0.2 * compression;
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-x, -y);
  } else if (isHeavyLanding) {
    // Heavy landing (0x020) impact squat: compresses downward upon hitting the ground and eases back up
    const f = post.actionFrameCounter;
    const impact = Math.max(0, 1.0 - f * 0.2);
    const scaleY = 1.0 - 0.35 * impact;
    const scaleX = 1.0 + 0.25 * impact;
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-x, -y);
  } else if (isLightLanding) {
    // Light landing (0x01f) impact squat: 4 frames total
    const f = post.actionFrameCounter;
    const impact = Math.max(0, 1.0 - f * 0.25);
    const scaleY = 1.0 - 0.22 * impact;
    const scaleX = 1.0 + 0.16 * impact;
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-x, -y);
  } else if (isSpecialLandingLag) {
    // Special landing lag (0x0ea, e.g. Pikachu Quick Attack landing lag ~40 frames):
    // Heavy impact compression on landing, followed by persistent vulnerable squatting
    // that holds while helpless and smoothly eases back up as the 40+ frames conclude.
    const f = post.actionFrameCounter;
    const impact = Math.max(0, 1.0 - f * 0.2);
    const recoveryProgress = Math.min(1.0, f / 40);
    const squatHold = Math.max(0, 1.0 - Math.pow(recoveryProgress, 2.5));
    const compression = Math.max(0.6 * squatHold, impact);
    const scaleY = 1.0 - 0.32 * compression;
    const scaleX = 1.0 + 0.22 * compression;
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-x, -y);
  } else if (isTeeterState(post.actionStateId)) {
    // Teetering ledge balance sway
    const teeterAngle = Math.sin(post.actionFrameCounter * 0.28) * 0.14;
    ctx.translate(x, y);
    ctx.rotate(teeterAngle);
    ctx.translate(-x, -y);
  }

  // Animated attacks (Debug panel's "Animation" toggle): rotates the existing hand-drawn art
  // around the character's own center over the move's real duration, instead of drawing a still
  // pose - see attackAnimation.ts. Falls back to the normal still art when off or undefined for
  // this character/move.
  // (A skeleton or posed attack drawing keeps to its real poses.)
  const attackAnimationAngle =
    animationModeEnabled && !skeleton && !isArtPose
      ? getAttackAnimationAngle(
          post.characterId,
          post.actionStateId,
          post.actionFrameCounter,
          facingRight,
        )
      : null;
  if (attackAnimationAngle !== null) {
    ctx.translate(x, centerY);
    ctx.rotate(attackAnimationAngle);
    ctx.translate(-x, -centerY);
  }

  // Apply theme-adaptive silhouette proxy:
  // - Yellow silhouette when actionable during a combo gap
  // - Red silhouette when in hitstun or vulnerable stun (0x0a0 ShieldBreakDownBound, 0x0a4 Stun)
  // - Silver silhouette when invulnerable or invincible (rolls, ledge grab intangibility, respawn platform/protection)
  // - Violet silhouette when locked in Clang (0x052) or ClangRecoil (0x053)
  const originalCtx = ctx;
  const isGapSilhouette = Boolean(comboEscapeState?.isActionableFrame);
  const isVulnerableStun = isVulnerableStunState(post.actionStateId);
  const isHitstunSilhouette = inHitstun || isVulnerableStun;
  const isInvincibleSilhouette =
    !isEggEncasedState(post.actionStateId) &&
    isInvincibleOrInvulnerable(post, framesSinceReviveExit);
  const isClangSilhouette = isClang || isClangRecoil;
  const isSilhouette =
    isGapSilhouette ||
    isHitstunSilhouette ||
    isInvincibleSilhouette ||
    isClangSilhouette;
  // A skeleton takes a silhouette's colour but keeps its own dark outline: thin bones in the
  // silhouette's pale stroke would vanish on a light background.
  let skeletonColor = triangleColor;
  if (isSilhouette) {
    const silColors = isGapSilhouette
      ? getComboEscapeSilhouetteColors(backgroundTheme, isLight)
      : isHitstunSilhouette
        ? getHitstunSilhouetteColors(backgroundTheme, isLight)
        : isInvincibleSilhouette
          ? getInvincibleSilhouetteColors(backgroundTheme, isLight)
          : getClangSilhouetteColors(backgroundTheme, isLight);
    ctx.save();
    if (isInvincibleSilhouette) {
      const pulse = Math.sin(post.actionFrameCounter * 0.28);
      ctx.shadowBlur = 20 + pulse * 5;
      ctx.shadowColor = silColors.glow;
    } else if (isClang && !isGapSilhouette && !isHitstunSilhouette) {
      ctx.shadowColor = silColors.glow;
      ctx.shadowBlur = 18;
    } else {
      ctx.shadowColor = silColors.glow;
      ctx.shadowBlur = 12;
    }
    skeletonColor = silColors.fill;
    ctx = createSilhouetteContext(
      originalCtx,
      silColors.fill,
      silColors.stroke,
    );
  }

  try {
    if (isEggEncasedState(post.actionStateId)) {
      drawYoshiEggShell(ctx, x, centerY, halfWidth, heightPx);
    } else if (skeleton) {
      drawCharacterSkeleton(
        originalCtx,
        x,
        y,
        camera.worldLengthToScreen(1),
        effectiveDir,
        skeletonColor,
        skeleton,
        isProne,
      );
      if (heldGun) {
        drawHeldOutlines(
          originalCtx,
          x,
          y,
          camera.worldLengthToScreen(1),
          effectiveDir,
          skeletonColor,
          heldGun,
        );
      }
    } else if (post.characterId === 0x1d) {
      drawFalcoPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x1e) {
      drawGanondorfPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x1f) {
      drawYoungLinkPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x20) {
      drawDrMarioPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x21) {
      drawWarioPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x22) {
      drawDarkSamusPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x26) {
      drawLucasPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x35) {
      drawGigaBowserPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x36) {
      drawPianoPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
      );
    } else if (post.characterId === 0x37) {
      drawWolfPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x38) {
      drawConkerPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x39) {
      drawMewtwoPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x3a) {
      drawMarthPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x3b) {
      drawSonicPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x3c) {
      drawSandbagPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x3d) {
      drawSuperSonicPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x3e) {
      drawSheikPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x3f) {
      drawMarinaPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x40) {
      drawDededePolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x41) {
      drawGoemonPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x42) {
      drawPeppyPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x43) {
      drawSlippyPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x44) {
      drawBanjoPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x45) {
      drawMetalLuigiPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x46) {
      drawEbisumaruPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x47) {
      drawDragonKingPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x48) {
      drawCrashPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x49) {
      drawPeachPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x4a) {
      drawRoyPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x4b) {
      drawDrLuigiPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (post.characterId === 0x4c) {
      drawLankyKongPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isPikachuCharacter(post.characterId)) {
      drawPikachuPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        isArtPose ? artPose!.joints : null,
        worldUnit,
        artPoseStateId,
      );
    } else if (isFalconCharacter(post.characterId)) {
      drawFalconPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isMarioCharacter(post.characterId)) {
      drawMarioPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isLuigiCharacter(post.characterId)) {
      drawLuigiPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isKirbyCharacter(post.characterId)) {
      drawKirbyPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isJigglypuffCharacter(post.characterId)) {
      drawJigglypuffPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isFoxCharacter(post.characterId)) {
      drawFoxPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
        isArtPose ? artPose!.heldGun : undefined,
      );
    } else if (isYoshiCharacter(post.characterId)) {
      drawYoshiPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isDonkeyKongCharacter(post.characterId)) {
      drawDonkeyKongPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isLinkCharacter(post.characterId)) {
      drawLinkPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isNessCharacter(post.characterId)) {
      drawNessPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isSamusCharacter(post.characterId)) {
      drawSamusPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        artPoseJoints,
        worldUnit,
        artPoseStateId,
      );
    } else if (isBowserCharacter(post.characterId)) {
      drawBowserPolygons(
        ctx,
        backgroundTheme,
        x,
        y,
        topY,
        centerY,
        halfWidth,
        heightPx,
        effectiveDir,
        color,
        animState,
        post.characterId === 0x34 ? artPoseJoints : null,
        worldUnit,
        artPoseStateId,
      );
    } else {
      // Isosceles triangle, nose pointing in the facing direction, feet at y and head at topY.
      const triX =
        inCombo && !taunting
          ? x + (post.actionFrameCounter % 2 === 0 ? 1.2 : -1.2)
          : x;
      const noseX = triX + effectiveDir * halfWidth;
      const backX = triX - effectiveDir * halfWidth;

      ctx.save();
      if (taunting) {
        // Spin triangle continuously around its geometric center (x, centerY)
        const spinAngle =
          post.actionFrameCounter * 0.125 * (facingRight ? 1 : -1);
        ctx.translate(x, centerY);
        ctx.rotate(spinAngle);
        ctx.translate(-x, -centerY);
      }

      ctx.beginPath();
      ctx.moveTo(noseX, noseY);
      ctx.lineTo(backX, topY);
      ctx.lineTo(backX, y);
      ctx.closePath();
      ctx.fillStyle = triangleColor;
      ctx.fill();

      if (inCombo && !isSilhouette) {
        // Active hitstun / combo electric outline & outer glow (taking damage)
        ctx.save();
        ctx.strokeStyle = "rgba(255, 60, 40, 0.95)";
        ctx.lineWidth = 5.0; // 2x thicker for legibility
        ctx.shadowColor = "rgba(255, 120, 0, 0.85)";
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.moveTo(noseX, noseY);
        ctx.lineTo(backX, topY);
        ctx.lineTo(backX, y);
        ctx.closePath();
        ctx.strokeStyle = "rgba(255, 220, 180, 0.9)";
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else if (isTechRoll) {
        // High-speed vibrant cyan/teal tech roll aura
        ctx.save();
        ctx.strokeStyle = isInvulnerable
          ? "rgba(34, 211, 238, 0.95)"
          : "rgba(6, 182, 212, 0.9)";
        ctx.lineWidth = 2.8;
        ctx.shadowColor = "rgba(6, 182, 212, 0.85)";
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.moveTo(noseX, noseY);
        ctx.lineTo(backX, topY);
        ctx.lineTo(backX, y);
        ctx.closePath();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.restore();
    }
  } finally {
    if (isSilhouette) {
      originalCtx.restore();
      ctx = originalCtx;
    }
  }
  ctx.restore(); // Closes the character sway/bob/tumble/prone transform

  if (isInvincibleSilhouette) {
    drawInvincibleSparkles(
      ctx,
      x,
      centerY,
      halfWidth,
      heightPx,
      post.actionFrameCounter,
    );
  }

  // Draw attack arc / grab on top (in front) of character body.
  // Pikachu's forward smash (0xcc) draws its own full-reach electric blast starting at
  // actionFrameCounter 24, so skip the generic forward-smash crescent from that frame on
  // (including endlag frames 42+ regardless of Hold Pose so no stray arc flashes back in).
  const hasPikachuFsmashBlast =
    !skeleton &&
    !isEggEncasedState(post.actionStateId) &&
    isPikachuCharacter(post.characterId) &&
    post.actionStateId === 0xcc &&
    post.actionFrameCounter >= 24;
  if (attack && !hasPikachuFsmashBlast) {
    // Attack angling is what the game did with the stick, so it always uses
    // the game-applied input regardless of the raw/applied display toggle.
    const joystick =
      replay && frameIndex !== undefined
        ? selectDisplayedInput(
            replay,
            getPlaybackFrame(replay, frameIndex)?.ports[port]?.input,
            "applied",
          ).input
        : null;
    const angleable = canAngleAttack(post.characterId, attack);

    const activeAttackJoints = skeleton ?? (isArtPose ? artPose!.joints : null);
    const attackPoseBounds = activeAttackJoints
      ? computeAttackPoseBounds(
          activeAttackJoints,
          x,
          y,
          centerY,
          worldUnit,
          effectiveDir,
          post.characterId,
        )
      : null;

    drawAttackArc(
      ctx,
      x,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      attack,
      joystick ? { x: joystick.stickX, y: joystick.stickY } : null,
      angleable,
      post.actionFrameCounter,
      post.characterId,
      attackPoseBounds,
    );
  }

  // Draw special move visuals in front of character body
  const activeSpecialJoints = skeleton ?? artPoseJoints;
  const isSpecialPosed = skeleton ? skeleton !== standingSkeleton : isArtPose;
  if (falconSpecial) {
    const falconAnchor =
      falconSpecial === "punch"
        ? computeFalconSpecialAnchor(
            activeSpecialJoints,
            isSpecialPosed,
            x,
            y,
            worldUnit,
            effectiveDir,
          )
        : null;
    drawFalconSpecial(
      ctx,
      x,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      falconSpecial,
      post.actionFrameCounter,
      falconAnchor,
    );
  }
  if (pikaSpecial && !isSpecialLandingLag) {
    drawPikachuSpecial(
      ctx,
      x,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      pikaSpecial,
    );
  }
  // A skeleton or posed Fox blaster holds the game's own gun, drawn with it above.
  if (
    foxSpecial &&
    !(foxSpecial === "blaster_gun" && (heldGun || hasPosedBlasterGun))
  ) {
    drawFoxSpecial(
      ctx,
      x,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      foxSpecial,
      post.actionFrameCounter,
      flightAngle,
    );
  }
  if (yoshiSpecial) {
    drawYoshiSpecial(
      ctx,
      x,
      y,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      yoshiSpecial,
      post.actionFrameCounter,
    );
  }
  if (dkSpecial) {
    const dkAnchor =
      dkSpecial === "giant_punch_windup" || dkSpecial === "giant_punch"
        ? computeDKSpecialAnchor(
            activeSpecialJoints,
            isSpecialPosed,
            post.actionStateId,
            post.actionFrameCounter,
            x,
            y,
            worldUnit,
            effectiveDir,
          )
        : null;
    drawDKSpecial(
      ctx,
      backgroundTheme,
      x,
      y,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      dkSpecial,
      post.actionFrameCounter,
      post.characterSpecific,
      dkAnchor,
    );
  }
  if (nessSpecial) {
    drawNessSpecial(
      ctx,
      x,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      nessSpecial,
      post.actionFrameCounter,
    );
  }
  if (marioSpecial) {
    drawMarioSpecial(
      ctx,
      x,
      y,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      isLuigiCharacter(post.characterId),
      marioSpecial,
      post.actionFrameCounter,
    );
  }
  if (samusSpecial) {
    drawSamusSpecial(
      ctx,
      camera,
      x,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      samusSpecial,
      post.actionFrameCounter,
      post.characterSpecific,
    );
  }
  // On v7+ files the recorded held bomb is drawn by drawItemObjects, so the
  // synthetic pull-bomb is suppressed there (the spin attack still draws).
  if (linkSpecial && shouldDrawLinkSpecial(linkSpecial, replay)) {
    drawLinkSpecial(
      ctx,
      x,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      linkSpecial,
      post.actionFrameCounter,
    );
  }
  if (kirbySpecial) {
    drawKirbySpecial(
      ctx,
      x,
      y,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      kirbySpecial,
      post.actionFrameCounter,
      post.actionStateId,
    );
  }
  if (puffSpecial) {
    drawJigglypuffSpecial(
      ctx,
      x,
      centerY,
      halfWidth,
      heightPx,
      facingRight,
      color,
      puffSpecial,
      post.actionFrameCounter,
      post.actionStateId,
    );
  }

  if (shielding) {
    const isShieldInvincible =
      isInvincibleSilhouette ||
      isYoshiShieldInvincibleState(
        post.characterId,
        post.actionStateId,
        post.actionFrameCounter,
      );
    drawShieldBubble(
      ctx,
      x,
      centerY,
      halfWidth,
      heightPx,
      color,
      shieldStun,
      post.actionFrameCounter,
      post.shieldHealth,
      isPaused,
      isShieldInvincible,
      isLight,
    );
  } else {
    // Shield Break Pop Animation:
    // When a shield breaks (player enters ShieldBreakFly 0x09e), the shield bursts into an
    // explosive pop of shockwaves, ruby crystal shards, and spark flecks over SHIELD_BREAK_POP_FRAMES (24 frames).
    // The animation stays centered at the single point in world space where the shield break began,
    // rather than translating vertically with the airborne fighter as they shoot upward.
    let popCenterX = x;
    let popCenterY = centerY;
    let popHalfWidth = halfWidth;
    let popHeightPx = heightPx;
    let popFrame = post.actionFrameCounter;
    let shouldDrawPop = false;

    if (replay && frameIndex !== undefined && getMostRecentShieldBreak) {
      const breakEvent = getMostRecentShieldBreak(replay, port, frameIndex);
      if (breakEvent) {
        const elapsed = frameIndex - breakEvent.startFrame;
        if (elapsed >= 0 && elapsed < SHIELD_BREAK_POP_FRAMES) {
          shouldDrawPop = true;
          popFrame = elapsed;
          const bSize = characterSize(
            breakEvent.characterId,
            replay?.header?.goodName,
          );
          const bScreen = camera.worldToScreen(
            breakEvent.worldX,
            breakEvent.worldY + bSize.height / 2,
          );
          popCenterX = bScreen.x;
          popCenterY = bScreen.y;
          popHalfWidth = camera.worldLengthToScreen(bSize.width) / 2;
          popHeightPx = camera.worldLengthToScreen(bSize.height);
        }
      } else if (
        isShieldBreakFlyState(post.actionStateId) &&
        post.actionFrameCounter < SHIELD_BREAK_POP_FRAMES
      ) {
        shouldDrawPop = true;
        popCenterX = x;
        popCenterY = centerY;
        popHalfWidth = halfWidth;
        popHeightPx = heightPx;
        popFrame = post.actionFrameCounter;
      }
    } else if (
      isShieldBreakFlyState(post.actionStateId) &&
      post.actionFrameCounter < SHIELD_BREAK_POP_FRAMES
    ) {
      shouldDrawPop = true;
      popCenterX = x;
      popCenterY = centerY;
      popHalfWidth = halfWidth;
      popHeightPx = heightPx;
      popFrame = post.actionFrameCounter;
    }

    if (shouldDrawPop) {
      drawShieldBreakPop(
        ctx,
        popCenterX,
        popCenterY,
        popHalfWidth,
        popHeightPx,
        color,
        popFrame,
        isLight,
      );
    }
  }

  if (isDizzy) {
    // 3 glowing golden stars orbiting in 3D ellipse above character's head
    drawDizzyStars(ctx, x, topY - 6, post.actionFrameCounter, isOpponent);
  } else if (isSleep) {
    // Floating "Z z z" sleep bubbles
    drawSleepZzz(
      ctx,
      x + halfWidth * 0.5,
      topY - 4,
      post.actionFrameCounter,
      isOpponent,
    );
  } else if (isTumble) {
    // Swirling wind/motion streaks indicating unstable free-fall reeling
    drawTumbleAura(
      ctx,
      x,
      centerY,
      halfWidth,
      post.actionFrameCounter,
      isOpponent,
    );
  } else if (isDownBound) {
    // Ground impact dust shockwave and sparks on missed tech floor bounce
    drawMissedTechBounce(
      ctx,
      x,
      y,
      halfWidth,
      post.actionFrameCounter,
      isOpponent,
    );
  } else if (isTechInPlace) {
    // Breakfall ground flash and upward recovery burst on tech in place
    drawTechBreakfall(
      ctx,
      x,
      y,
      halfWidth,
      post.actionFrameCounter,
      isOpponent,
    );
  } else if (isTechRoll) {
    if (post.actionFrameCounter < 10) {
      drawTechBreakfall(
        ctx,
        x,
        y,
        halfWidth,
        post.actionFrameCounter,
        isOpponent,
        true,
      );
    }
    drawTechRollSpeedLines(
      ctx,
      x,
      y,
      topY,
      effectiveDir,
      halfWidth,
      post.actionFrameCounter,
      isOpponent,
    );
  }

  // Everything from here on is labels and meters.
  if (worldOnly) return;

  if (!portHud) {
    // Damage% label above the triangle, in the player's color (or cycling if taunting).
    ctx.font = "bold 15px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = taunting ? triangleColor : color;
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 4;
    ctx.fillText(`${post.damagePercent}%`, x, labelY);
    ctx.shadowBlur = 0;
  }

  // Recovery classifier says this port can neither land on stage nor grab
  // the ledge from here -- a doomed recovery. See computeRecoveryVerdictFrames().
  if (recoveryVerdict?.verdict === "dead") {
    ctx.save();
    ctx.font = "20px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 4;
    ctx.fillText("💀", x, labelY - 22);
    ctx.restore();
  }

  // Active combo hits count (large punchy number) if 2 or more hits in combo
  if (!portHud && comboHits >= 2) {
    const comboText = `${comboHits}`;
    const comboY = labelY - 20;

    ctx.save();
    ctx.font = "900 20px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Dark outline for contrast
    ctx.strokeStyle = "rgba(0, 0, 0, 0.9)";
    ctx.lineWidth = 3.5;
    ctx.lineJoin = "round";
    ctx.strokeText(comboText, x, comboY);

    // Energetic red-orange fill with glowing aura
    ctx.fillStyle = "#ff453a";
    ctx.shadowColor = "rgba(255, 69, 58, 0.85)";
    ctx.shadowBlur = 6;
    ctx.fillText(comboText, x, comboY);
    ctx.restore();
  }

  // Floating "XF gap" badge beside fighter during actionable combo gap and subsequent fade-out
  if (!portHud && comboEscapeState && comboEscapeState.fadeAlpha > 0.01) {
    const calloutX =
      comboEscapeState.anchorWorldX !== undefined
        ? camera.worldToScreen(
            comboEscapeState.anchorWorldX,
            comboEscapeState.anchorWorldY ?? 0,
          ).x
        : x;
    const calloutY =
      comboEscapeState.anchorWorldY !== undefined
        ? camera.worldToScreen(
            comboEscapeState.anchorWorldX ?? 0,
            comboEscapeState.anchorWorldY,
          ).y
        : y;
    const calloutCenterY = calloutY - heightPx / 2;
    const calloutFacingRight =
      comboEscapeState.anchorFacingRight !== undefined
        ? comboEscapeState.anchorFacingRight
        : facingRight;

    drawComboEscapeTextCallout(
      ctx,
      calloutX,
      calloutCenterY,
      halfWidth,
      heightPx,
      calloutFacingRight,
      comboEscapeState.actionableFrameCount,
      comboEscapeState.fadeAlpha,
    );
  }

  // Player name + stock tag, shown at match start and again (for every
  // player, not just the one who respawned) for a few seconds after any
  // respawn (fades out after initial frames) - and persistently, at full
  // opacity, whenever playback is paused.
  const framesSinceSpawn =
    replay && frameIndex !== undefined
      ? getFramesSinceSpawn(replay, frameIndex)
      : frameIndex;
  const nameAlpha = isPaused ? 1 : getStartNameAlpha(framesSinceSpawn);
  if (nameAlpha > 0) {
    const rawName = replay?.matchStart?.playerNames?.[port]?.trim();
    const playerName =
      rawName && rawName.length > 0 ? rawName : PORT_LABELS[port];
    const hasPerspective =
      perspectivePort !== null && perspectivePort !== undefined;
    const isPerspective = hasPerspective && port === perspectivePort;
    const tagColor = hasPerspective
      ? isPerspective
        ? MAIN_PLAYER_COLOR
        : OPPONENT_COLOR
      : getPlayerColor(port, perspectivePort);

    const nameTagBottomY = portHud
      ? labelY - (recoveryVerdict?.verdict === "dead" ? 38 : 0)
      : labelY - (comboHits >= 2 ? 38 : 20);
    drawPlayerNameTag(
      ctx,
      x,
      nameTagBottomY,
      playerName,
      tagColor,
      isPerspective,
      nameAlpha,
      post.characterId,
      portHud ? null : post.stocksRemaining + 1,
      getCharacterIconImage,
      labelScale,
    );
  }

  // Action state name/ID + position readout, shown below the character
  // only while playback is paused - a paused frame is exactly when this
  // level of detail (otherwise only in the sidebar panel) is useful to
  // read without it constantly changing underneath you.
  if (isPaused && !suppressPauseHud) {
    const tagColor = getPlayerColor(port, perspectivePort);
    const armorForHud =
      post.knockbackResist !== undefined
        ? post.knockbackResist
        : (post.actionStateId === 0x018 || post.actionStateId === 0x019) &&
            isYoshiCharacter(post.characterId)
          ? 140
          : undefined;
    const effectiveHurtboxState =
      post.hurtboxState === 2 || post.hurtboxState === 3
        ? post.hurtboxState
        : post.specialHitStatus === 2 || post.specialHitStatus === 3
          ? post.specialHitStatus
          : isReviveState(post.actionStateId)
            ? 2
            : isYoshiShieldInvincibleState(
                  post.characterId,
                  post.actionStateId,
                  post.actionFrameCounter,
                )
              ? 2
              : post.hurtboxState;
    drawPlayerStateInfo(
      ctx,
      x,
      y,
      actionStateName(
        post.actionStateId,
        undefined,
        undefined,
        post.characterId,
      ),
      post.actionStateId,
      post.positionX,
      post.positionY,
      tagColor,
      armorForHud,
      8,
      effectiveHurtboxState,
      isGapSilhouette,
    );
  }

  // Remaining jump count, floating above where a Kirby/Jigglypuff jumped
  // (fixed in place, not tracking them as they keep moving) for a
  // second after each jump while they're off-stage recovering - both
  // characters' jump counts are easy to lose track of mid-recovery.
  if (
    (isKirbyCharacter(post.characterId) ||
      isJigglypuffCharacter(post.characterId)) &&
    replay &&
    frameIndex !== undefined
  ) {
    const jumpMark = getMostRecentRecoveryJump(replay, port, frameIndex);
    const RECOVERY_JUMP_DISPLAY_FRAMES = 60; // 1.0s @ 60fps
    if (jumpMark) {
      const framesSinceJump = frameIndex - jumpMark.frame;
      if (framesSinceJump < RECOVERY_JUMP_DISPLAY_FRAMES) {
        const jumpCountAlpha =
          1 - framesSinceJump / RECOVERY_JUMP_DISPLAY_FRAMES;
        const jumpScreen = camera.worldToScreen(
          jumpMark.worldX,
          jumpMark.worldY,
        );
        drawRecoveryJumpCount(
          ctx,
          jumpScreen.x,
          jumpScreen.y - 90,
          jumpMark.jumpsRemaining,
          color,
          jumpCountAlpha,
        );
      }
    }
  }

  // Battery-style charge meter for Samus and DK (recorder schema 2+)
  drawChargeMeter(
    ctx,
    isLight,

    x,
    centerY,
    halfWidth,
    heightPx,
    facingRight,
    post,
    port,
    replay,
    frameIndex,
    isPaused,
  );
}

/**
 * Renders a battery-style charge meter beside Samus (8 discrete stages, levels 0-7)
 * and Donkey Kong (11 discrete stages, windup levels 0-10) using recorder schema-2
 * StateFrame.characterSpecific data.
 *
 * Gated strictly to Samus and DK across regions (Kirby stores copied ability in the
 * same field, and other characters store arbitrary garbage).
 *
 * Fades out once charging stops, reappears at full opacity while paused, and displays
 * a rainbow effect at full charge as it disappears.
 */
