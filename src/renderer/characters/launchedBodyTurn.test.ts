import type { Replay } from "@hopskipnfall/rmgr";
import { describe, expect, it } from "vitest";
import { launchedBodyTurn } from "./launchedBodyTurn.js";

/** A replay of one fighter at the given positions, in one state. */
function replayOf(
  actionStateId: number,
  positions: readonly (readonly [number, number])[],
): Replay {
  return {
    frames: positions.map(([positionX, positionY], frame) => ({
      frame,
      ports: { 0: { state: { actionStateId, positionX, positionY } } },
    })),
  } as unknown as Replay;
}

const at = (
  actionStateId: number,
  actionFrameCounter = 0,
  facingDirection: 1 | -1 = 1,
) => ({ characterId: 0, actionStateId, actionFrameCounter, facingDirection });

describe("launchedBodyTurn", () => {
  it("spins a tumble head backward, whichever way the fighter faces", () => {
    expect(launchedBodyTurn(at(0x39, 5, 1), 0)).toBeLessThan(0);
    expect(launchedBodyTurn(at(0x39, 5, -1), 0)).toBeGreaterThan(0);
  });

  it("points a rolling launch's head the way the fighter moves", () => {
    const moving = (dx: number, dy: number, facing: 1 | -1 = 1) =>
      launchedBodyTurn(
        at(0x37, 3, facing),
        0,
        replayOf(0x37, [
          [0, 0],
          [dx, dy],
        ]),
        1,
      );
    expect(moving(0, 50)).toBeCloseTo(0);
    expect(moving(50, 0)).toBeCloseTo(Math.PI / 2);
    expect(moving(50, 0, -1)).toBeCloseTo(Math.PI / 2);
    expect(moving(-50, 50)).toBeCloseTo(-Math.PI / 4);
  });

  it("looks past hitlag for the way a rolling launch is going", () => {
    const replay = replayOf(0x37, [
      [0, 0],
      [0, 0],
      [0, 0],
      [30, 30],
    ]);
    expect(launchedBodyTurn(at(0x37), 0, replay, 1)).toBeCloseTo(Math.PI / 4);
  });

  it("leaves other states, and a rolling launch of unknown direction, level", () => {
    for (const state of [0x0a, 0x33, 0x34, 0x35, 0x36, 0x37]) {
      expect(launchedBodyTurn(at(state, 9), 0)).toBe(0);
    }
  });
});
