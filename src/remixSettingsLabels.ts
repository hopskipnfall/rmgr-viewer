/**
 * Human-readable field labels for Remix's Toggles.asm Gameplay/Stage
 * Settings (`RemixGameplaySettings`/`RemixStageSettings` from @hopskipnfall/rmgr,
 * recorder schema 3+ - RMGR_SPEC.md §5.1.1/§5.1.2). English only, matching
 * @hopskipnfall/rmgr's own `getRemixSettingValueName()`, which likewise has no
 * translated value tables - these are Smash Remix's own in-game menu
 * terminology, not UI chrome, so they're left untranslated rather than
 * guessing at a Japanese localization the upstream project doesn't provide.
 */
import type {
  RemixGameplaySettings,
  RemixSettingField,
  RemixStageSettings,
} from "@hopskipnfall/rmgr";
import { DREAM_LAND_STAGE_ID } from "../packages/smash-analysis/src/index.js";

export const REMIX_GAMEPLAY_SETTING_FIELD_ORDER: readonly (keyof RemixGameplaySettings)[] =
  [
    "hitstun",
    "hitlag",
    "di",
    "japaneseSounds",
    "japaneseStunSleep",
    "momentumSlide",
    "shieldStun",
    "zCancel",
    "punishFailedZCancel",
    "improvedAI",
    "tripping",
    "rage",
    "footstoolJumping",
    "airDodging",
    "jabLocking",
    "edgeCJumping",
    "perfectShielding",
    "parrying",
    "spotDodging",
    "fastFallAerials",
    "ledgeTrumping",
    "wallTeching",
    "chargeSmashes",
    "itemContainers",
    "gameSpeed",
    "specialZoom",
    "blastzoneWarp",
    "singleButtonMode",
    "allItemsRDropAerial",
    "moveStaling",
    "stopwatchItem",
  ];

export const REMIX_STAGE_SETTING_FIELD_ORDER: readonly (keyof RemixStageSettings)[] =
  [
    "stageSelectLayout",
    "hazardMode",
    "whispyMode",
    "saffronPokemonRate",
    "pokemonAnnouncer",
    "dragonKingHUD",
    "cameraMode",
    "yoshiIslandCloudAnims",
  ];

const REMIX_SETTING_FIELD_LABELS: Readonly<Record<string, string>> = {
  hitstun: "Hitstun",
  hitlag: "Hitlag",
  di: "DI",
  japaneseSounds: "Japanese Sounds",
  japaneseStunSleep: "Japanese Stun/Sleep",
  momentumSlide: "Momentum Slide",
  shieldStun: "Shield Stun",
  zCancel: "Z-Cancel",
  punishFailedZCancel: "Punish Failed Z-Cancel",
  improvedAI: "Improved AI",
  tripping: "Tripping",
  rage: "Rage",
  footstoolJumping: "Footstool Jumping",
  airDodging: "Air Dodging",
  jabLocking: "Jab Locking",
  edgeCJumping: "Edge-Cancel Jumping",
  perfectShielding: "Perfect Shielding",
  parrying: "Parrying",
  spotDodging: "Spot Dodging",
  fastFallAerials: "Fast-Fall Aerials",
  ledgeTrumping: "Ledge Trumping",
  wallTeching: "Wall Teching",
  chargeSmashes: "Charge Smashes",
  itemContainers: "Item Containers",
  gameSpeed: "Game Speed",
  specialZoom: "Special Zoom",
  blastzoneWarp: "Blastzone Warp",
  singleButtonMode: "Single Button Mode",
  allItemsRDropAerial: "All Items R-Drop Aerial",
  moveStaling: "Move Staling",
  stopwatchItem: "Stopwatch Item",
  stageSelectLayout: "Stage Select Layout",
  hazardMode: "Hazard Mode",
  whispyMode: "Whispy Mode",
  saffronPokemonRate: "Saffron Pokémon Rate",
  pokemonAnnouncer: "Pokémon Announcer",
  dragonKingHUD: "Dragon King HUD",
  cameraMode: "Camera Mode",
  yoshiIslandCloudAnims: "Yoshi's Island Cloud Anims",
};

/** Human-readable field label, e.g. `remixSettingFieldLabel("zCancel")` -> `"Z-Cancel"`. */
export function remixSettingFieldLabel(field: RemixSettingField): string {
  return REMIX_SETTING_FIELD_LABELS[field] ?? field;
}

/** `whispyMode` value for Japanese (`0`=Normal, `1`=Japanese, `2`=Super, `3`=Hyper). */
export const REMIX_WHISPY_MODE_JAPANESE = 1;

/**
 * Whether a match's settings are equivalent to the Japanese release.
 *
 * Gameplay: matches Remix's "Japanese" preset - confirmed 2026-09-22 (Jonn)
 * by diffing a default-NA-settings replay against one recorded with the
 * Japanese preset enabled: exactly these 5 gameplay fields flip to their
 * Japanese value. `japaneseSounds` is deliberately excluded (a cosmetic
 * audio toggle, not part of the preset's gameplay identity).
 *
 * Stage: the same diff also flipped `whispyMode` (to 1 = Japanese; Remix's
 * Toggles.asm sets `whispy_mode.JAPANESE` in the Japanese profile) and
 * `pokemonAnnouncer`. Whispy Woods behaves differently in the Japanese
 * release, so `whispyMode` is required to be Japanese, but only when the
 * match is on Dream Land (`stageId` === DREAM_LAND_STAGE_ID); on any other
 * stage it has no effect and is ignored. `pokemonAnnouncer` stays excluded
 * (audio only, no gameplay effect). If `stageId` is unknown, the Whispy
 * check is skipped; if the match is on Dream Land but `stageSettings` is
 * missing, the result is `false` (can't confirm).
 *
 * A game that matches this only means the BASE game rules are the Japanese
 * release's - the characters being played could still be non-Japanese-region
 * IDs, independent of this preset.
 */
export function isJapaneseVersionGameplaySettings(
  gameplaySettings: RemixGameplaySettings,
  stageSettings: RemixStageSettings | undefined,
  stageId: number | undefined,
): boolean {
  const gameplayIsJapanese =
    gameplaySettings.hitlag === 1 &&
    gameplaySettings.di === 1 &&
    gameplaySettings.japaneseStunSleep === 1 &&
    gameplaySettings.momentumSlide === 1 &&
    gameplaySettings.shieldStun === 1;
  if (!gameplayIsJapanese) return false;
  if (stageId !== DREAM_LAND_STAGE_ID) return true;
  return stageSettings?.whispyMode === REMIX_WHISPY_MODE_JAPANESE;
}
