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
} from "@hopskipnfall/rmgr";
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

/**
 * Known fighter-spawned `WPKind` / `ITKind` names per original-12 character
 * family. `ItemUpdate` carries no owner port, so filtering by kinds the
 * attacker's character can actually produce prevents crediting the victim's
 * own projectile (e.g. Samus Bomb or Mario Fireball credited to Falcon) or
 * unmapped/stage items (e.g. Bumper, Weapon 0x26). Kirby can produce Final
 * Cutter plus any copyable neutral-B projectile.
 */
const ALLOWED_PROJECTILE_KINDS_BY_FAMILY: Readonly<
  Record<CharacterFamily, ReadonlySet<string>>
> = {
  mario: new Set(["Fireball"]),
  luigi: new Set(["Fireball"]),
  fox: new Set(["Blaster"]),
  donkeyKong: new Set(),
  samus: new Set(["ChargeShot", "SamusBomb"]),
  link: new Set(["Boomerang", "SpinAttack", "Bomb"]),
  yoshi: new Set(["EggThrow", "YoshiStar"]),
  captainFalcon: new Set(),
  kirby: new Set([
    "Cutter",
    "Fireball",
    "Blaster",
    "ChargeShot",
    "Boomerang",
    "ThunderJoltAir",
    "ThunderJoltGround",
    "PKFire",
    "PKFirePillar",
  ]),
  pikachu: new Set([
    "ThunderJoltAir",
    "ThunderJoltGround",
    "ThunderHead",
    "ThunderTrail",
  ]),
  jigglypuff: new Set(),
  ness: new Set(["PKFire", "PKFirePillar", "PKThunderHead", "PKThunderTrail"]),
};

const ALL_KNOWN_FIGHTER_PROJECTILE_KINDS: ReadonlySet<string> = new Set(
  Object.values(ALLOWED_PROJECTILE_KINDS_BY_FAMILY).flatMap((s) => [...s]),
);

function mapItemToMove(item: ItemUpdate): NeutralMoveAttribution | null {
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
        return null;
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
  return null;
}

function isAllowedAttackerProjectile(
  attr: NeutralMoveAttribution,
  attackerFamily: CharacterFamily | null | undefined,
): boolean {
  const kind = attr.projectileKind;
  if (!kind) return false;
  if (attackerFamily) {
    return ALLOWED_PROJECTILE_KINDS_BY_FAMILY[attackerFamily].has(kind);
  }
  // For non-original (Remix) characters, still restrict to recognized fighter
  // projectile kinds so stage hazards/bumpers aren't misattributed.
  return ALL_KNOWN_FIGHTER_PROJECTILE_KINDS.has(kind);
}

function findNearestItem(
  replay: Replay,
  hitFrameIndex: number,
  victimPort: PortIndex,
  victimFallback: StateFrame,
  attackerFamily: CharacterFamily | null | undefined,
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
      const attr = mapItemToMove(item);
      if (!attr || !isAllowedAttackerProjectile(attr, attackerFamily)) {
        continue;
      }
      const dist = Math.hypot(
        item.positionX - vState.positionX,
        item.positionY - (vState.positionY + VICTIM_TORSO_Y_OFFSET),
      );
      if (dist <= maxDist && (!best || dist < best.dist)) {
        best = { attr, dist };
      }
    }
  }
  return best;
}

/**
 * Checks whether `ownerCharacterId` has a known projectile within `maxDist` of
 * `targetPort` at `frameIndex` (or 1f prior). Used by shield-pressure detection
 * to confirm a victim projectile caused the opponent's shield stun.
 */
export function findAllowedProjectileNearTarget(
  replay: Replay,
  frameIndex: number,
  ownerCharacterId: number,
  targetPort: PortIndex,
  maxDist: number = PROJECTILE_PRIMARY_MAX_DIST,
): NeutralMoveAttribution | null {
  const targetState = replay.frames[frameIndex]?.ports[targetPort]?.state;
  if (!targetState) return null;
  const family = getCharacterFamily(ownerCharacterId, replay.header?.goodName);
  const found = findNearestItem(
    replay,
    frameIndex,
    targetPort,
    targetState,
    family,
    maxDist,
    [0, 1],
  );
  return found?.attr ?? null;
}

/**
 * Attributes which move `attackerPort` used to land the opening hit or grab on
 * `victimPort` at `hitFrameIndex`.
 *
 * Handles:
 * 1. Normal grabs and command-grab specials (e.g. Falcon Dive, Yoshi Egg Lay, Kirby Inhale).
 * 2. Direct melee hits on the hit frame, simultaneous trades (attacker already in hitstun
 *    on the hit frame, recovered from `hitFrameIndex - 1`), and late aerial landings.
 * 3. Free-flying character projectiles/items (Boomerang, Thunder Jolt, Fireball, Blaster,
 *    Bomb, Egg Throw, etc.), filtered by kinds the attacker's character family can spawn
 *    (Kirby copies included), with a 1-3f lookback for exploding bombs/eggs.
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

  const attackerFamily = getCharacterFamily(aCurr.characterId, goodName);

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
    attackerFamily,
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

  // 4. Nearby projectile / weapon / item owned by attacker's character family.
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
    attackerFamily,
    PROJECTILE_FALLBACK_MAX_DIST,
    [0, 1, 2, 3],
  );
  if (widerItem) {
    return widerItem.attr;
  }

  return null;
}

/**
 * First active `actionFrameCounter` for every original-12 character and move
 * slot, extracted from `ssb-decomp-re` motion scripts (`src/ft/ftdata.c` +
 * `src/relocData/*MainMotion.c`) and verified 1:1 against recorded
 * `actionFrameCounter` values on first-frame hits.
 *
 * Most moves enter before `ftMainPlayAnimEventsAll` and land their first
 * hitbox at `max(0, decompScriptWait - 1)`. Dash attack enters during
 * `Dash`/`Run`'s `ProcInterrupt` after animation advance, so its first active
 * `actionFrameCounter` is `decompScriptWait` (+1 relative to normals/aerials).
 *
 * When a victim is interrupted mid-move at `victimMoveFrame = prev.actionFrameCounter + 1`,
 * `victimMoveFrame < firstActiveAfc` means their hitbox/projectile had not come out yet
 * (`stuffed-startup`), whereas `victimMoveFrame >= firstActiveAfc` means it was already
 * active or in recovery (`whiff-punish`).
 *
 * Common move startup frames are identical across US and JP builds.
 */
type FirstActiveTable = Partial<Record<NeutralMoveId, number>>;

const FIRST_ACTIVE_AFC_BY_FAMILY: Readonly<
  Record<CharacterFamily, FirstActiveTable>
> = {
  mario: {
    jab: 1,
    "dash-attack": 7,
    ftilt: 7,
    utilt: 4,
    dtilt: 4,
    fsmash: 15,
    usmash: 6,
    dsmash: 7,
    nair: 2,
    fair: 10,
    bair: 9,
    uair: 1,
    dair: 9,
    grab: 5,
    "getup-attack": 19,
    "ledge-attack": 2,
    "special-n": 15,
    "special-hi": 1,
    "special-lw": 0,
  },
  fox: {
    jab: 2,
    "dash-attack": 4,
    ftilt: 5,
    utilt: 5,
    dtilt: 5,
    fsmash: 11,
    usmash: 5,
    dsmash: 5,
    nair: 3,
    fair: 5,
    bair: 3,
    uair: 5,
    dair: 3,
    grab: 5,
    "getup-attack": 16,
    "ledge-attack": 0,
    "special-n": 24,
    "special-hi": 0,
    "special-lw": 0,
  },
  donkeyKong: {
    jab: 4,
    "dash-attack": 2,
    ftilt: 11,
    utilt: 3,
    dtilt: 10,
    fsmash: 26,
    usmash: 15,
    dsmash: 11,
    nair: 3,
    fair: 7,
    bair: 7,
    uair: 2,
    dair: 5,
    grab: 5,
    "getup-attack": 19,
    "ledge-attack": 1,
    "special-n": 8,
    "special-hi": 2,
    "special-lw": 15,
  },
  samus: {
    jab: 3,
    "dash-attack": 6,
    ftilt: 6,
    utilt: 7,
    dtilt: 7,
    fsmash: 11,
    usmash: 16,
    dsmash: 7,
    nair: 3,
    fair: 4,
    bair: 4,
    uair: 5,
    dair: 3,
    grab: 19,
    "getup-attack": 17,
    "ledge-attack": 4,
    "special-n": 0,
    "special-hi": 3,
    "special-lw": 9,
  },
  luigi: {
    jab: 1,
    "dash-attack": 2,
    ftilt: 7,
    utilt: 4,
    dtilt: 2,
    fsmash: 15,
    usmash: 6,
    dsmash: 7,
    nair: 2,
    fair: 10,
    bair: 9,
    uair: 1,
    dair: 9,
    grab: 5,
    "getup-attack": 19,
    "ledge-attack": 2,
    "special-n": 15,
    "special-hi": 1,
    "special-lw": 0,
  },
  link: {
    jab: 5,
    "dash-attack": 8,
    ftilt: 14,
    utilt: 7,
    dtilt: 11,
    fsmash: 15,
    usmash: 10,
    dsmash: 8,
    nair: 3,
    fair: 14,
    bair: 5,
    uair: 4,
    dair: 4,
    grab: 16,
    "getup-attack": 15,
    "ledge-attack": 6,
    "special-n": 25,
    "special-hi": 7,
    "special-lw": 28,
  },
  kirby: {
    jab: 2,
    "dash-attack": 4,
    ftilt: 3,
    utilt: 3,
    dtilt: 3,
    fsmash: 9,
    usmash: 13,
    dsmash: 6,
    nair: 2,
    fair: 7,
    bair: 5,
    uair: 9,
    dair: 3,
    grab: 5,
    "getup-attack": 17,
    "ledge-attack": 0,
    "special-n": 0,
    "special-hi": 22,
    "special-lw": 5,
  },
  jigglypuff: {
    jab: 4,
    "dash-attack": 4,
    ftilt: 6,
    utilt: 6,
    dtilt: 10,
    fsmash: 11,
    usmash: 7,
    dsmash: 6,
    nair: 5,
    fair: 7,
    bair: 7,
    uair: 7,
    dair: 3,
    grab: 5,
    "getup-attack": 17,
    "ledge-attack": 0,
    "special-n": 11,
    "special-hi": 27,
    "special-lw": 0,
  },
  captainFalcon: {
    jab: 4,
    "dash-attack": 6,
    ftilt: 8,
    utilt: 7,
    dtilt: 7,
    fsmash: 15,
    usmash: 3,
    dsmash: 7,
    nair: 3,
    fair: 6,
    bair: 6,
    uair: 4,
    dair: 6,
    grab: 5,
    "getup-attack": 17,
    "ledge-attack": 3,
    "special-n": 41,
    "special-hi": 12,
    "special-lw": 11,
  },
  ness: {
    jab: 1,
    "dash-attack": 7,
    ftilt: 6,
    utilt: 4,
    dtilt: 3,
    fsmash: 17,
    usmash: 12,
    dsmash: 12,
    nair: 4,
    fair: 9,
    bair: 9,
    uair: 7,
    dair: 3,
    grab: 5,
    "getup-attack": 19,
    "ledge-attack": 2,
    "special-n": 19,
    "special-hi": 0,
    "special-lw": 13,
  },
  pikachu: {
    jab: 1,
    "dash-attack": 4,
    ftilt: 4,
    utilt: 4,
    dtilt: 5,
    fsmash: 20,
    usmash: 9,
    dsmash: 9,
    nair: 2,
    fair: 6,
    bair: 9,
    uair: 2,
    dair: 7,
    grab: 5,
    "getup-attack": 11,
    "ledge-attack": 2,
    "special-n": 20,
    "special-hi": 0,
    "special-lw": 23,
  },
  yoshi: {
    jab: 2,
    "dash-attack": 8,
    ftilt: 7,
    utilt: 6,
    dtilt: 7,
    fsmash: 17,
    usmash: 8,
    dsmash: 5,
    nair: 4,
    fair: 10,
    bair: 9,
    uair: 8,
    dair: 3,
    grab: 14,
    "getup-attack": 13,
    "ledge-attack": 0,
    "special-n": 24,
    "special-hi": 3,
    "special-lw": 23,
  },
};

/** Decomp first-active `actionFrameCounter` for `Jab2` (`0x0bf`), which restarts `actionFrameCounter`. */
const JAB2_FIRST_ACTIVE_AFC: Partial<Record<CharacterFamily, number>> = {
  mario: 2,
  fox: 3,
  donkeyKong: 5,
  samus: 6,
  luigi: 2,
  link: 5,
  kirby: 2,
  jigglypuff: 4,
  captainFalcon: 3,
  ness: 2,
  yoshi: 0,
};

/** Decomp first-active `actionFrameCounter` for `Attack13` (Jab 3). */
const JAB3_FIRST_ACTIVE_AFC: Partial<Record<CharacterFamily, number>> = {
  mario: 2,
  luigi: 2,
  link: 5,
  captainFalcon: 4,
  ness: 5,
};

const DEFAULT_FIRST_ACTIVE_AFC: Readonly<Record<NeutralMoveId, number>> = {
  jab: 3,
  "dash-attack": 6,
  ftilt: 7,
  utilt: 5,
  dtilt: 6,
  fsmash: 15,
  usmash: 9,
  dsmash: 7,
  nair: 3,
  fair: 8,
  bair: 7,
  uair: 5,
  dair: 5,
  grab: 5,
  "getup-attack": 17,
  "ledge-attack": 2,
  "special-n": 15,
  "special-hi": 5,
  "special-lw": 10,
  projectile: 0,
};

const COPY_PREFIX_TO_FAMILY: ReadonlyArray<readonly [string, CharacterFamily]> =
  [
    ["CopyMario", "mario"],
    ["CopyFox", "fox"],
    ["CopyDonkey", "donkeyKong"],
    ["CopySamus", "samus"],
    ["CopyLuigi", "luigi"],
    ["CopyLink", "link"],
    ["CopyYoshi", "yoshi"],
    ["CopyCaptain", "captainFalcon"],
    ["CopyPikachu", "pikachu"],
    ["CopyPurin", "jigglypuff"],
    ["CopyNess", "ness"],
  ];

/**
 * Returns the first active `actionFrameCounter` for `move` on `characterId`
 * (and optional `actionStateId` for multi-phase jabs and specials like `*End`
 * or Fox aerial Laser). Returns `0` for states that are already active or in
 * endlag so interruptions during those states classify as `whiff-punish`.
 */
export function getMoveFirstActiveAfc(
  move: NeutralMoveId,
  characterId?: number,
  actionStateId?: number,
  goodName?: string,
): number {
  const family =
    characterId !== undefined
      ? getCharacterFamily(characterId, goodName)
      : undefined;

  if (actionStateId !== undefined) {
    // Grab hold/pull/throw states are already past grab startup.
    if (
      actionStateId === ActionStateId.GrabPull ||
      actionStateId === ActionStateId.GrabWait ||
      actionStateId === ActionStateId.ThrowF ||
      actionStateId === ActionStateId.ThrowB
    ) {
      return 0;
    }

    // Jab2 (0x0bf) restarts actionFrameCounter with its own startup.
    if (actionStateId === ActionStateId.Jab2 && family) {
      const jab2 = JAB2_FIRST_ACTIVE_AFC[family];
      if (jab2 !== undefined) return jab2;
    }

    const stateName = getActionStateName(actionStateId, {
      characterId,
      goodName,
    });
    if (stateName) {
      // Jab3 (`Attack13`) restarts actionFrameCounter with its own startup.
      if (stateName === "Attack13" && family) {
        const jab3 = JAB3_FIRST_ACTIVE_AFC[family];
        if (jab3 !== undefined) return jab3;
      }
      // Rapid-jab (`Attack100*`) is already a continuation past Jab1.
      if (stateName.startsWith("Attack100")) {
        return 0;
      }
      // Multi-phase special endings, active loops, landings, and rebounds are past startup.
      if (
        /(?:End|Landing|Loop|Hold|Catch|Rebound|Bound|Spit|Absorb|Reflect|Hit)/.test(
          stateName,
        ) &&
        !/Start/.test(stateName)
      ) {
        return 0;
      }
      // Pre-launch Up-B startup states (no active hitbox yet until launch state).
      if (/Special(?:Air)?HiStart/.test(stateName)) {
        if (family === "pikachu") return 13;
        if (family === "ness") return 19;
        if (family === "fox") return 35;
      }
      // Kirby Stone startup is 6f grounded, 18f aerial.
      if (family === "kirby" && /SpecialAirLwStart/.test(stateName)) {
        return 17;
      }
      // Fox aerial Laser fires on frame 15 (afc 14) vs grounded frame 25 (afc 24).
      if (family === "fox" && /SpecialAirN/.test(stateName)) {
        return 14;
      }
      // Kirby copied neutral-B inherits the copied character's neutral-B startup.
      if (family === "kirby" && stateName.startsWith("Copy")) {
        for (const [prefix, copiedFamily] of COPY_PREFIX_TO_FAMILY) {
          if (stateName.startsWith(prefix)) {
            if (copiedFamily === "fox" && /SpecialAirN/.test(stateName)) {
              return 14;
            }
            return FIRST_ACTIVE_AFC_BY_FAMILY[copiedFamily]["special-n"] ?? 15;
          }
        }
      }
    }
  }

  if (family) {
    const val = FIRST_ACTIVE_AFC_BY_FAMILY[family][move];
    if (val !== undefined) return val;
  }
  return DEFAULT_FIRST_ACTIVE_AFC[move];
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
