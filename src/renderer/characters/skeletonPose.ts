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
import {
  REMIX_ACTION_SKELETONS,
  REMIX_ATTACK_SKELETONS,
  type RemixPose,
} from "./skeletons/remixSkeletons.js";

/**
 * Which pose a fighter is in: the standing one (idleSkeletons.ts), or an attack's own
 * (attackSkeletons.ts) from the first to the last frame its hitbox is out, or Fox's while he
 * aims his blaster (foxBlaster.ts), or the pose of a ledge hang, grab, throw or special
 * (actionSkeletons.ts), or one of a Smash Remix fighter's own (remixSkeletons.ts). Replays record
 * position and facing, not joint rotations, so those are the only poses there are. Nothing here
 * draws: skeleton mode does that, and the original twelve fighters' art uses getArtPose.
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

/** An entry of any of the pose files, ready to look up. */
interface PoseEntry {
  readonly characterIds: readonly number[];
  readonly counterOffset?: number;
  readonly loopFrames?: number;
  /** Null for an action whose pose shows for the whole action. */
  readonly frames: SkeletonPose["activeFrames"];
  readonly pose: (japanese: boolean) => SkeletonPose;
}

/** Entries by action state, in the order given. */
type PoseTable = Map<number, PoseEntry[]>;

function add(table: PoseTable, actionStateId: number, entry: PoseEntry): void {
  const entries = table.get(actionStateId);
  if (entries) entries.push(entry);
  else table.set(actionStateId, [entry]);
}

/** An entry of the originals' files, whose joint lists are complete. */
function originalEntry(
  data: {
    readonly characterIds: readonly number[];
    readonly counterOffset?: number;
    readonly loopFrames?: number;
    readonly joints: string;
    readonly jpJoints?: string;
  },
  frames: SkeletonPose["activeFrames"],
): PoseEntry {
  const us = { joints: parseSkeleton(data.joints), activeFrames: frames };
  const jp = data.jpJoints
    ? { joints: parseSkeleton(data.jpJoints), activeFrames: frames }
    : us;
  const { characterIds, counterOffset, loopFrames } = data;
  return {
    characterIds,
    counterOffset,
    loopFrames,
    frames,
    pose: (japanese) => (japanese ? jp : us),
  };
}

/**
 * A Remix fighter's entry, which lists positions only: the rest is the standing skeleton's.
 * Read on first use, there being thousands.
 */
function remixEntry(data: RemixPose): PoseEntry {
  const frames = data.frames ?? null;
  let pose: SkeletonPose | undefined;
  const read = (): SkeletonPose => {
    // Every id of an entry has the same skeleton's joints and parents.
    const standing = getCharacterSkeleton(data.characterIds[0]!)!;
    const joints = data.joints.split(";").map((point, i) => {
      const [x, y] = point.split(",").map(Number);
      return { ...standing[i]!, x: x!, y: y! };
    });
    return { joints, activeFrames: frames };
  };
  const { characterIds, counterOffset, loopFrames } = data;
  return {
    characterIds,
    counterOffset,
    loopFrames,
    frames,
    pose: () => (pose ??= read()),
  };
}

const attacks: PoseTable = new Map();
for (const attack of [...ATTACK_SKELETONS, ...FOX_BLASTER_SKELETONS]) {
  const frames = [attack.firstActiveFrame, attack.lastActiveFrame] as const;
  add(attacks, attack.actionStateId, originalEntry(attack, frames));
}
const actions: PoseTable = new Map();
for (const action of ACTION_SKELETONS) {
  const entry = originalEntry(action, action.frames ?? null);
  for (const id of action.actionStateIds) add(actions, id, entry);
}
/** Smash Remix's own fighters', kept apart from the poses art is drawn in (see getArtPose). */
const remixPoses: PoseTable = new Map();
for (const data of [...REMIX_ACTION_SKELETONS, ...REMIX_ATTACK_SKELETONS]) {
  const entry = remixEntry(data);
  for (const id of data.actionStateIds) add(remixPoses, id, entry);
}

/** The move's frame number: the recorded counter is behind it (see attackSkeletons.ts). */
function moveFrame(entry: PoseEntry, actionFrameCounter: number): number {
  return actionFrameCounter + (entry.counterOffset ?? 2);
}

function inFrames(entry: PoseEntry, actionFrameCounter: number): boolean {
  if (!entry.frames) return true;
  let frame = moveFrame(entry, actionFrameCounter);
  if (entry.loopFrames) frame = ((frame - 1) % entry.loopFrames) + 1;
  return frame >= entry.frames[0] && frame <= entry.frames[1];
}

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
  const attack = attacks
    .get(state.actionStateId)
    ?.find(
      (a) =>
        a.characterIds.includes(state.characterId) &&
        (holdUntilAttackEnd
          ? moveFrame(a, state.actionFrameCounter) >= a.frames![0]
          : inFrames(a, state.actionFrameCounter)),
    );
  const joints = getCharacterSkeleton(state.characterId, goodName);
  const attacking = attack?.pose(usesJapanese(state.characterId, goodName));
  const pose = attacking ?? (joints ? { joints, activeFrames: null } : null);
  const gun = heldGun(state.characterId, state.actionStateId, !!attack);
  return pose && gun ? { ...pose, heldGun: gun } : pose;
}

function findPose(
  table: PoseTable,
  state: Parameters<typeof getSkeletonPose>[0],
  holdUntilAttackEnd?: boolean,
): PoseEntry | undefined {
  const entries = table
    .get(state.actionStateId)
    ?.filter((entry) => entry.characterIds.includes(state.characterId));
  return (
    entries?.find((entry) => inFrames(entry, state.actionFrameCounter)) ??
    // Between poses, or after the last one, holding keeps the first that has begun.
    (holdUntilAttackEnd
      ? entries?.find(
          (entry) =>
            moveFrame(entry, state.actionFrameCounter) >= entry.frames![0],
        )
      : undefined)
  );
}

/**
 * The 31 Smash Remix fighters whose custom vector art follows their real
 * skeletons and poses (excludes Mad Piano 0x36 and Remix polygons 0x4d..0x60).
 */
export const REMIX_ART_IDS: ReadonlySet<number> = new Set([
  0x1d, // Falco
  0x1e, // Ganondorf
  0x1f, // Young Link
  0x20, // Dr. Mario
  0x21, // Wario
  0x22, // Dark Samus
  0x26, // Lucas
  0x34, // Bowser
  0x35, // Giga Bowser
  0x37, // Wolf
  0x38, // Conker
  0x39, // Mewtwo
  0x3a, // Marth
  0x3b, // Sonic
  0x3c, // Sandbag
  0x3d, // Super Sonic
  0x3e, // Sheik
  0x3f, // Marina
  0x40, // King Dedede
  0x41, // Goemon
  0x42, // Peppy
  0x43, // Slippy
  0x44, // Banjo
  0x45, // Metal Luigi
  0x46, // Ebisumaru
  0x47, // Dragon King
  0x48, // Crash
  0x49, // Peach
  0x4a, // Roy
  0x4b, // Dr. Luigi
  0x4c, // Lanky Kong
]);

/** Whether a fighter has a custom art pose for this action state on any frame. */
export function hasArtPoseForState(
  characterId: number,
  actionStateId: number,
): boolean {
  if (
    REMIX_ART_IDS.has(characterId) &&
    remixPoses
      .get(actionStateId)
      ?.some((entry) => entry.characterIds.includes(characterId))
  ) {
    return true;
  }
  return (
    Boolean(
      attacks
        .get(actionStateId)
        ?.some((entry) => entry.characterIds.includes(characterId)),
    ) ||
    Boolean(
      actions
        .get(actionStateId)
        ?.some((entry) => entry.characterIds.includes(characterId)),
    )
  );
}

/**
 * The pose the fighters' art is drawn in: the 31 Smash Remix fighters' poses
 * (remixSkeletons.ts), plus the original twelve fighters' ledge hang, grab,
 * throw, special, attack and Fox blaster poses, falling back to standing.
 * When holdUntilAttackEnd is true, both attacks and windowed action poses
 * (grabs, specials) hold from their onset frame until the state ends.
 *
 * Remix polygons (0x4d..0x60) remain on standing art.
 */
export function getArtPose(
  state: Parameters<typeof getSkeletonPose>[0],
  goodName?: string,
  holdUntilAttackEnd?: boolean,
): SkeletonPose | null {
  if (REMIX_ART_IDS.has(state.characterId)) {
    const remix = findPose(remixPoses, state, holdUntilAttackEnd);
    if (remix) return remix.pose(false);
  }
  const action = findPose(actions, state, holdUntilAttackEnd);
  if (!action) return getSkeletonPose(state, goodName, holdUntilAttackEnd);
  return action.pose(usesJapanese(state.characterId, goodName));
}

/** The pose skeleton mode draws: a Remix fighter's own (remixSkeletons.ts), else as getArtPose. */
export function getSkeletonModePose(
  state: Parameters<typeof getSkeletonPose>[0],
  goodName?: string,
  holdUntilAttackEnd?: boolean,
): SkeletonPose | null {
  return (
    findPose(remixPoses, state, holdUntilAttackEnd)?.pose(false) ??
    getArtPose(state, goodName, holdUntilAttackEnd)
  );
}
