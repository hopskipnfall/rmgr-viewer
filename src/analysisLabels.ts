import { getCharacterFamily, type CharacterFamily } from "@hopskipnfall/rmgr";
import type {
  DICardinalDirection,
  NeutralMoveId,
} from "../packages/smash-analysis/src/index.js";
import { getLanguage, type Language } from "./i18n.js";

/** Display text for the ids the analysis library returns. */

export const DI_ARROW_GLYPHS: Record<DICardinalDirection, string> = {
  neutral: "•",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
  "up-left": "↖",
  "up-right": "↗",
  "down-left": "↙",
  "down-right": "↘",
};

const GENERIC_MOVE_LABELS_EN: Readonly<Record<NeutralMoveId, string>> = {
  jab: "Jab",
  "dash-attack": "Dash Atk",
  ftilt: "FTilt",
  utilt: "UTilt",
  dtilt: "DTilt",
  fsmash: "FSmash",
  usmash: "USmash",
  dsmash: "DSmash",
  nair: "Nair",
  fair: "Fair",
  bair: "Bair",
  uair: "Uair",
  dair: "Dair",
  grab: "Grab",
  "special-n": "Neutral B",
  "special-hi": "Up B",
  "special-lw": "Down B",
  "getup-attack": "Getup Atk",
  "ledge-attack": "Ledge Atk",
  projectile: "Projectile",
};

const GENERIC_MOVE_LABELS_JA: Readonly<Record<NeutralMoveId, string>> = {
  jab: "弱",
  "dash-attack": "DA",
  ftilt: "横強",
  utilt: "上強",
  dtilt: "下強",
  fsmash: "横スマ",
  usmash: "上スマ",
  dsmash: "下スマ",
  nair: "空N",
  fair: "空前",
  bair: "空後",
  uair: "空上",
  dair: "空下",
  grab: "掴み",
  "special-n": "NB",
  "special-hi": "上B",
  "special-lw": "下B",
  "getup-attack": "起き上がり攻撃",
  "ledge-attack": "崖攻撃",
  projectile: "飛び道具",
};

type SpecialSlot = "special-n" | "special-hi" | "special-lw";

const ORIGINAL_12_SPECIAL_LABELS_EN: Readonly<
  Record<CharacterFamily, Readonly<Record<SpecialSlot, string>>>
> = {
  mario: {
    "special-n": "Fireball",
    "special-hi": "Super Jump Punch",
    "special-lw": "Mario Tornado",
  },
  luigi: {
    "special-n": "Fireball",
    "special-hi": "Super Jump Punch",
    "special-lw": "Luigi Cyclone",
  },
  fox: {
    "special-n": "Blaster",
    "special-hi": "Fire Fox",
    "special-lw": "Reflector",
  },
  donkeyKong: {
    "special-n": "Giant Punch",
    "special-hi": "Spinning Kong",
    "special-lw": "Hand Slap",
  },
  samus: {
    "special-n": "Charge Shot",
    "special-hi": "Screw Attack",
    "special-lw": "Bomb",
  },
  link: {
    "special-n": "Boomerang",
    "special-hi": "Spin Attack",
    "special-lw": "Bomb",
  },
  yoshi: {
    "special-n": "Egg Lay",
    "special-hi": "Egg Throw",
    "special-lw": "Yoshi Bomb",
  },
  captainFalcon: {
    "special-n": "Falcon Punch",
    "special-hi": "Falcon Dive",
    "special-lw": "Falcon Kick",
  },
  kirby: {
    "special-n": "Inhale",
    "special-hi": "Final Cutter",
    "special-lw": "Stone",
  },
  pikachu: {
    "special-n": "Thunder Jolt",
    "special-hi": "Quick Attack",
    "special-lw": "Thunder",
  },
  jigglypuff: {
    "special-n": "Pound",
    "special-hi": "Sing",
    "special-lw": "Rest",
  },
  ness: {
    "special-n": "PK Fire",
    "special-hi": "PK Thunder",
    "special-lw": "PSI Magnet",
  },
};

const PROJECTILE_KIND_LABELS_EN: Readonly<Record<string, string>> = {
  Fireball: "Fireball",
  Blaster: "Blaster",
  ChargeShot: "Charge Shot",
  SamusBomb: "Bomb",
  Cutter: "Final Cutter",
  EggThrow: "Egg Throw",
  YoshiStar: "Yoshi Bomb",
  Boomerang: "Boomerang",
  SpinAttack: "Spin Attack",
  ThunderJoltAir: "Thunder Jolt",
  ThunderJoltGround: "Thunder Jolt",
  ThunderHead: "Thunder",
  ThunderTrail: "Thunder",
  PKFire: "PK Fire",
  PKFirePillar: "PK Fire",
  PKThunderHead: "PK Thunder",
  PKThunderTrail: "PK Thunder",
  Bomb: "Bomb",
};

/**
 * Formats a `NeutralMoveId` for display. In English, resolves character-specific
 * special move names for the original 12 characters (both US and JP IDs) and
 * prefers `projectileKind` when present (so e.g. Kirby's copied Thunder Jolt
 * reads "Thunder Jolt" rather than "Inhale").
 */
export function formatNeutralMove(
  move: NeutralMoveId,
  options?: {
    characterId?: number;
    projectileKind?: string;
    goodName?: string;
    lang?: Language;
  },
): string {
  const lang = options?.lang ?? getLanguage();
  if (lang === "ja") {
    return GENERIC_MOVE_LABELS_JA[move];
  }

  if (options?.projectileKind) {
    const mapped = PROJECTILE_KIND_LABELS_EN[options.projectileKind];
    if (mapped) return mapped;
  }

  if (
    (move === "special-n" || move === "special-hi" || move === "special-lw") &&
    options?.characterId !== undefined
  ) {
    const family = getCharacterFamily(options.characterId, options.goodName);
    if (family) {
      return ORIGINAL_12_SPECIAL_LABELS_EN[family][move];
    }
  }

  return GENERIC_MOVE_LABELS_EN[move];
}
