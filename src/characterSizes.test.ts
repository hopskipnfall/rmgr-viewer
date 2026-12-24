import { GoodName } from "@hopskipnfall/rmgr";
import { describe, it, expect } from "vitest";
import {
  characterSize,
  getCharacterIconicColor,
  VARIANT_TO_BASE_ID,
} from "./characterSizes.js";
import { DREAM_LAND_SIDE_PLATFORM_GAP } from "./stageGeometry.js";

describe("characterSizes", () => {
  it("matches the true standing idle skeleton dimensions for the 11 updated fighters and keeps Pikachu unchanged", () => {
    expect(characterSize(0x00)).toEqual({ height: 447, width: 274 }); // Mario
    expect(characterSize(0x01)).toEqual({ height: 516, width: 408 }); // Fox
    expect(characterSize(0x02)).toEqual({ height: 747, width: 567 }); // Donkey Kong
    expect(characterSize(0x03)).toEqual({ height: 569, width: 356 }); // Samus
    expect(characterSize(0x04)).toEqual({ height: 514, width: 272 }); // Luigi
    expect(characterSize(0x05)).toEqual({ height: 559, width: 369 }); // Link
    expect(characterSize(0x06)).toEqual({ height: 557, width: 597 }); // Yoshi
    expect(characterSize(0x07)).toEqual({ height: 593, width: 408 }); // Captain Falcon
    expect(characterSize(0x08)).toEqual({ height: 292, width: 266 }); // Kirby
    expect(characterSize(0x0a)).toEqual({ height: 335, width: 325 }); // Jigglypuff
    expect(characterSize(0x0b)).toEqual({ height: 434, width: 194 }); // Ness

    // Pikachu remains at its exact original calibrated size
    const pika = characterSize(0x09);
    expect(pika.height).toBeCloseTo(DREAM_LAND_SIDE_PLATFORM_GAP * 0.4, 4);
    expect(pika.width).toBeCloseTo(DREAM_LAND_SIDE_PLATFORM_GAP * 0.4, 4);
  });

  it("satisfies the true standing height hierarchy", () => {
    const dk = characterSize(0x02);
    const falcon = characterSize(0x07);
    const samus = characterSize(0x03);
    const link = characterSize(0x05);
    const yoshi = characterSize(0x06);
    const fox = characterSize(0x01);
    const luigi = characterSize(0x04);
    const mario = characterSize(0x00);
    const ness = characterSize(0x0b);
    const pika = characterSize(0x09);
    const puff = characterSize(0x0a);
    const kirby = characterSize(0x08);

    expect(dk.height).toBeGreaterThan(falcon.height);
    expect(falcon.height).toBeGreaterThan(samus.height);
    expect(samus.height).toBeGreaterThan(link.height);
    expect(link.height).toBeGreaterThan(yoshi.height);
    expect(yoshi.height).toBeGreaterThan(fox.height);
    expect(fox.height).toBeGreaterThan(luigi.height);
    expect(luigi.height).toBeGreaterThan(mario.height);
    expect(mario.height).toBeGreaterThan(ness.height);
    expect(ness.height).toBeGreaterThan(pika.height);
    expect(pika.height).toBeGreaterThan(puff.height);
    expect(puff.height).toBeGreaterThan(kirby.height);
  });

  it("matches the true standing dimensions for all 31 Smash Remix fighters and keeps Mad Piano on its legacy baseline", () => {
    expect(characterSize(0x1d)).toEqual({ height: 586, width: 392 }); // Falco
    expect(characterSize(0x1e)).toEqual({ height: 690, width: 461 }); // Ganondorf
    expect(characterSize(0x1f)).toEqual({ height: 447, width: 335 }); // Young Link
    expect(characterSize(0x20)).toEqual({ height: 436, width: 271 }); // Dr. Mario
    expect(characterSize(0x21)).toEqual({ height: 515, width: 296 }); // Wario
    expect(characterSize(0x22)).toEqual({ height: 573, width: 374 }); // Dark Samus
    expect(characterSize(0x26)).toEqual({ height: 449, width: 193 }); // Lucas
    expect(characterSize(0x34)).toEqual({ height: 642, width: 916 }); // Bowser
    expect(characterSize(0x35)).toEqual({ height: 1316, width: 1598 }); // Giga Bowser
    expect(characterSize(0x37)).toEqual({ height: 538, width: 511 }); // Wolf
    expect(characterSize(0x38)).toEqual({ height: 442, width: 495 }); // Conker
    expect(characterSize(0x39)).toEqual({ height: 649, width: 680 }); // Mewtwo
    expect(characterSize(0x3a)).toEqual({ height: 601, width: 443 }); // Marth
    expect(characterSize(0x3b)).toEqual({ height: 469, width: 386 }); // Sonic
    expect(characterSize(0x3c)).toEqual({ height: 745, width: 402 }); // Sandbag
    expect(characterSize(0x3d)).toEqual({ height: 515, width: 383 }); // Super Sonic
    expect(characterSize(0x3e)).toEqual({ height: 576, width: 308 }); // Sheik
    expect(characterSize(0x3f)).toEqual({ height: 539, width: 700 }); // Marina
    expect(characterSize(0x40)).toEqual({ height: 828, width: 704 }); // King Dedede
    expect(characterSize(0x41)).toEqual({ height: 560, width: 298 }); // Goemon
    expect(characterSize(0x42)).toEqual({ height: 576, width: 345 }); // Peppy
    expect(characterSize(0x43)).toEqual({ height: 437, width: 344 }); // Slippy
    expect(characterSize(0x44)).toEqual({ height: 520, width: 391 }); // Banjo
    expect(characterSize(0x45)).toEqual({ height: 487, width: 257 }); // Metal Luigi
    expect(characterSize(0x46)).toEqual({ height: 438, width: 260 }); // Ebisumaru
    expect(characterSize(0x47)).toEqual({ height: 644, width: 365 }); // Dragon King
    expect(characterSize(0x48)).toEqual({ height: 500, width: 357 }); // Crash
    expect(characterSize(0x49)).toEqual({ height: 586, width: 278 }); // Peach
    expect(characterSize(0x4a)).toEqual({ height: 590, width: 428 }); // Roy
    expect(characterSize(0x4b)).toEqual({ height: 510, width: 271 }); // Dr. Luigi
    expect(characterSize(0x4c)).toEqual({ height: 594, width: 514 }); // Lanky Kong

    // Mad Piano has no skeleton and retains its legacy baseline dimensions
    const legacyFalconHeight = (DREAM_LAND_SIDE_PLATFORM_GAP * 2) / 3;
    const legacyMarioHeight = legacyFalconHeight * 0.7;
    const legacyMarioWidth = legacyMarioHeight * 0.96;
    expect(characterSize(0x36).height).toBeCloseTo(legacyMarioHeight * 0.95, 4);
    expect(characterSize(0x36).width).toBeCloseTo(legacyMarioWidth * 1.25, 4);
  });

  it("maps polygon and region variants correctly", () => {
    // Polygon Mario -> Mario
    expect(characterSize(0x0e)).toEqual(characterSize(0x00));
    // Polygon Fox -> Fox
    expect(characterSize(0x0f)).toEqual(characterSize(0x01));
    // Polygon Samus -> Samus
    expect(characterSize(0x11)).toEqual(characterSize(0x03));
    // Samus (JP) -> Samus
    expect(characterSize(0x24)).toEqual(characterSize(0x03));
    // Falcon (JP) -> Falcon: not region-split
    expect(characterSize(0x28)).toEqual(characterSize(0x07));
    // Pikachu (JP) -> Pikachu: not region-split
    expect(characterSize(0x32)).toEqual(characterSize(0x09));
  });

  it("returns true JP sizes for Mario, Luigi, and Kirby via both Remix JP IDs and J-ROM goodName", () => {
    const marioUs = characterSize(0x00);
    const marioJp = characterSize(0x2a);
    expect(marioJp).toEqual({ height: 424, width: 258 });
    expect(marioJp.height).toBeLessThan(marioUs.height);
    expect(characterSize(0x00, GoodName.SuperSmashBros_J)).toEqual(marioJp);

    const luigiUs = characterSize(0x04);
    const luigiJp = characterSize(0x2b);
    expect(luigiJp).toEqual({ height: 487, width: 257 });
    expect(luigiJp.height).toBeLessThan(luigiUs.height);
    expect(characterSize(0x04, GoodName.SuperSmashBros_J)).toEqual(luigiJp);

    const kirbyUs = characterSize(0x08);
    const kirbyJp = characterSize(0x30);
    expect(kirbyJp).toEqual({ height: 302, width: 275 });
    expect(kirbyJp.height).toBeGreaterThan(kirbyUs.height);
    expect(kirbyJp.height / kirbyUs.height).toBeCloseTo(0.94 / 0.91, 2);
    expect(characterSize(0x08, GoodName.SuperSmashBros_J)).toEqual(kirbyJp);
  });

  it("still resolves every OTHER JP variant of Mario/Luigi/Kirby (icons, ledge-grab reach) to the base fighter", () => {
    expect(VARIANT_TO_BASE_ID[0x2a]).toBe(0x00);
    expect(VARIANT_TO_BASE_ID[0x2b]).toBe(0x04);
    expect(VARIANT_TO_BASE_ID[0x30]).toBe(0x08);
  });

  it("returns iconic colors for characters and their variants", () => {
    expect(getCharacterIconicColor(0x00)).toBe("#ef4444");
    expect(getCharacterIconicColor(0x0e)).toBe("#ef4444");
    expect(getCharacterIconicColor(0x01)).toBe("#2563eb");
    expect(getCharacterIconicColor(0x0a)).toBe("#f472b6");
    expect(getCharacterIconicColor(0x07)).toBe("#3b82f6");
    expect(getCharacterIconicColor(0x09)).toBe("#eab308");
  });
});
