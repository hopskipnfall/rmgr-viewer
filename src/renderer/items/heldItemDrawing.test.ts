import { describe, expect, it, vi } from "vitest";
import { ITKind, ItemLinkId, type Frame } from "@hopskipnfall/rmgr";
import { Camera } from "../../camera.js";
import { getHeldItemPlacement } from "../../../packages/smash-analysis/src/index.js";
import { drawItemObjects } from "./itemRenderer.js";

const LINK = 0x05;
const BOGUS = { positionX: -69.8, positionY: 341.6, positionZ: 113.8 };

function item(over: Record<string, unknown> = {}) {
  return {
    frame: 0,
    objectAddress: 0x8000,
    linkId: ItemLinkId.Item,
    kind: ITKind.Bomb,
    positionX: 10,
    positionY: 20,
    positionZ: 0,
    ...over,
  } as never;
}

function frameOf(items: unknown[], x = 100, dir: 1 | -1 = 1): Frame {
  return {
    frame: 0,
    ports: {
      1: {
        state: {
          characterId: LINK,
          actionStateId: 0x0a,
          positionX: x,
          positionY: 0,
          facingDirection: dir,
        },
      },
    },
    items,
  } as never;
}

function recordingCtx() {
  const arcs: Array<[number, number]> = [];
  const target: Record<string | symbol, unknown> = {
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    measureText: () => ({ width: 10 }),
    arc: (x: number, y: number) => arcs.push([x, y]),
  };
  const ctx = new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : (t[k] = vi.fn())),
    set: (t, k, v) => ((t[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, arcs };
}

describe("drawItemObjects with a hidden holder", () => {
  it("does not draw a held item while its holder is hidden", () => {
    const f = frameOf([]);
    (f.ports[1] as { state: { actionStateId: number } }).state.actionStateId =
      178;
    const camera = new Camera(800, 600);
    const r = recordingCtx();
    drawItemObjects(r.ctx, camera, [item({ holderPort: 1 })], null, f);
    expect(r.arcs).toHaveLength(0);
  });
});

describe("drawItemObjects with a held item", () => {
  it("draws at the hand, not at the recorded model offset, and skips orphans", () => {
    const camera = new Camera(800, 600);
    const f = frameOf([]);
    const held = item({ ...BOGUS, holderPort: 1 });
    const hand = getHeldItemPlacement(held, f)!;
    const handScreen = camera.worldToScreen(hand.x, hand.y);
    const bogusScreen = camera.worldToScreen(BOGUS.positionX, BOGUS.positionY);

    const a = recordingCtx();
    drawItemObjects(a.ctx, camera, [held], null, f);
    expect(a.arcs.length).toBeGreaterThan(0);
    const nearest = (
      pts: Array<[number, number]>,
      s: { x: number; y: number },
    ) => Math.min(...pts.map(([px, py]) => Math.hypot(px - s.x, py - s.y)));
    expect(nearest(a.arcs, handScreen)).toBeLessThan(
      nearest(a.arcs, bogusScreen),
    );

    const b = recordingCtx();
    drawItemObjects(
      b.ctx,
      camera,
      [item({ ...BOGUS, holderPort: 3 })],
      null,
      f,
    );
    expect(b.arcs).toHaveLength(0);
  });
});

describe("Link bomb recorded scale", () => {
  const scales = (over: Record<string, unknown>) => {
    const r = recordingCtx();
    drawItemObjects(
      r.ctx,
      new Camera(800, 600),
      [item({ holderPort: 1, ...over })],
      null,
      frameOf([]),
    );
    return (r.ctx.scale as unknown as { mock: { calls: number[][] } }).mock
      .calls;
  };

  it("applies the recorded scale to held and free bombs, not other kinds", () => {
    expect(scales({ scaleX: 1.6 }).some((c) => c[0] === 1.6)).toBe(true);
    expect(
      scales({ holderPort: 0xff, scaleX: 1.6 }).some((c) => c[0] === 1.6),
    ).toBe(true);
    expect(scales({ scaleX: 9 }).some((c) => c[0] === 9)).toBe(false);
    expect(
      scales({ kind: ITKind.Crate, scaleX: 1.6 }).some((c) => c[0] === 1.6),
    ).toBe(false);
  });
});
