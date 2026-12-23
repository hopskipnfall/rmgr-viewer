import { CharacterId, GoodName, type Replay } from "@hopskipnfall/rmgr";
import { expect, it } from "vitest";
import { DREAM_LAND_STAGE_ID } from "../stageGeometry";
import { formatFor, replayFormat } from "./matchFormat";

const japanese = [CharacterId.YoshiJP, CharacterId.DKJP];
const original = [CharacterId.Yoshi, CharacterId.DonkeyKong];

function recording(
  goodName: string,
  characterId: number[],
  setting: number,
  wind = setting,
) {
  return {
    header: { goodName },
    frames: [{ ports: { 0: {}, 1: {} } }],
    matchSettings: {
      characterId,
      stageId: DREAM_LAND_STAGE_ID,
      gameplaySettings: {
        hitlag: setting,
        di: setting,
        japaneseStunSleep: setting,
        momentumSlide: setting,
        shieldStun: setting,
      },
      stageSettings: { whispyMode: wind },
    },
  } as unknown as Replay;
}

it("uses the ROM for original roster slots even when Remix fields are zero-filled", () => {
  expect(replayFormat(recording(GoodName.SuperSmashBros_J, original, 0))).toBe(
    "J",
  );
  expect(replayFormat(recording(GoodName.SuperSmashBros_U, original, 0))).toBe(
    "U",
  );
});

it("only flags matching fighters and rules on Remix", () => {
  const remix = GoodName.SmashRemix2_0_1;
  expect(replayFormat(recording(remix, japanese, 1))).toBe("J");
  expect(replayFormat(recording(remix, original, 0))).toBe("U");
  expect(replayFormat(recording(remix, japanese, 1, 0))).toBe("Other");
  expect(replayFormat(recording(remix, original, 1))).toBe("Other");
  expect(formatFor([CharacterId.DonkeyKong, CharacterId.YoshiJP], "J")).toBe(
    "Other",
  );
  expect(formatFor(japanese)).toBe("Unknown");
  expect(formatFor([CharacterId.Wolf, CharacterId.YoshiJP], "J")).toBe("Remix");
});
