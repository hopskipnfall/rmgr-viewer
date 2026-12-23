import { GoodName, type PortIndex, type Replay } from "@hopskipnfall/rmgr";
import { describe, expect, it, vi } from "vitest";
import { Camera } from "../../camera.js";
import { drawPlayer } from "./characterRenderer.js";
import {
  drawCharacterSkeleton,
  placeSkeleton,
  skeletonHeight,
} from "./skeleton.js";
import {
  getCharacterSkeleton,
  type CharacterSkeleton,
} from "./skeletonPose.js";
import {
  IDLE_SKELETONS,
  JP_IDLE_SKELETONS,
  SHARED_SKELETONS,
} from "./skeletons/idleSkeletons.js";

const MARIO = 0x00;
const KIRBY = 0x08;
const PIKACHU = 0x09;
const PIANO = 0x36;
const J = GoodName.SuperSmashBros_J;
const U = GoodName.SuperSmashBros_U;

/** Every id with a skeleton: its own data or another fighter's. */
const IDS = [...Object.keys(IDLE_SKELETONS), ...Object.keys(SHARED_SKELETONS)]
  .map(Number)
  .sort((a, b) => a - b);

const get = (id: number, goodName?: string): CharacterSkeleton => {
  const skeleton = getCharacterSkeleton(id, goodName);
  if (!skeleton) throw new Error(`no skeleton for ${id}`);
  return skeleton;
};

/** A canvas context that records the lines and dots drawn on it. */
function recorder() {
  const calls: { op: string; x: number; y: number }[] = [];
  const t: Record<string | symbol, unknown> = {
    globalAlpha: 1,
    moveTo: (x: number, y: number) => calls.push({ op: "move", x, y }),
    lineTo: (x: number, y: number) => calls.push({ op: "line", x, y }),
    arc: (x: number, y: number) => calls.push({ op: "arc", x, y }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    measureText: () => ({ width: 10 }),
  };
  const ctx = new Proxy(t, {
    get: (o, k) => (k in o ? o[k] : (o[k] = vi.fn())),
    set: (o, k, v) => ((o[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

describe("idle skeleton data", () => {
  it("covers every playable id but the Piano", () => {
    // 0x0c is Master Hand, 0x1b and 0x1c are "random" and "none".
    const expected = Array.from({ length: 0x61 }, (_, id) => id).filter(
      (id) => ![0x0c, 0x1b, 0x1c, PIANO].includes(id),
    );
    expect(IDS).toEqual(expected);
  });

  it.each([U, J])("is well formed and stands on the ground (%s)", (game) => {
    for (const id of IDS) {
      const skeleton = get(id, game);
      expect(skeleton[0]!.parent).toBe(-1);
      skeleton.forEach((joint, i) => {
        if (i > 0) {
          expect(joint.parent).toBeGreaterThanOrEqual(0);
          expect(joint.parent).toBeLessThan(i);
        }
        expect([-1, 0, 1]).toContain(joint.side);
        expect(Number.isFinite(joint.x + joint.y)).toBe(true);
      });
      const lowest = Math.min(...skeleton.map((joint) => joint.y));
      // Giant DK's toe joint sits 43 below the ground, as in the game.
      expect(Math.abs(lowest), `id ${id}`).toBeLessThan(45);
      expect(skeletonHeight(skeleton), `id ${id}`).toBeGreaterThan(150);
    }
  });

  it("points every shared id at data that exists", () => {
    for (const [id, , japanese] of Object.values(SHARED_SKELETONS)) {
      expect((japanese ? JP_IDLE_SKELETONS : IDLE_SKELETONS)[id]).toBeDefined();
    }
  });
});

describe("choosing a skeleton", () => {
  it("gives the Japanese game its own Mario, Luigi and Kirby", () => {
    for (const id of [MARIO, 0x04, KIRBY]) {
      expect(get(id, J)).not.toEqual(get(id, U));
    }
    // Mario and Luigi are smaller there than in the US game, Kirby bigger.
    expect(skeletonHeight(get(MARIO, J))).toBeLessThan(
      skeletonHeight(get(MARIO, U)),
    );
    expect(skeletonHeight(get(KIRBY, J))).toBeGreaterThan(
      skeletonHeight(get(KIRBY, U)),
    );
    expect(get(PIKACHU, J)).toEqual(get(PIKACHU, U));
  });

  it("uses the US data for Smash Remix and unknown versions", () => {
    for (const game of [
      GoodName.SmashRemix2_0_1,
      "something else",
      undefined,
    ]) {
      expect(get(MARIO, game)).toEqual(get(MARIO, U));
    }
  });

  it("gives Remix's Japanese and variant fighters their ids' proportions", () => {
    const remix = GoodName.SmashRemix2_0_1;
    expect(get(0x2a, remix)).toEqual(get(MARIO, J));
    expect(get(0x30, remix)).toEqual(get(KIRBY, J));
    // Giant DK is DK at 1.6 times the size.
    expect(skeletonHeight(get(0x1a, remix))).toBeCloseTo(
      1.6 * skeletonHeight(get(0x02, remix)),
    );
  });

  it("has none for the Piano", () => {
    expect(getCharacterSkeleton(PIANO)).toBeNull();
  });
});

describe("placing and drawing", () => {
  const skeleton = get(PIKACHU);

  it("mirrors when facing left", () => {
    const right = placeSkeleton(skeleton, 1);
    const left = placeSkeleton(skeleton, -1);
    expect(left.map((p) => p.y)).toEqual(right.map((p) => p.y));
    left.forEach((p, i) => expect(p.x).toBeCloseTo(-right[i]!.x));
  });

  it("lays the pose flat, centred, with the head behind", () => {
    const points = placeSkeleton(skeleton, 1, true);
    const xs = points.map((p) => p.x);
    expect(Math.min(...points.map((p) => p.y))).toBe(0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(300);
    const head = skeleton.findIndex((j) => j.y === skeletonHeight(skeleton));
    expect(points[head]!.x).toBeLessThan(0);
  });

  it("draws every joint at the camera's scale from the tracked position", () => {
    const { ctx, calls } = recorder();
    drawCharacterSkeleton(ctx, 100, 500, 0.25, 1, "#f00", skeleton);
    for (const joint of skeleton) {
      expect(calls).toContainEqual({
        op: "arc",
        x: 100 + joint.x * 0.25,
        y: 500 - joint.y * 0.25,
      });
    }
  });
});

describe("skeleton mode in drawPlayer", () => {
  const camera = new Camera(800, 600);
  camera.showRect({ centerX: 0, centerY: 0, width: 4000, height: 3000 });

  function draw(
    skeletonMode: boolean,
    characterId: number,
    actionStateId = 0x0a,
    worldOnly = true,
    actionFrameCounter = 3,
  ) {
    const { ctx, calls } = recorder();
    const post = {
      positionX: 300,
      positionY: 0,
      facingDirection: -1 as const,
      damagePercent: 0,
      characterId,
      actionStateId,
      actionFrameCounter,
      stocksRemaining: 3,
      jumpsRemaining: 2,
    };
    drawPlayer(
      ctx,
      "grid",
      false,
      () => null,
      () => 10,
      () => null,
      camera,
      0 as PortIndex,
      post,
      null,
      { frames: [], header: { goodName: J } } as unknown as Replay,
      0,
      false,
      null,
      false,
      null,
      undefined,
      undefined,
      skeletonMode,
      false,
      worldOnly,
    );
    const labelY = vi
      .mocked(ctx.fillText)
      .mock.calls.find(([text]) => text === "0%")?.[2];
    return { calls, labelY, origin: camera.worldToScreen(post.positionX, 0) };
  }

  it("draws the version's skeleton, mirrored, with no squash", () => {
    const { calls, origin } = draw(true, MARIO);
    const scale = camera.worldLengthToScreen(1);
    for (const joint of get(MARIO, J)) {
      const arc = calls.find(
        (c) =>
          c.op === "arc" &&
          Math.abs(c.x - (origin.x - joint.x * scale)) < 1e-6 &&
          Math.abs(c.y - (origin.y - joint.y * scale)) < 1e-6,
      );
      expect(arc).toBeDefined();
    }
  });

  it("keeps the label above the skeleton during a get-up attack", () => {
    const { origin, labelY } = draw(true, PIKACHU, 0x50, false);
    const scale = camera.worldLengthToScreen(1);
    const top = Math.max(...get(PIKACHU, J).map((joint) => joint.y));
    expect(labelY).toBeLessThan(origin.y - top * scale);
  });

  it("holds the blaster in the aiming hand, facing left", () => {
    const FOX = 0x01;
    const { calls, origin } = draw(true, FOX, 0xe1, true, 22);
    const scale = camera.worldLengthToScreen(1);
    // The front top corner of the barrel: 115 ahead and 275 up.
    const corner = calls.find(
      (c) =>
        c.op === "line" &&
        Math.abs(c.x - (origin.x - 115 * scale)) < scale * 2 &&
        Math.abs(c.y - (origin.y - 275 * scale)) < scale * 2,
    );
    expect(corner).toBeDefined();
    // The art's gun reached past its box, far beyond the hand.
    expect(Math.min(...calls.map((c) => c.x))).toBeGreaterThan(
      origin.x - 200 * scale,
    );
  });

  it("keeps the usual art for a fighter without a skeleton, or when off", () => {
    expect(draw(true, PIANO).calls).toEqual(draw(false, PIANO).calls);
    expect(draw(false, MARIO).calls).not.toEqual(draw(true, MARIO).calls);
  });
});
