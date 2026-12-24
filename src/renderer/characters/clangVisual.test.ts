import { describe, expect, it, vi } from "vitest";
import {
  ActionStateId,
  GoodName,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";
import { Camera } from "../../camera.js";
import { COMMON_STATES } from "../../preview/catalog.js";
import {
  isAnyClangState,
  isClangRecoilState,
  isClangState,
} from "../common/actionStates.js";
import { drawPlayer } from "./characterRenderer.js";
import { getClangSilhouetteColors } from "./comboEscapeGapRenderer.js";

function makeRecordingCtx() {
  let saves = 0;
  let restores = 0;
  const rotates: number[] = [];
  const fills: string[] = [];
  let currentFill = "";

  const target: Record<string | symbol, unknown> = {
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    measureText: () => ({ width: 20 }),
    save: () => {
      saves++;
    },
    restore: () => {
      restores++;
    },
    rotate: (angle: number) => {
      rotates.push(angle);
    },
    fill: () => {
      fills.push(currentFill);
    },
  };

  const ctx = new Proxy(target, {
    get: (o, k) => (k in o ? o[k] : (o[k] = vi.fn())),
    set: (o, k, v) => {
      if (k === "fillStyle" && typeof v === "string") currentFill = v;
      o[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    rotates,
    fills,
    saveCount: () => saves,
    restoreCount: () => restores,
  };
}

describe("Clang and ClangRecoil visualization", () => {
  it("classifies Clang (0x052) and ClangRecoil (0x053) action states accurately", () => {
    expect(isClangState(ActionStateId.Clang)).toBe(true);
    expect(isClangState(ActionStateId.ClangRecoil)).toBe(false);
    expect(isClangRecoilState(ActionStateId.ClangRecoil)).toBe(true);
    expect(isClangRecoilState(ActionStateId.Clang)).toBe(false);
    expect(isAnyClangState(ActionStateId.Clang)).toBe(true);
    expect(isAnyClangState(ActionStateId.ClangRecoil)).toBe(true);
    expect(isAnyClangState(ActionStateId.Idle)).toBe(false);
  });

  it("renders a violet silhouette and backward recoil tilt for Clang and ClangRecoil", () => {
    const camera = new Camera(800, 600);
    const replay = {
      header: { goodName: GoodName.SuperSmashBros_U },
      frames: [],
    } as unknown as Replay;

    for (const [stateId, facingDirection, expectedSign, isLight] of [
      [ActionStateId.Clang, 1, -1, false],
      [ActionStateId.ClangRecoil, 1, -1, false],
      [ActionStateId.ClangRecoil, -1, 1, true],
    ] as const) {
      const rec = makeRecordingCtx();
      const expectedFill = getClangSilhouetteColors("grid", isLight).fill;
      drawPlayer(
        rec.ctx,
        "grid",
        isLight,
        () => null,
        () => 10,
        () => null,
        camera,
        0 as PortIndex,
        {
          positionX: 0,
          positionY: 0,
          facingDirection,
          damagePercent: 42,
          characterId: 0x05,
          actionStateId: stateId,
          actionFrameCounter: 3,
          stocksRemaining: 3,
          jumpsRemaining: 2,
        },
        null,
        replay,
        0,
        false,
        null,
        false,
        null,
        undefined,
        undefined,
        false,
        false,
        true,
        true,
      );
      expect(rec.fills.length).toBeGreaterThan(0);
      expect(rec.fills.every((f) => f === expectedFill)).toBe(true);
      expect(
        rec.rotates.some(
          (r) => Math.sign(r) === expectedSign && Math.abs(r) > 0.1,
        ),
      ).toBe(true);
      expect(rec.saveCount()).toBe(rec.restoreCount());
    }
  });

  it("exposes Clang and ClangRecoil as visualized states in the preview catalog", () => {
    const clang = COMMON_STATES.find((s) => s.id === ActionStateId.Clang);
    const recoil = COMMON_STATES.find(
      (s) => s.id === ActionStateId.ClangRecoil,
    );
    expect(clang?.visualized).toBe(true);
    expect(recoil?.visualized).toBe(true);
  });
});
