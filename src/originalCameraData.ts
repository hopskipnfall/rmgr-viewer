/**
 * The per-character and per-stage values originalCamera.ts reads, for the
 * vanilla game (ssb-decomp-re, relocData) and Smash Remix 2.0.1 (its source
 * and ROM).
 */

/**
 * FTAttributes.cam_offset_y by character id: the exceptions to 250. Listed per
 * id, because a variant doesn't always share its base character's value.
 * (FTAttributes.camera_zoom is 1.0 for every character, so it isn't listed.)
 */
export const DEFAULT_CAM_OFFSET_Y = 250;
export const CAM_OFFSET_Y: Partial<Record<number, number>> = {
  0x08: 160, // Kirby
  0x09: 150, // Pikachu
  0x0a: 160, // Jigglypuff
  0x0b: 140, // Ness
  0x0c: 100, // Master Hand
  0x16: 160, // Polygon Kirby
  0x17: 150, // Polygon Pikachu
  0x18: 160, // Polygon Jigglypuff
  0x19: 140, // Polygon Ness
  0x25: 140, // Ness (JP)
  0x26: 140, // Lucas
  0x2d: 150, // Pikachu (E)
  0x2e: 160, // Jigglypuff (JP)
  0x2f: 160, // Jigglypuff (E)
  0x30: 160, // Kirby (JP)
  0x32: 150, // Pikachu (JP)
  0x35: 500, // Giga Bowser
  0x47: 350, // Dragon King
  0x4e: 140, // Polygon Lucas
};

/**
 * MPGroundData by stage id: camera bounds top, bottom, right, left; map bound
 * top; and light_angle.z in degrees where it isn't -10.
 */
export const STAGE_CAMERA_VALUES: Partial<
  Record<number, readonly [number, number, number, number, number, number?]>
> = {
  0x00: [4800, -1300, 4000, -4000, 9500], // Peach's Castle
  0x01: [7500, -1800, 10100, -9800, 11000], // Sector Z
  0x02: [4000, -2000, 3700, -3700, 8000], // Congo Jungle
  0x03: [4700, -2400, 4500, -4500, 9000], // Planet Zebes
  0x04: [6000, -2100, 6000, -6000, 9000], // Hyrule Castle
  0x05: [4300, -2000, 7000, -4300, 8200], // Yoshi's Island
  0x06: [4000, -2000, 3900, -3900, 8300], // Dream Land
  0x07: [5000, -2500, 5700, -5700, 9000, -16], // Saffron City
  0x08: [3000, -1000, 3400, -3400, 9000], // Mushroom Kingdom
  0x09: [4000, -2500, 3500, -3500, 8500], // Dream Land Beta 1
  0x0a: [4000, -2500, 5500, -5500, 9000], // Dream Land Beta 2
  0x0b: [2300, -1400, 2600, -1500, 6000], // How to Play
  0x0c: [4100, -2000, 5500, -5500, 8000], // Mini Yoshi's Island
  0x0d: [5000, -2400, 5000, -5000, 9000], // Meta Crystal
  0x0e: [3000, -2000, 4000, -4000, 9000], // Duel Zone
  0x0f: [7500, -7500, 7500, -7500, 8000], // Race to the Finish
  0x10: [5000, -2400, 5500, -5500, 9000], // Final Destination
  0x11: [5000, -5000, 5000, -5000, 9600], // BTT_MARIO
  0x12: [4700, -5000, 4700, -4760, 9300], // BTT_FOX
  0x13: [6100, -1700, 2510, -2600, 10000], // BTT_DONKEY_KONG
  0x14: [4790, -3800, 3680, -3680, 9600], // BTT_SAMUS
  0x15: [5000, -4000, 3800, -3800, 9600], // BTT_LUIGI
  0x16: [5000, -5000, 2600, -2900, 9600], // BTT_LINK
  0x17: [5000, -5000, 5600, -5000, 9600], // BTT_YOSHI
  0x18: [5000, -5000, 5000, -5000, 9600], // BTT_FALCON
  0x19: [4730, -3700, 5610, -4790, 9600], // BTT_KIRBY
  0x1a: [4670, -4820, 4670, -4760, 8670], // BTT_PIKACHU
  0x1b: [4940, -4700, 4640, -4850, 9540], // BTT_JIGGLYPUFF
  0x1c: [4550, -4400, 4350, -4330, 9150], // BTT_NESS
  0x1d: [5000, -5000, 5000, -5000, 9600], // BTP_MARIO
  0x1e: [7000, -5000, 5000, -5000, 11600], // BTP_FOX
  0x1f: [5000, -5000, 5000, -5000, 9600], // BTP_DONKEY_KONG
  0x20: [5000, -4400, 4700, -4325, 9600], // BTP_SAMUS
  0x21: [5000, -5000, 5000, -5000, 11000], // BTP_LUIGI
  0x22: [5000, -4450, 5000, -5000, 9600], // BTP_LINK
  0x23: [5000, -5000, 5000, -5000, 9600], // BTP_YOSHI
  0x24: [5000, -5000, 5000, -5000, 11000], // BTP_FALCON
  0x25: [5000, -6400, 5000, -5000, 9600], // BTP_KIRBY
  0x26: [5000, -5000, 5000, -5000, 9600], // BTP_PIKACHU
  0x27: [5000, -5000, 5000, -5000, 9600], // BTP_JIGGLYPUFF
  0x28: [7000, -5000, 5000, -5000, 11600], // BTP_NESS
  0x29: [5200, -2100, 6000, -6500, 8100], // DEKU_TREE
  0x2a: [5000, -2400, 5000, -5000, 7000], // FIRST_DESTINATION
  0x2b: [7000, -1500, 4100, -4300, 8200], // GANONS_TOWER
  0x2c: [4800, -1000, 4820, -4820, 7653], // GYM_LEADER_CASTLE
  0x2d: [3900, -1800, 5350, -5350, 7500], // POKEMON_STADIUM
  0x2e: [3850, -1450, 4400, -4400, 6600], // TALTAL
  0x2f: [4892, -2000, 3749, -3749, 6406], // GLACIAL
  0x30: [3450, -920, 3820, -3820, 8227, -5.73], // WARIOWARE
  0x31: [3500, -1500, 4500, -4500, 7500], // Battlefield
  0x32: [1425, -800, 1600, -1600, 4633, -8.59], // FLAT_ZONE
  0x33: [4000, -1000, 3800, -3800, 8300], // DR_MARIO
  0x34: [4000, -1000, 4500, -4500, 9000], // COOLCOOL
  0x35: [4500, -1500, 6000, -6000, 7500], // DRAGONKING
  0x36: [2800, -1500, 6500, -2800, 6100], // GREAT_BAY
  0x37: [4000, -2000, 3900, -3900, 8300], // FRAYS_STAGE
  0x38: [5000, -1500, 4500, -4500, 8500], // TOH
  0x39: [4000, -2000, 3900, -3900, 8300], // Fountain of Dreams
  0x3a: [4400, -1500, 4000, -4000, 7100], // MUDA
  0x3b: [4450, -1500, 5650, -5650, 8398, -9.74], // MEMENTOS
  0x3c: [6000, -1, 8500, -8500, 8000], // SHOWDOWN
  0x3d: [4400, -2400, 5250, -5250, 8100], // SPIRALM
  0x3e: [6000, -2100, 6000, -6000, 9500], // N64
  0x3f: [4000, -2000, 3900, -3900, 8300], // MUTE_DL
  0x40: [5000, -1000, 4500, -4500, 7500], // MADMM
  0x41: [4000, -2000, 3900, -3900, 8300], // SMBBF
  0x42: [4000, -2000, 3900, -3900, 8300], // SMBO
  0x43: [6000, -2100, 6000, -6000, 8000], // BOWSERB
  0x44: [4400, -1000, 4000, -4000, 8750], // PEACH2
  0x45: [4015, -985, 4000, -4000, 8000, -7.45], // DELFINO
  0x46: [3950, -850, 5350, -5350, 8842], // CORNERIA2
  0x47: [4800, -1300, 4000, -4000, 10507], // KITCHEN
  0x48: [4500, -100, 2400, -2400, 9000], // BLUE
  0x49: [5000, -2000, 3700, -3700, 9000], // ONETT
  0x4a: [4800, -1300, 4000, -4000, 9500], // ZLANDING
  0x4b: [6000, -2100, 5000, -5000, 9000], // FROSTY
  0x4c: [3780, -1500, 4750, -4750, 7616], // SMASHVILLE2
  0x4d: [2550, -2400, 2700, -2700, 7000], // BTT_DRM
  0x4e: [2400, -2100, 3750, -3750, 7800], // BTT_GND
  0x4f: [1800, -1200, 1800, -1800, 6500], // BTT_YL
  0x50: [4000, -2000, 3900, -3900, 8300], // BATTLEFIELD_DL
  0x51: [5000, -4000, 4100, -4100, 9600], // BTT_DS
  0x52: [2700, -1590, 3400, -3400, 9000], // BTT_STG1
  0x53: [4000, -3000, 3800, -3800, 8000], // BTT_FALCO
  0x54: [2500, -900, 3800, -3800, 8200], // BTT_WARIO
  0x55: [4000, -7500, 9000, -9000, 8200], // HTEMPLE
  0x56: [1500, -1100, 3200, -3200, 6100], // BTT_LUCAS
  0x57: [3000, -3000, 4000, -4000, 8000], // BTP_GND
  0x58: [6800, -2000, 5500, -5500, 8000], // NPC
  0x59: [8600, -10000, 1, 0, 14300], // BTP_DS
  0x5a: [4000, -2000, 3700, -3700, 8000], // SMASHKETBALL
  0x5b: [3900, -2100, 9000, -9000, 7800], // BTP_DRM
  0x5c: [3700, -2400, 3300, -3500, 7700], // NORFAIR
  0x5d: [3969, -1831, 3900, -3900, 8269], // RAIDBLUE
  0x5e: [3872, -2579, 4836, -3389, 8500], // FALLS
  0x5f: [5000, -150, 4400, -4400, 8300], // OSOHE
  0x60: [3500, -1500, 4000, -4000, 7100, -8.59], // YOSHI_STORY_2
  0x61: [4000, -1600, 4320, -4320, 6000], // WORLD1
  0x62: [2000, -2000, 3000, -3000, 4750], // FLAT_ZONE_2
  0x63: [4000, -2500, 3900, -3900, 8300], // GERUDO
  0x64: [3300, -3300, 4800, -4800, 8400], // BTP_YL
  0x65: [3900, -1650, 3750, -3750, 9000], // BTP_FALCO
  0x66: [8000, -5000, 9000, -9000, 20000], // BTP_POLY
  0x67: [4000, -2000, 3900, -3900, 8300], // HCASTLE_DL
  0x68: [4000, -2000, 3900, -3900, 8300], // HCASTLE_O
  0x69: [4000, -2000, 3900, -3900, 8300], // CONGOJ_DL
  0x6a: [4000, -2000, 3900, -3900, 8300], // CONGOJ_O
  0x6b: [4000, -2000, 3900, -3900, 8300], // PCASTLE_DL
  0x6c: [4000, -2000, 3900, -3900, 8300], // PCASTLE_O
  0x6d: [2400, -4200, 3300, -3300, 9000], // BTP_WARIO
  0x6e: [4000, -2000, 3900, -3900, 8300], // FRAYS_STAGE_NIGHT
  0x6f: [4000, -1600, 3900, -3900, 8300], // GOOMBA_ROAD
  0x70: [2100, -2400, 4800, -4800, 9600], // BTP_LUCAS2
  0x71: [5750, -250, 3900, -3900, 10050, 0], // SECTOR_Z_DL
  0x72: [4000, -2000, 3900, -3900, 8300], // SAFFRON_DL
  0x73: [4000, -2000, 3900, -3900, 8300], // YOSHI_ISLAND_DL
  0x74: [4000, -2000, 3900, -3900, 8300], // ZEBES_DL
  0x75: [5750, -250, 3900, -3900, 10050, 0], // SECTOR_Z_O
  0x76: [4000, -2000, 3900, -3900, 8300], // SAFFRON_O
  0x77: [4000, -2000, 3900, -3900, 8300], // YOSHI_ISLAND_O
  0x78: [4000, -2000, 3900, -3900, 8300], // DREAM_LAND_O
  0x79: [4000, -2000, 3900, -3900, 8300], // ZEBES_O
  0x7a: [600, -600, 1650, -1650, 5700], // BTT_BOWSER
  0x7b: [2400, -2700, 4800, -4800, 9600], // BTP_BOWSER
  0x7c: [4800, -40, 4000, -4000, 9500], // BOWSERS_KEEP
  0x7d: [4800, -1300, 4000, -4000, 9500], // RITH_ESSA
  0x7e: [3750, -500, 3000, -3000, 9000, -7.73], // VENOM
  0x7f: [1800, -900, 2850, -2850, 9000], // BTT_WOLF
  0x80: [3000, -1500, 4800, -4800, 9900], // BTP_WOLF
  0x81: [2100, -1500, 3750, -3450, 8100], // BTT_CONKER
  0x82: [4500, -4500, 3900, -3900, 9900], // BTP_CONKER
  0x83: [5750, -50, 4000, -4000, 9500], // WINDY
  0x84: [4000, -2000, 3900, -3900, 8300], // DATA
  0x85: [4000, -2000, 3700, -3700, 7500], // CLANCER
  0x86: [3500, -1000, 3700, -3700, 7000], // JAPES
  0x87: [2400, -2100, 1200, -1200, 7200], // BTT_MARTH
  0x88: [2300, 700, 950, -950, 7100, -4.3], // GB_LAND
  0x89: [1800, -1800, 1800, -2700, 6300], // BTT_MTWO
  0x8a: [2100, -2400, 3600, -3600, 8100], // BTP_MARTH
  0x8b: [2000, -1000, 1250, -1500, 15000], // REST
  0x8c: [900, -3000, 3600, -3600, 6900], // BTP_MTWO
  0x8d: [4000, -900, 4000, -4000, 8300], // CSIEGE
  0x8e: [4000, -1400, 4500, -4500, 7700, -8.59], // YOSHIS_ISLAND_II
  0x8f: [4000, -2000, 3900, -3900, 8300], // FINAL_DESTINATION_DL
  0x90: [5000, -2400, 5500, -5500, 9000], // FINAL_DESTINATION_TENT
  0x91: [4000, -2100, 4500, -4500, 8500], // COOLCOOL_REMIX
  0x92: [4000, -2000, 3900, -3900, 8300], // DUEL_ZONE_DL
  0x93: [4000, -2000, 3900, -3900, 8300], // COOLCOOL_DL
  0x94: [4000, -2000, 3900, -3900, 8300], // META_CRYSTAL_DL
  0x95: [4000, -2000, 3900, -3900, 8300], // DREAM_LAND_SR
  0x96: [4800, -1700, 5000, -5000, 8000], // PCASTLE_BETA
  0x97: [6000, -2100, 6000, -6000, 9000], // HCASTLE_REMIX
  0x98: [7500, -1800, 10100, 4000, 11000], // SECTOR_Z_REMIX
  0x99: [4000, 50, 4750, -4750, 7500, -2.86], // MUTE
  0x9a: [800, -1100, 26513, -21275, 8300], // HRC
  0x9b: [3780, -1170, 4650, -4620, 6790], // MK_REMIX
  0x9c: [4000, -1000, 4000, -4000, 7500], // GHZ
  0x9d: [4320, -1380, 3000, -3000, 7260, -9], // SUBCON
  0x9e: [4800, -400, 4000, -4000, 9500], // PIRATE
  0x9f: [4800, -200, 4000, -4000, 9500], // CASINO
  0xa0: [1500, -6000, 9000, -9300, 8400], // BTT_SONIC
  0xa1: [3000, -3300, 4800, -4200, 8400], // BTP_SONIC
  0xa2: [4800, -2000, 4000, -4000, 7300], // MMADNESS
  0xa3: [3500, -1100, 3000, -3000, 8000], // RAINBOWROAD
  0xa4: [3900, -1800, 5350, -5350, 7500], // POKEMON_STADIUM_2
  0xa5: [5200, -1300, 4700, -4700, 9500], // NORFAIR_REMIX
  0xa6: [2500, -1700, 3000, -3000, 7500], // TOADSTURNPIKE
  0xa7: [3850, -1450, 4400, -4400, 6600], // TALTAL_REMIX
  0xa8: [4500, -4800, 4200, -3900, 12000], // BTP_SHEIK
  0xa9: [4000, -2000, 3900, -3900, 8300], // WINTER_DL
  0xaa: [3000, -2100, 2100, -2100, 7800], // BTT_SHEIK
  0xab: [4892, -2000, 3749, -3749, 6406], // GLACIAL_REMIX
  0xac: [2100, -1500, 3600, -7200, 6600], // BTT_MARINA
  0xad: [4500, -1500, 6000, -6000, 7500], // DRAGONKING_REMIX
  0xae: [3600, -3600, 4200, -8700, 7800], // BTP_MARINA
  0xaf: [2700, -2400, 3900, -3900, 8400], // BTT_DEDEDE
  0xb0: [6000, -2100, 6000, -6000, 9135], // DRACULAS_CASTLE
  0xb1: [6000, -2100, 6000, -6000, 9135], // INVERTED_CASTLE
  0xb2: [6000, -6000, 3600, -3600, 13200], // BTP_DEDEDE
  0xb3: [4800, -1300, 4000, -4000, 9500], // MT_DEDEDE
  0xb4: [4800, -1300, 4000, -4000, 9500], // EDO
  0xb5: [4000, -2000, 3900, -3900, 8300], // DEKU_TREE_DL
  0xb6: [4000, -2000, 3900, -3900, 8300], // ZLANDING_DL
  0xb7: [2550, -2100, 3000, -3000, 7500], // BTT_GOEMON
  0xb8: [3475, -1300, 3500, -3500, 7750], // FIRST_REMIX
  0xb9: [4200, -3000, 5100, -5100, 9300], // BTP_GOEMON
  0xba: [4500, -1500, 4800, -4800, 7500], // TWILIGHT_CITY
  0xbb: [4000, -2000, 3900, -3900, 8300], // MELRODE
  0xbc: [4000, -2000, 3900, -3900, 8300], // META_REMIX
  0xbd: [6847, -7463, 5712, -5088, 8347], // REMIX_RTTF
  0xbe: [4450, -1500, 5650, -5650, 8398], // REAPERS
  0xbf: [4500, -2000, 4500, -4500, 8000], // SCUTTLE_TOWN
  0xc0: [4000, -1500, 3500, -3500, 7650], // BIG_BOOS_HAUNT
  0xc1: [4500, -750, 3500, -5000, 7500], // YOSHIS_ISLAND_MELEE
  0xc2: [2400, -2550, 3900, -3900, 7200], // BTT_BANJO
  0xc3: [4000, -2000, 3700, -3700, 8000], // SPAWNED_FEAR
  0xc4: [3780, -1500, 4750, -4750, 7616], // SMASHVILLE_REMIX
  0xc5: [6000, -3000, 19200, -19200, 10500], // BTP_BANJO
  0xc6: [3500, -1000, 2500, -2500, 5200], // POKEFLOATS
  0xc7: [4000, -2000, 4200, -4200, 8000], // BIG_SNOWMAN
  0xc8: [4000, -2000, 3900, -3900, 8300], // DL_BETA_DL
  0xc9: [3800, -1300, 4000, -4000, 8000], // LMAO_CASTLE
  0xca: [3500, -3300, 4400, -4400, 8300], // DISCOVERY_FALLS
  0xcb: [2700, -1800, 5400, -4500, 7800], // BTT_CRASH
  0xcc: [3500, -2000, 4400, -4400, 8300], // DISCOVERY_FALLS_REMIX
  0xcd: [3500, -2000, 3800, -3800, 8400], // N64_REMIX
  0xce: [3000, -2400, 11400, -12000, 9000], // BTP_CRASH
  0xcf: [2400, -2100, 8700, -8700, 8100], // BTT_PEACH
  0xd0: [3300, -5400, 10200, -10200, 8400], // BTP_PEACH
  0xd1: [4000, -2000, 5000, -5000, 6000], // SOCCER
  0xd2: [4000, -1000, 3900, -3900, 8300], // TIME_TWISTER
  0xd3: [4000, -1000, 3900, -3900, 8300], // TIME_TWISTER_SSS
  0xd4: [4000, -1000, 3900, -3900, 8300], // NSANITY_BEACH
  0xd5: [4000, -1000, 3900, -3900, 8300], // SNOW_GO
  0xd6: [4000, -1000, 3900, -3900, 8300], // FUTURE_FRENZY
  0xd7: [4000, -2000, 3900, -3900, 6000], // HTP_FALL
};

/** Stages whose eye never turns or tilts with the look-at point. */
export const FIXED_ANGLE_STAGES: ReadonlySet<number> = new Set([
  0x08, // Mushroom Kingdom
  0x2c,
  0x48,
  0x49,
  0x55,
  0x98,
  0x99,
  0x9b,
  0x9d,
  0xa6,
  0xb3,
  0xb8,
  0xbb,
  0xbf,
  0xc1,
  0xc7,
  0xcd,
]);

export interface FixedCamera {
  /** Where the camera looks, on the z=0 plane. */
  readonly x: number;
  readonly y: number;
  /** Eye distance from that point. */
  readonly dist: number;
  /** Only while the hazard mode leaves stage movement on (0 Normal, 2 Movement Off). */
  readonly needsMovement: boolean;
}

/** Stages with a camera that doesn't follow anyone. */
export const FIXED_CAMERAS: Partial<Record<number, FixedCamera>> = {
  0x32: { x: 0, y: -100, dist: 6600, needsMovement: true }, // Flat Zone
  0x61: { x: 0, y: -100, dist: 6600, needsMovement: false }, // World 1-1
  0x62: { x: 0, y: 0, dist: 8000, needsMovement: true }, // Flat Zone 2
  0x88: { x: 0, y: 1250, dist: 7000, needsMovement: true }, // GB Land
  0xc6: { x: 0, y: 0, dist: 7000, needsMovement: false }, // Poke Floats
};

/** Stages that multiply every fighter's box. */
export const STAGE_BOX_SCALE: Partial<Record<number, number>> = {
  0x7e: 1.75, // Venom
  0x88: 1.75, // GB Land
};
