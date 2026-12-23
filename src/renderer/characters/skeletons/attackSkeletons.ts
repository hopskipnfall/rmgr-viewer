/**
 * One recognisable pose per attack, shown in skeleton mode while the attack's hitbox is out: from
 * its first active frame to its last, through any gap between hits. Joints are written as in
 * idleSkeletons.ts. attacks/ has one file for each of the twelve original fighters.
 *
 * Frames are frames of the move's animation, 1-based: frame 1 is the animation's start (the
 * game's frame 0), so a hitbox created by the script's sixth update is "frame 6". Entering most
 * attacks already steps the animation once more, so a replay's actionFrameCounter 0 is animation
 * frame 2. The dash and ledge attacks don't take that extra step, and neither does the loop of a
 * rapid jab, so their counter 0 is animation frame 1 (counterOffset).
 *
 * An entry covers a fighter and those of Smash Remix's polygon, E and J versions whose pose and
 * timing match. Damage and knockback are not all the same. Where the Japanese model is another
 * size, the entry has its pose as well (jpJoints).
 */
import { DK_ATTACKS } from "./attacks/donkeyKong.js";
import { FALCON_ATTACKS } from "./attacks/captainFalcon.js";
import { FOX_ATTACKS } from "./attacks/fox.js";
import { JIGGLYPUFF_ATTACKS } from "./attacks/jigglypuff.js";
import { KIRBY_ATTACKS } from "./attacks/kirby.js";
import { LINK_ATTACKS } from "./attacks/link.js";
import { LUIGI_ATTACKS } from "./attacks/luigi.js";
import { MARIO_ATTACKS } from "./attacks/mario.js";
import { NESS_ATTACKS } from "./attacks/ness.js";
import { PIKACHU_ATTACKS } from "./attacks/pikachu.js";
import { SAMUS_ATTACKS } from "./attacks/samus.js";
import { YOSHI_ATTACKS } from "./attacks/yoshi.js";

export interface AttackSkeleton {
  /** The fighters that share this move's pose and timing. */
  readonly characterIds: readonly number[];
  readonly actionStateId: number;
  /** First and last animation frame with a hitbox out. */
  readonly firstActiveFrame: number;
  readonly lastActiveFrame: number;
  /** The animation frame the pose is taken from. */
  readonly poseFrame: number;
  /** The animation frame at the replay's actionFrameCounter 0, if not 2. */
  readonly counterOffset?: 1;
  /**
   * For a move that repeats while its action lasts, the length of one round in frames. The frames
   * above are those of a round, and the actionFrameCounter runs on from round to round.
   */
  readonly loopFrames?: number;
  /**
   * Names of the joints, in order. They begin with those of these fighters' standing pose in
   * idleSkeletons.ts, and a weapon the standing pose lacks comes after them.
   */
  readonly jointNames: string;
  readonly joints: string;
  /** The pose with the Japanese model, where it differs. */
  readonly jpJoints?: string;
}

/** In the game's order of fighters. */
export const ATTACK_SKELETONS: readonly AttackSkeleton[] = [
  ...MARIO_ATTACKS,
  ...FOX_ATTACKS,
  ...DK_ATTACKS,
  ...SAMUS_ATTACKS,
  ...LUIGI_ATTACKS,
  ...LINK_ATTACKS,
  ...YOSHI_ATTACKS,
  ...FALCON_ATTACKS,
  ...KIRBY_ATTACKS,
  ...PIKACHU_ATTACKS,
  ...JIGGLYPUFF_ATTACKS,
  ...NESS_ATTACKS,
];
