import { describe, expect, it, vi } from "vitest";
import type { PortIndex, Replay } from "@hopskipnfall/rmgr";
import { Camera } from "../../camera.js";

const drawLinkSpecial = vi.fn();
vi.mock("../../characters/specials/index.js", async (orig) => ({
  ...(await orig<object>()),
  drawLinkSpecial: (...a: unknown[]) => drawLinkSpecial(...a),
}));

import { drawPlayer } from "./characterRenderer.js";

const LINK = 0x05;

function ctx(): CanvasRenderingContext2D {
  const t: Record<string | symbol, unknown> = {
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    measureText: () => ({ width: 10 }),
  };
  return new Proxy(t, {
    get: (o, k) => (k in o ? o[k] : (o[k] = vi.fn())),
    set: (o, k, v) => ((o[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
}

function run(actionStateId: number, replay: Partial<Replay>): void {
  drawLinkSpecial.mockClear();
  const post = {
    positionX: 0,
    positionY: 0,
    facingDirection: 1 as const,
    damagePercent: 0,
    characterId: LINK,
    actionStateId,
    actionFrameCounter: 3,
    stocksRemaining: 3,
    jumpsRemaining: 2,
  };
  try {
    drawPlayer(
      ctx(),
      "grid",
      false,
      () => null,
      () => 10,
      () => null,
      new Camera(800, 600),
      0 as PortIndex,
      post,
      null,
      { frames: [], ...replay } as unknown as Replay,
      0,
    );
  } catch {
    // Only the Link special wiring matters; unrelated draw failures are fine
    // as long as the special was (or was not) reached first.
  }
}

describe("drawPlayer Link special wiring", () => {
  it("draws the synthetic bomb on files without holder data", () => {
    run(0x0eb, {});
    expect(drawLinkSpecial).toHaveBeenCalledTimes(1);
  });

  it("skips the synthetic bomb on files with holder data", () => {
    run(0x0eb, { hasItemHolderData: true });
    expect(drawLinkSpecial).not.toHaveBeenCalled();
  });

  it("still draws the spin attack on files with holder data", () => {
    run(0x0e2, { hasItemHolderData: true });
    expect(drawLinkSpecial).toHaveBeenCalledTimes(1);
  });
});
