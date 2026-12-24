/**
 * Display-name helpers and re-exports backed by @hopskipnfall/rmgr.
 */
import {
  ACTION_STATE_NAMES,
  ACTION_STATE_NAMES_JA,
  ActionStateId,
  CHARACTER_NAMES,
  CHARACTER_NAMES_JA,
  CharacterId,
  getActionStateName,
  getCharacterActionStateNames,
  getCharacterFamily,
  getCharacterGroup,
  getCharacterName,
  getGameDefinitions,
  getStageName,
  isAttackState,
  isCaptainFalconCharacter,
  isCaptureState,
  isCrouchState,
  isDamageState,
  isDeadOrRespawningState,
  isDeadState,
  isDonkeyKongCharacter,
  isDownBoundState,
  isDownState,
  isElectricHitState,
  isFoxCharacter,
  isGetUpAttackState,
  isGrabState,
  isHeavyLandingState,
  isJigglypuffCharacter,
  isJPOriginal12,
  isJumpSquatState,
  isJumpState,
  isKirbyCharacter,
  isLandingState,
  isLedgeGrabState,
  isLedgeState,
  isLinkCharacter,
  isLuigiCharacter,
  isMarioCharacter,
  isNAOriginal12,
  isNessCharacter,
  isPikachuCharacter,
  isProneState,
  isRespawnState,
  isRollForwardState,
  isRollState,
  isSamusCharacter,
  isShieldBreakState,
  isShieldState,
  isShieldStunState,
  isTechRollState,
  isTechState,
  isTumbleState,
  isYoshiCharacter,
  JP_ORIGINAL_12_IDS,
  NA_ORIGINAL_12_IDS,
  STAGE_NAMES,
  STAGE_NAMES_JA,
  StageId,
  type ActionStatePredicateOptions,
  type CharacterFamily,
  type CharacterGroup,
  type GameDefinitions,
  type GoodName,
  type LookupOptions,
} from "@hopskipnfall/rmgr";
import { stageDataName } from "../packages/smash-analysis/src/index.js";
import { getLanguage, type Language } from "./i18n.js";

export {
  ACTION_STATE_NAMES,
  ACTION_STATE_NAMES_JA,
  ActionStateId,
  CHARACTER_NAMES,
  CHARACTER_NAMES_JA,
  CharacterId,
  STAGE_NAMES,
  STAGE_NAMES_JA,
  StageId,
  getActionStateName,
  getCharacterActionStateNames,
  getCharacterFamily,
  getGameDefinitions,
  getCharacterGroup,
  isAttackState,
  isCaptainFalconCharacter,
  isCaptureState,
  isCrouchState,
  isDamageState,
  isDeadOrRespawningState,
  isDeadState,
  isDonkeyKongCharacter,
  isDownBoundState,
  isDownState,
  isElectricHitState,
  isFoxCharacter,
  isGetUpAttackState,
  isGrabState,
  isHeavyLandingState,
  isJigglypuffCharacter,
  isJPOriginal12,
  isJumpSquatState,
  isJumpState,
  isKirbyCharacter,
  isLandingState,
  isLedgeGrabState,
  isLedgeState,
  isLinkCharacter,
  isLuigiCharacter,
  isMarioCharacter,
  isNAOriginal12,
  isNessCharacter,
  isPikachuCharacter,
  isProneState,
  isRespawnState,
  isRollForwardState,
  isRollState,
  isSamusCharacter,
  isShieldBreakState,
  isShieldState,
  isShieldStunState,
  isTechRollState,
  isTechState,
  isTumbleState,
  isYoshiCharacter,
  JP_ORIGINAL_12_IDS,
  NA_ORIGINAL_12_IDS,
  type ActionStatePredicateOptions,
  type CharacterFamily,
  type CharacterGroup,
  type GameDefinitions,
  type GoodName,
  type LookupOptions,
};

/**
 * Display name for a character in the current UI language. rmgr-ts names
 * the Japanese-version characters "Pikachu (JP)" / "ピカチュウ (JP)"; the app
 * marks them with the 🇯🇵 flag instead, matching characterIconHtml's badge.
 */
export function characterName(
  id: number,
  lang?: Language,
  goodName?: string,
): string {
  const language = lang ?? getLanguage();
  return getCharacterName(id, { goodName, lang: language }).replace(
    / \(JP\)$/,
    " 🇯🇵",
  );
}

export function stageName(
  id: number,
  lang?: Language,
  goodName?: string,
): string {
  const language = lang ?? getLanguage();
  // The package names few of Smash Remix's own stages (0x29 up).
  if (id >= 0x29 && !(id in STAGE_NAMES)) {
    const name = stageDataName(id);
    if (name) return name;
  }
  return getStageName(id, { goodName, lang: language });
}

export function actionStateName(
  id: number,
  lang?: Language,
  goodName?: string,
  /** Resolves a character-specific special-move name (id >= 0x0dc) for one of the original 12 - see rmgr-ts's LookupOptions.characterId. */
  characterId?: number,
): string {
  const language = lang ?? getLanguage();
  return getActionStateName(id, { goodName, lang: language, characterId });
}
