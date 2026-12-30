import { describe, expect, it } from "vitest";
import {
  getArtPose,
  getCharacterSkeleton,
  getSkeletonModePose,
  getSkeletonPose,
  hasArtPoseForState,
  REMIX_ART_IDS,
} from "./skeletonPose.js";
import {
  REMIX_ACTION_SKELETONS,
  REMIX_ATTACK_SKELETONS,
  type RemixPose,
} from "./skeletons/remixSkeletons.js";

/** Smash Remix's own fighters, but for the Piano, which has no skeleton. */
const FIGHTERS = [
  0x1d, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x26, 0x34, 0x35, 0x37, 0x38, 0x39, 0x3a,
  0x3b, 0x3c, 0x3d, 0x3e, 0x3f, 0x40, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47,
  0x48, 0x49, 0x4a, 0x4b, 0x4c,
];
/** Their polygon versions, and the originals' that are not theirs. */
const POLYGONS = Array.from({ length: 0x60 - 0x4d + 1 }, (_, i) => 0x4d + i);

/** Tilts, smashes, aerials, the dash, get-up and ledge attacks. */
const ATTACKS = [
  0x4f, 0x50, 0x5d, 0x5f, 0xbe, 0xc0, 0xc3, 0xc7, 0xc9, 0xcc, 0xcf, 0xd0, 0xd1,
  0xd2, 0xd3, 0xd4, 0xd5,
];
/** Ledge hang, grab, holding, both throws and being held. */
const ACTIONS = [0x54, 0x55, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xab, 0xac];

const statesOf = (list: readonly RemixPose[], characterId: number) =>
  new Set(
    list
      .filter((pose) => pose.characterIds.includes(characterId))
      .flatMap((pose) => pose.actionStateIds),
  );

const hex = (n: number) => `0x${n.toString(16).padStart(2, "0")}`;

/** A replay's counter for a frame of an entry's move. */
const counterFor = (pose: RemixPose, frame: number) =>
  frame - (pose.counterOffset ?? 2);

describe.each(FIGHTERS)("Remix fighter %i", (characterId) => {
  it("has poses for its attacks", () => {
    const posed = statesOf(REMIX_ATTACK_SKELETONS, characterId);
    expect(ATTACKS.filter((state) => !posed.has(state))).toEqual([]);
  });

  it("has poses for its key actions", () => {
    const posed = statesOf(REMIX_ACTION_SKELETONS, characterId);
    expect(ACTIONS.filter((state) => !posed.has(state))).toEqual([]);
  });
});

describe("the Remix polygons", () => {
  it("have poses for their attacks", () => {
    // Those of the originals' Mario to Ness are not listed: only Remix's fighters'.
    for (const characterId of POLYGONS) {
      const posed = statesOf(REMIX_ATTACK_SKELETONS, characterId);
      if (!posed.size) continue;
      expect(ATTACKS.filter((state) => !posed.has(state))).toEqual([]);
    }
  });
});

describe.each([
  ["attack", REMIX_ATTACK_SKELETONS],
  ["action", REMIX_ACTION_SKELETONS],
] as const)("the Remix %s poses", (kind, list) => {
  it("have one point for each of the standing skeleton's joints", () => {
    for (const pose of list) {
      const points = pose.joints.split(";");
      for (const characterId of pose.characterIds) {
        expect(points.length).toBe(getCharacterSkeleton(characterId)!.length);
      }
      for (const point of points) {
        expect(point).toMatch(/^-?\d+,-?\d+$/);
      }
    }
  });

  it("have windows with the pose's frame in them", () => {
    for (const pose of list) {
      if (kind === "attack") expect(pose.frames).toBeDefined();
      if (!pose.frames) continue;
      const [first, last] = pose.frames;
      expect(first).toBeGreaterThanOrEqual(1);
      expect(last).toBeGreaterThanOrEqual(first);
      expect(pose.poseFrame).toBeGreaterThanOrEqual(first);
      expect(pose.poseFrame).toBeLessThanOrEqual(last);
      if (pose.loopFrames) expect(last).toBeLessThanOrEqual(pose.loopFrames);
    }
  });

  it("claim each fighter's action state once", () => {
    const claimed = list.flatMap((pose) =>
      pose.characterIds.flatMap((characterId) =>
        pose.actionStateIds.map(
          // Running and turning at a run have a pose for each stretch of frames.
          (state) =>
            `${hex(characterId)} ${hex(state)} ${pose.frames?.[0] ?? "all"}`,
        ),
      ),
    );
    expect(claimed.length).toBe(new Set(claimed).size);
  });

  it("show in skeleton mode over their windows, with the standing joints", () => {
    for (const pose of list) {
      for (const characterId of pose.characterIds) {
        const standing = getCharacterSkeleton(characterId)!;
        for (const actionStateId of pose.actionStateIds) {
          const at = (actionFrameCounter: number) =>
            getSkeletonModePose({
              characterId,
              actionStateId,
              actionFrameCounter,
            })!;
          const first = Math.max(
            0,
            counterFor(pose, pose.frames?.[0] ?? pose.poseFrame),
          );
          const shown = at(first);
          expect(shown.joints).not.toBe(standing);
          expect(shown.activeFrames).toEqual(pose.frames ?? null);
          expect(
            shown.joints.map(({ parent, side }) => [parent, side]),
          ).toEqual(standing.map(({ parent, side }) => [parent, side]));
          // Turning at a run has another pose on the neighbouring frames.
          const takenOver = list.some(
            (other) =>
              other !== pose &&
              other.characterIds.includes(characterId) &&
              other.actionStateIds.includes(actionStateId),
          );
          if (!pose.frames || pose.loopFrames || takenOver) continue;
          const [start, end] = pose.frames;
          for (const c of [
            counterFor(pose, start) - 1,
            counterFor(pose, end) + 1,
          ]) {
            if (c >= 0) expect(at(c).joints).toBe(standing);
          }
        }
      }
    }
  });
});

describe("Remix art poses", () => {
  it("resolves all 31 Smash Remix fighters in getArtPose while keeping Remix polygons on standing art", () => {
    expect([...REMIX_ART_IDS].sort((a, b) => a - b)).toEqual(FIGHTERS);

    for (const characterId of FIGHTERS) {
      const standing = getCharacterSkeleton(characterId)!;
      // Ledge hang (0x55, whole-action pose) and up-tilt (0xc7, windowed attack pose)
      const ledgeState = {
        characterId,
        actionStateId: 0x55,
        actionFrameCounter: 6,
      };
      expect(hasArtPoseForState(characterId, 0x55)).toBe(true);
      expect(getSkeletonPose(ledgeState)!.joints).toBe(standing);
      expect(getArtPose(ledgeState)!.joints).not.toBe(standing);
      expect(getArtPose(ledgeState)!.joints).toBe(
        getSkeletonModePose(ledgeState)!.joints,
      );

      const utilt = REMIX_ATTACK_SKELETONS.find(
        (p) =>
          p.characterIds.includes(characterId) &&
          p.actionStateIds.includes(0xc7),
      )!;
      const activeCounter = Math.max(0, counterFor(utilt, utilt.frames![0]));
      const afterCounter = counterFor(utilt, utilt.frames![1]) + 2;
      expect(hasArtPoseForState(characterId, 0xc7)).toBe(true);
      expect(
        getArtPose({
          characterId,
          actionStateId: 0xc7,
          actionFrameCounter: activeCounter,
        })!.joints,
      ).not.toBe(standing);
      expect(
        getArtPose(
          {
            characterId,
            actionStateId: 0xc7,
            actionFrameCounter: afterCounter,
          },
          undefined,
          false,
        )!.joints,
      ).toBe(standing);
      expect(
        getArtPose(
          {
            characterId,
            actionStateId: 0xc7,
            actionFrameCounter: afterCounter,
          },
          undefined,
          true,
        )!.joints,
      ).not.toBe(standing);
    }

    // Remix polygons (e.g. Polygon Falco 0x55, Polygon Bowser 0x4f) remain on standing art
    for (const polyId of [0x4f, 0x55, 0x58]) {
      const standing = getCharacterSkeleton(polyId);
      const utilt = REMIX_ATTACK_SKELETONS.find(
        (p) =>
          p.characterIds.includes(polyId) && p.actionStateIds.includes(0xc7),
      )!;
      const state = {
        characterId: polyId,
        actionStateId: 0xc7,
        actionFrameCounter: Math.max(0, counterFor(utilt, utilt.frames![0])),
      };
      expect(hasArtPoseForState(polyId, 0xc7)).toBe(false);
      expect(getArtPose(state)!.joints).toBe(standing);
      expect(getArtPose(state, undefined, true)!.joints).toBe(standing);
      expect(getSkeletonModePose(state)!.joints).not.toBe(standing);
    }
  });
});
