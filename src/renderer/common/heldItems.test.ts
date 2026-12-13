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
  isHeavyItem,
  isItemHiddenAction,
  shouldDrawLinkSpecial,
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

describe("shouldDrawSyntheticHeldItem / shouldDrawLinkSpecial", () => {
  it("suppresses the synthetic bomb only on files with holder data", () => {
    expect(shouldDrawSyntheticHeldItem(null)).toBe(true);
    expect(shouldDrawSyntheticHeldItem({} as Replay)).toBe(true);
    expect(
      shouldDrawSyntheticHeldItem({ hasItemHolderData: true } as Replay),
    ).toBe(false);
  });

  it("keeps the spin attack but drops the bomb on v7 files", () => {
    const v7 = { hasItemHolderData: true } as Replay;
    const old = {} as Replay;
    expect(shouldDrawLinkSpecial("bomb", v7)).toBe(false);
    expect(shouldDrawLinkSpecial("bomb", old)).toBe(true);
    expect(shouldDrawLinkSpecial("spin_attack", v7)).toBe(true);
    expect(shouldDrawLinkSpecial(null, old)).toBe(false);
  });
});

describe("heavy items and hidden holders", () => {
  it("carries crates and barrels overhead, centred", () => {
    const f = frameOf([]);
    const size = characterSize(LINK);
    const crate = getHeldItemPlacement(
      item({ kind: ITKind.Crate, holderPort: 1 }),
      f,
    )!;
    const barrel = getHeldItemPlacement(
      item({ kind: ITKind.Barrel, holderPort: 1 }),
      frameOf([], 100, -1),
    )!;
    expect(isHeavyItem(item({ kind: ITKind.Crate }))).toBe(true);
    expect(isHeavyItem(item({ kind: ITKind.Bomb }))).toBe(false);
    expect(crate.x).toBe(100);
    expect(barrel.x).toBe(100);
    expect(crate.y).toBeCloseTo(size.height * 1.1);
  });

  it("flags states where the game hides the held item", () => {
    for (const id of [61, 63, 174, 175, 176, 177, 178]) {
      expect(isItemHiddenAction(id)).toBe(true);
    }
    expect(isItemHiddenAction(0x0a)).toBe(false);
  });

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

describe("crouch placement", () => {
  it("lowers the hand when the holder crouches", () => {
    const stand = getHeldItemPlacement(item({ holderPort: 1 }), frameOf([]))!;
    const f = frameOf([]);
    (f.ports[1] as { state: { actionStateId: number } }).state.actionStateId =
      0x1d; // CrouchIdle
    const crouch = getHeldItemPlacement(item({ holderPort: 1 }), f)!;
    expect(crouch.y).toBeCloseTo(stand.y / 2);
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

  it("does not explode a bomb that disappears while still held (KO)", () => {
    const held = item({ ...BOGUS, holderPort: 1 });
    const ev = extractBombExplosions(
      replayOf([frameOf([held]), frameOf([held]), frameOf([])]),
    );
    expect(ev).toHaveLength(0);
  });

  it("explodes once at the free position after held -> released -> gone", () => {
    const held = item({ ...BOGUS, holderPort: 1 });
    const free = item({ positionX: 130, positionY: 180, holderPort: 0xff });
    const ev = extractBombExplosions(
      replayOf([
        frameOf([held]),
        ...Array.from({ length: 6 }, () => frameOf([free])),
        frameOf([]),
      ]),
    );
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ startFrame: 7, x: 130, y: 180 });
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
