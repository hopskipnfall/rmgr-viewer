import { describe, expect, it, vi } from "vitest";
import {
  ITKind,
  ItemLinkId,
  type Frame,
  type Replay,
} from "@hopskipnfall/rmgr";
import { Camera } from "../../camera.js";
import { characterSize } from "../../characterSizes.js";
import { itemVanished } from "../../combos.js";
import { drawItemObjects } from "../items/itemRenderer.js";
import { extractBombExplosions } from "./bombEvents.js";
import {
  getHeldItemPlacement,
  getItemWorldPosition,
  isPortHoldingItem,
  shouldDrawSyntheticHeldItem,
} from "./heldItems.js";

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

describe("getHeldItemPlacement", () => {
  it("puts a held item at the holder's hand, ignoring its model offset", () => {
    const f = frameOf([]);
    const p = getHeldItemPlacement(item({ ...BOGUS, holderPort: 1 }), f)!;
    const size = characterSize(LINK);
    expect(p.facingRight).toBe(true);
    expect(p.x).toBeGreaterThan(100 + size.width / 2);
    expect(p.y).toBeGreaterThan(size.height / 2);
    expect(p.y).toBeLessThan(size.height);
  });

  it("mirrors the hand to the other side when the holder faces left", () => {
    const right = getHeldItemPlacement(
      item({ holderPort: 1 }),
      frameOf([], 100, 1),
    )!;
    const left = getHeldItemPlacement(
      item({ holderPort: 1 }),
      frameOf([], 100, -1),
    )!;
    expect(left.facingRight).toBe(false);
    expect(left.x - 100).toBeCloseTo(-(right.x - 100));
  });

  it("returns null for free items, unknown holder data, or a missing holder", () => {
    const f = frameOf([]);
    expect(getHeldItemPlacement(item({ holderPort: 0xff }), f)).toBeNull();
    expect(getHeldItemPlacement(item(), f)).toBeNull();
    expect(getHeldItemPlacement(item({ holderPort: 3 }), f)).toBeNull();
  });
});

describe("getItemWorldPosition", () => {
  it("uses the recorded position for free items and the hand for held ones", () => {
    const f = frameOf([]);
    expect(getItemWorldPosition(item({ holderPort: 0xff }), f)).toEqual({
      x: 10,
      y: 20,
    });
    const held = getItemWorldPosition(item({ ...BOGUS, holderPort: 1 }), f)!;
    expect(held.x).not.toBe(BOGUS.positionX);
    expect(getItemWorldPosition(item({ holderPort: 3 }), f)).toBeNull();
  });
});

describe("isPortHoldingItem / shouldDrawSyntheticHeldItem", () => {
  it("detects the holder port", () => {
    const f = frameOf([item({ holderPort: 1 }), item({ holderPort: 0xff })]);
    expect(isPortHoldingItem(f, 1)).toBe(true);
    expect(isPortHoldingItem(f, 0)).toBe(false);
  });

  it("suppresses the synthetic bomb only on files with holder data", () => {
    expect(shouldDrawSyntheticHeldItem(null)).toBe(true);
    expect(shouldDrawSyntheticHeldItem({} as Replay)).toBe(true);
    expect(
      shouldDrawSyntheticHeldItem({ hasItemHolderData: true } as Replay),
    ).toBe(false);
  });
});

describe("bomb explosions with held bombs", () => {
  const replayOf = (frames: Frame[]) =>
    ({ frames, matchSettings: { stageId: 0 } }) as unknown as Replay;

  it("keeps held -> thrown as one object and explodes where it was thrown", () => {
    const held = item({ ...BOGUS, holderPort: 1 });
    const thrown = item({ positionX: 300, positionY: 50, holderPort: 0xff });
    const replay = replayOf([
      frameOf([held]),
      frameOf([held]),
      frameOf([thrown]),
      frameOf([]),
    ]);
    const ev = extractBombExplosions(replay);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ startFrame: 3, x: 300, y: 50 });
  });

  it("does not explode a held bomb at the bogus model offset", () => {
    const held = item({ ...BOGUS, holderPort: 1 });
    const ev = extractBombExplosions(replayOf([frameOf([held]), frameOf([])]));
    expect(ev).toHaveLength(1);
    expect(ev[0]!.x).not.toBe(BOGUS.positionX);
    expect(ev[0]!.y).not.toBe(BOGUS.positionY);
  });

  it("ignores a held bomb whose holder is absent", () => {
    const held = item({ ...BOGUS, holderPort: 3 });
    expect(
      extractBombExplosions(replayOf([frameOf([held]), frameOf([])])),
    ).toHaveLength(0);
  });
});

describe("itemVanished", () => {
  it("does not treat a vanished held item as a consumed projectile", () => {
    expect(itemVanished([item({ holderPort: 1 })], [])).toBe(false);
    expect(itemVanished([item({ holderPort: 0xff })], [])).toBe(true);
    expect(itemVanished([item({ holderPort: 1 })], [item()])).toBe(false);
  });
});

describe("drawItemObjects with a held item", () => {
  function recordingCtx() {
    const arcs: Array<[number, number]> = [];
    const target: Record<string | symbol, unknown> = {
      createRadialGradient: () => ({ addColorStop: () => undefined }),
      createLinearGradient: () => ({ addColorStop: () => undefined }),
      measureText: () => ({ width: 10 }),
      arc: (x: number, y: number) => arcs.push([x, y]),
    };
    const ctx = new Proxy(target, {
      get: (t, k) => (k in t ? t[k] : vi.fn()),
      set: (t, k, v) => ((t[k] = v), true),
    }) as unknown as CanvasRenderingContext2D;
    return { ctx, arcs };
  }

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
