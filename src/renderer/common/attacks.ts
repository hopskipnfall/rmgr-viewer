import { ActionStateId } from "@hopskipnfall/rmgr";
import {
  isFoxCharacter,
  isFalconCharacter,
  isSamusCharacter,
  isLinkCharacter,
  isLucasCharacter,
} from "./characterSpecials.js";

export type AttackType =
  | "tilt"
  | "smash"
  | "aerial"
  | "jab"
  | "grab"
  | "dash-attack"
  | "getup-attack"
  | "ledge-attack";
export type AttackDirection = "up" | "down" | "forward" | "back" | "neutral";

export interface AttackInfo {
  type: AttackType;
  direction: AttackDirection;
  subType?: "quick" | "slow";
}

export function getAttackInfo(
  actionStateId: number,
  characterId?: number,
): AttackInfo | null {
  // Ground Get-Up Attacks
  if (
    actionStateId === ActionStateId.DownAttackD ||
    actionStateId === ActionStateId.DownAttackU
  ) {
    return { type: "getup-attack", direction: "neutral" };
  }

  // Ledge Attacks (CliffAttackQuick/Slow are climbing up from ledge; CliffAttackQuick2/Slow2 are active attack strikes)
  if (actionStateId === ActionStateId.CliffAttackQuick2) {
    return { type: "ledge-attack", direction: "forward", subType: "quick" };
  }
  if (actionStateId === ActionStateId.CliffAttackSlow2) {
    return { type: "ledge-attack", direction: "forward", subType: "slow" };
  }

  // Jabs
  if (
    actionStateId === ActionStateId.Jab1 ||
    actionStateId === ActionStateId.Jab2
  ) {
    return { type: "jab", direction: "forward" };
  }

  // Dash Attack
  if (actionStateId === ActionStateId.DashAttack) {
    return { type: "dash-attack", direction: "forward" };
  }

  // Grabs (Grab / GrabPull / GrabWait)
  // Note: Link, Samus, and Lucas in GrabWait are holding an opponent; tether is retracted
  if (
    actionStateId === ActionStateId.Grab ||
    actionStateId === ActionStateId.GrabPull ||
    (actionStateId === ActionStateId.GrabWait &&
      !(
        characterId !== undefined &&
        (isLinkCharacter(characterId) ||
          isSamusCharacter(characterId) ||
          isLucasCharacter(characterId))
      ))
  ) {
    return { type: "grab", direction: "forward" };
  }

  // Grounded Tilts
  if (actionStateId === ActionStateId.UTilt) {
    return { type: "tilt", direction: "up" };
  }
  if (actionStateId === ActionStateId.DTilt) {
    return { type: "tilt", direction: "down" };
  }
  if (
    actionStateId >= ActionStateId.FTilt1 &&
    actionStateId <= ActionStateId.FTilt5
  ) {
    return { type: "tilt", direction: "forward" };
  }

  // Grounded Smashes
  if (actionStateId === ActionStateId.USmash) {
    return { type: "smash", direction: "up" };
  }
  if (actionStateId === ActionStateId.DSmash) {
    return { type: "smash", direction: "down" };
  }
  if (
    actionStateId >= ActionStateId.FSmash1 &&
    actionStateId <= ActionStateId.FSmash5
  ) {
    return { type: "smash", direction: "forward" };
  }

  // Aerial Attacks
  if (actionStateId === ActionStateId.Nair) {
    return { type: "aerial", direction: "neutral" };
  }
  if (actionStateId === ActionStateId.Fair) {
    return { type: "aerial", direction: "forward" };
  }
  if (actionStateId === ActionStateId.Bair) {
    return { type: "aerial", direction: "back" };
  }
  if (actionStateId === ActionStateId.Uair) {
    return { type: "aerial", direction: "up" };
  }
  if (actionStateId === ActionStateId.Dair) {
    return { type: "aerial", direction: "down" };
  }

  return null;
}

/**
 * Returns whether a character can angle their attack (specifically forward tilt or forward smash).
 * - Fox, Captain Falcon, Samus can angle forward tilt (FTilt) attacks.
 * - Captain Falcon, Samus can angle forward smash (FSmash) attacks.
 */
export function canAngleAttack(
  characterId: number,
  attack: AttackInfo,
): boolean {
  if (attack.direction !== "forward") {
    return false;
  }
  if (attack.type === "tilt") {
    return (
      isFoxCharacter(characterId) ||
      isFalconCharacter(characterId) ||
      isSamusCharacter(characterId)
    );
  }
  if (attack.type === "smash") {
    return isFalconCharacter(characterId) || isSamusCharacter(characterId);
  }
  return false;
}
