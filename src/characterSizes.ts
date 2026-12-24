import { GoodName } from "@hopskipnfall/rmgr";
import { DREAM_LAND_SIDE_PLATFORM_GAP } from "./stageGeometry.js";

/**
 * Player marker dimensions in world units.
 *
 * 11 of the 12 original fighters and all 31 Smash Remix fighters with skeletons
 * use their true standing model silhouette dimensions (matching
 * idleSkeletons.ts). Pikachu keeps its original calibrated size, and Mad Piano
 * (which has no skeleton) retains its legacy baseline.
 */
export interface CharacterSize {
  width: number;
  height: number;
}

// Legacy baseline dimensions preserved for Pikachu and Mad Piano.
const PIKACHU_HEIGHT = DREAM_LAND_SIDE_PLATFORM_GAP * 0.4;
const DEFAULT_HEIGHT = PIKACHU_HEIGHT;
const DEFAULT_WIDTH = DEFAULT_HEIGHT;
const DEFAULT_SIZE: CharacterSize = {
  width: DEFAULT_WIDTH,
  height: DEFAULT_HEIGHT,
};
const LEGACY_FALCON_HEIGHT = (DREAM_LAND_SIDE_PLATFORM_GAP * 2) / 3;
const LEGACY_MARIO_HEIGHT = LEGACY_FALCON_HEIGHT * 0.7;
const LEGACY_MARIO_WIDTH = LEGACY_MARIO_HEIGHT * 0.96;

// True standing dimensions (game world units) matching the idle skeletons.
const MARIO_SIZE: CharacterSize = { height: 447, width: 274 };
const FOX_SIZE: CharacterSize = { height: 516, width: 408 };
const DONKEY_KONG_SIZE: CharacterSize = { height: 747, width: 567 };
const SAMUS_SIZE: CharacterSize = { height: 569, width: 356 };
const LUIGI_SIZE: CharacterSize = { height: 514, width: 272 };
const LINK_SIZE: CharacterSize = { height: 559, width: 369 };
const YOSHI_SIZE: CharacterSize = { height: 557, width: 597 };
const CAPTAIN_FALCON_SIZE: CharacterSize = { height: 593, width: 408 };
const KIRBY_SIZE: CharacterSize = { height: 292, width: 266 };
const PIKACHU_SIZE: CharacterSize = {
  height: PIKACHU_HEIGHT,
  width: PIKACHU_HEIGHT,
};
const JIGGLYPUFF_SIZE: CharacterSize = { height: 335, width: 325 };
const NESS_SIZE: CharacterSize = { height: 434, width: 194 };

/**
 * Japanese standing dimensions for the three region-split original fighters.
 * Mario and Luigi shrink their bodies by 1/1.12 while keeping their heads near
 * full US size, matching JP_IDLE_SKELETONS. Kirby is larger in Japan (~1.033x).
 */
const MARIO_JP_SIZE: CharacterSize = { height: 424, width: 258 };
const LUIGI_JP_SIZE: CharacterSize = { height: 487, width: 257 };
const KIRBY_JP_SIZE: CharacterSize = { height: 302, width: 275 };

// True standing dimensions (game world units) for the 31 Smash Remix fighters.
const FALCO_SIZE: CharacterSize = { height: 586, width: 392 };
const GANONDORF_SIZE: CharacterSize = { height: 690, width: 461 };
const YOUNG_LINK_SIZE: CharacterSize = { height: 447, width: 335 };
const DR_MARIO_SIZE: CharacterSize = { height: 436, width: 271 };
const WARIO_SIZE: CharacterSize = { height: 515, width: 296 };
const DARK_SAMUS_SIZE: CharacterSize = { height: 573, width: 374 };
const LUCAS_SIZE: CharacterSize = { height: 449, width: 193 };
const BOWSER_SIZE: CharacterSize = { height: 642, width: 916 };
const GIGA_BOWSER_SIZE: CharacterSize = { height: 1316, width: 1598 };
const PIANO_SIZE: CharacterSize = {
  height: LEGACY_MARIO_HEIGHT * 0.95,
  width: LEGACY_MARIO_WIDTH * 1.25,
};
const WOLF_SIZE: CharacterSize = { height: 538, width: 511 };
const CONKER_SIZE: CharacterSize = { height: 442, width: 495 };
const MEWTWO_SIZE: CharacterSize = { height: 649, width: 680 };
const MARTH_SIZE: CharacterSize = { height: 601, width: 443 };
const SONIC_SIZE: CharacterSize = { height: 469, width: 386 };
const SANDBAG_SIZE: CharacterSize = { height: 745, width: 402 };
const SUPER_SONIC_SIZE: CharacterSize = { height: 515, width: 383 };
const SHEIK_SIZE: CharacterSize = { height: 576, width: 308 };
const MARINA_SIZE: CharacterSize = { height: 539, width: 700 };
const DEDEDE_SIZE: CharacterSize = { height: 828, width: 704 };
const GOEMON_SIZE: CharacterSize = { height: 560, width: 298 };
const PEPPY_SIZE: CharacterSize = { height: 576, width: 345 };
const SLIPPY_SIZE: CharacterSize = { height: 437, width: 344 };
const BANJO_SIZE: CharacterSize = { height: 520, width: 391 };
const METAL_LUIGI_SIZE: CharacterSize = { height: 487, width: 257 };
const EBISUMARU_SIZE: CharacterSize = { height: 438, width: 260 };
const DRAGON_KING_SIZE: CharacterSize = { height: 644, width: 365 };
const CRASH_SIZE: CharacterSize = { height: 500, width: 357 };
const PEACH_SIZE: CharacterSize = { height: 586, width: 278 };
const ROY_SIZE: CharacterSize = { height: 590, width: 428 };
const DR_LUIGI_SIZE: CharacterSize = { height: 510, width: 271 };
const LANKY_KONG_SIZE: CharacterSize = { height: 594, width: 514 };

const CHARACTER_SIZES: Partial<Record<number, CharacterSize>> = {
  0x00: MARIO_SIZE, // Mario
  0x01: FOX_SIZE, // Fox
  0x02: DONKEY_KONG_SIZE, // Donkey Kong
  0x03: SAMUS_SIZE, // Samus
  0x04: LUIGI_SIZE, // Luigi
  0x05: LINK_SIZE, // Link
  0x06: YOSHI_SIZE, // Yoshi
  0x07: CAPTAIN_FALCON_SIZE, // Captain Falcon
  0x08: KIRBY_SIZE, // Kirby
  0x09: PIKACHU_SIZE, // Pikachu
  0x2a: MARIO_JP_SIZE, // Mario (JP)
  0x2b: LUIGI_JP_SIZE, // Luigi (JP)
  0x30: KIRBY_JP_SIZE, // Kirby (JP)
  0x0a: JIGGLYPUFF_SIZE, // Jigglypuff
  0x0b: NESS_SIZE, // Ness
  0x1d: FALCO_SIZE, // Falco
  0x1e: GANONDORF_SIZE, // Ganondorf
  0x1f: YOUNG_LINK_SIZE, // Young Link
  0x20: DR_MARIO_SIZE, // Dr. Mario
  0x21: WARIO_SIZE, // Wario
  0x22: DARK_SAMUS_SIZE, // Dark Samus
  0x26: LUCAS_SIZE, // Lucas
  0x34: BOWSER_SIZE, // Bowser
  0x35: GIGA_BOWSER_SIZE, // Giga Bowser
  0x36: PIANO_SIZE, // Mad Piano
  0x37: WOLF_SIZE, // Wolf
  0x38: CONKER_SIZE, // Conker
  0x39: MEWTWO_SIZE, // Mewtwo
  0x3a: MARTH_SIZE, // Marth
  0x3b: SONIC_SIZE, // Sonic
  0x3c: SANDBAG_SIZE, // Sandbag
  0x3d: SUPER_SONIC_SIZE, // Super Sonic
  0x3e: SHEIK_SIZE, // Sheik
  0x3f: MARINA_SIZE, // Marina
  0x40: DEDEDE_SIZE, // King Dedede
  0x41: GOEMON_SIZE, // Goemon
  0x42: PEPPY_SIZE, // Peppy
  0x43: SLIPPY_SIZE, // Slippy
  0x44: BANJO_SIZE, // Banjo
  0x45: METAL_LUIGI_SIZE, // Metal Luigi
  0x46: EBISUMARU_SIZE, // Ebisumaru
  0x47: DRAGON_KING_SIZE, // Dragon King
  0x48: CRASH_SIZE, // Crash
  0x49: PEACH_SIZE, // Peach
  0x4a: ROY_SIZE, // Roy
  0x4b: DR_LUIGI_SIZE, // Dr. Luigi
  0x4c: LANKY_KONG_SIZE, // Lanky Kong
};

// Map variants (Polygon, JP, EU, Boss/Metal) to base character IDs
export const VARIANT_TO_BASE_ID: Partial<Record<number, number>> = {
  // Polygon Team
  0x0e: 0x00, // Polygon Mario
  0x0f: 0x01, // Polygon Fox
  0x10: 0x02, // Polygon DK
  0x11: 0x03, // Polygon Samus
  0x12: 0x04, // Polygon Luigi
  0x13: 0x05, // Polygon Link
  0x14: 0x06, // Polygon Yoshi
  0x15: 0x07, // Polygon Falcon
  0x16: 0x08, // Polygon Kirby
  0x17: 0x09, // Polygon Pikachu
  0x18: 0x0a, // Polygon Jigglypuff
  0x19: 0x0b, // Polygon Ness

  // Special Variants
  0x0d: 0x00, // Metal Mario
  0x1a: 0x02, // Giant DK
  0x26: 0x0b, // Lucas
  0x35: 0x34, // Giga Bowser
  0x45: 0x04, // Metal Luigi
  0x4f: 0x34, // Polygon Bowser

  // Remix Clones & Semi-Clones
  0x1d: 0x01, // Falco -> Fox
  0x1e: 0x07, // Ganondorf -> Falcon
  0x1f: 0x05, // Young Link -> Link
  0x20: 0x00, // Dr. Mario -> Mario
  0x21: 0x00, // Wario -> Mario
  0x22: 0x03, // Dark Samus -> Samus
  0x37: 0x01, // Wolf -> Fox
  0x4a: 0x05, // Roy -> Link
  0x4b: 0x04, // Dr. Luigi -> Luigi

  // Remix Polygons
  0x4d: 0x00, // Polygon Wario -> Mario
  0x4e: 0x0b, // Polygon Lucas -> Ness
  0x50: 0x01, // Polygon Wolf -> Fox
  0x51: 0x00, // Polygon Dr. Mario -> Mario
  0x55: 0x01, // Polygon Falco -> Fox
  0x56: 0x07, // Polygon Ganondorf -> Falcon
  0x57: 0x03, // Polygon Dark Samus -> Samus
  0x5b: 0x05, // Polygon Young Link -> Link

  // JP Region Variants
  0x24: 0x03, // Samus (JP)
  0x25: 0x0b, // Ness (JP)
  0x27: 0x05, // Link (JP)
  0x28: 0x07, // Falcon (JP)
  0x29: 0x01, // Fox (JP)
  0x2a: 0x00, // Mario (JP)
  0x2b: 0x04, // Luigi (JP)
  0x2c: 0x02, // DK (JP)
  0x2e: 0x0a, // Jigglypuff (JP)
  0x30: 0x08, // Kirby (JP)
  0x31: 0x06, // Yoshi (JP)
  0x32: 0x09, // Pikachu (JP)

  // EU Region Variants
  0x23: 0x05, // Link (EU)
  0x2d: 0x09, // Pikachu (EU)
  0x2f: 0x0a, // Jigglypuff (EU)
  0x33: 0x03, // Samus (EU)
};

const JP_CHARACTER_SIZES: Partial<Record<number, CharacterSize>> = {
  0x00: MARIO_JP_SIZE, // Mario (JP)
  0x04: LUIGI_JP_SIZE, // Luigi (JP)
  0x08: KIRBY_JP_SIZE, // Kirby (JP)
};

export function characterSize(
  characterId: number,
  goodName?: string,
): CharacterSize {
  // Exact id first: Smash Remix's Mario/Luigi/Kirby JP (0x2a/0x2b/0x30) have
  // their own entries in CHARACTER_SIZES despite VARIANT_TO_BASE_ID collapsing
  // them to their base fighter for every OTHER purpose (icon, ledge-grab
  // reach) - only rendered model size is region-split for these three.
  const exact = CHARACTER_SIZES[characterId];
  if (exact) {
    if (goodName === GoodName.SuperSmashBros_J) {
      const jpExact = JP_CHARACTER_SIZES[characterId];
      if (jpExact) return jpExact;
    }
    return exact;
  }
  const resolvedId = VARIANT_TO_BASE_ID[characterId] ?? characterId;
  if (goodName === GoodName.SuperSmashBros_J) {
    const jpSize = JP_CHARACTER_SIZES[resolvedId];
    if (jpSize) return jpSize;
  }
  return CHARACTER_SIZES[resolvedId] ?? DEFAULT_SIZE;
}

export const CHARACTER_ICONIC_COLORS: Readonly<Record<number, string>> = {
  0x00: "#ef4444", // Mario - Red
  0x01: "#2563eb", // Fox - Blue Fox / Royal Blue
  0x02: "#b45309", // Donkey Kong - Amber / Brown
  0x03: "#ea580c", // Samus - Dark Orange / Varia Suit
  0x04: "#22c55e", // Luigi - Green
  0x05: "#16a34a", // Link - Forest Green
  0x06: "#84cc16", // Yoshi - Lime Green
  0x07: "#3b82f6", // Captain Falcon - Blue
  0x08: "#ec4899", // Kirby - Pink
  0x09: "#eab308", // Pikachu - Electric Yellow
  0x0a: "#f472b6", // Jigglypuff - Rose Pink
  0x0b: "#ef4444", // Ness - Red
  0x0c: "#a855f7", // Master Hand - Purple
  0x0d: "#94a3b8", // Metal Mario - Steel
  0x1d: "#0284c7", // Falco - Cyan / Sky Blue
  0x1e: "#581c87", // Ganondorf - Dark Purple
  0x1f: "#65a30d", // Young Link - Kokiri Green
  0x20: "#f8fafc", // Dr. Mario - White Coat
  0x21: "#eab308", // Wario - Yellow
  0x22: "#3b0764", // Dark Samus - Phazon Indigo
  0x26: "#f59e0b", // Lucas - Amber / Orange
  0x34: "#15803d", // Bowser - Forest Green
  0x35: "#7f1d1d", // Giga Bowser - Blood Red
  0x37: "#64748b", // Wolf - Slate Gray
  0x38: "#f97316", // Conker - Squirrel Orange
  0x39: "#c084fc", // Mewtwo - Psychic Purple
  0x3a: "#2563eb", // Marth - Royal Blue
  0x3b: "#0284c7", // Sonic - Cobalt Blue
  0x3e: "#6366f1", // Sheik - Indigo
  0x3f: "#06b6d4", // Marina - Cyan
  0x40: "#dc2626", // King Dedede - Regal Red
  0x44: "#b45309", // Banjo - Honey Bear Brown
  0x48: "#ea580c", // Crash - Bandicoot Orange
  0x49: "#f472b6", // Peach - Princess Pink
  0x4a: "#dc2626", // Roy - Crimson Fire
};

export function getCharacterIconicColor(characterId: number): string {
  const resolvedId = VARIANT_TO_BASE_ID[characterId] ?? characterId;
  return CHARACTER_ICONIC_COLORS[resolvedId] ?? "#3b82f6";
}
