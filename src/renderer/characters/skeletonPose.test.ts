import { GoodName } from "@hopskipnfall/rmgr";
import { describe, expect, it } from "vitest";
import { placeSkeleton } from "./skeleton.js";
import { getCharacterSkeleton, getSkeletonPose } from "./skeletonPose.js";
import {
  ATTACK_SKELETONS,
  type AttackSkeleton,
} from "./skeletons/attackSkeletons.js";
import { PIKACHU_ATTACKS } from "./skeletons/attacks/pikachu.js";

const PIKACHU = 0x09;
const UTILT = 0xc7;
const J = GoodName.SuperSmashBros_J;
const BAIR = 0xd3;

const pose = (
  actionFrameCounter: number,
  characterId = PIKACHU,
  actionStateId = UTILT,
) => getSkeletonPose({ characterId, actionStateId, actionFrameCounter })!;

/** The actionFrameCounters of the action on which the attack pose shows. */
const posed = (characterId = PIKACHU, actionStateId = UTILT) =>
  Array.from({ length: 100 }, (_, counter) => counter).filter(
    (counter) => pose(counter, characterId, actionStateId).activeFrames,
  );

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe("Pikachu's up tilt pose", () => {
  it("shows on animation frames 6 to 15, standing before and after", () => {
    // Animation frame = actionFrameCounter + 2.
    expect(posed()).toEqual(range(4, 13));
    expect(pose(4).activeFrames).toEqual([6, 15]);
    for (const counter of [3, 14]) {
      expect(pose(counter).joints).toBe(getCharacterSkeleton(PIKACHU));
    }
  });

  it("is shared by the Remix Pikachus", () => {
    for (const characterId of [0x17, 0x2d, 0x32]) {
      expect(posed(characterId)).toEqual(range(4, 13));
    }
  });

  it("leaves other states and fighters without poses standing", () => {
    expect(posed(PIKACHU, 0xa6)).toEqual([]);
    expect(posed(0x1d)).toEqual([]);
  });

  it("raises the tail overhead, and mirrors with facing", () => {
    const { joints } = pose(8);
    expect(Math.max(...joints.map((joint) => joint.y))).toBeGreaterThan(600);
    const left = placeSkeleton(joints, -1);
    placeSkeleton(joints, 1).forEach((p, i) =>
      expect(left[i]!.x).toBeCloseTo(-p.x),
    );
  });
});

describe("Pikachu's back air pose", () => {
  const bair = (counter: number) => pose(counter, PIKACHU, BAIR);

  it("shows on animation frames 11 to 22, standing before and after", () => {
    // Counters 9 to 20: the move's frames 10 to 21 counted from 1.
    expect(posed(PIKACHU, BAIR)).toEqual(range(9, 20));
    expect(bair(9).activeFrames).toEqual([11, 22]);
    for (const counter of [8, 21]) {
      expect(bair(counter).joints).toBe(getCharacterSkeleton(PIKACHU));
    }
    for (const characterId of [0x17, 0x2d, 0x32]) {
      expect(posed(characterId, BAIR)).toEqual(range(9, 20));
    }
  });

  it("kicks behind, whichever way Pikachu faces", () => {
    const { joints } = bair(9);
    const foot = joints.reduce((a, b) => (b.x < a.x ? b : a));
    expect(foot.x).toBeLessThan(-400);
    for (const facing of [1, -1]) {
      const x = placeSkeleton(joints, facing)[joints.indexOf(foot)]!.x;
      expect(x * facing).toBeLessThan(-400);
    }
  });
});

/** A replay's counter for an animation frame of an entry's move. */
const counterFor = (attack: AttackSkeleton, frame: number) =>
  frame - (attack.counterOffset ?? 2);

const label = (attack: AttackSkeleton) =>
  [attack.characterIds[0]!, attack.actionStateId]
    .map((n) => `0x${n.toString(16).padStart(2, "0")}`)
    .join(" state ");

describe.each(ATTACK_SKELETONS.map((a) => [label(a), a] as const))(
  "the attack pose of %s",
  (_label, attack) => {
    const first = counterFor(attack, attack.firstActiveFrame);
    const last = counterFor(attack, attack.lastActiveFrame);

    it("shows from the first active frame to the last, and no further", () => {
      for (const characterId of attack.characterIds) {
        const at = (counter: number) =>
          pose(counter, characterId, attack.actionStateId);
        const standing = getCharacterSkeleton(characterId);
        // Counter 0 has nothing before it.
        for (const counter of [first - 1, last + 1].filter((c) => c >= 0)) {
          expect(at(counter).activeFrames).toBeNull();
          expect(at(counter).joints).toBe(standing);
        }
        expect(at(first).activeFrames).toEqual([
          attack.firstActiveFrame,
          attack.lastActiveFrame,
        ]);
        expect(at(last).joints).toBe(at(first).joints);
      }
    });

    it("takes its pose from a frame with a hitbox out", () => {
      expect(attack.poseFrame).toBeGreaterThanOrEqual(attack.firstActiveFrame);
      expect(attack.poseFrame).toBeLessThanOrEqual(attack.lastActiveFrame);
    });

    it("has the standing pose's joints, then any weapon", () => {
      const names = attack.jointNames.split(",");
      for (const japanese of [undefined, J]) {
        for (const characterId of attack.characterIds) {
          const standing = getCharacterSkeleton(characterId, japanese)!;
          const posing = getSkeletonPose(
            {
              characterId,
              actionStateId: attack.actionStateId,
              actionFrameCounter: first,
            },
            japanese,
          )!.joints;
          expect(posing).toHaveLength(names.length);
          expect(
            posing.slice(0, standing.length).map((j) => [j.parent, j.side]),
          ).toEqual(standing.map((j) => [j.parent, j.side]));
          posing.forEach((joint, i) => {
            expect(joint.parent).toBeLessThan(i);
            expect(Number.isFinite(joint.x + joint.y)).toBe(true);
          });
        }
      }
    });
  },
);

describe("attack poses as a whole", () => {
  it("has one pose at most for a fighter's state and frame", () => {
    const keys = ATTACK_SKELETONS.flatMap((a) =>
      a.characterIds.map((id) => `${id}:${a.actionStateId}`),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each([
    // [fighter, move, state, first and last counter]
    [0x07, "back air", BAIR, 6, 17],
    [0x08, "up tilt", UTILT, 3, 10],
    [0x00, "up tilt", UTILT, 4, 15],
    // The ledge and dash attacks count from one frame earlier.
    [0x02, "slow ledge attack, climbing", 0x5e, 9, 14],
    [0x01, "dash attack", 0xc0, 4, 23],
  ])("fighter %i's %s", (characterId, _move, state, first, last) => {
    const counters = posed(characterId, state);
    expect([counters[0], counters.at(-1)]).toEqual([first, last]);
  });

  it("repeats a rapid jab's window each round", () => {
    // Fox's round is 38 frames long, with hitboxes out on 3 to 32.
    const at = (counter: number) => pose(counter, 0x01, 0xdd).activeFrames;
    for (const round of [0, 38, 76]) {
      expect(at(round + 1)).toBeNull();
      expect(at(round + 2)).toEqual([3, 32]);
      expect(at(round + 31)).toEqual([3, 32]);
      expect(at(round + 32)).toBeNull();
    }
  });

  it.each([
    ["Mario", 0x00, 0x2a],
    ["Luigi", 0x04, 0x2b],
    ["Kirby", 0x08, 0x30],
  ])(
    "gives %s the Japanese size in J replays and as J in Remix",
    (_name, id, remixId) => {
      const attack = ATTACK_SKELETONS.find(
        (a) => a.characterIds[0] === id && a.actionStateId === UTILT,
      )!;
      const counter = counterFor(attack, attack.poseFrame);
      const at = (characterId: number, goodName?: string) =>
        getSkeletonPose(
          { characterId, actionStateId: UTILT, actionFrameCounter: counter },
          goodName,
        )!.joints;
      expect(at(id, J)).not.toEqual(at(id));
      expect(at(id, GoodName.SuperSmashBros_U)).toBe(at(id));
      expect(at(remixId)).toBe(at(id, J));
    },
  );

  it("lists Pikachu's moves", () => {
    expect(PIKACHU_ATTACKS.map((a) => a.actionStateId)).toEqual([
      0x4f, 0x50, 0x5d, 0x5f, 0xbe, 0xc0, 0xc1, 0xc3, 0xc5, 0xc7, 0xc9, 0xcc,
      0xcf, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5,
    ]);
  });
});

describe("Fox's blaster", () => {
  const FOX = 0x01;
  const at = (
    actionFrameCounter: number,
    actionStateId = 0xe1,
    characterId = FOX,
  ) => getSkeletonPose({ characterId, actionStateId, actionFrameCounter })!;
  /** The underside of the barrel, which is the first outline. */
  const barrel = (pose: ReturnType<typeof at>) =>
    Math.min(...pose.heldGun![0]!.map((point) => point.y));
  it.each([
    // [where, state, first and last counter aiming, barrel underside]
    ["ground", 0xe1, 12, 27, 275],
    ["air", 0xe2, 5, 17, 335],
  ])("aims on the %s", (_where, state, first, last, height) => {
    const standing = getCharacterSkeleton(FOX);
    for (const counter of [0, first - 1, last + 1]) {
      expect(at(counter, state).joints).toBe(standing);
    }
    expect(at(first, state).joints).not.toBe(standing);
    expect(at(last, state).joints).toBe(at(first, state).joints);
    expect(barrel(at(first, state))).toBeCloseTo(height, -1);
  });

  it("keeps the gun in the standing hand before and after aiming", () => {
    const drawing = at(0).heldGun!;
    expect(drawing).toEqual(at(40).heldGun);
    // By the hand, at the fighter's side.
    for (const point of drawing.flat()) {
      expect(Math.abs(point.x + 19)).toBeLessThan(80);
      expect(Math.abs(point.y - 184)).toBeLessThan(80);
    }
  });

  it("puts the shot just ahead of the muzzle", () => {
    // The recorded laser appears 92 ahead and 315 up on the ground at counter 24, and has
    // already flown 160 by then from the joint's own point.
    const x = Math.max(...at(22).heldGun![0]!.map((p) => p.x));
    expect(x).toBeCloseTo(115, -1);
  });

  it("is shared with J Fox, and polygon Fox poses without a gun", () => {
    expect(at(22, 0xe1, 0x29)).toEqual(at(22));
    expect(at(22, 0xe1, 0x0f).joints).toBe(at(22).joints);
    expect(at(22, 0xe1, 0x0f).heldGun).toEqual([]);
  });

  it("leaves Falco and other states alone", () => {
    for (const characterId of [0x1d, 0x55]) {
      expect(
        getSkeletonPose({
          characterId,
          actionStateId: 0xe1,
          actionFrameCounter: 22,
        })?.heldGun,
      ).toBeUndefined();
    }
    expect(at(22, 0x0a).heldGun).toBeUndefined();
  });
});
