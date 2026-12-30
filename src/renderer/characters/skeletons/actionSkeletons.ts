/**
 * Still poses for actions other than attacks: the ledge hang, grabs, throws, being held and
 * specials, and moving (dashing, running, turning, jumping, falling, landing, crouching, teetering), clanging,
 * shielding, rolling, teching, being launched and being thrown. Joints and frame numbering are as
 * in attackSkeletons.ts. actions/ and movement/ each have one file for each of the twelve original
 * fighters.
 *
 * A special with a hitbox, or a grab, shows its pose from the first frame that is out to the last.
 * Throws show it for the whole action, and so does most of what has no hitbox. Running alternates
 * two strides over the animation's length, and turning at a run changes pose where the facing flips.
 *
 * Poses are in the replay's recorded facing. Turning the body as a whole that the game does in code,
 * or that carries on through an action, is left out: launched straight up or rolling, and tumbling,
 * are drawn with the hips' pitch level.
 */
import type { AttackSkeleton } from "./attackSkeletons.js";
import { DK_ACTIONS } from "./actions/donkeyKong.js";
import { FALCON_ACTIONS } from "./actions/captainFalcon.js";
import { FOX_ACTIONS } from "./actions/fox.js";
import { JIGGLYPUFF_ACTIONS } from "./actions/jigglypuff.js";
import { KIRBY_ACTIONS } from "./actions/kirby.js";
import { LINK_ACTIONS } from "./actions/link.js";
import { LUIGI_ACTIONS } from "./actions/luigi.js";
import { MARIO_ACTIONS } from "./actions/mario.js";
import { NESS_ACTIONS } from "./actions/ness.js";
import { PIKACHU_ACTIONS } from "./actions/pikachu.js";
import { SAMUS_ACTIONS } from "./actions/samus.js";
import { YOSHI_ACTIONS } from "./actions/yoshi.js";
import { MARIO_MOVEMENT } from "./movement/mario.js";
import { FOX_MOVEMENT } from "./movement/fox.js";
import { DK_MOVEMENT } from "./movement/donkeyKong.js";
import { SAMUS_MOVEMENT } from "./movement/samus.js";
import { LUIGI_MOVEMENT } from "./movement/luigi.js";
import { LINK_MOVEMENT } from "./movement/link.js";
import { YOSHI_MOVEMENT } from "./movement/yoshi.js";
import { FALCON_MOVEMENT } from "./movement/captainFalcon.js";
import { KIRBY_MOVEMENT } from "./movement/kirby.js";
import { PIKACHU_MOVEMENT } from "./movement/pikachu.js";
import { JIGGLYPUFF_MOVEMENT } from "./movement/jigglypuff.js";
import { NESS_MOVEMENT } from "./movement/ness.js";

export interface ActionSkeleton extends Pick<
  AttackSkeleton,
  | "characterIds"
  | "counterOffset"
  | "poseFrame"
  | "loopFrames"
  | "jointNames"
  | "joints"
  | "jpJoints"
> {
  /** The states that share the pose and the frames it shows on. */
  readonly actionStateIds: readonly number[];
  /** First and last animation frame it shows on; absent for the whole action. */
  readonly frames?: readonly [first: number, last: number];
}

/** In the game's order of fighters. */
export const ACTION_SKELETONS: readonly ActionSkeleton[] = [
  ...MARIO_ACTIONS,
  ...FOX_ACTIONS,
  ...DK_ACTIONS,
  ...SAMUS_ACTIONS,
  ...LUIGI_ACTIONS,
  ...LINK_ACTIONS,
  ...YOSHI_ACTIONS,
  ...FALCON_ACTIONS,
  ...KIRBY_ACTIONS,
  ...PIKACHU_ACTIONS,
  ...JIGGLYPUFF_ACTIONS,
  ...NESS_ACTIONS,
  ...MARIO_MOVEMENT,
  ...FOX_MOVEMENT,
  ...DK_MOVEMENT,
  ...SAMUS_MOVEMENT,
  ...LUIGI_MOVEMENT,
  ...LINK_MOVEMENT,
  ...YOSHI_MOVEMENT,
  ...FALCON_MOVEMENT,
  ...KIRBY_MOVEMENT,
  ...PIKACHU_MOVEMENT,
  ...JIGGLYPUFF_MOVEMENT,
  ...NESS_MOVEMENT,
];
