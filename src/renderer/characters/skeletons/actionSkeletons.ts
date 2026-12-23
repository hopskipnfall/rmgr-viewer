/**
 * Still poses for actions other than attacks, shown in skeleton mode only: the ledge hang, grabs,
 * throws, being held and specials. Joints and frame numbering are as in attackSkeletons.ts.
 * actions/ has one file for each of the twelve original fighters.
 *
 * A special with a hitbox, or a grab, shows its pose from the first frame that is out to the last.
 * Throws show it for the whole action, and so does most of what has no hitbox.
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
];
