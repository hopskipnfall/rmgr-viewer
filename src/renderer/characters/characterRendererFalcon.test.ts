import { describe, expect, it, vi } from "vitest";
import { GoodName, type PortIndex, type Replay } from "@hopskipnfall/rmgr";
import { Camera } from "../../camera.js";
import type { BackgroundTheme } from "../../characters/common.js";
import { drawPlayer } from "./characterRenderer.js";
import * as falconMod from "../../characters/original/falcon.js";

interface RecordedCall {
  op: string;
  args: unknown[];
}

function makeRecordingCtx(): {
  ctx: CanvasRenderingContext2D;
  calls: RecordedCall[];
  fills: string[];
  saveCount: () => number;
  restoreCount: () => number;
  maxReachX: (originX: number) => number;
} {
  const calls: RecordedCall[] = [];
  const fills: string[] = [];
  let saves = 0;
  let restores = 0;
  let currentFill = "";

  const target: Record<string | symbol, unknown> = {
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    measureText: () => ({ width: 20 }),
    save: () => {
      saves++;
      calls.push({ op: "save", args: [] });
    },
    restore: () => {
      restores++;
      calls.push({ op: "restore", args: [] });
    },
    scale: (sx: number, sy: number) => {
      calls.push({ op: "scale", args: [sx, sy] });
    },
    translate: (tx: number, ty: number) => {
      calls.push({ op: "translate", args: [tx, ty] });
    },
    rotate: (a: number) => {
      calls.push({ op: "rotate", args: [a] });
    },
    moveTo: (x: number, y: number) => {
      calls.push({ op: "moveTo", args: [x, y] });
    },
    lineTo: (x: number, y: number) => {
      calls.push({ op: "lineTo", args: [x, y] });
    },
    fill: () => {
      fills.push(currentFill);
      calls.push({ op: "fill", args: [currentFill] });
    },
  };

  const proxy = new Proxy(target, {
    get: (o, k) => (k in o ? o[k] : (o[k] = vi.fn())),
    set: (o, k, v) => {
      if (k === "fillStyle" && typeof v === "string") currentFill = v;
      o[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;

  return {
    ctx: proxy,
    calls,
    fills,
    saveCount: () => saves,
    restoreCount: () => restores,
    maxReachX: (ox: number) => {
      let maxD = 0;
      for (const c of calls) {
        if (c.op === "moveTo" || c.op === "lineTo") {
          maxD = Math.max(maxD, Math.abs((c.args[0] as number) - ox));
        }
      }
      return maxD;
    },
  };
}

function renderFalcon(opts: {
  characterId?: number;
  actionStateId: number;
  actionFrameCounter: number;
  facingDirection?: 1 | -1;
  goodName?: string;
  theme?: BackgroundTheme;
  perspectivePort?: PortIndex | null;
  hitstunCounter?: number;
  animationModeEnabled?: boolean;
  isGapSilhouette?: boolean;
}) {
  const rec = makeRecordingCtx();
  const camera = new Camera(800, 600);
  const foot = camera.worldToScreen(0, 0);
  const post = {
    positionX: 0,
    positionY: 0,
    facingDirection: opts.facingDirection ?? (1 as const),
    damagePercent: 0,
    characterId: opts.characterId ?? 0x07,
    actionStateId: opts.actionStateId,
    actionFrameCounter: opts.actionFrameCounter,
    stocksRemaining: 3,
    jumpsRemaining: 2,
    hitstunCounter: opts.hitstunCounter ?? 0,
  };
  const replay = {
    header: { goodName: opts.goodName ?? GoodName.SuperSmashBros_U },
    frames: [],
  } as unknown as Replay;

  drawPlayer(
    rec.ctx,
    opts.theme ?? "grid",
    false,
    () => null,
    () => 10,
    () => null,
    camera,
    0 as PortIndex,
    post,
    opts.perspectivePort ?? null,
    replay,
    0,
    false,
    null,
    false,
    opts.isGapSilhouette
      ? { isActionableFrame: true, actionableFrameCount: 1, fadeAlpha: 1 }
      : null,
    undefined,
    undefined,
    false,
    opts.animationModeEnabled ?? false,
    true, // worldOnly: keep recording focused on Falcon's body art
  );
  return { rec, foot, camera };
}

describe("drawPlayer Captain Falcon attack pose wiring", () => {
  it("uses the posed drawing on active frames and reverts to standing outside them", () => {
    const spy = vi.spyOn(falconMod, "drawFalconPolygons");
    try {
      // Back air (0xd3): active frames 8-19 -> counterOffset 2 -> actionFrameCounter 6..17
      const startup = renderFalcon({
        actionStateId: 0xd3,
        actionFrameCounter: 5,
      });
      const startupStateId = spy.mock.lastCall?.[13];

      const active = renderFalcon({
        actionStateId: 0xd3,
        actionFrameCounter: 6,
      });
      const activeStateId = spy.mock.lastCall?.[13];

      const endlag = renderFalcon({
        actionStateId: 0xd3,
        actionFrameCounter: 18,
      });
      const endlagStateId = spy.mock.lastCall?.[13];

      expect(startupStateId).toBeUndefined();
      expect(activeStateId).toBe(0xd3);
      expect(endlagStateId).toBeUndefined();

      expect(startup.rec.saveCount()).toBe(startup.rec.restoreCount());
      expect(active.rec.saveCount()).toBe(active.rec.restoreCount());
      expect(endlag.rec.saveCount()).toBe(endlag.rec.restoreCount());
    } finally {
      spy.mockRestore();
    }
  });

  it("draws the stretched backfist reach in posed back air", () => {
    const rec = makeRecordingCtx();
    const u = 0.2;
    const ox = 400;
    const oy = 300;
    // Capture the real joints passed by drawPlayer on bair active frame 6.
    const spy = vi.spyOn(falconMod, "drawFalconPolygons");
    try {
      renderFalcon({ actionStateId: 0xd3, actionFrameCounter: 6 });
      const bairJoints = spy.mock.lastCall?.[11];
      expect(bairJoints).toBeTruthy();

      falconMod.drawFalconPolygons(
        rec.ctx,
        "grid",
        ox,
        oy,
        oy - 593 * u,
        oy - (593 * u) / 2,
        (408 * u) / 2,
        593 * u,
        1,
        "#3b82f6",
        {
          taunting: false,
          inCombo: false,
          isRoll: false,
          isTechRoll: false,
          isTechInPlace: false,
          isTumble: false,
          isProne: false,
          isDownBound: false,
          isInvulnerable: false,
          isSpecial: false,
          isLanding: false,
          isHeavyLanding: false,
          isDizzy: false,
          isSleep: false,
          isOpponent: false,
          actionFrameCounter: 6,
        },
        bairJoints,
        u,
        0xd3,
      );
      expect(rec.maxReachX(ox)).toBeGreaterThan(500 * u);
      expect(rec.saveCount()).toBe(rec.restoreCount());
    } finally {
      spy.mockRestore();
    }
  });

  it("skips dtilt state squash/lean transform during active frames only", () => {
    const hasDtiltScale = (calls: RecordedCall[]) =>
      calls.some(
        (c) =>
          c.op === "scale" &&
          Math.abs((c.args[0] as number) - 1.15) < 1e-3 &&
          Math.abs((c.args[1] as number) - 0.78) < 1e-3,
      );

    // Down tilt (0xc9): active frames 9-16 -> actionFrameCounter 7..14
    const before = renderFalcon({ actionStateId: 0xc9, actionFrameCounter: 6 });
    const active = renderFalcon({
      actionStateId: 0xc9,
      actionFrameCounter: 10,
    });
    const after = renderFalcon({ actionStateId: 0xc9, actionFrameCounter: 15 });

    expect(hasDtiltScale(before.rec.calls)).toBe(true);
    expect(hasDtiltScale(active.rec.calls)).toBe(false);
    expect(hasDtiltScale(after.rec.calls)).toBe(true);
  });

  it("skips Debug Animation rotation when showing an active attack pose", () => {
    const active = renderFalcon({
      actionStateId: 0xd4,
      actionFrameCounter: 7,
      animationModeEnabled: true,
    });
    expect(active.rec.calls.some((c) => c.op === "rotate")).toBe(false);
    expect(active.rec.saveCount()).toBe(active.rec.restoreCount());
  });

  it("supports rapid jab loop wrapping across repeated cycles", () => {
    const spy = vi.spyOn(falconMod, "drawFalconPolygons");
    try {
      // Rapid jab (0xde): counterOffset 1, loopFrames 40, active frames 5-37 -> counter 4..36 & 44..76
      renderFalcon({ actionStateId: 0xde, actionFrameCounter: 60 });
      expect(spy.mock.lastCall?.[13]).toBe(0xde);

      renderFalcon({ actionStateId: 0xde, actionFrameCounter: 38 });
      expect(spy.mock.lastCall?.[13]).toBeUndefined();
    } finally {
      spy.mockRestore();
    }
  });

  it("works identically for US (0x07), JP (0x28), and J-ROM replays (0x07 + SuperSmashBros_J)", () => {
    const spy = vi.spyOn(falconMod, "drawFalconPolygons");
    try {
      renderFalcon({
        characterId: 0x07,
        actionStateId: 0xd3,
        actionFrameCounter: 6,
        goodName: GoodName.SuperSmashBros_U,
      });
      const usJoints = spy.mock.lastCall?.[11];
      const usState = spy.mock.lastCall?.[13];

      renderFalcon({
        characterId: 0x28,
        actionStateId: 0xd3,
        actionFrameCounter: 6,
        goodName: GoodName.SuperSmashBros_J,
      });
      const jpIdJoints = spy.mock.lastCall?.[11];
      const jpIdState = spy.mock.lastCall?.[13];

      renderFalcon({
        characterId: 0x07,
        actionStateId: 0xd3,
        actionFrameCounter: 6,
        goodName: GoodName.SuperSmashBros_J,
      });
      const jpRomJoints = spy.mock.lastCall?.[11];
      const jpRomState = spy.mock.lastCall?.[13];

      expect(usState).toBe(0xd3);
      expect(jpIdState).toBe(0xd3);
      expect(jpRomState).toBe(0xd3);
      expect(jpIdJoints).toEqual(usJoints);
      expect(jpRomJoints).toEqual(usJoints);
    } finally {
      spy.mockRestore();
    }
  });

  it("keeps Polygon Falcon (0x15) on the standing drawing safely", () => {
    const spy = vi.spyOn(falconMod, "drawFalconPolygons");
    try {
      const poly = renderFalcon({
        characterId: 0x15,
        actionStateId: 0xd3,
        actionFrameCounter: 6,
      });
      expect(spy.mock.lastCall?.[13]).toBeUndefined();
      expect(poly.rec.saveCount()).toBe(poly.rec.restoreCount());
    } finally {
      spy.mockRestore();
    }
  });

  it("respects mountain/autumn themes, opponent muting, and hitstun silhouettes", () => {
    const mountain = renderFalcon({
      actionStateId: 0xd3,
      actionFrameCounter: 6,
      theme: "mountain",
    });
    const autumn = renderFalcon({
      actionStateId: 0xd3,
      actionFrameCounter: 6,
      theme: "autumn",
    });
    const opp = renderFalcon({
      actionStateId: 0xd3,
      actionFrameCounter: 6,
      perspectivePort: 1 as PortIndex,
    });
    const sil = renderFalcon({
      actionStateId: 0xd3,
      actionFrameCounter: 6,
      isGapSilhouette: true,
    });

    expect(mountain.rec.fills).toContain("#4338ca");
    expect(autumn.rec.fills).toContain("#4a044e");
    // Opponent colors are muted (not raw #1e293b)
    expect(opp.rec.fills).not.toContain("#1e293b");
    // Silhouette proxy replaces every fill with silhouette color
    expect(sil.rec.fills).not.toContain("#1e293b");
    expect(sil.rec.fills).not.toContain("#fbbf24");
    expect(sil.rec.saveCount()).toBe(sil.rec.restoreCount());
  });
});
