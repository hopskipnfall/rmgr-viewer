import {
  ActionStateId,
  isCaptureState,
  isCrouchState as rmgrIsCrouchState,
  isDeadState as rmgrIsDeadState,
  isDownBoundState as rmgrIsDownBoundState,
  isDownState,
  isGetUpAttackState as rmgrIsGetUpAttackState,
  isHeavyLandingState as rmgrIsHeavyLandingState,
  isJumpSquatState as rmgrIsJumpSquatState,
  isJumpState,
  isLandingState as rmgrIsLandingState,
  isProneState as rmgrIsProneState,
  isRollForwardState,
  isRollState as rmgrIsRollState,
  isShieldBreakState,
  isShieldState as rmgrIsShieldState,
  isShieldStunState as rmgrIsShieldStunState,
  isTechRollState as rmgrIsTechRollState,
  isTechState,
  isTumbleState as rmgrIsTumbleState,
} from "@hopskipnfall/rmgr";
import { isYoshiCharacter } from "./characterSpecials.js";

export function isShieldState(actionStateId: number): boolean {
  return rmgrIsShieldState(actionStateId);
}

export function isShieldStunState(actionStateId: number): boolean {
  return rmgrIsShieldStunState(actionStateId);
}

/**
 * Checks whether Yoshi is in the invincible startup window of his shield.
 * In Super Smash Bros. 64, Yoshi is invincible (not invulnerable) for the first 2 frames
 * of entering shield (ShieldOn 0x098, actionFrameCounter < 2).
 */
export function isYoshiShieldInvincibleState(
  characterId?: number,
  actionStateId?: number,
  actionFrameCounter?: number,
): boolean {
  if (characterId === undefined || actionStateId === undefined) return false;
  if (!isYoshiCharacter(characterId)) return false;
  if (actionStateId === ActionStateId.ShieldOn) {
    return actionFrameCounter === undefined || actionFrameCounter < 2;
  }
  return false;
}

export function isSpecialState(actionStateId: number): boolean {
  return actionStateId >= 0x0dc;
}

export function isLandingState(actionStateId: number): boolean {
  return rmgrIsLandingState(actionStateId);
}

export function isLightLandingState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.LandingLight;
}

export function isHeavyLandingState(actionStateId: number): boolean {
  return rmgrIsHeavyLandingState(actionStateId);
}

export function isDeadState(actionStateId: number): boolean {
  return rmgrIsDeadState(actionStateId);
}

export type DeathDirection = "bottom" | "left" | "right" | "top" | "screen";

export function getDeathDirection(
  actionStateId: number,
  positionX: number,
): DeathDirection | null {
  if (actionStateId === ActionStateId.DeadD) return "bottom";
  if (actionStateId === ActionStateId.DeadS)
    return positionX > 0 ? "right" : "left";
  if (actionStateId === ActionStateId.DeadU) return "top";
  if (
    actionStateId === ActionStateId.ScreenKO ||
    actionStateId === ActionStateId.ScreenKOWait
  ) {
    return "screen";
  }
  return null;
}

export function isCrouchState(actionStateId: number): boolean {
  return rmgrIsCrouchState(actionStateId);
}

export function isTauntState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.Taunt;
}

export function isDizzyState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.ShieldBreakFly ||
    actionStateId === ActionStateId.ShieldBreakFall ||
    actionStateId === ActionStateId.ShieldBreakStand ||
    actionStateId === ActionStateId.FuraFura ||
    actionStateId === ActionStateId.Stun
  );
}

export function isShieldBreakActionState(actionStateId: number): boolean {
  return (
    isShieldBreakState(actionStateId) || actionStateId === ActionStateId.Stun
  );
}

export const SHIELD_BREAK_FLY_ACTION_STATE_ID = ActionStateId.ShieldBreakFly;

export function isShieldBreakFlyState(actionStateId: number): boolean {
  return actionStateId === SHIELD_BREAK_FLY_ACTION_STATE_ID;
}

export function isVulnerableStunState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.ShieldBreakDownBound ||
    actionStateId === ActionStateId.FuraFura ||
    actionStateId === ActionStateId.Stun
  );
}

export function isSleepState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.Sleep;
}

export function isClangState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.Clang;
}

export function isClangRecoilState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.ClangRecoil;
}

export function isAnyClangState(actionStateId: number): boolean {
  return isClangState(actionStateId) || isClangRecoilState(actionStateId);
}

export function isIdleState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.Idle;
}

export function isWalkState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.Walk1 ||
    actionStateId === ActionStateId.Walk2 ||
    actionStateId === ActionStateId.Walk3
  );
}

export function isDashOrRunState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.Dash || actionStateId === ActionStateId.Run
  );
}

export function isDashAttackState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.DashAttack;
}

export function isUtiltState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.UTilt;
}

export function isDtiltState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.DTilt;
}

export function isDsmashState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.DSmash;
}

export function isFsmashState(actionStateId: number): boolean {
  return (
    actionStateId >= ActionStateId.FSmash1 &&
    actionStateId <= ActionStateId.FSmash5
  );
}

export function isUsmashState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.USmash;
}

export function isTeeterState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.Teeter ||
    actionStateId === ActionStateId.TeeterStart
  );
}

export function isTurnState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.Turn ||
    actionStateId === ActionStateId.TurnRun
  );
}

export function isTechRollState(actionStateId: number): boolean {
  return rmgrIsTechRollState(actionStateId);
}

export function isTechInPlaceState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.Tech;
}

export function isGroundTechInPlaceState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.Tech;
}

export function isAnyTechState(actionStateId: number): boolean {
  return isTechState(actionStateId);
}

export function isNormalRollState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.RollF ||
    actionStateId === ActionStateId.RollB
  );
}

export function isTumbleState(actionStateId: number): boolean {
  return rmgrIsTumbleState(actionStateId);
}

export function isDownBoundState(actionStateId: number): boolean {
  return rmgrIsDownBoundState(actionStateId);
}

export function isProneState(actionStateId: number): boolean {
  return rmgrIsProneState(actionStateId);
}

export function isMissedTechState(actionStateId: number): boolean {
  return isDownState(actionStateId);
}

export function isRollState(actionStateId: number): boolean {
  return rmgrIsRollState(actionStateId);
}

export function isRollForward(actionStateId: number): boolean {
  return isRollForwardState(actionStateId);
}

export function isGetUpAttackState(actionStateId: number): boolean {
  return rmgrIsGetUpAttackState(actionStateId);
}

export function isLedgeAttackState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.CliffAttackQuick2 ||
    actionStateId === ActionStateId.CliffAttackSlow2
  );
}

export function isQuickLedgeAttackState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.CliffAttackQuick2;
}

export function isSlowLedgeAttackState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.CliffAttackSlow2;
}

export function isGrabbedState(actionStateId: number): boolean {
  return isCaptureState(actionStateId);
}

export function isEggEncasedState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.CaptureEgg;
}

// Pikachu Quick Attack (Up-B): SpecialHiStart/SpecialHi/SpecialHiEnd (0x0e8-0x0ea)
// and SpecialAirHiStart/SpecialAirHi/SpecialAirHiEnd (0x0eb-0x0ed).
const QUICK_ATTACK_STATES = new Set([
  0x0e8, // SpecialHiStart (Ground QA startup)
  0x0e9, // SpecialHi (Ground QA zip)
  0x0ea, // SpecialHiEnd (Ground QA end / landing)
  0x0eb, // SpecialAirHiStart (Air QA startup)
  0x0ec, // SpecialAirHi (Air QA zip)
  0x0ed, // SpecialAirHiEnd (Air QA end)
]);

export function isQuickAttackState(actionStateId: number): boolean {
  return QUICK_ATTACK_STATES.has(actionStateId);
}

export function isQuickAttackLandingState(actionStateId: number): boolean {
  return actionStateId === 0x0ea; // Pikachu SpecialHiEnd
}

export function isSpecialLandingLagState(actionStateId: number): boolean {
  return actionStateId === 0x0ea; // Pikachu SpecialHiEnd
}

export function isJumpActionState(
  actionStateId: number,
  characterId?: number,
): boolean {
  return isJumpState(actionStateId, { characterId });
}

export function isJumpSquatState(actionStateId: number): boolean {
  return rmgrIsJumpSquatState(actionStateId);
}

export function isShieldDropState(actionStateId: number): boolean {
  return actionStateId === ActionStateId.ShieldDrop;
}

// Fox Fire Fox flight states: SpecialHi (0x0e7) and SpecialAirHi (0x0e8).
const FIRE_FOX_FLIGHT_STATES = new Set([0x0e7, 0x0e8]);

export function isFireFoxFlightState(actionStateId: number): boolean {
  return FIRE_FOX_FLIGHT_STATES.has(actionStateId);
}

// DK Giant Punch charge states: SpecialNStart/AirNStart/NLoop/AirNLoop (0x0de-0x0e1).
export function isDKCharging(actionStateId: number): boolean {
  return actionStateId >= 0x0de && actionStateId <= 0x0e1;
}

// Samus Charge Shot charge states: SpecialNStart (0x0de), SpecialNLoop (0x0df), SpecialAirNStart (0x0e1).
export function isSamusCharging(actionStateId: number): boolean {
  return (
    actionStateId === 0x0de ||
    actionStateId === 0x0df ||
    actionStateId === 0x0e1
  );
}

export const REVIVE2_ACTION_STATE_ID = ActionStateId.Revive2;

/**
 * Checks whether a character is on the respawn/revival cloud platform:
 * - 0x007: Revive1 (initial descent from the heavens)
 * - 0x008: Revive2 (descend and perch)
 * - 0x009: ReviveWait (waiting on the revival platform)
 */
export function isReviveState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.Revive1 ||
    actionStateId === ActionStateId.Revive2 ||
    actionStateId === ActionStateId.ReviveWait
  );
}
