import {
  ActionStateId,
  ITKind,
  ItemLinkId,
  WPKind,
  getActionStateName,
  getCharacterFamily,
  getItemKindName,
  isCaptureState,
  isGetUpAttackState,
  type CharacterFamily,
  type ItemUpdate,
  type PortIndex,
  type Replay,
  type StateFrame,
} from "@rmg-k/rmgr";
import { getLanguage, type Language } from "./i18n.js";

/**
 * Canonical move identifier shared by neutral opening attribution, per-move
 * filtering, and library summaries. Groups angle variants (FTilt1-5, FSmash1-5),
 * multi-hit jabs (Jab1/2, Attack13, Attack100*), and multi-stage special states
 * into one move name per kit slot.
 */
export type NeutralMoveId =
  | "jab"
  | "dash-attack"
  | "ftilt"
  | "utilt"
  | "dtilt"
  | "fsmash"
  | "usmash"
  | "dsmash"
  | "nair"
  | "fair"
  | "bair"
  | "uair"
  | "dair"
  | "grab"
  | "special-n"
  | "special-hi"
  | "special-lw"
  | "getup-attack"
  | "ledge-attack"
  | "projectile";

export interface NeutralMoveAttribution {
  readonly move: NeutralMoveId;
  /**
   * Raw Weapon/Item kind name (e.g. "Boomerang", "Bomb", "ThunderJoltAir") when
   * the hit was attributed via a live `ItemUpdate` rather than direct melee state.
   */
  readonly projectileKind?: string;
}

const LANDING_AIR_TO_MOVE: Readonly<Record<number, NeutralMoveId>> = {
  [ActionStateId.LandingAirN]: "nair",
  [ActionStateId.LandingAirF]: "fair",
  [ActionStateId.LandingAirB]: "bair",
  [ActionStateId.LandingAirHi]: "uair",
  [ActionStateId.LandingAirLw]: "dair",
};

const SPECIAL_SLOT_RE = /Special(?:Air)?(Hi|Lw|N)/;

/**
 * Maximum world-unit distance from victim torso center to a live Weapon/Item
 * for normal projectile hit attribution, and wider fallback for explosions or
 * tall column hitboxes (e.g. Link Bomb, Pikachu Thunder).
 */
const PROJECTILE_PRIMARY_MAX_DIST = 700;
const PROJECTILE_FALLBACK_MAX_DIST = 1200;

/**
 * Distance beyond which an attacker's own melee state yields to a projectile
 * currently sitting right on the victim (e.g. throwing Boomerang and swinging
 * across the stage on the frame the Boomerang connects).
 */
const DISTANT_MELEE_GUARD_DIST = 900;

/** Torso Y offset above fighter ground origin when measuring projectile distance. */
const VICTIM_TORSO_Y_OFFSET = 150;

/** True for missed Z-cancel aerial landing states (`0x0D6`-`0x0DB`: `LandingAirN`..`LandingAirX`). */
export function isMissedZCancelState(actionStateId: number): boolean {
  return (
    actionStateId >= ActionStateId.LandingAirN &&
    actionStateId <= ActionStateId.LandingAirX
  );
}

/** Maps `LandingAirN`..`LandingAirLw` directly to the aerial whose Z-cancel was missed, or null. */
export function missedZCancelAerialMove(
  actionStateId: number,
): NeutralMoveId | null {
  return LANDING_AIR_TO_MOVE[actionStateId] ?? null;
}

function isLedgeAttackState(actionStateId: number): boolean {
  return (
    actionStateId === ActionStateId.CliffAttackQuick ||
    actionStateId === ActionStateId.CliffAttackQuick2 ||
    actionStateId === ActionStateId.CliffAttackSlow ||
    actionStateId === ActionStateId.CliffAttackSlow2
  );
}

/**
 * Maps a fighter's `actionStateId` to a canonical `NeutralMoveId`, or `null`
 * if the state is not an attack/grab (including entry `Appear*` animations and
 * Kirby/Jigglypuff midair multi-jumps).
 */
export function classifyActionStateToMove(
  actionStateId: number,
  characterId?: number,
  goodName?: string,
): NeutralMoveId | null {
  switch (actionStateId) {
    case ActionStateId.Jab1:
    case ActionStateId.Jab2:
      return "jab";
    case ActionStateId.DashAttack:
      return "dash-attack";
    case ActionStateId.FTilt1:
    case ActionStateId.FTilt2:
    case ActionStateId.FTilt3:
    case ActionStateId.FTilt4:
    case ActionStateId.FTilt5:
      return "ftilt";
    case ActionStateId.UTilt:
      return "utilt";
    case ActionStateId.DTilt:
      return "dtilt";
    case ActionStateId.FSmash1:
    case ActionStateId.FSmash2:
    case ActionStateId.FSmash3:
    case ActionStateId.FSmash4:
    case ActionStateId.FSmash5:
      return "fsmash";
    case ActionStateId.USmash:
      return "usmash";
    case ActionStateId.DSmash:
      return "dsmash";
    case ActionStateId.Nair:
      return "nair";
    case ActionStateId.Fair:
      return "fair";
    case ActionStateId.Bair:
      return "bair";
    case ActionStateId.Uair:
      return "uair";
    case ActionStateId.Dair:
      return "dair";
    case ActionStateId.Grab:
    case ActionStateId.GrabPull:
    case ActionStateId.GrabWait:
    case ActionStateId.ThrowF:
    case ActionStateId.ThrowB:
      return "grab";
    default:
      break;
  }

  if (isGetUpAttackState(actionStateId)) return "getup-attack";
  if (isLedgeAttackState(actionStateId)) return "ledge-attack";

  if (actionStateId >= 0x0dc) {
    const name = getActionStateName(actionStateId, { characterId, goodName });
    if (name.startsWith("Attack13") || name.startsWith("Attack100")) {
      return "jab";
    }
    if (name.startsWith("Throw") || name.startsWith("HeavyThrow")) {
      return "grab";
    }
    const specialMatch = SPECIAL_SLOT_RE.exec(name);
    if (specialMatch) {
      const slot = specialMatch[1];
      if (slot === "Hi") return "special-hi";
      if (slot === "Lw") return "special-lw";
      return "special-n";
    }
  }

  return null;
}

function mapItemToMove(item: ItemUpdate): NeutralMoveAttribution {
  const kindName = getItemKindName(item.linkId, item.kind);
  if (item.linkId === ItemLinkId.Weapon) {
    switch (item.kind) {
      case WPKind.Fireball:
      case WPKind.Blaster:
      case WPKind.ChargeShot:
      case WPKind.Boomerang:
      case WPKind.ThunderJoltAir:
      case WPKind.ThunderJoltGround:
      case WPKind.PKFire:
        return { move: "special-n", projectileKind: kindName };
      case WPKind.Cutter:
      case WPKind.EggThrow:
      case WPKind.SpinAttack:
      case WPKind.PKThunderHead:
      case WPKind.PKThunderTrail:
        return { move: "special-hi", projectileKind: kindName };
      case WPKind.SamusBomb:
      case WPKind.YoshiStar:
      case WPKind.ThunderHead:
      case WPKind.ThunderTrail:
        return { move: "special-lw", projectileKind: kindName };
      default:
        return { move: "projectile", projectileKind: kindName };
    }
  }
  if (item.linkId === ItemLinkId.Item) {
    if (item.kind === ITKind.Bomb) {
      return { move: "special-lw", projectileKind: kindName };
    }
    if (item.kind === ITKind.PKFirePillar) {
      return { move: "special-n", projectileKind: kindName };
    }
  }
  return { move: "projectile", projectileKind: kindName };
}

function findNearestItem(
  replay: Replay,
  hitFrameIndex: number,
  victimPort: PortIndex,
  victimFallback: StateFrame,
  maxDist: number,
  lookbackFrames: readonly number[],
): { attr: NeutralMoveAttribution; dist: number } | null {
  let best: { attr: NeutralMoveAttribution; dist: number } | null = null;
  for (const offset of lookbackFrames) {
    const fIdx = hitFrameIndex - offset;
    if (fIdx < 0) continue;
    const items = replay.frames[fIdx]?.items;
    if (!items || items.length === 0) continue;
    const vState =
      replay.frames[fIdx]?.ports[victimPort]?.state ?? victimFallback;
    for (const item of items) {
      const dist = Math.hypot(
        item.positionX - vState.positionX,
        item.positionY - (vState.positionY + VICTIM_TORSO_Y_OFFSET),
      );
      if (dist <= maxDist && (!best || dist < best.dist)) {
        best = { attr: mapItemToMove(item), dist };
      }
    }
  }
  return best;
}

/**
 * Attributes which move `attackerPort` used to land the opening hit or grab on
 * `victimPort` at `hitFrameIndex`.
 *
 * Handles:
 * 1. Normal grabs and command-grab specials (e.g. Falcon Dive, Yoshi Egg Lay, Kirby Inhale).
 * 2. Direct melee hits on the hit frame, simultaneous trades (attacker already in hitstun
 *    on the hit frame, recovered from `hitFrameIndex - 1`), and late aerial landings.
 * 3. Free-flying weapons/items (Boomerang, Thunder Jolt, Fireball, Blaster, Bomb, Egg Throw,
 *    etc.), including freshly exploded bombs/eggs whose `ItemUpdate` disappeared 1-3f prior.
 */
export function attributeOpeningMove(
  replay: Replay,
  hitFrameIndex: number,
  attackerPort: PortIndex,
  victimPort: PortIndex,
  hitType: "attack" | "grab",
): NeutralMoveAttribution | null {
  const goodName = replay.header?.goodName;
  const aCurr = replay.frames[hitFrameIndex]?.ports[attackerPort]?.state;
  const aPrev = replay.frames[hitFrameIndex - 1]?.ports[attackerPort]?.state;
  const aPrev2 = replay.frames[hitFrameIndex - 2]?.ports[attackerPort]?.state;
  const vCurr = replay.frames[hitFrameIndex]?.ports[victimPort]?.state;
  if (!aCurr || !vCurr) return null;

  // 1. Grabs & command grabs: inspect attacker's state first so command-grab
  // specials (Falcon Dive, Yoshi Egg Lay, Kirby Inhale) keep their special slot
  // instead of collapsing into generic "grab".
  if (hitType === "grab" || isCaptureState(vCurr.actionStateId)) {
    const currMove = classifyActionStateToMove(
      aCurr.actionStateId,
      aCurr.characterId,
      goodName,
    );
    if (currMove) return { move: currMove };
    if (aPrev) {
      const prevMove = classifyActionStateToMove(
        aPrev.actionStateId,
        aPrev.characterId,
        goodName,
      );
      if (prevMove) return { move: prevMove };
    }
    return { move: "grab" };
  }

  const distPlayers = Math.hypot(
    aCurr.positionX - vCurr.positionX,
    aCurr.positionY - vCurr.positionY,
  );
  const nearItem = findNearestItem(
    replay,
    hitFrameIndex,
    victimPort,
    vCurr,
    PROJECTILE_PRIMARY_MAX_DIST,
    [0, 1],
  );

  // 2. Attacker actively in a move state on the hit frame.
  const currMove = classifyActionStateToMove(
    aCurr.actionStateId,
    aCurr.characterId,
    goodName,
  );
  if (currMove) {
    if (nearItem && distPlayers > DISTANT_MELEE_GUARD_DIST) {
      return nearItem.attr;
    }
    return { move: currMove };
  }

  // 3. Attacker in a move state on frame i-1 (trades or last active frame before exit).
  if (aPrev) {
    const prevMove = classifyActionStateToMove(
      aPrev.actionStateId,
      aPrev.characterId,
      goodName,
    );
    if (prevMove) {
      if (nearItem && distPlayers > DISTANT_MELEE_GUARD_DIST) {
        return nearItem.attr;
      }
      return { move: prevMove };
    }
  }

  // 4. Nearby projectile / weapon / item.
  if (nearItem) {
    return nearItem.attr;
  }

  // 5. Late aerial landing on hit frame (or attack ending at i-2 within melee range).
  if (aPrev2 && distPlayers <= DISTANT_MELEE_GUARD_DIST) {
    const prev2Move = classifyActionStateToMove(
      aPrev2.actionStateId,
      aPrev2.characterId,
      goodName,
    );
    if (prev2Move) return { move: prev2Move };
  }
  const landingAerial = missedZCancelAerialMove(aCurr.actionStateId);
  if (landingAerial && distPlayers <= DISTANT_MELEE_GUARD_DIST) {
    return { move: landingAerial };
  }

  // 6. Wider / short-lookback projectile fallback (e.g. bomb or egg explosion hitbox
  // lingering 1-3 frames after its ItemUpdate disappears, or Pikachu Thunder).
  const widerItem = findNearestItem(
    replay,
    hitFrameIndex,
    victimPort,
    vCurr,
    PROJECTILE_FALLBACK_MAX_DIST,
    [0, 1, 2, 3],
  );
  if (widerItem) {
    return widerItem.attr;
  }

  return null;
}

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
