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
import * as attackArcMod from "./attackArc.js";
import {
  ALL_NEW_POSE_TOGGLE_KEYS,
  DISABLED_NEW_POSES_STORAGE_KEY,
  PIKACHU_FSMASH_ELECTRICITY_KEY,
  isNewArtPoseDisabled,
  loadDisabledNewPoseKeys,
  saveDisabledNewPoseKeys,
} from "./poseToggleFilter.js";

function makeRecordingCtx(): {
  ctx: CanvasRenderingContext2D;
  fills: string[];
  scales: Array<[number, number]>;
  saveCount: () => number;
  restoreCount: () => number;
  hasRotate: () => boolean;
  minX: () => number;
  maxX: () => number;
} {
  const fills: string[] = [];
  const scales: Array<[number, number]> = [];
  let saves = 0;
  let restores = 0;
  let rotated = false;
  let currentFill = "";
  let minX = Infinity;
  let maxX = -Infinity;
  const trackX = (x: number) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  };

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
    scale: (sx: number, sy: number) => {
      scales.push([sx, sy]);
    },
    moveTo: (x: number) => {
      trackX(x);
    },
    lineTo: (x: number) => {
      trackX(x);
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
    scales,
    saveCount: () => saves,
    restoreCount: () => restores,
    hasRotate: () => rotated,
    minX: () => minX,
    maxX: () => maxX,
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
  skeletonModeEnabled?: boolean;
  animationModeEnabled?: boolean;
  isGapSilhouette?: boolean;
  knockbackResist?: number;
  holdAttackPoseUntilEnd?: boolean;
  disabledNewPoseKeys?: ReadonlySet<string> | null;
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
    opts.skeletonModeEnabled ?? false,
    opts.animationModeEnabled ?? false,
    true,
    opts.holdAttackPoseUntilEnd,
    false,
    1,
    opts.disabledNewPoseKeys,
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

  it("wires action poses (whole-action and windowed) with Hold Pose extending grabs/specials", () => {
    const pikaSpy = vi.spyOn(pikachuMod, "drawPikachuPolygons");
    const yoshiSpy = vi.spyOn(yoshiMod, "drawYoshiPolygons");
    const kirbySpy = vi.spyOn(kirbyMod, "drawKirbyPolygons");
    const dkSpy = vi.spyOn(dkMod, "drawDonkeyKongPolygons");
    const linkSpy = vi.spyOn(linkMod, "drawLinkPolygons");
    const puffSpy = vi.spyOn(jigglypuffMod, "drawJigglypuffPolygons");
    const luigiSpy = vi.spyOn(luigiMod, "drawLuigiPolygons");
    const falconSpy = vi.spyOn(falconMod, "drawFalconPolygons");
    try {
      // Whole-action pose (activeFrames === null): Pikachu ledge hang (0x54)
      const pikaLedge = renderFighter({
        characterId: 0x09,
        actionStateId: 0x54,
        actionFrameCounter: 10,
      });
      expect(pikaSpy.mock.lastCall?.[11]).not.toBeNull();
      expect(pikaSpy.mock.lastCall?.[13]).toBe(0x54);
      expect(pikaLedge.saveCount()).toBe(pikaLedge.restoreCount());

      // Pikachu standing (0x0a) still gets null joints (original untouched drawing)
      renderFighter({
        characterId: 0x09,
        actionStateId: 0x0a,
        actionFrameCounter: 0,
      });
      expect(pikaSpy.mock.lastCall?.[11]).toBeNull();
      expect(pikaSpy.mock.lastCall?.[13]).toBeUndefined();

      // Windowed action pose: Pikachu grab (0xa6, frame 7 -> counter 5)
      // Before onset stays standing even with holdAttackPoseUntilEnd = true
      renderFighter({
        characterId: 0x09,
        actionStateId: 0xa6,
        actionFrameCounter: 4,
        holdAttackPoseUntilEnd: true,
      });
      expect(pikaSpy.mock.lastCall?.[11]).toBeNull();
      expect(pikaSpy.mock.lastCall?.[13]).toBeUndefined();

      // At onset and through whiff recovery holds when holdAttackPoseUntilEnd = true
      renderFighter({
        characterId: 0x09,
        actionStateId: 0xa6,
        actionFrameCounter: 5,
        holdAttackPoseUntilEnd: true,
      });
      expect(pikaSpy.mock.lastCall?.[13]).toBe(0xa6);

      renderFighter({
        characterId: 0x09,
        actionStateId: 0xa6,
        actionFrameCounter: 15,
        holdAttackPoseUntilEnd: true,
      });
      expect(pikaSpy.mock.lastCall?.[11]).not.toBeNull();
      expect(pikaSpy.mock.lastCall?.[13]).toBe(0xa6);

      // Without Hold Pose, grab drops back to standing after its last active frame
      renderFighter({
        characterId: 0x09,
        actionStateId: 0xa6,
        actionFrameCounter: 15,
        holdAttackPoseUntilEnd: false,
      });
      expect(pikaSpy.mock.lastCall?.[11]).toBeNull();
      expect(pikaSpy.mock.lastCall?.[13]).toBeUndefined();

      // Yoshi ledge hang (0x54) & holding (0xa7)
      for (const stateId of [0x54, 0xa7]) {
        const yoshi = renderFighter({
          characterId: 0x06,
          actionStateId: stateId,
          actionFrameCounter: 5,
        });
        expect(yoshiSpy.mock.lastCall?.[13]).toBe(stateId);
        expect(yoshi.saveCount()).toBe(yoshi.restoreCount());
      }

      // Kirby US vs JP action poses + fthrow landing (0xe6), inhale (0x10e), mouthful (0x111), spit (0x112)
      for (const stateId of [0x54, 0xe6, 0x10e, 0x111, 0x112]) {
        const kUs = renderFighter({
          characterId: 0x08,
          actionStateId: stateId,
          actionFrameCounter: 10,
        });
        const usJoints = kirbySpy.mock.lastCall?.[11];
        expect(kirbySpy.mock.lastCall?.[13]).toBe(stateId);
        expect(kUs.saveCount()).toBe(kUs.restoreCount());

        const kJp = renderFighter({
          characterId: 0x30,
          actionStateId: stateId,
          actionFrameCounter: 10,
          goodName: GoodName.SuperSmashBros_J,
        });
        expect(kirbySpy.mock.lastCall?.[13]).toBe(stateId);
        expect(kirbySpy.mock.lastCall?.[11]).not.toEqual(usJoints);
        expect(kJp.saveCount()).toBe(kJp.restoreCount());
      }

      // DK Hand Slap (0xe9, frames 17-28 -> counter 20)
      const dkSlap = renderFighter({
        characterId: 0x02,
        actionStateId: 0xe9,
        actionFrameCounter: 20,
      });
      expect(dkSpy.mock.lastCall?.[13]).toBe(0xe9);
      expect(dkSlap.saveCount()).toBe(dkSlap.restoreCount());

      // Link ledge hang (0x54) skips the sheathed sword stub; Spin Attack (0xe2) draws the blade
      const linkLedge = renderFighter({
        characterId: 0x05,
        actionStateId: 0x54,
        actionFrameCounter: 10,
      });
      expect(linkSpy.mock.lastCall?.[13]).toBe(0x54);
      expect(linkLedge.saveCount()).toBe(linkLedge.restoreCount());

      const linkSpin = renderFighter({
        characterId: 0x05,
        actionStateId: 0xe2,
        actionFrameCounter: 20,
      });
      expect(linkSpy.mock.lastCall?.[13]).toBe(0xe2);
      expect(linkSpin.fills).toContain("#cbd5e1");
      expect(linkSpin.saveCount()).toBe(linkSpin.restoreCount());

      // Jigglypuff Sing (0xe8, frames 28-125 -> counter 40) & Rest (0xea, frame 1 -> counter 0? check counterOffset)
      const puffSing = renderFighter({
        characterId: 0x0a,
        actionStateId: 0xe8,
        actionFrameCounter: 40,
      });
      expect(puffSpy.mock.lastCall?.[13]).toBe(0xe8);
      expect(puffSing.saveCount()).toBe(puffSing.restoreCount());

      // Polygon Luigi (0x12) and Polygon Falcon (0x15) stay safely on standing for ledge hang
      renderFighter({
        characterId: 0x12,
        actionStateId: 0x54,
        actionFrameCounter: 10,
      });
      expect(luigiSpy.mock.lastCall?.[13]).toBeUndefined();

      renderFighter({
        characterId: 0x15,
        actionStateId: 0x54,
        actionFrameCounter: 10,
      });
      expect(falconSpy.mock.lastCall?.[13]).toBeUndefined();
    } finally {
      pikaSpy.mockRestore();
      yoshiSpy.mockRestore();
      kirbySpy.mockRestore();
      dkSpy.mockRestore();
      linkSpy.mockRestore();
      puffSpy.mockRestore();
      luigiSpy.mockRestore();
      falconSpy.mockRestore();
    }
  });

  it("renders all 12 fighters' action poses cleanly across themes, opponents, and silhouettes", () => {
    const cases: Array<{ id: number; state: number; frame: number }> = [
      { id: 0x00, state: 0x54, frame: 10 }, // Mario ledge hang
      { id: 0x01, state: 0xe4, frame: 20 }, // Fox Fire Fox charge
      { id: 0x02, state: 0xeb, frame: 10 }, // DK cargo
      { id: 0x03, state: 0xdf, frame: 10 }, // Samus charge shot
      { id: 0x04, state: 0xa9, frame: 10 }, // Luigi fthrow
      { id: 0x05, state: 0xe2, frame: 20 }, // Link spin attack
      { id: 0x06, state: 0x54, frame: 10 }, // Yoshi ledge hang
      { id: 0x07, state: 0xe4, frame: 44 }, // Falcon punch
      { id: 0x08, state: 0xe6, frame: 5 }, // Kirby fthrow landing
      { id: 0x09, state: 0x54, frame: 10 }, // Pikachu ledge hang
      { id: 0x0a, state: 0xe8, frame: 40 }, // Jigglypuff sing
      { id: 0x0b, state: 0xed, frame: 10 }, // Ness PSI magnet
    ];

    for (const c of cases) {
      for (const theme of ["grid", "mountain", "autumn"] as const) {
        for (const facingDirection of [1, -1] as const) {
          const rec = renderFighter({
            characterId: c.id,
            actionStateId: c.state,
            actionFrameCounter: c.frame,
            theme,
            facingDirection,
          });
          expect(rec.saveCount()).toBe(rec.restoreCount());
        }
      }
      const opp = renderFighter({
        characterId: c.id,
        actionStateId: c.state,
        actionFrameCounter: c.frame,
        perspectivePort: 1 as PortIndex,
      });
      const sil = renderFighter({
        characterId: c.id,
        actionStateId: c.state,
        actionFrameCounter: c.frame,
        isGapSilhouette: true,
      });
      expect(opp.saveCount()).toBe(opp.restoreCount());
      expect(sil.saveCount()).toBe(sil.restoreCount());
    }
  });

  it("aligns Fox jab boxing glove with punching tip and centers/sizes Ness and Pikachu nair rings", () => {
    const arcSpy = vi.spyOn(attackArcMod, "drawAttackArc");
    try {
      // Fox jab1 (0xbe, active frames 3-4 -> counter 2): frontTipX reaches far past standing halfWidth (face)
      renderFighter({
        characterId: 0x01,
        actionStateId: 0xbe,
        actionFrameCounter: 2,
      });
      const foxCall = arcSpy.mock.lastCall!;
      const foxX = foxCall[1];
      const foxHalfW = foxCall[3];
      const foxBounds = foxCall[12]!;
      expect(foxBounds).toBeTruthy();
      expect(foxBounds.frontTipX - foxX).toBeGreaterThan(foxHalfW * 2);

      // DK jab1 (0xbe, active frames 6-9 -> counter 5): l_hand_tip droops 142u below l_hand;
      // frontTipY must stay up at l_hand height (~311u), not down near the floor (~169u).
      renderFighter({
        characterId: 0x02,
        actionStateId: 0xbe,
        actionFrameCounter: 5,
      });
      const dkCall = arcSpy.mock.lastCall!;
      const dkCenterY = dkCall[2];
      const dkHeightPx = dkCall[4];
      const dkBounds = dkCall[12]!;
      expect(dkBounds).toBeTruthy();
      // y - frontTipY should be ~311/747 (~41.6%) of DK's height, well above 169/747 (~22.6%)
      const dkFeetY = dkCenterY + dkHeightPx / 2;
      expect(dkFeetY - dkBounds.frontTipY).toBeGreaterThan(dkHeightPx * 0.35);

      // Ness nair (0xd1, active frame 6 -> counter 5): circle centered on pose body and sized to wrap whole body
      renderFighter({
        characterId: 0x0b,
        actionStateId: 0xd1,
        actionFrameCounter: 5,
      });
      const nessCall = arcSpy.mock.lastCall!;
      const nessCenterY = nessCall[2];
      const nessBounds = nessCall[12]!;
      expect(nessBounds).toBeTruthy();
      // Ness's nair pose sits lower than standing centerY
      expect(nessBounds.centerY).toBeGreaterThan(nessCenterY);

      // Pikachu nair (0xd1, active frame 5 -> counter 4): circle rises to match Pikachu's higher nair body
      renderFighter({
        characterId: 0x09,
        actionStateId: 0xd1,
        actionFrameCounter: 4,
      });
      const pikaCall = arcSpy.mock.lastCall!;
      const pikaCenterY = pikaCall[2];
      const pikaBounds = pikaCall[12]!;
      expect(pikaBounds).toBeTruthy();
      // Pikachu's nair body is significantly higher (smaller screen Y) than standing centerY
      expect(pikaBounds.centerY).toBeLessThan(pikaCenterY);

      // Jigglypuff grab (0xa6, frame 7 -> counter 5): grabTipX reaches way past standing halfWidth (face)
      renderFighter({
        characterId: 0x0a,
        actionStateId: 0xa6,
        actionFrameCounter: 5,
      });
      const puffGrabCall = arcSpy.mock.lastCall!;
      const puffX = puffGrabCall[1];
      const puffHalfW = puffGrabCall[3];
      const puffGrabBounds = puffGrabCall[12]!;
      expect(puffGrabBounds).toBeTruthy();
      expect(puffGrabBounds.grabTipX - puffX).toBeGreaterThan(puffHalfW * 2);

      // Fox holding (0xa7): grabTip ignores low front toe and stays at upper-body height
      renderFighter({
        characterId: 0x01,
        actionStateId: 0xa7,
        actionFrameCounter: 5,
      });
      const foxHoldCall = arcSpy.mock.lastCall!;
      const foxHoldCenterY = foxHoldCall[2];
      const foxHoldHeight = foxHoldCall[4];
      const foxHoldBounds = foxHoldCall[12]!;
      expect(foxHoldBounds).toBeTruthy();
      const foxHoldFeetY = foxHoldCenterY + foxHoldHeight / 2;
      expect(foxHoldFeetY - foxHoldBounds.grabTipY).toBeGreaterThan(
        foxHoldHeight * 0.35,
      );

      // Kirby dtilt (0xc9, active frames 4-7 -> counter 4): stretched foot reaches >2x standing tilt arc
      renderFighter({
        characterId: 0x08,
        actionStateId: 0xc9,
        actionFrameCounter: 4,
      });
      const kirbyDtiltCall = arcSpy.mock.lastCall!;
      const kirbyHalfW = kirbyDtiltCall[3];
      const kirbyHeight = kirbyDtiltCall[4];
      const kirbyBaseR = Math.max(kirbyHalfW, kirbyHeight * 0.5);
      const kirbyDtiltBounds = kirbyDtiltCall[12]!;
      expect(kirbyDtiltBounds).toBeTruthy();
      expect(kirbyDtiltBounds.reachForward).toBeGreaterThan(kirbyBaseR * 3);

      // Kirby dash attack (0xc0, active frames 4-23 -> counter 8): maxFrontX pushes crescent ahead of body
      renderFighter({
        characterId: 0x08,
        actionStateId: 0xc0,
        actionFrameCounter: 8,
      });
      const kirbyDashCall = arcSpy.mock.lastCall!;
      const kirbyDashBounds = kirbyDashCall[12]!;
      expect(kirbyDashBounds).toBeTruthy();
      expect(kirbyDashBounds.maxFrontX).toBeGreaterThan(kirbyHalfW);

      // Pikachu uair (0xd4, active frames 4-9 -> counter 4): whipping tail reachUp clears standing arc
      renderFighter({
        characterId: 0x09,
        actionStateId: 0xd4,
        actionFrameCounter: 4,
      });
      const pikaUairCall = arcSpy.mock.lastCall!;
      const pikaUairBaseR = Math.max(pikaUairCall[3], pikaUairCall[4] * 0.5);
      const pikaUairBounds = pikaUairCall[12]!;
      expect(pikaUairBounds).toBeTruthy();
      expect(pikaUairBounds.reachUp).toBeGreaterThan(pikaUairBaseR * 3);
    } finally {
      arcSpy.mockRestore();
    }
  });

  it("skips legacy dash-attack slant/skew across all frames for the 12 original fighters", () => {
    for (let id = 0; id < 12; id++) {
      // Frame 0 (startup, before posed hitbox onset) and frame 40 (recovery with Hold Pose off)
      for (const frame of [0, 40]) {
        const rec = renderFighter({
          characterId: id,
          actionStateId: 0xc0,
          actionFrameCounter: frame,
          holdAttackPoseUntilEnd: false,
        });
        expect(rec.hasRotate()).toBe(false);
        expect(rec.saveCount()).toBe(rec.restoreCount());
      }
    }

    // Remix fighter with a custom dash-attack pose (Falco 0x1d) skips the legacy lean
    const falcoDash = renderFighter({
      characterId: 0x1d,
      actionStateId: 0xc0,
      actionFrameCounter: 2,
      holdAttackPoseUntilEnd: false,
    });
    expect(falcoDash.hasRotate()).toBe(false);
    expect(falcoDash.saveCount()).toBe(falcoDash.restoreCount());

    // Mad Piano (0x36) and Remix polygons (0x55) without custom art poses keep the legacy lean
    for (const id of [0x36, 0x55]) {
      const legacyDash = renderFighter({
        characterId: id,
        actionStateId: 0xc0,
        actionFrameCounter: 2,
      });
      expect(legacyDash.hasRotate()).toBe(true);
      expect(legacyDash.saveCount()).toBe(legacyDash.restoreCount());
    }
  });

  it("draws Pikachu forward-smash electricity only on counters 24..41, mirrors cleanly, and skips generic arc", () => {
    const arcSpy = vi.spyOn(attackArcMod, "drawAttackArc");
    const cam = new Camera(800, 600);
    const originX = cam.worldToScreen(0, 0).x;
    const u = cam.worldLengthToScreen(1);

    try {
      // Counters 20..23: posed drawing with head hitbox only — NO electricity yet, generic arc active
      for (const frame of [20, 23]) {
        arcSpy.mockClear();
        const rec = renderFighter({
          characterId: 0x09,
          actionStateId: 0xcc,
          actionFrameCounter: frame,
          holdAttackPoseUntilEnd: true,
        });
        expect(rec.fills).not.toContain("#7dd3fc");
        expect(rec.maxX() - originX).toBeLessThan(450 * u);
        expect(arcSpy).toHaveBeenCalledTimes(1);
        expect(rec.saveCount()).toBe(rec.restoreCount());
      }

      // Counters 24..41: full electric blast reaching ~870u forward, generic smash arc suppressed
      for (const frame of [24, 28, 41]) {
        arcSpy.mockClear();
        const right = renderFighter({
          characterId: 0x09,
          actionStateId: 0xcc,
          actionFrameCounter: frame,
          facingDirection: 1,
          holdAttackPoseUntilEnd: true,
        });
        expect(right.fills).toContain("#7dd3fc");
        expect(right.maxX() - originX).toBeGreaterThan(800 * u);
        expect(arcSpy).not.toHaveBeenCalled();
        expect(right.saveCount()).toBe(right.restoreCount());

        const left = renderFighter({
          characterId: 0x09,
          actionStateId: 0xcc,
          actionFrameCounter: frame,
          facingDirection: -1,
          holdAttackPoseUntilEnd: true,
        });
        expect(left.fills).toContain("#7dd3fc");
        expect(originX - left.minX()).toBeGreaterThan(800 * u);
        expect(left.saveCount()).toBe(left.restoreCount());
      }

      // Counter 42 (endlag): electricity turns off and generic arc stays suppressed
      // both with Hold Pose ON and Hold Pose OFF (no stray arc flashing back on)
      for (const hold of [true, false]) {
        arcSpy.mockClear();
        const endlag = renderFighter({
          characterId: 0x09,
          actionStateId: 0xcc,
          actionFrameCounter: 42,
          holdAttackPoseUntilEnd: hold,
        });
        expect(endlag.fills).not.toContain("#7dd3fc");
        expect(endlag.maxX() - originX).toBeLessThan(450 * u);
        expect(arcSpy).not.toHaveBeenCalled();
        expect(endlag.saveCount()).toBe(endlag.restoreCount());
      }

      // Themes, opponent muting, and silhouette mode stay balanced and reach ~870u
      for (const theme of ["grid", "mountain", "autumn"] as const) {
        const rec = renderFighter({
          characterId: 0x09,
          actionStateId: 0xcc,
          actionFrameCounter: 28,
          theme,
          perspectivePort: theme === "autumn" ? (1 as PortIndex) : null,
          isGapSilhouette: theme === "mountain",
        });
        expect(rec.maxX() - originX).toBeGreaterThan(800 * u);
        if (theme === "mountain") {
          // Silhouette proxy replaces bolt colors with the silhouette fill
          expect(rec.fills).not.toContain("#a5f3fc");
        }
        expect(rec.saveCount()).toBe(rec.restoreCount());
      }

      // Skeleton mode still draws the normal attack arc
      arcSpy.mockClear();
      const skel = renderFighter({
        characterId: 0x09,
        actionStateId: 0xcc,
        actionFrameCounter: 28,
        skeletonModeEnabled: true,
      });
      expect(arcSpy).toHaveBeenCalledTimes(1);
      expect(skel.saveCount()).toBe(skel.restoreCount());
    } finally {
      arcSpy.mockRestore();
    }
  });

  it("renders all 12 original fighters cleanly across movement, shield, launch, and thrown poses", () => {
    const states = [
      0x0f, 0x10, 0x11, 0x14, 0x16, 0x1a, 0x1b, 0x33, 0x36, 0x51, 0x9c, 0xb5,
      0xb6, 0xbb, 0xbc,
    ];
    for (let id = 0; id < 12; id++) {
      for (const state of states) {
        const rec = renderFighter({
          characterId: id,
          actionStateId: state,
          actionFrameCounter: 4,
          holdAttackPoseUntilEnd: true,
        });
        expect(rec.saveCount()).toBe(rec.restoreCount());
      }
    }
  });

  it("respects per-state new pose toggles without disabling special moves on 0xdf..0xe3", () => {
    const marioSpy = vi.spyOn(marioMod, "drawMarioPolygons");
    const arcSpy = vi.spyOn(attackArcMod, "drawAttackArc");
    try {
      // Disabling 0x0f (Dash) falls back Mario to standing art (attackActionStateId === undefined)
      renderFighter({
        characterId: 0x00,
        actionStateId: 0x0f,
        actionFrameCounter: 4,
        disabledNewPoseKeys: new Set(["state:0x0f"]),
      });
      expect(marioSpy.mock.lastCall?.[13]).toBeUndefined();

      // Re-enabling 0x0f draws the posed Dash skeleton
      renderFighter({
        characterId: 0x00,
        actionStateId: 0x0f,
        actionFrameCounter: 4,
        disabledNewPoseKeys: new Set(),
      });
      expect(marioSpy.mock.lastCall?.[13]).toBe(0x0f);

      // Backward jump states use their forward pose drawing for legibility (RollF/RollB and TechF/TechB stay distinct)
      for (const [backId, fwdId] of [
        [0x17, 0x16], // JumpB -> JumpF
        [0x19, 0x18], // JumpAerialB -> JumpAerialF
      ] as const) {
        renderFighter({
          characterId: 0x00,
          actionStateId: backId,
          actionFrameCounter: 4,
          disabledNewPoseKeys: new Set(),
        });
        expect(marioSpy.mock.lastCall?.[13]).toBe(fwdId);
        expect(
          isNewArtPoseDisabled(
            0x00,
            backId,
            new Set([`state:0x${fwdId.toString(16).padStart(2, "0")}`]),
          ),
        ).toBe(true);
      }
      for (const distinctId of [0x4a, 0x9d]) {
        renderFighter({
          characterId: 0x00,
          actionStateId: distinctId,
          actionFrameCounter: 4,
          disabledNewPoseKeys: new Set(),
        });
        expect(marioSpy.mock.lastCall?.[13]).toBe(distinctId);
      }

      // Disabling multi-jump 0xdf affects Kirby/Jigglypuff/Dedede only, not Fox/Samus specials
      const allDisabled = new Set(ALL_NEW_POSE_TOGGLE_KEYS);
      expect(isNewArtPoseDisabled(0x08, 0xdf, allDisabled)).toBe(true); // Kirby
      expect(isNewArtPoseDisabled(0x0a, 0xe1, allDisabled)).toBe(true); // Jigglypuff
      expect(isNewArtPoseDisabled(0x40, 0xe2, allDisabled)).toBe(true); // Dedede
      expect(isNewArtPoseDisabled(0x01, 0xe1, allDisabled)).toBe(false); // Fox Blaster
      expect(isNewArtPoseDisabled(0x03, 0xdf, allDisabled)).toBe(false); // Samus Charge Shot

      // Disabling Crouch (0x1d) and Clang (0x52) falls back to standing art + transforms
      renderFighter({
        characterId: 0x00,
        actionStateId: 0x1d,
        actionFrameCounter: 4,
        disabledNewPoseKeys: new Set(["state:0x1d"]),
      });
      expect(marioSpy.mock.lastCall?.[13]).toBeUndefined();

      const clangFallback = renderFighter({
        characterId: 0x00,
        actionStateId: 0x52,
        actionFrameCounter: 4,
        disabledNewPoseKeys: new Set(["state:0x52"]),
      });
      expect(marioSpy.mock.lastCall?.[13]).toBeUndefined();
      expect(clangFallback.hasRotate()).toBe(true);

      // Disabling Pikachu forward-smash electricity suppresses the bolt and restores drawAttackArc
      arcSpy.mockClear();
      const rec = renderFighter({
        characterId: 0x09,
        actionStateId: 0xcc,
        actionFrameCounter: 28,
        holdAttackPoseUntilEnd: true,
        disabledNewPoseKeys: new Set([PIKACHU_FSMASH_ELECTRICITY_KEY]),
      });
      expect(rec.fills).not.toContain("#7dd3fc");
      expect(arcSpy).toHaveBeenCalledTimes(1);
      expect(rec.saveCount()).toBe(rec.restoreCount());
    } finally {
      marioSpy.mockRestore();
      arcSpy.mockRestore();
    }
  });

  it("persists and sanitizes disabled new pose keys safely across localStorage edge cases", () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    vi.stubGlobal("localStorage", fakeStorage);
    try {
      saveDisabledNewPoseKeys(new Set(["state:0x0f", "state:0x1d"]));
      expect([...loadDisabledNewPoseKeys()]).toEqual([
        "state:0x0f",
        "state:0x1d",
      ]);

      // Strips stale/unknown keys
      store.set(
        DISABLED_NEW_POSES_STORAGE_KEY,
        JSON.stringify(["state:0x0f", "state:0x9999", 42, "state:0x17"]),
      );
      expect([...loadDisabledNewPoseKeys()]).toEqual(["state:0x0f"]);

      // Handles corrupt JSON and non-array JSON gracefully
      store.set(DISABLED_NEW_POSES_STORAGE_KEY, "{not valid json");
      expect(loadDisabledNewPoseKeys().size).toBe(0);

      store.set(DISABLED_NEW_POSES_STORAGE_KEY, JSON.stringify({ a: 1 }));
      expect(loadDisabledNewPoseKeys().size).toBe(0);

      // Handles throwing storage cleanly
      vi.stubGlobal("localStorage", {
        getItem: () => {
          throw new Error("denied");
        },
        setItem: () => {
          throw new Error("denied");
        },
      });
      expect(loadDisabledNewPoseKeys().size).toBe(0);
      expect(() =>
        saveDisabledNewPoseKeys(new Set(["state:0x0f"])),
      ).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("preserves Teeter sway and standing Turn 3D yaw flip on posed art without breaking TurnRun", () => {
    // Teeter (0x23) applies rocking rotation on posed art
    const teeterArt = renderFighter({
      characterId: 0x00,
      actionStateId: 0x23,
      actionFrameCounter: 5,
    });
    expect(teeterArt.hasRotate()).toBe(true);
    expect(teeterArt.saveCount()).toBe(teeterArt.restoreCount());

    // Skeleton mode stays unrotated on Teeter
    const teeterSkel = renderFighter({
      characterId: 0x00,
      actionStateId: 0x23,
      actionFrameCounter: 5,
      skeletonModeEnabled: true,
    });
    expect(teeterSkel.hasRotate()).toBe(false);

    // Turn (0x12) applies horizontal 3D yaw scale on posed art (clamped away from 0)
    const turnArt = renderFighter({
      characterId: 0x00,
      actionStateId: 0x12,
      actionFrameCounter: 2,
    });
    expect(
      turnArt.scales.some(
        ([sx, sy]) => Math.abs(sx) >= 0.12 && Math.abs(sx) < 0.5 && sy === 1,
      ),
    ).toBe(true);
    expect(turnArt.saveCount()).toBe(turnArt.restoreCount());

    // TurnRun (0x13) switches between pre-flip and post-flip poses directly,
    // so it must not apply canvas yaw scale (no 0px sliver at frame 2, no reverse mirror at 5..16)
    for (const frame of [0, 2, 5, 16]) {
      const turnRunArt = renderFighter({
        characterId: 0x00,
        actionStateId: 0x13,
        actionFrameCounter: frame,
      });
      expect(turnRunArt.scales).toHaveLength(0);
      expect(turnRunArt.saveCount()).toBe(turnRunArt.restoreCount());
    }

    // Skeleton mode skips the yaw scale on Turn
    const turnSkel = renderFighter({
      characterId: 0x00,
      actionStateId: 0x12,
      actionFrameCounter: 2,
      skeletonModeEnabled: true,
    });
    expect(turnSkel.scales).toHaveLength(0);
  });
});
