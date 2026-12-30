import { GoodName } from "@hopskipnfall/rmgr";
import { describe, expect, it } from "vitest";
import {
  getArtPose,
  getCharacterSkeleton,
  getSkeletonModePose,
  getSkeletonPose,
  REMIX_ART_IDS,
} from "./skeletonPose.js";
import {
  ACTION_SKELETONS,
  type ActionSkeleton,
} from "./skeletons/actionSkeletons.js";
import { ATTACK_SKELETONS } from "./skeletons/attackSkeletons.js";
import { REMIX_ACTION_SKELETONS } from "./skeletons/remixSkeletons.js";

/** The game's ids for the twelve original fighters, in order. */
const ORIGINALS = Array.from({ length: 12 }, (_, id) => id);
const J = GoodName.SuperSmashBros_J;

const hex = (n: number) => `0x${n.toString(16).padStart(2, "0")}`;

const label = (action: ActionSkeleton) =>
  `${hex(action.characterIds[0]!)} states ${action.actionStateIds.map(hex).join(" ")}`;

/** A replay's counter for an animation frame of an entry's move. */
const counterFor = (action: ActionSkeleton, frame: number) =>
  frame - (action.counterOffset ?? 2);

describe.each(ACTION_SKELETONS.map((a) => [label(a), a] as const))(
  "the action pose of %s",
  (_label, action) => {
    const first = action.frames
      ? counterFor(action, action.frames[0])
      : counterFor(action, action.poseFrame);
    const last = action.frames ? counterFor(action, action.frames[1]) : 500;

    it("shows in skeleton mode over its window", () => {
      for (const characterId of action.characterIds) {
        for (const actionStateId of action.actionStateIds) {
          const at = (actionFrameCounter: number) =>
            getSkeletonModePose({
              characterId,
              actionStateId,
              actionFrameCounter,
            })!;
          const standing = getCharacterSkeleton(characterId);
          expect(at(first).joints).not.toBe(standing);
          expect(at(first).activeFrames).toEqual(action.frames ?? null);
          expect(at(last).joints).toBe(at(first).joints);
          if (!action.frames) {
            expect(at(0).joints).toBe(at(first).joints);
          } else if (!action.loopFrames && !takenOver) {
            // Counter 0 has nothing before it.
            for (const c of [first - 1, last + 1].filter((c) => c >= 0)) {
              expect(at(c).joints).toBe(standing);
            }
          }
        }
      }
    });

    /** Whether another entry takes a state of this one over on other frames (run, turn-run). */
    const takenOver = ACTION_SKELETONS.some(
      (other) =>
        other !== action &&
        other.characterIds.some((id) => action.characterIds.includes(id)) &&
        other.actionStateIds.some((s) => action.actionStateIds.includes(s)),
    );

    it("holds from onset when Hold Pose is enabled and leaves the attack-only lookup standing", () => {
      for (const characterId of action.characterIds) {
        for (const actionStateId of action.actionStateIds) {
          const standing = getCharacterSkeleton(characterId);
          const at = (actionFrameCounter: number) =>
            getSkeletonModePose(
              { characterId, actionStateId, actionFrameCounter },
              undefined,
              true,
            )!;
          expect(at(first).joints).not.toBe(standing);
          expect(at(last).joints).toBe(at(first).joints);
          if (action.frames && !takenOver) {
            if (first > 0) {
              expect(at(first - 1).joints).toBe(standing);
            }
            expect(at(last + 1).joints).toBe(at(first).joints);
            expect(at(last + 20).joints).toBe(at(first).joints);
          }
          // The attack-only lookup keeps action states standing.
          const attackOnly = getSkeletonPose(
            { characterId, actionStateId, actionFrameCounter: first },
            undefined,
            true,
          )!;
          expect(attackOnly.joints).toBe(standing);
          expect(attackOnly.activeFrames).toBeNull();
        }
      }
    });

    it("has the standing pose's joints, then any weapon", () => {
      const names = action.jointNames.split(",");
      for (const goodName of [undefined, J]) {
        for (const characterId of action.characterIds) {
          const standing = getCharacterSkeleton(characterId, goodName)!;
          const { joints } = getSkeletonModePose(
            {
              characterId,
              actionStateId: action.actionStateIds[0]!,
              actionFrameCounter: first,
            },
            goodName,
          )!;
          expect(joints).toHaveLength(names.length);
          expect(
            joints.slice(0, standing.length).map((j) => [j.parent, j.side]),
          ).toEqual(standing.map((j) => [j.parent, j.side]));
          joints.forEach((joint, i) => {
            expect(joint.parent).toBeLessThan(i);
            expect(Number.isFinite(joint.x + joint.y)).toBe(true);
          });
        }
      }
    });

    it("takes its pose from a frame it shows on", () => {
      const [from, to] = action.frames ?? [1, Infinity];
      expect(action.poseFrame).toBeGreaterThanOrEqual(from);
      expect(action.poseFrame).toBeLessThanOrEqual(to);
    });
  },
);

describe("action poses as a whole", () => {
  const keys = (entries: readonly ActionSkeleton[]) =>
    entries.flatMap((a) =>
      a.characterIds.flatMap((id) =>
        a.actionStateIds.map((state) => `${id}:${state}`),
      ),
    );

  it("has one pose at most for a fighter's state and frame, never an attack's", () => {
    const all = keys(ACTION_SKELETONS);
    // Running and turning at a run have a pose for each stretch of frames.
    const stretches = ACTION_SKELETONS.flatMap((a) =>
      keys([a]).map((key) => `${key}:${a.frames?.[0] ?? "all"}`),
    );
    expect(new Set(stretches).size).toBe(stretches.length);
    const attacks = new Set(
      ATTACK_SKELETONS.flatMap((a) =>
        a.characterIds.map((id) => `${id}:${a.actionStateId}`),
      ),
    );
    expect(all.filter((key) => attacks.has(key))).toEqual([]);
  });

  it("covers every original fighter's ledge, grab, throws and being held", () => {
    const all = new Set(keys(ACTION_SKELETONS));
    for (const id of ORIGINALS) {
      // Kirby's forward throw and DK's cargo have states of their own.
      const fthrow = id === 0x08 ? 0xe4 : 0xa9;
      for (const state of [0x54, 0x55, 0xa6, 0xa7, 0xa8, fthrow, 0xaa]) {
        expect(all, `${id} state ${state}`).toContain(`${id}:${state}`);
      }
      for (const state of [0xab, 0xac]) {
        expect(all, `${id} state ${state}`).toContain(`${id}:${state}`);
      }
    }
  });

  it("does not replace Fox's blaster", () => {
    for (const actionStateId of [0xe1, 0xe2]) {
      const state = {
        characterId: 0x01,
        actionStateId,
        actionFrameCounter: 12,
      };
      expect(getSkeletonModePose(state)).toEqual(getSkeletonPose(state));
    }
  });
});

describe("moving, shielding, launched and thrown poses", () => {
  /** Smash Remix's own fighters, but for the Piano. */
  const REMIX = [...REMIX_ART_IDS];
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const STATES = [
    ...range(0x0f, 0x1e),
    ...range(0x1f, 0x24),
    ...range(0x33, 0x37),
    ...[0x39, 0x3a, 0x3b, 0x49, 0x4a, 0x51, 0x52, 0x53],
    ...range(0x98, 0x9d),
    ...range(0xb5, 0xbc),
    0xdb,
  ];
  /** Kirby, Jigglypuff and King Dedede jump again in states of their own. */
  const AIR_JUMPERS = [0x08, 0x0a, 0x40];

  it("cover all 43 fighters, with the standing skeleton's joints", () => {
    const fighters = [...ORIGINALS, ...REMIX];
    expect(fighters).toHaveLength(43);
    const missing: string[] = [];
    for (const characterId of fighters) {
      const standing = getCharacterSkeleton(characterId)!;
      const states = AIR_JUMPERS.includes(characterId)
        ? [...STATES, ...range(0xdf, 0xe3)]
        : STATES;
      for (const actionStateId of states) {
        // A turn-run lasts only as long as its animation; its two poses stop there.
        const counters = actionStateId === 0x13 ? [0, 7] : [0, 7, 40];
        for (const actionFrameCounter of counters) {
          const { joints } = getArtPose({
            characterId,
            actionStateId,
            actionFrameCounter,
          })!;
          if (joints === standing || joints.length !== standing.length) {
            missing.push(`${hex(characterId)} ${hex(actionStateId)}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("alternate two strides of a run over its length", () => {
    for (const characterId of [...ORIGINALS, ...REMIX]) {
      const run = [...ACTION_SKELETONS, ...REMIX_ACTION_SKELETONS].filter(
        (a) =>
          a.characterIds.includes(characterId) &&
          a.actionStateIds.includes(0x10),
      );
      // Those without feet to stride with hold one pose.
      if (run.length === 1) continue;
      const period = run[0]!.loopFrames!;
      const at = (actionFrameCounter: number) =>
        getArtPose({ characterId, actionStateId: 0x10, actionFrameCounter })!
          .joints;
      expect(at(0)).not.toBe(at(Math.ceil(period / 2)));
      expect(at(0)).toBe(at(period * 3));
      // Hold Pose keeps the strides alternating.
      for (const counter of [0, Math.ceil(period / 2), period * 3]) {
        expect(
          getArtPose(
            {
              characterId,
              actionStateId: 0x10,
              actionFrameCounter: counter,
            },
            undefined,
            true,
          )!.joints,
        ).toBe(at(counter));
      }
    }
  });
});
