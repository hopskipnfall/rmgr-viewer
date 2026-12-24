/** The fighters and action states the preview page offers. */
import {
  ActionStateId,
  CharacterId,
  getActionStateName,
} from "@hopskipnfall/rmgr";
import {
  isBowserCharacter,
  isDonkeyKongCharacter,
  isFalconCharacter,
  isFoxCharacter,
  isJigglypuffCharacter,
  isKirbyCharacter,
  isLinkCharacter,
  isLuigiCharacter,
  isMarioCharacter,
  isNessCharacter,
  isPikachuCharacter,
  isSamusCharacter,
  isYoshiCharacter,
} from "../renderer/common/index.js";
import {
  getCharacterSkeleton,
  getSkeletonModePose,
  getSkeletonPose,
} from "../renderer/characters/skeletonPose.js";
import { CHARACTER_NAMES, CHARACTER_NAMES_JA } from "../lookups.js";

export interface CharacterOption {
  id: number;
  name: string;
  nameJa: string;
}

export interface CharacterGroupOption {
  groupName: string;
  characters: CharacterOption[];
}

export interface StateOption {
  id: number;
  name: string;
  category: "special" | "movement" | "crouch" | "defense" | "damage" | "attack";
  visualized?: boolean;
  visualizedDesc?: string;
}

function makeCharacterOption(id: number): CharacterOption {
  const name =
    CHARACTER_NAMES[id] ?? `Unknown (0x${id.toString(16).padStart(2, "0")})`;
  const nameJa = CHARACTER_NAMES_JA[id] ?? "";
  return { id, name, nameJa };
}

function makeStateOption(
  id: number,
  category: StateOption["category"],
  options?: {
    characterId?: number;
    visualized?: boolean;
    visualizedDesc?: string;
  },
): StateOption {
  const opt: StateOption = {
    id,
    name: getActionStateName(id, { characterId: options?.characterId }),
    category,
  };
  if (options?.visualized !== undefined) {
    opt.visualized = options.visualized;
  }
  if (options?.visualizedDesc !== undefined) {
    opt.visualizedDesc = options.visualizedDesc;
  }
  return opt;
}

export const CHARACTER_GROUPS: CharacterGroupOption[] = [
  {
    groupName: "Original 12",
    characters: [
      0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b,
    ].map(makeCharacterOption),
  },
  {
    groupName: "Remix Fighters",
    characters: [
      0x34, // Bowser
      0x1d, // Falco
      0x1e, // Ganondorf
      0x1f, // Young Link
      0x20, // Dr. Mario
      0x21, // Wario
      0x22, // Dark Samus
      0x26, // Lucas
      0x35, // Giga Bowser
      0x36, // Piano
      0x37, // Wolf
      0x38, // Conker
      0x39, // Mewtwo
      0x3a, // Marth
      0x3b, // Sonic
      0x3c, // Sandbag
      0x3d, // Super Sonic
      0x3e, // Sheik
      0x3f, // Marina
      0x40, // King Dedede
      0x41, // Goemon
      0x42, // Peppy
      0x43, // Slippy
      0x44, // Banjo
      0x45, // Metal Luigi
      0x46, // Ebisumaru
      0x47, // Dragon King
      0x48, // Crash
      0x49, // Peach
      0x4a, // Roy
      0x4b, // Dr. Luigi
      0x4c, // Lanky Kong
    ].map(makeCharacterOption),
  },
  {
    groupName: "Fighting Polygon Team",
    characters: [
      0x0e, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19,
      0x4d, 0x4e, 0x4f, 0x50, 0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58,
      0x59, 0x5a, 0x5b, 0x5c, 0x5d, 0x5e, 0x5f, 0x60,
    ].map(makeCharacterOption),
  },
  {
    groupName: "Bosses & Specials",
    characters: [0x0c, 0x0d, 0x1a].map(makeCharacterOption),
  },
  {
    groupName: "Regional Variants",
    characters: [
      0x2a, 0x2b, 0x2c, 0x24, 0x27, 0x31, 0x28, 0x30, 0x29, 0x32, 0x2e, 0x25,
      0x23, 0x2d, 0x2f, 0x33,
    ].map(makeCharacterOption),
  },
];

export const ORIGINAL_CHARACTERS: CharacterOption[] = CHARACTER_GROUPS.flatMap(
  (g) => g.characters,
);

export const COMMON_STATES: StateOption[] = [
  // Movement
  makeStateOption(ActionStateId.Idle, "movement"),
  makeStateOption(ActionStateId.Walk1, "movement"),
  makeStateOption(ActionStateId.Dash, "movement"),
  makeStateOption(ActionStateId.Run, "movement"),
  makeStateOption(ActionStateId.RunBrake, "movement"),
  makeStateOption(ActionStateId.Turn, "movement", {
    visualized: true,
    visualizedDesc: "3D Yaw & Inverted Body Geometry",
  }),
  makeStateOption(ActionStateId.TurnRun, "movement", {
    visualized: true,
    visualizedDesc: "Turnrun 3D Yaw Direction Flip",
  }),
  makeStateOption(ActionStateId.JumpSquat, "movement"),
  makeStateOption(ActionStateId.JumpF, "movement"),
  makeStateOption(ActionStateId.Fall, "movement"),

  // Crouch & Landings
  makeStateOption(ActionStateId.Crouch, "crouch"),
  makeStateOption(ActionStateId.CrouchIdle, "crouch"),
  makeStateOption(ActionStateId.CrouchEnd, "crouch"),
  makeStateOption(ActionStateId.LandingLight, "crouch"),
  makeStateOption(ActionStateId.LandingHeavy, "crouch", {
    visualized: true,
    visualizedDesc: "Ground Impact Shockwave Dust Puff",
  }),
  makeStateOption(ActionStateId.Teeter, "crouch"),

  // Defense & Shields
  makeStateOption(ActionStateId.ShieldOn, "defense", {
    visualized: true,
    visualizedDesc: "Forcefield Energy Sphere Activation",
  }),
  makeStateOption(ActionStateId.Shield, "defense", {
    visualized: true,
    visualizedDesc: "Dynamic Forcefield Bubble Energy Shield",
  }),
  makeStateOption(ActionStateId.ShieldOff, "defense", {
    visualized: true,
    visualizedDesc: "Shield Depletion Collapse",
  }),
  makeStateOption(ActionStateId.ShieldStun, "defense", {
    visualized: true,
    visualizedDesc: "Shield Stun Vibration & Impact Ripple",
  }),
  makeStateOption(ActionStateId.RollF, "defense", {
    visualized: true,
    visualizedDesc: "Translucent Motion Blur Trail",
  }),
  makeStateOption(ActionStateId.RollB, "defense", {
    visualized: true,
    visualizedDesc: "Translucent Motion Blur Trail",
  }),
  makeStateOption(ActionStateId.ShieldBreakFly, "defense", {
    visualized: true,
    visualizedDesc: "Shield Break Pop Animation & Dizzy Stars",
  }),
  makeStateOption(ActionStateId.Tech, "defense", {
    visualized: true,
    visualizedDesc: "Breakfall Ground Flash & Upward Burst",
  }),
  makeStateOption(ActionStateId.TechF, "defense", {
    visualized: true,
    visualizedDesc: "Tech Roll Speed Lines & Breakfall Flash",
  }),
  makeStateOption(ActionStateId.TechB, "defense", {
    visualized: true,
    visualizedDesc: "Tech Roll Speed Lines & Breakfall Flash",
  }),

  // Damage & Status Effects
  makeStateOption(ActionStateId.DamageHigh1, "damage"),
  makeStateOption(ActionStateId.DamageMid1, "damage"),
  makeStateOption(ActionStateId.DamageLow1, "damage"),
  makeStateOption(ActionStateId.DamageElec1, "damage"),
  makeStateOption(ActionStateId.DamageFlyHigh, "damage"),
  makeStateOption(ActionStateId.Tumble, "damage", {
    visualized: true,
    visualizedDesc: "Swirling Reeling Wind Motion Streaks",
  }),
  makeStateOption(ActionStateId.Sleep, "damage", {
    visualized: true,
    visualizedDesc: "Floating Animated Zzz Sleep Bubbles",
  }),
  makeStateOption(ActionStateId.FuraFura, "damage", {
    visualized: true,
    visualizedDesc: "3 Orbiting Golden Dizzy Stars",
  }),
  makeStateOption(ActionStateId.Stun, "damage", {
    visualized: true,
    visualizedDesc: "3 Orbiting Golden Dizzy Stars",
  }),
  makeStateOption(ActionStateId.CaptureEgg, "damage", {
    visualized: true,
    visualizedDesc: "Enclosing Yoshi Egg Shell Trap",
  }),
  makeStateOption(ActionStateId.Clang, "damage", {
    visualized: true,
    visualizedDesc: "Violet Clash Silhouette & Impact Shudder",
  }),
  makeStateOption(ActionStateId.ClangRecoil, "damage", {
    visualized: true,
    visualizedDesc: "Violet Recoil Silhouette & Backward Stagger",
  }),

  // Attacks
  makeStateOption(ActionStateId.Jab1, "attack"),
  makeStateOption(ActionStateId.DashAttack, "attack"),
  makeStateOption(ActionStateId.FTilt3, "attack"),
  makeStateOption(ActionStateId.UTilt, "attack"),
  makeStateOption(ActionStateId.DTilt, "attack"),
  makeStateOption(ActionStateId.FSmash3, "attack"),
  makeStateOption(ActionStateId.USmash, "attack"),
  makeStateOption(ActionStateId.DSmash, "attack"),
  makeStateOption(ActionStateId.Nair, "attack"),
  makeStateOption(ActionStateId.Grab, "attack", {
    visualized: true,
    visualizedDesc:
      "Cartoon Gloved Hand / Chain Hookshot / Grapple Beam / Muscular Tongue Grab",
  }),
  makeStateOption(ActionStateId.CapturePulled, "attack", {
    visualized: true,
    visualizedDesc: "Capture Hold Lock Brackets [ ]",
  }),
  makeStateOption(ActionStateId.CaptureWait, "attack", {
    visualized: true,
    visualizedDesc: "Capture Lock Brackets [ ]",
  }),
  makeStateOption(ActionStateId.Taunt, "attack", {
    visualized: true,
    visualizedDesc: "Rainbow Color Cycling Taunt Animation",
  }),
];

export function getCharacterSpecialStates(characterId: number): StateOption[] {
  const opt = (
    id: number,
    visualizedDesc?: string,
    options?: { category?: StateOption["category"]; visualized?: boolean },
  ): StateOption =>
    makeStateOption(id, options?.category ?? "special", {
      characterId,
      visualized: options?.visualized ?? visualizedDesc !== undefined,
      visualizedDesc,
    });

  // Captain Falcon
  if (isFalconCharacter(characterId)) {
    return [
      opt(0x0e4, "Flame Punch & Raptor Fire Aura"),
      opt(0x0e5, "Aerial Flame Punch Fire Aura"),
      opt(0x0eb, "Upward Dive Reach Flare"),
      opt(0x0ee, "Aerial Upward Dive Reach Flare"),
      opt(0x0ec, "Upward Dive Catch Lock"),
      opt(0x0ed, "Fiery Detonation Explosion"),
      opt(0x0e6, "Flame Kick Forward Streak"),
      opt(0x0e7, "Flame Kick Air-from-Ground Streak"),
      opt(0x0e8, "Flame Kick Landing Deceleration"),
      opt(0x0e9, "Aerial Flame Kick Steep Dive Spear (20° from straight down)"),
      opt(0x0ea, "Flame Kick Rebound Deceleration"),
    ];
  }

  // Fox / Falco / Wolf
  if (isFoxCharacter(characterId) || characterId === CharacterId.Wolf) {
    return [
      opt(0x0e1, "Blaster Muzzle Flash & Laser"),
      opt(0x0e2, "Aerial Blaster Muzzle Flash & Laser"),
      opt(0x0e3, "Charging Fire Spark Aura"),
      opt(0x0e5, "Charging Fire Spark Hold Aura"),
      opt(0x0e7, "Directional Flame Jet & Streak Trail"),
      opt(0x0e8, "Aerial Directional Flame Jet & Streak Trail"),
      opt(0x0e9, "Flight Deceleration Flare"),
      opt(0x0ec, "Hexagonal Reflector Burst"),
      opt(0x0ef, "Hexagonal Energy Forcefield"),
      opt(0x0ed, "Reflector Impact Flash"),
      opt(0x0ee, "Reflector Collapse"),
    ];
  }

  // Pikachu
  if (isPikachuCharacter(characterId)) {
    return [
      opt(0x0de, undefined, { visualized: false }),
      opt(0x0df, undefined, { visualized: false }),
      opt(0x0e0, undefined, { visualized: false }),
      opt(0x0e8, "Up-B Charging Sparks"),
      opt(0x0e9, "Ground Electric Streak Motion Trail"),
      opt(0x0ea, "Electric Deceleration Flash"),
      opt(0x0eb, "Aerial Up-B Charging Sparks"),
      opt(0x0ec, "Aerial Electric Streak Motion Trail"),
      opt(0x0ed, "Aerial Electric Deceleration Flash"),
      opt(ActionStateId.UTilt, "Animated Keyframed Tail Whip & Stretch", {
        category: "attack",
      }),
    ];
  }

  // Mario / Luigi / Dr. Mario / Dr. Luigi / Metal Mario / Metal Luigi
  if (isMarioCharacter(characterId) || isLuigiCharacter(characterId)) {
    return [
      opt(0x0df, undefined, { visualized: false }),
      opt(0x0e0, undefined, { visualized: false }),
      opt(0x0e1, "Coin Sparks & Upward Leap"),
      opt(0x0e2, "Aerial Coin Sparks & Upward Leap"),
      opt(0x0e3, "Spinning Cyclone Wind Vortex"),
      opt(0x0e4, "Aerial Spinning Cyclone Wind Vortex"),
    ];
  }

  // Kirby
  if (isKirbyCharacter(characterId)) {
    return [
      opt(0x10d, "Vacuum Suction Wind Funnel Startup"),
      opt(0x10e, "Vacuum Suction Wind Funnel"),
      opt(0x100, "Rising Blade & Downward Wave"),
      opt(0x101, "Landing Blade Shockwave"),
      opt(0x106, "Solid Rock Form Transmutation"),
    ];
  }

  // Jigglypuff
  if (isJigglypuffCharacter(characterId)) {
    return [
      opt(0x0e6, "Forward Lunging Punch Wind Gust"),
      opt(0x0e7, "Aerial Forward Lunging Punch Wind Gust"),
      opt(0x0e8, "Hypnotic Musical Soundwave Rings"),
      opt(0x0e9, "Aerial Hypnotic Musical Soundwave Rings"),
      opt(0x0ea, "Critical Detonation & Sleep Flare"),
      opt(0x0eb, "Aerial Critical Detonation & Sleep Flare"),
    ];
  }

  // Ness / Lucas
  if (isNessCharacter(characterId)) {
    return [
      opt(0x0e2, undefined, { visualized: false }),
      opt(0x0e5, "Guiding Lightning Charge Aura"),
      opt(0x0e7, "High-Speed Electric Rocket"),
      opt(0x0ec, "Aerial High-Speed Electric Rocket"),
      opt(0x0ee, "Spherical Absorption Barrier"),
    ];
  }

  // Link / Young Link
  if (isLinkCharacter(characterId)) {
    return [
      opt(0x0e5, undefined, { visualized: false }),
      opt(0x0e2, "Whirlwind Sword Spin Aura"),
      opt(0x0e4, "Aerial Whirlwind Sword Spin Aura"),
      opt(0x0eb, "Bomb Extraction"),
      opt(0x0ec, "Aerial Bomb Extraction"),
    ];
  }

  // Samus / Dark Samus
  if (isSamusCharacter(characterId)) {
    return [
      opt(0x0de, "Arm Cannon Draw Startup"),
      opt(0x0df, "Pulsing Energy Cannon Glow"),
      opt(0x0e0, "Energy Blast Muzzle Flare"),
      opt(0x0e2, "Aerial Energy Blast Muzzle Flare"),
      opt(0x0e3, "Spinning Electric Somersault Field"),
      opt(0x0e4, "Aerial Spinning Electric Somersault Field"),
      opt(0x0e5, undefined, { visualized: false }),
    ];
  }

  // Yoshi
  if (isYoshiCharacter(characterId)) {
    return [
      opt(0x0e4, "Lashing Tongue Catch"),
      opt(0x0e7, "Aerial Lashing Tongue Catch"),
      opt(0x0de, "Tossing Egg Arc"),
      opt(0x0df, "Aerial Tossing Egg Arc"),
      opt(0x0e0, "Somersault Flip Startup"),
      opt(0x0e2, "Downward Hip Drop Plummet"),
      opt(0x0e1, "Ground Slam Stars & Shockwave"),
    ];
  }

  // Donkey Kong
  if (isDonkeyKongCharacter(characterId)) {
    return [
      opt(0x0e0, "Arm Windup Rotation"),
      opt(0x0e2, "Heavy Impact Punch Blast"),
      opt(0x0e4, "Full-Charge Impact Punch Blast"),
      opt(0x0e6, "Whirling Dual Fist Spin"),
      opt(0x0e9, "Ground Quake Slap Shockwave"),
    ];
  }

  // Bowser / Giga Bowser
  if (isBowserCharacter(characterId)) {
    return [
      opt(0x0dc, "Continuous Flame Blast Stream"),
      opt(0x0e0, "Spinning Spiked Shell Fortress"),
      opt(0x0e4, "Crushing Shell Ground Pound"),
    ];
  }

  return [];
}

export interface PosedState {
  id: number;
  name: string;
  /** The first action frame counter at which the drawing is shown. */
  frame: number;
}

/** The longest action frame counter the frame controls reach. */
export const MAX_FRAME = 60;

/**
 * Action states for which this fighter has a pose of its own: the drawn
 * attacks, and with the skeleton on also the ledge, grabs, throws and specials.
 */
export function posedStates(
  characterId: number,
  skeleton = false,
): PosedState[] {
  const found: PosedState[] = [];
  const pose = (id: number, actionFrameCounter: number, hold: boolean) =>
    getSkeletonPose(
      { characterId, actionStateId: id, actionFrameCounter },
      undefined,
      hold,
    )?.activeFrames;
  const standing = getCharacterSkeleton(characterId);
  const posedInSkeletonMode = (id: number, actionFrameCounter: number) => {
    const state = { characterId, actionStateId: id, actionFrameCounter };
    const shown = getSkeletonModePose(state)?.joints ?? null;
    return shown !== null && shown !== standing;
  };
  for (let id = 0; id < 0x200; id++) {
    let frame = 0;
    if (pose(id, 10_000, true)) {
      while (frame < MAX_FRAME && !pose(id, frame, false)) frame++;
    } else {
      if (!skeleton) continue;
      while (frame <= MAX_FRAME && !posedInSkeletonMode(id, frame)) frame++;
      if (frame > MAX_FRAME) continue;
    }
    found.push({
      id,
      name: getActionStateName(id, { characterId }),
      frame,
    });
  }
  // The angled versions of a tilt or smash share a name, so tell them apart.
  return found.map((pose) =>
    found.filter((other) => other.name === pose.name).length > 1
      ? { ...pose, name: `${pose.name} 0x${pose.id.toString(16)}` }
      : pose,
  );
}
