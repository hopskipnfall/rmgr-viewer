import { GoodName } from "@hopskipnfall/rmgr";
import { ACTION_SKELETONS } from "./skeletons/actionSkeletons.js";
import { ATTACK_SKELETONS } from "./skeletons/attackSkeletons.js";
import {
  FOX_BLASTER_SKELETONS,
  FOX_GUN_GRIPS,
  FOX_GUN_HOLDERS,
  FOX_GUN_SHAPE,
} from "./skeletons/foxBlaster.js";
import {
  IDLE_SKELETONS,
  JP_IDLE_SKELETONS,
  SHARED_SKELETONS,
} from "./skeletons/idleSkeletons.js";

/**
 * Which pose a fighter is in: the standing one (idleSkeletons.ts), or an attack's own
 * (attackSkeletons.ts) from the first to the last frame its hitbox is out, or Fox's while he
 * aims his blaster (foxBlaster.ts), or the pose of a ledge hang, grab, throw or special
 * (actionSkeletons.ts). Replays record position and facing, not joint rotations, so those are
 * the only poses there are. Nothing here draws: both skeleton mode and the original twelve
 * fighters' art use this lookup.
 */

export interface SkeletonJoint {
  /** Index of an earlier joint, or -1 for the root. */
  readonly parent: number;
  /** 1 for the fighter's right, -1 for its left, 0 for its middle. */
  readonly side: number;
  /** World units from the tracked position, +x the way the fighter faces. */
  readonly x: number;
  /** World units above the tracked position. */
  readonly y: number;
}

export type CharacterSkeleton = readonly SkeletonJoint[];

/** Outlines in world units from the tracked position, +x the way the fighter faces. */
export type Outlines = readonly (readonly { x: number; y: number }[])[];

export interface SkeletonPose {
  readonly joints: CharacterSkeleton;
  /**
   * The first and last animation frame (1-based) the pose is shown on. Null for the standing
   * pose, and for an action's pose that shows for the whole action.
   */
  readonly activeFrames: readonly [first: number, last: number] | null;
  /**
   * The gun in the fighter's hand during the blaster move: empty if the game shows none, and
   * absent where it isn't modelled.
   */
  readonly heldGun?: Outlines;
}

/** Whether a fighter takes the Japanese proportions, where they differ. */
function usesJapanese(characterId: number, goodName?: string): boolean {
  // Only the Japanese game's own replays do; Smash Remix's fighters go by their ids.
  return (
    SHARED_SKELETONS[characterId]?.[2] ?? goodName === GoodName.SuperSmashBros_J
  );
}

/** Reads the joint lists of idleSkeletons.ts and attackSkeletons.ts. */
function parseSkeleton(data: string, scale = 1): CharacterSkeleton {
  return data.split(";").map((joint) => {
    const [parent, side, x, y] = joint.split(",").map(Number);
    return { parent: parent!, side: side!, x: x! * scale, y: y! * scale };
  });
}

const cache = new Map<string, CharacterSkeleton | null>();

function load(
  characterId: number,
  japanese: boolean,
): CharacterSkeleton | null {
  const shared = SHARED_SKELETONS[characterId];
  const [id, scale] = shared ?? [characterId, 1];
  const data = (japanese && JP_IDLE_SKELETONS[id!]) || IDLE_SKELETONS[id!];
  return data ? parseSkeleton(data, scale) : null;
}

/**
 * The fighter's standing skeleton in the replay's version of the game, or null if there is none.
 * Only the Japanese game's own replays get Japanese proportions; any other or unknown version
 * gets the US ones (Smash Remix's Japanese fighters have ids of their own).
 */
export function getCharacterSkeleton(
  characterId: number,
  goodName?: string,
): CharacterSkeleton | null {
  const japanese = usesJapanese(characterId, goodName);
  const key = `${characterId}:${japanese}`;
  let skeleton = cache.get(key);
  if (skeleton === undefined) {
    skeleton = load(characterId, japanese);
    cache.set(key, skeleton);
  }
  return skeleton;
}

const attacks = [...ATTACK_SKELETONS, ...FOX_BLASTER_SKELETONS].map(
  (attack) => {
    const activeFrames = [
      attack.firstActiveFrame,
      attack.lastActiveFrame,
    ] as const;
    const pose = { joints: parseSkeleton(attack.joints), activeFrames };
    const japanese = attack.jpJoints
      ? { joints: parseSkeleton(attack.jpJoints), activeFrames }
      : pose;
    return { ...attack, pose, japanese };
  },
);

const actions = ACTION_SKELETONS.map((action) => {
  const activeFrames = action.frames ?? null;
  const pose = { joints: parseSkeleton(action.joints), activeFrames };
  const japanese = action.jpJoints
    ? { joints: parseSkeleton(action.jpJoints), activeFrames }
    : pose;
  return { ...action, pose, japanese };
});

function gunAt(grip: keyof typeof FOX_GUN_GRIPS): Outlines {
  const [x, y, ux, uy, vx, vy] = FOX_GUN_GRIPS[grip];
  return FOX_GUN_SHAPE.map((outline) =>
    outline.map(([along, across]) => ({
      x: x + along * ux + across * vx,
      y: y + along * uy + across * vy,
    })),
  );
}

/** The gun for a blaster state, posed aiming or standing. */
function heldGun(
  characterId: number,
  actionStateId: number,
  aiming: boolean,
): Outlines | undefined {
  if (actionStateId !== 0xe1 && actionStateId !== 0xe2) return undefined;
  if (!FOX_BLASTER_SKELETONS[0]!.characterIds.includes(characterId)) {
    return undefined;
  }
  if (!FOX_GUN_HOLDERS.includes(characterId)) return [];
  return gunAt(aiming ? actionStateId : "standing");
}

/**
 * The pose for a recorded state, or null for a fighter without a skeleton. An attack's pose goes
 * by the move's own frame number, whatever it hits.
 */
export function getSkeletonPose(
  state: {
    readonly characterId: number;
    readonly actionStateId: number;
    readonly actionFrameCounter: number;
  },
  goodName?: string,
  holdUntilAttackEnd?: boolean,
): SkeletonPose | null {
  const attack = attacks.find((a) => {
    // The recorded counter is behind the animation frame (see attackSkeletons.ts).
    const rawFrame = state.actionFrameCounter + (a.counterOffset ?? 2);
    if (holdUntilAttackEnd) {
      return (
        a.actionStateId === state.actionStateId &&
        a.characterIds.includes(state.characterId) &&
        rawFrame >= a.firstActiveFrame
      );
    }
    let frame = rawFrame;
    if (a.loopFrames) frame = ((frame - 1) % a.loopFrames) + 1;
    return (
      a.actionStateId === state.actionStateId &&
      a.characterIds.includes(state.characterId) &&
      frame >= a.firstActiveFrame &&
      frame <= a.lastActiveFrame
    );
  });
  const joints = getCharacterSkeleton(state.characterId, goodName);
  const attacking = usesJapanese(state.characterId, goodName)
    ? attack?.japanese
    : attack?.pose;
  const pose = attacking ?? (joints ? { joints, activeFrames: null } : null);
  const gun = heldGun(state.characterId, state.actionStateId, !!attack);
  return pose && gun ? { ...pose, heldGun: gun } : pose;
}

/**
 * The pose for a recorded state including ledge hangs, grabs, throws and specials
 * (actionSkeletons.ts), falling back to getSkeletonPose for attacks, Fox's blaster and standing.
 * When holdUntilAttackEnd is true, both attacks and windowed action poses (grabs, specials) hold
 * from their onset frame until the state ends.
 */
export function getSkeletonModePose(
  state: Parameters<typeof getSkeletonPose>[0],
  goodName?: string,
  holdUntilAttackEnd?: boolean,
): SkeletonPose | null {
  const action = actions.find((a) => {
    if (
      !a.actionStateIds.includes(state.actionStateId) ||
      !a.characterIds.includes(state.characterId)
    ) {
      return false;
    }
    if (!a.frames) return true;
    const rawFrame = state.actionFrameCounter + (a.counterOffset ?? 2);
    if (holdUntilAttackEnd) {
      return rawFrame >= a.frames[0];
    }
    let frame = rawFrame;
    if (a.loopFrames) frame = ((frame - 1) % a.loopFrames) + 1;
    return frame >= a.frames[0] && frame <= a.frames[1];
  });
  if (!action) return getSkeletonPose(state, goodName, holdUntilAttackEnd);
  return usesJapanese(state.characterId, goodName)
    ? action.japanese
    : action.pose;
}
