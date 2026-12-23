import { describe, expect, it, vi } from "vitest";
import { GoodName, type PortIndex, type Replay } from "@hopskipnfall/rmgr";
import { Camera } from "../../camera.js";
import type { BackgroundTheme } from "../../characters/common.js";
import { drawPlayer } from "./characterRenderer.js";
import * as foxMod from "../../characters/original/fox.js";
import * as marioMod from "../../characters/original/mario.js";
import * as luigiMod from "../../characters/original/luigi.js";
import * as yoshiMod from "../../characters/original/yoshi.js";
import * as kirbyMod from "../../characters/original/kirby.js";
import * as pikachuMod from "../../characters/original/pikachu.js";
import * as dkMod from "../../characters/original/donkeyKong.js";
import * as samusMod from "../../characters/original/samus.js";
import * as linkMod from "../../characters/original/link.js";
import * as jigglypuffMod from "../../characters/original/jigglypuff.js";
import * as nessMod from "../../characters/original/ness.js";
import * as falconMod from "../../characters/original/falcon.js";
import * as foxSpecialsMod from "../../characters/specials/foxSpecials.js";

function makeRecordingCtx(): {
  ctx: CanvasRenderingContext2D;
  fills: string[];
  saveCount: () => number;
  restoreCount: () => number;
  hasRotate: () => boolean;
} {
  const fills: string[] = [];
  let saves = 0;
  let restores = 0;
  let rotated = false;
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
    rotate: () => {
      rotated = true;
    },
    fill: () => {
      fills.push(currentFill);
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
    fills,
    saveCount: () => saves,
    restoreCount: () => restores,
    hasRotate: () => rotated,
  };
}

function renderFighter(opts: {
  characterId: number;
  actionStateId: number;
  actionFrameCounter: number;
  facingDirection?: 1 | -1;
  goodName?: string;
  theme?: BackgroundTheme;
  perspectivePort?: PortIndex | null;
  animationModeEnabled?: boolean;
  isGapSilhouette?: boolean;
  knockbackResist?: number;
  holdAttackPoseUntilEnd?: boolean;
}) {
  const rec = makeRecordingCtx();
  const camera = new Camera(800, 600);
  const post = {
    positionX: 0,
    positionY: 0,
    facingDirection: opts.facingDirection ?? (1 as const),
    damagePercent: 0,
    characterId: opts.characterId,
    actionStateId: opts.actionStateId,
    actionFrameCounter: opts.actionFrameCounter,
    stocksRemaining: 3,
    jumpsRemaining: 2,
    knockbackResist: opts.knockbackResist,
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
    true,
    opts.holdAttackPoseUntilEnd,
  );
  return rec;
}

describe("drawPlayer posed attack drawings (all 12 fighters)", () => {
  it("switches Fox between standing and posed attacks, including blaster heldGun", () => {
    const foxSpy = vi.spyOn(foxMod, "drawFoxPolygons");
    const specialSpy = vi.spyOn(foxSpecialsMod, "drawFoxSpecial");
    try {
      renderFighter({
        characterId: 0x01,
        actionStateId: 0xd3,
        actionFrameCounter: 2,
      });
      expect(foxSpy.mock.lastCall?.[13]).toBeUndefined();

      const active = renderFighter({
        characterId: 0x01,
        actionStateId: 0xd3,
        actionFrameCounter: 5,
      });
      expect(foxSpy.mock.lastCall?.[13]).toBe(0xd3);
      expect(active.saveCount()).toBe(active.restoreCount());

      // Grounded blaster (0xe1, active 14-29) and aerial blaster (0xe2, active 7-19)
      for (const [stateId, fc] of [
        [0xe1, 20],
        [0xe2, 12],
      ] as const) {
        specialSpy.mockClear();
        const blaster = renderFighter({
          characterId: 0x01,
          actionStateId: stateId,
          actionFrameCounter: fc,
        });
        expect(foxSpy.mock.lastCall?.[13]).toBe(stateId);
        expect(foxSpy.mock.lastCall?.[14]?.length).toBeGreaterThan(0);
        expect(specialSpy).not.toHaveBeenCalled();
        expect(blaster.saveCount()).toBe(blaster.restoreCount());
      }

      // Polygon Fox (0x0f) blaster has empty heldGun [] and skips generic overlay
      specialSpy.mockClear();
      renderFighter({
        characterId: 0x0f,
        actionStateId: 0xe1,
        actionFrameCounter: 20,
      });
      expect(foxSpy.mock.lastCall?.[13]).toBe(0xe1);
      expect(foxSpy.mock.lastCall?.[14]).toEqual([]);
      expect(specialSpy).not.toHaveBeenCalled();
    } finally {
      foxSpy.mockRestore();
      specialSpy.mockRestore();
    }
  });

  it("wires Mario, Luigi, and Kirby US/JP poses and keeps Polygon Luigi/Falcon on standing art", () => {
    const marioSpy = vi.spyOn(marioMod, "drawMarioPolygons");
    const luigiSpy = vi.spyOn(luigiMod, "drawLuigiPolygons");
    const kirbySpy = vi.spyOn(kirbyMod, "drawKirbyPolygons");
    const falconSpy = vi.spyOn(falconMod, "drawFalconPolygons");
    try {
      // Mario US vs JP
      renderFighter({
        characterId: 0x00,
        actionStateId: 0xcc,
        actionFrameCounter: 14,
      });
      expect(marioSpy.mock.lastCall?.[13]).toBeUndefined();

      renderFighter({
        characterId: 0x00,
        actionStateId: 0xcc,
        actionFrameCounter: 16,
      });
      const marioUsJoints = marioSpy.mock.lastCall?.[11];
      expect(marioSpy.mock.lastCall?.[13]).toBe(0xcc);

      renderFighter({
        characterId: 0x2a,
        actionStateId: 0xcc,
        actionFrameCounter: 16,
        goodName: GoodName.SuperSmashBros_J,
      });
      expect(marioSpy.mock.lastCall?.[13]).toBe(0xcc);
      expect(marioSpy.mock.lastCall?.[11]).not.toEqual(marioUsJoints);

      // Luigi US vs JP
      renderFighter({
        characterId: 0x04,
        actionStateId: 0xd3,
        actionFrameCounter: 12,
      });
      const luigiUsJoints = luigiSpy.mock.lastCall?.[11];
      expect(luigiSpy.mock.lastCall?.[13]).toBe(0xd3);

      renderFighter({
        characterId: 0x2b,
        actionStateId: 0xd3,
        actionFrameCounter: 12,
        goodName: GoodName.SuperSmashBros_J,
      });
      expect(luigiSpy.mock.lastCall?.[13]).toBe(0xd3);
      expect(luigiSpy.mock.lastCall?.[11]).not.toEqual(luigiUsJoints);

      // Kirby US vs JP + holdAttackPoseUntilEnd
      renderFighter({
        characterId: 0x08,
        actionStateId: 0xd5,
        actionFrameCounter: 15,
      });
      const kirbyUsJoints = kirbySpy.mock.lastCall?.[11];
      expect(kirbySpy.mock.lastCall?.[13]).toBe(0xd5);

      renderFighter({
        characterId: 0x30,
        actionStateId: 0xd5,
        actionFrameCounter: 15,
        goodName: GoodName.SuperSmashBros_J,
      });
      expect(kirbySpy.mock.lastCall?.[13]).toBe(0xd5);
      expect(kirbySpy.mock.lastCall?.[11]).not.toEqual(kirbyUsJoints);

      renderFighter({
        characterId: 0x08,
        actionStateId: 0xd5,
        actionFrameCounter: 35,
        holdAttackPoseUntilEnd: true,
      });
      expect(kirbySpy.mock.lastCall?.[13]).toBe(0xd5);

      renderFighter({
        characterId: 0x08,
        actionStateId: 0xd5,
        actionFrameCounter: 35,
        holdAttackPoseUntilEnd: false,
      });
      expect(kirbySpy.mock.lastCall?.[13]).toBeUndefined();

      // Polygon Luigi (0x12) and Polygon Falcon (0x15) stay safely on idle
      renderFighter({
        characterId: 0x12,
        actionStateId: 0xd3,
        actionFrameCounter: 12,
      });
      expect(luigiSpy.mock.lastCall?.[13]).toBeUndefined();

      renderFighter({
        characterId: 0x15,
        actionStateId: 0xd3,
        actionFrameCounter: 6,
      });
      expect(falconSpy.mock.lastCall?.[13]).toBeUndefined();
    } finally {
      marioSpy.mockRestore();
      luigiSpy.mockRestore();
      kirbySpy.mockRestore();
      falconSpy.mockRestore();
    }
  });

  it("wires Yoshi super armor and Pikachu idle-preserved utilt poses", () => {
    const yoshiSpy = vi.spyOn(yoshiMod, "drawYoshiPolygons");
    const pikaSpy = vi.spyOn(pikachuMod, "drawPikachuPolygons");
    try {
      // Yoshi bair (0xd3): active 11-20 -> counter 9..18
      renderFighter({
        characterId: 0x06,
        actionStateId: 0xd3,
        actionFrameCounter: 10,
      });
      expect(yoshiSpy.mock.lastCall?.[13]).toBe(0xd3);

      const armor = renderFighter({
        characterId: 0x06,
        actionStateId: 0xd3,
        actionFrameCounter: 10,
        knockbackResist: 140,
      });
      expect(armor.fills).toContain("#94a3b8");
      expect(armor.fills).toContain("#f59e0b");
      expect(armor.saveCount()).toBe(armor.restoreCount());

      // Pikachu idle stays undefined (original untouched drawing)
      const idle = renderFighter({
        characterId: 0x09,
        actionStateId: 0x0a,
        actionFrameCounter: 0,
      });
      expect(pikaSpy.mock.lastCall?.[13]).toBeUndefined();
      expect(idle.saveCount()).toBe(idle.restoreCount());

      // Pikachu utilt (0xc7): active 6-15 -> counter 4..13
      const utilt = renderFighter({
        characterId: 0x09,
        actionStateId: 0xc7,
        actionFrameCounter: 8,
        animationModeEnabled: true,
      });
      expect(pikaSpy.mock.lastCall?.[13]).toBe(0xc7);
      expect(utilt.hasRotate()).toBe(false);
      expect(utilt.saveCount()).toBe(utilt.restoreCount());
    } finally {
      yoshiSpy.mockRestore();
      pikaSpy.mockRestore();
    }
  });

  it("wires DK (including bad hand_tip states), Samus, Link sword, Jigglypuff, and Ness bat/yo-yo", () => {
    const dkSpy = vi.spyOn(dkMod, "drawDonkeyKongPolygons");
    const samusSpy = vi.spyOn(samusMod, "drawSamusPolygons");
    const linkSpy = vi.spyOn(linkMod, "drawLinkPolygons");
    const puffSpy = vi.spyOn(jigglypuffMod, "drawJigglypuffPolygons");
    const nessSpy = vi.spyOn(nessMod, "drawNessPolygons");
    try {
      // DK simplified legless poses, including bad hand_tip states 0x4f, 0xc7, 0xd0
      for (const [stateId, fc] of [
        [0x4f, 25],
        [0xc7, 10],
        [0xd0, 12],
      ] as const) {
        const dk = renderFighter({
          characterId: 0x02,
          actionStateId: stateId,
          actionFrameCounter: fc,
        });
        expect(dkSpy.mock.lastCall?.[13]).toBe(stateId);
        expect(dk.saveCount()).toBe(dk.restoreCount());
      }
      renderFighter({
        characterId: 0x02,
        actionStateId: 0xc7,
        actionFrameCounter: 2,
      });
      expect(dkSpy.mock.lastCall?.[13]).toBeUndefined();

      // Samus bair (0xd3): active 9-19
      renderFighter({
        characterId: 0x03,
        actionStateId: 0xd3,
        actionFrameCounter: 12,
      });
      expect(samusSpy.mock.lastCall?.[13]).toBe(0xd3);
      renderFighter({
        characterId: 0x03,
        actionStateId: 0xd3,
        actionFrameCounter: 2,
      });
      expect(samusSpy.mock.lastCall?.[13]).toBeUndefined();

      // Link fsmash (0xcc): draws Master Sword cleanly
      const link = renderFighter({
        characterId: 0x05,
        actionStateId: 0xcc,
        actionFrameCounter: 18,
      });
      expect(linkSpy.mock.lastCall?.[13]).toBe(0xcc);
      expect(link.fills).toContain("#cbd5e1");
      expect(link.saveCount()).toBe(link.restoreCount());

      // Jigglypuff dair (0xd5)
      renderFighter({
        characterId: 0x0a,
        actionStateId: 0xd5,
        actionFrameCounter: 12,
      });
      expect(puffSpy.mock.lastCall?.[13]).toBe(0xd5);

      // Ness fsmash (0xcc, active 19-22) wooden bat, usmash (0xcf) & dsmash (0xd0) yo-yo
      const nessBat = renderFighter({
        characterId: 0x0b,
        actionStateId: 0xcc,
        actionFrameCounter: 19,
      });
      expect(nessSpy.mock.lastCall?.[13]).toBe(0xcc);
      expect(nessBat.saveCount()).toBe(nessBat.restoreCount());

      for (const [stateId, fc] of [
        [0xcf, 16],
        [0xd0, 16],
      ] as const) {
        const yoyo = renderFighter({
          characterId: 0x0b,
          actionStateId: stateId,
          actionFrameCounter: fc,
        });
        expect(nessSpy.mock.lastCall?.[13]).toBe(stateId);
        expect(yoyo.saveCount()).toBe(yoyo.restoreCount());
      }
    } finally {
      dkSpy.mockRestore();
      samusSpy.mockRestore();
      linkSpy.mockRestore();
      puffSpy.mockRestore();
      nessSpy.mockRestore();
    }
  });

  it("preserves themes, opponent muting, and silhouette mode across all 12 fighters", () => {
    const cases: Array<{
      id: number;
      state: number;
      frame: number;
      base: string;
    }> = [
      { id: 0x00, state: 0xcc, frame: 16, base: "#dc2626" }, // Mario
      { id: 0x01, state: 0xd3, frame: 5, base: "#7c3aed" }, // Fox
      { id: 0x02, state: 0xc7, frame: 10, base: "#78350f" }, // DK
      { id: 0x03, state: 0xd3, frame: 12, base: "#ea580c" }, // Samus
      { id: 0x04, state: 0xd3, frame: 12, base: "#16a34a" }, // Luigi
      { id: 0x05, state: 0xcc, frame: 18, base: "#16a34a" }, // Link
      { id: 0x06, state: 0xd3, frame: 10, base: "#22c55e" }, // Yoshi
      { id: 0x07, state: 0xd3, frame: 6, base: "#1e293b" }, // Falcon
      { id: 0x08, state: 0xd5, frame: 15, base: "#f472b6" }, // Kirby
      { id: 0x09, state: 0xc7, frame: 8, base: "#facc15" }, // Pikachu
      { id: 0x0a, state: 0xd5, frame: 12, base: "#f9a8d4" }, // Jigglypuff
      { id: 0x0b, state: 0xcc, frame: 19, base: "#dc2626" }, // Ness
    ];

    for (const c of cases) {
      const normal = renderFighter({
        characterId: c.id,
        actionStateId: c.state,
        actionFrameCounter: c.frame,
        theme: "grid",
      });
      expect(normal.fills).toContain(c.base);

      const opp = renderFighter({
        characterId: c.id,
        actionStateId: c.state,
        actionFrameCounter: c.frame,
        perspectivePort: 1 as PortIndex,
      });
      expect(opp.fills).not.toContain(c.base);

      const sil = renderFighter({
        characterId: c.id,
        actionStateId: c.state,
        actionFrameCounter: c.frame,
        isGapSilhouette: true,
      });
      expect(sil.fills).not.toContain(c.base);
      expect(sil.saveCount()).toBe(sil.restoreCount());

      const mountain = renderFighter({
        characterId: c.id,
        actionStateId: c.state,
        actionFrameCounter: c.frame,
        theme: "mountain",
      });
      const autumn = renderFighter({
        characterId: c.id,
        actionStateId: c.state,
        actionFrameCounter: c.frame,
        theme: "autumn",
      });
      expect(mountain.saveCount()).toBe(mountain.restoreCount());
      expect(autumn.saveCount()).toBe(autumn.restoreCount());
    }
  });
});
