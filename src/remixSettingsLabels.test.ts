import { describe, expect, it } from "vitest";
import type {
  RemixGameplaySettings,
  RemixStageSettings,
} from "@hopskipnfall/rmgr";
import { isJapaneseVersionGameplaySettings } from "./remixSettingsLabels.js";
import { DREAM_LAND_STAGE_ID } from "../packages/smash-analysis/src/index.js";

const OTHER_STAGE_ID = DREAM_LAND_STAGE_ID + 1;

const japanese = {
  hitlag: 1,
  di: 1,
  japaneseStunSleep: 1,
  momentumSlide: 1,
  shieldStun: 1,
} as RemixGameplaySettings;

const stage = (whispyMode: number) =>
  ({ whispyMode }) as unknown as RemixStageSettings;

describe("isJapaneseVersionGameplaySettings", () => {
  it("is true on Dream Land with Japanese Whispy", () => {
    expect(
      isJapaneseVersionGameplaySettings(
        japanese,
        stage(1),
        DREAM_LAND_STAGE_ID,
      ),
    ).toBe(true);
  });

  it.each([0, 2, 3])(
    "is false on Dream Land with non-Japanese Whispy (%i)",
    (mode) => {
      expect(
        isJapaneseVersionGameplaySettings(
          japanese,
          stage(mode),
          DREAM_LAND_STAGE_ID,
        ),
      ).toBe(false);
    },
  );

  it("ignores Whispy on other stages", () => {
    expect(
      isJapaneseVersionGameplaySettings(japanese, stage(0), OTHER_STAGE_ID),
    ).toBe(true);
  });

  it("skips the Whispy check when the stage is unknown", () => {
    expect(
      isJapaneseVersionGameplaySettings(japanese, stage(0), undefined),
    ).toBe(true);
  });

  it("is false on Dream Land when stage settings are missing", () => {
    expect(
      isJapaneseVersionGameplaySettings(
        japanese,
        undefined,
        DREAM_LAND_STAGE_ID,
      ),
    ).toBe(false);
  });

  it("is false when any gameplay field is non-Japanese", () => {
    for (const field of [
      "hitlag",
      "di",
      "japaneseStunSleep",
      "momentumSlide",
      "shieldStun",
    ] as const) {
      expect(
        isJapaneseVersionGameplaySettings(
          { ...japanese, [field]: 0 },
          stage(1),
          OTHER_STAGE_ID,
        ),
      ).toBe(false);
    }
  });

  it("ignores japaneseSounds", () => {
    expect(
      isJapaneseVersionGameplaySettings(
        { ...japanese, japaneseSounds: 0 },
        stage(1),
        OTHER_STAGE_ID,
      ),
    ).toBe(true);
  });
});
