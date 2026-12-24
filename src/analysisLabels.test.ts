import { CharacterId } from "@hopskipnfall/rmgr";
import { describe, expect, it } from "vitest";
import { formatNeutralMove } from "./analysisLabels.js";

describe("formatNeutralMove", () => {
  it("formats character-specific special names for US and JP IDs in English and generic labels in Japanese", () => {
    expect(
      formatNeutralMove("special-n", {
        characterId: CharacterId.Pikachu,
        lang: "en",
      }),
    ).toBe("Thunder Jolt");
    expect(
      formatNeutralMove("special-hi", {
        characterId: CharacterId.PikachuJP,
        lang: "en",
      }),
    ).toBe("Quick Attack");
    expect(
      formatNeutralMove("special-hi", {
        characterId: CharacterId.FalconJP,
        lang: "en",
      }),
    ).toBe("Falcon Dive");
    expect(
      formatNeutralMove("special-n", {
        characterId: CharacterId.Kirby,
        projectileKind: "ThunderJoltAir",
        lang: "en",
      }),
    ).toBe("Thunder Jolt");
    expect(formatNeutralMove("bair", { lang: "ja" })).toBe("空後");
    expect(formatNeutralMove("utilt", { lang: "ja" })).toBe("上強");
  });
});
