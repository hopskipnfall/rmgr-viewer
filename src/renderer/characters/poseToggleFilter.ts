import { isJigglypuffCharacter, isKirbyCharacter } from "../common/index.js";

export interface NewPoseToggleItem {
  readonly key: string;
  readonly hex: string;
  readonly label: string;
}

export interface NewPoseToggleGroup {
  readonly id: string;
  readonly label: string;
  readonly items: readonly NewPoseToggleItem[];
}

export const PIKACHU_FSMASH_ELECTRICITY_KEY = "pikachu-fsmash-electricity";
export const DISABLED_NEW_POSES_STORAGE_KEY = "rmgr-viewer-disabled-new-poses";

/**
 * Use the forward art pose for both forward and backward variants so movement
 * silhouettes stay immediately legible.
 */
export const FORWARD_ART_POSE_ALIASES: Readonly<Record<number, number>> = {
  0x17: 0x16, // JumpB -> JumpF
  0x19: 0x18, // JumpAerialB -> JumpAerialF
};

export function canonicalArtPoseStateId(actionStateId: number): number {
  return FORWARD_ART_POSE_ALIASES[actionStateId] ?? actionStateId;
}

function stateItem(
  id: number,
  label: string,
  hexOverride?: string,
): NewPoseToggleItem {
  const hex = `0x${id.toString(16).padStart(2, "0")}`;
  return { key: `state:${hex}`, hex: hexOverride ?? hex, label };
}

function multiJumpItem(id: number, label: string): NewPoseToggleItem {
  const hex = `0x${id.toString(16).padStart(2, "0")}`;
  return { key: `multi-jump:${hex}`, hex, label };
}

/**
 * Every new movement/shield/launch/thrown/crouch/clang pose state added in
 * PRs #174 and #176, plus Pikachu's forward-smash electricity, exposed as
 * individual sidebar toggles.
 */
export const NEW_POSE_TOGGLE_GROUPS: readonly NewPoseToggleGroup[] = [
  {
    id: "movement",
    label: "Movement",
    items: [
      stateItem(0x0f, "Dash"),
      stateItem(0x10, "Run"),
      stateItem(0x11, "RunBrake"),
      stateItem(0x12, "Turn"),
      stateItem(0x13, "TurnRun"),
      stateItem(0x14, "JumpSquat"),
      stateItem(0x15, "ShieldJumpSquat"),
      stateItem(0x16, "Jump (F/B)", "0x16/17"),
      stateItem(0x18, "JumpAerial (F/B)", "0x18/19"),
      stateItem(0x1a, "Fall"),
      stateItem(0x1b, "FallAerial"),
      stateItem(0x1c, "CrouchStart"),
      stateItem(0x1d, "Crouch"),
      stateItem(0x1e, "CrouchEnd"),
      stateItem(0x1f, "LandingLight"),
      stateItem(0x20, "LandingHeavy"),
      stateItem(0x21, "Pass"),
      stateItem(0x22, "ShieldDrop"),
      stateItem(0x23, "Teeter"),
      stateItem(0x24, "TeeterStart"),
      stateItem(0x3a, "FallSpecial"),
      stateItem(0x3b, "LandingSpecial"),
      stateItem(0xdb, "LandingAirX"),
      multiJumpItem(0xdf, "Midair Jump 2 (Kirby/Puff/DDD)"),
      multiJumpItem(0xe0, "Midair Jump 3 (Kirby/Puff/DDD)"),
      multiJumpItem(0xe1, "Midair Jump 4 (Kirby/Puff/DDD)"),
      multiJumpItem(0xe2, "Midair Jump 5 (Kirby/Puff/DDD)"),
      multiJumpItem(0xe3, "Midair Jump 6 (Kirby/Puff/DDD)"),
    ],
  },
  {
    id: "defense",
    label: "Defense, Shield & Tech",
    items: [
      stateItem(0x49, "TechF"),
      stateItem(0x4a, "TechB"),
      stateItem(0x51, "Tech (in place)"),
      stateItem(0x52, "Clang"),
      stateItem(0x53, "ClangRecoil"),
      stateItem(0x98, "ShieldOn"),
      stateItem(0x99, "Shield"),
      stateItem(0x9a, "ShieldOff"),
      stateItem(0x9b, "ShieldStun"),
      stateItem(0x9c, "RollF"),
      stateItem(0x9d, "RollB"),
    ],
  },
  {
    id: "launched",
    label: "Launched & Tumble",
    items: [
      stateItem(0x33, "DamageFlyHigh"),
      stateItem(0x34, "DamageFlyMid"),
      stateItem(0x35, "DamageFlyLow"),
      stateItem(0x36, "DamageFlyTop"),
      stateItem(0x37, "DamageFlyRoll"),
      stateItem(0x39, "Tumble"),
    ],
  },
  {
    id: "thrown",
    label: "Being Thrown / Carried",
    items: [
      stateItem(0xb5, "Thrown (DK F-Throw)"),
      stateItem(0xb6, "Swung (Mario/Luigi B-Throw)"),
      stateItem(0xb7, "Caught (Fox F-Throw)"),
      stateItem(0xb8, "Carried (DK Cargo)"),
      stateItem(0xb9, "Released (Mario/Luigi B-Throw)"),
      stateItem(0xba, "Thrown (Other)"),
      stateItem(0xbb, "Thrown (Fox F-Throw)"),
      stateItem(0xbc, "Thrown (Fox B-Throw)"),
    ],
  },
  {
    id: "effects",
    label: "Attack Effects",
    items: [
      {
        key: PIKACHU_FSMASH_ELECTRICITY_KEY,
        hex: "0xcc",
        label: "Pikachu F-Smash Electricity",
      },
    ],
  },
];

export const ALL_NEW_POSE_TOGGLE_KEYS: readonly string[] =
  NEW_POSE_TOGGLE_GROUPS.flatMap((group) =>
    group.items.map((item) => item.key),
  );

const VALID_TOGGLE_KEY_SET: ReadonlySet<string> = new Set(
  ALL_NEW_POSE_TOGGLE_KEYS,
);

function usesMultiJumpStates(characterId: number): boolean {
  return (
    isKirbyCharacter(characterId) ||
    isJigglypuffCharacter(characterId) ||
    characterId === 0x40 // King Dedede
  );
}

/**
 * Returns true if the fighter's custom art pose for `actionStateId` has been
 * unchecked in the sidebar pose filter (so the renderer should fall back to
 * standing art + standing animations).
 */
export function isNewArtPoseDisabled(
  characterId: number,
  actionStateId: number,
  disabledKeys?: ReadonlySet<string> | null,
): boolean {
  if (!disabledKeys || disabledKeys.size === 0) return false;
  const canonicalId = canonicalArtPoseStateId(actionStateId);
  const hex = `0x${canonicalId.toString(16).padStart(2, "0")}`;
  if (canonicalId >= 0xdf && canonicalId <= 0xe3) {
    return (
      usesMultiJumpStates(characterId) && disabledKeys.has(`multi-jump:${hex}`)
    );
  }
  return disabledKeys.has(`state:${hex}`);
}

export function isPikachuFsmashElectricityDisabled(
  disabledKeys?: ReadonlySet<string> | null,
): boolean {
  return Boolean(disabledKeys?.has(PIKACHU_FSMASH_ELECTRICITY_KEY));
}

export function loadDisabledNewPoseKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(DISABLED_NEW_POSES_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const out = new Set<string>();
    for (const key of parsed) {
      if (typeof key === "string" && VALID_TOGGLE_KEY_SET.has(key)) {
        out.add(key);
      }
    }
    return out;
  } catch {
    return new Set();
  }
}

export function saveDisabledNewPoseKeys(keys: ReadonlySet<string>): void {
  try {
    localStorage.setItem(
      DISABLED_NEW_POSES_STORAGE_KEY,
      JSON.stringify([...keys]),
    );
  } catch {
    // Ignore localStorage write errors
  }
}
