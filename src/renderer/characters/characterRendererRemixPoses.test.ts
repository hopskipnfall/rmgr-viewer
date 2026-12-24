import { describe, expect, it, vi } from "vitest";
import { GoodName, type PortIndex, type Replay } from "@hopskipnfall/rmgr";
import { Camera } from "../../camera.js";
import type { BackgroundTheme } from "../../characters/common.js";
import { getAttackInfo } from "../common/index.js";
import { drawPlayer } from "./characterRenderer.js";
import { REMIX_ART_IDS } from "./skeletonPose.js";
import {
  REMIX_ACTION_SKELETONS,
  REMIX_ATTACK_SKELETONS,
} from "./skeletons/remixSkeletons.js";
import * as attackArcMod from "./attackArc.js";

function makeRecordingCtx(): {
  ctx: CanvasRenderingContext2D;
  saveCount: () => number;
  restoreCount: () => number;
  hasRotate: () => boolean;
} {
  let saves = 0;
  let restores = 0;
  let rotated = false;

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
  };

  const proxy = new Proxy(target, {
    get: (o, k) => (k in o ? o[k] : (o[k] = vi.fn())),
    set: (o, k, v) => {
      o[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;

  return {
    ctx: proxy,
    saveCount: () => saves,
    restoreCount: () => restores,
    hasRotate: () => rotated,
  };
}

function renderRemixFighter(opts: {
  characterId: number;
  actionStateId: number;
  actionFrameCounter: number;
  facingDirection?: 1 | -1;
  theme?: BackgroundTheme;
  perspectivePort?: PortIndex | null;
  isGapSilhouette?: boolean;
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
  };
  const replay = {
    header: { goodName: GoodName.SuperSmashBros_U },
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
    false,
    true,
    opts.holdAttackPoseUntilEnd ?? true,
  );
  return rec;
}

describe("drawPlayer Smash Remix posed drawings (all 31 fighters)", () => {
  it("renders every Remix fighter's standing, attack, and action poses with balanced canvas state", () => {
    const allPoses = [...REMIX_ATTACK_SKELETONS, ...REMIX_ACTION_SKELETONS];
    for (const id of REMIX_ART_IDS) {
      // Standing idle across themes, facings, opponent muting, and silhouette mode
      for (const theme of ["grid", "mountain", "autumn"] as const) {
        for (const facingDirection of [1, -1] as const) {
          const rec = renderRemixFighter({
            characterId: id,
            actionStateId: 0x0a,
            actionFrameCounter: 0,
            theme,
            facingDirection,
            perspectivePort: facingDirection === -1 ? (1 as PortIndex) : null,
            isGapSilhouette: theme === "autumn" && facingDirection === 1,
          });
          expect(rec.saveCount()).toBe(rec.restoreCount());
        }
      }

      // Every registered attack and action pose for this fighter
      const fighterPoses = allPoses.filter((p) => p.characterIds.includes(id));
      expect(fighterPoses.length).toBeGreaterThanOrEqual(30);
      for (const pose of fighterPoses) {
        const st = pose.actionStateIds[0]!;
        const fc = Math.max(0, pose.poseFrame - (pose.counterOffset ?? 2));
        const rec = renderRemixFighter({
          characterId: id,
          actionStateId: st,
          actionFrameCounter: fc,
        });
        expect(rec.saveCount()).toBe(rec.restoreCount());
      }
    }
  });

  it("skips legacy dash-attack slant/skew across all frames for all 31 Remix fighters", () => {
    for (const id of REMIX_ART_IDS) {
      for (const frame of [0, 45]) {
        const rec = renderRemixFighter({
          characterId: id,
          actionStateId: 0xc0,
          actionFrameCounter: frame,
          holdAttackPoseUntilEnd: false,
        });
        expect(rec.hasRotate()).toBe(false);
        expect(rec.saveCount()).toBe(rec.restoreCount());
      }
    }
  });

  it("aligns attack arcs, nair circles, jab gloves, and tether/grab overlays for Remix edge cases", () => {
    const arcSpy = vi.spyOn(attackArcMod, "drawAttackArc");
    try {
      // Sandbag (0x3c) pads horizontal bounds past its thick cylindrical body on jab and grab
      renderRemixFighter({
        characterId: 0x3c,
        actionStateId: 0xbe,
        actionFrameCounter: 6,
      });
      const sandbagJabCall = arcSpy.mock.lastCall!;
      const sandbagX = sandbagJabCall[1];
      const sandbagHalfW = sandbagJabCall[3];
      const sandbagJabBounds = sandbagJabCall[12]!;
      expect(sandbagJabBounds.frontTipX - sandbagX).toBeGreaterThan(
        sandbagHalfW,
      );

      renderRemixFighter({
        characterId: 0x3c,
        actionStateId: 0xa6,
        actionFrameCounter: 6,
      });
      const sandbagGrabBounds = arcSpy.mock.lastCall![12]!;
      expect(sandbagGrabBounds.grabTipX - sandbagX).toBeGreaterThan(
        sandbagHalfW * 1.5,
      );

      // Lanky Kong (0x4c) stretches far forward on jab (active frames 9..18 -> counter 8)
      renderRemixFighter({
        characterId: 0x4c,
        actionStateId: 0xbe,
        actionFrameCounter: 8,
      });
      const lankyCall = arcSpy.mock.lastCall!;
      expect(lankyCall[12]!.frontTipX - lankyCall[1]).toBeGreaterThan(
        lankyCall[3] * 3,
      );

      // All Remix polygons (0x4d..0x60) render safely on standing art without joint-index mismatches
      for (let polyId = 0x4d; polyId <= 0x60; polyId++) {
        const rec = renderRemixFighter({
          characterId: polyId,
          actionStateId: 0x0a,
          actionFrameCounter: 0,
        });
        expect(rec.saveCount()).toBe(rec.restoreCount());
      }

      // Crash (0x48) nair bodyRadius wraps his outstretched spinning arms
      renderRemixFighter({
        characterId: 0x48,
        actionStateId: 0xd1,
        actionFrameCounter: 6,
      });
      const crashNairCall = arcSpy.mock.lastCall!;
      expect(crashNairCall[12]!.bodyRadius).toBeGreaterThan(
        crashNairCall[3] * 1.5,
      );
    } finally {
      arcSpy.mockRestore();
    }

    // Lucas (0x26), Dark Samus (0x22), and Young Link (0x1f) use tether grabs on 0xa6/0xa7 and retract on 0xa8
    for (const id of [0x1f, 0x22, 0x26]) {
      expect(getAttackInfo(0xa6, id)).toEqual({
        type: "grab",
        direction: "forward",
      });
      expect(getAttackInfo(0xa7, id)).toEqual({
        type: "grab",
        direction: "forward",
      });
      expect(getAttackInfo(0xa8, id)).toBeNull();
    }
  });
});
