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

  it("preserves legacy baseline dimensions for out-of-scope Smash Remix fighters", () => {
    const legacyFalconHeight = (DREAM_LAND_SIDE_PLATFORM_GAP * 2) / 3;
    const legacyMarioHeight = legacyFalconHeight * 0.7;
    const legacyMarioWidth = legacyMarioHeight * 0.96;

    expect(characterSize(0x34).height).toBeCloseTo(
      legacyFalconHeight * 1.04,
      4,
    ); // Bowser
    expect(characterSize(0x1e).height).toBeCloseTo(
      legacyFalconHeight * 1.05,
      4,
    ); // Ganondorf
    expect(characterSize(0x21).width).toBeCloseTo(legacyMarioWidth * 1.16, 4); // Wario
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
