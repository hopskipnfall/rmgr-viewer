import type { Replay } from "@hopskipnfall/rmgr";
import { describe, expect, it } from "vitest";
import { entranceAt, entrancePop } from "./entrance.js";

const at = (
  actionStateId: number,
  facingDirection: number,
  positionX = 100,
  positionY = 900,
) => ({
  ports: {
    0: { state: { actionStateId, facingDirection, positionX, positionY } },
  },
});

/** Two frames waiting, three flying in, one standing, then GO. */
const REPLAY = {
  countdownFrames: [
    at(0x05, -1),
    at(0x05, -1),
    at(0xe1, 0, 4500, -3000),
    at(0xe1, 0, 2000, -1000),
    at(0xe3, 0, 100, 900),
    at(0x0a, -1),
  ],
  frames: [at(0x0a, -1)],
} as unknown as Replay;

describe("entranceAt", () => {
  it("hides a fighter until its turn", () => {
    expect(entranceAt(REPLAY, -6, 0)).toEqual({ phase: "waiting" });
    expect(entranceAt(REPLAY, -5, 0)).toEqual({ phase: "waiting" });
  });

  it("keeps an entering fighter on its starting spot, facing the way it starts", () => {
    for (const [index, age] of [
      [-4, 0],
      [-3, 1],
      [-2, 2],
    ] as const) {
      expect(entranceAt(REPLAY, index, 0)).toMatchObject({
        phase: "entering",
        age,
        state: {
          positionX: 100,
          positionY: 900,
          facingDirection: -1,
          actionStateId: 0x0a,
        },
      });
    }
  });

  it("leaves a fighter alone once it has entered, and an empty port", () => {
    expect(entranceAt(REPLAY, -1, 0)).toBeNull();
    expect(entranceAt(REPLAY, 0, 0)).toBeNull();
    expect(entranceAt(REPLAY, -4, 1)).toBeNull();
  });
});

describe("entrancePop", () => {
  it("grows from nothing to full height and stays there", () => {
    expect(entrancePop(0)).toBeLessThan(0.5);
    expect(entrancePop(15)).toBeCloseTo(1);
    expect(entrancePop(100)).toBeCloseTo(1);
  });
});
