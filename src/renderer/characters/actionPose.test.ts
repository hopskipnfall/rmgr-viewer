import { GoodName } from "@hopskipnfall/rmgr";
import { describe, expect, it } from "vitest";
import {
  getCharacterSkeleton,
  getSkeletonModePose,
  getSkeletonPose,
} from "./skeletonPose.js";
import {
  ACTION_SKELETONS,
  type ActionSkeleton,
} from "./skeletons/actionSkeletons.js";
import { ATTACK_SKELETONS } from "./skeletons/attackSkeletons.js";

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
          } else if (!action.loopFrames) {
            // Counter 0 has nothing before it.
            for (const c of [first - 1, last + 1].filter((c) => c >= 0)) {
              expect(at(c).joints).toBe(standing);
            }
          }
        }
      }
    });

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
          if (action.frames) {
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

  it("has one pose at most for a fighter's state, never an attack's", () => {
    const all = keys(ACTION_SKELETONS);
    expect(new Set(all).size).toBe(all.length);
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
