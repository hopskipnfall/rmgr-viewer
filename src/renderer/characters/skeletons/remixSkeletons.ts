/**
 * Poses of Smash Remix's own fighters for skeleton mode, the counterpart of attackSkeletons.ts and
 * actionSkeletons.ts, read from Smash Remix 2.0.1: each fighter's own action states,
 * animations, move scripts and hitbox timings. The rules are the same as there. Also theirs:
 *
 * - Frames are the move's own, one per game frame. Where a move's script changes its speed,
 *   they are not the animation's frames.
 * - A pose lists only "x,y" per joint: the joints, their parents and sides are those of the
 *   fighter's standing skeleton (idleSkeletons.ts), so weapons it lacks are not drawn.
 * - A projectile's pose shows from the frame it appears for 17 frames or so, or to the end.
 * - A polygon shares its fighter's pose where animation, hitboxes and joints agree. Polygons
 *   have no specials.
 * - The poses of movement/remix/ (moving, shielding, being launched and being thrown) follow
 *   actionSkeletons.ts. A polygon has them only where it stands exactly like its fighter.
 *
 * The Piano (0x36) has no skeleton.
 */

import { FALCO } from "./remix/falco.js";
import { GANONDORF } from "./remix/ganondorf.js";
import { YOUNG_LINK } from "./remix/youngLink.js";
import { DR_MARIO } from "./remix/drMario.js";
import { WARIO } from "./remix/wario.js";
import { DARK_SAMUS } from "./remix/darkSamus.js";
import { LUCAS } from "./remix/lucas.js";
import { BOWSER } from "./remix/bowser.js";
import { GIGA_BOWSER } from "./remix/gigaBowser.js";
import { WOLF } from "./remix/wolf.js";
import { CONKER } from "./remix/conker.js";
import { MEWTWO } from "./remix/mewtwo.js";
import { MARTH } from "./remix/marth.js";
import { SONIC } from "./remix/sonic.js";
import { SANDBAG } from "./remix/sandbag.js";
import { SUPER_SONIC } from "./remix/superSonic.js";
import { SHEIK } from "./remix/sheik.js";
import { MARINA } from "./remix/marina.js";
import { KING_DEDEDE } from "./remix/kingDedede.js";
import { GOEMON } from "./remix/goemon.js";
import { PEPPY } from "./remix/peppy.js";
import { SLIPPY } from "./remix/slippy.js";
import { BANJO } from "./remix/banjo.js";
import { METAL_LUIGI } from "./remix/metalLuigi.js";
import { EBISUMARU } from "./remix/ebisumaru.js";
import { DRAGON_KING } from "./remix/dragonKing.js";
import { CRASH } from "./remix/crash.js";
import { PEACH } from "./remix/peach.js";
import { ROY } from "./remix/roy.js";
import { DR_LUIGI } from "./remix/drLuigi.js";
import { LANKY } from "./remix/lanky.js";
import { FALCO_MOVEMENT } from "./movement/remix/falco.js";
import { GANONDORF_MOVEMENT } from "./movement/remix/ganondorf.js";
import { YOUNG_LINK_MOVEMENT } from "./movement/remix/youngLink.js";
import { DR_MARIO_MOVEMENT } from "./movement/remix/drMario.js";
import { WARIO_MOVEMENT } from "./movement/remix/wario.js";
import { DARK_SAMUS_MOVEMENT } from "./movement/remix/darkSamus.js";
import { LUCAS_MOVEMENT } from "./movement/remix/lucas.js";
import { BOWSER_MOVEMENT } from "./movement/remix/bowser.js";
import { GIGA_BOWSER_MOVEMENT } from "./movement/remix/gigaBowser.js";
import { WOLF_MOVEMENT } from "./movement/remix/wolf.js";
import { CONKER_MOVEMENT } from "./movement/remix/conker.js";
import { MEWTWO_MOVEMENT } from "./movement/remix/mewtwo.js";
import { MARTH_MOVEMENT } from "./movement/remix/marth.js";
import { SONIC_MOVEMENT } from "./movement/remix/sonic.js";
import { SANDBAG_MOVEMENT } from "./movement/remix/sandbag.js";
import { SUPER_SONIC_MOVEMENT } from "./movement/remix/superSonic.js";
import { SHEIK_MOVEMENT } from "./movement/remix/sheik.js";
import { MARINA_MOVEMENT } from "./movement/remix/marina.js";
import { KING_DEDEDE_MOVEMENT } from "./movement/remix/kingDedede.js";
import { GOEMON_MOVEMENT } from "./movement/remix/goemon.js";
import { PEPPY_MOVEMENT } from "./movement/remix/peppy.js";
import { SLIPPY_MOVEMENT } from "./movement/remix/slippy.js";
import { BANJO_MOVEMENT } from "./movement/remix/banjo.js";
import { METAL_LUIGI_MOVEMENT } from "./movement/remix/metalLuigi.js";
import { EBISUMARU_MOVEMENT } from "./movement/remix/ebisumaru.js";
import { DRAGON_KING_MOVEMENT } from "./movement/remix/dragonKing.js";
import { CRASH_MOVEMENT } from "./movement/remix/crash.js";
import { PEACH_MOVEMENT } from "./movement/remix/peach.js";
import { ROY_MOVEMENT } from "./movement/remix/roy.js";
import { DR_LUIGI_MOVEMENT } from "./movement/remix/drLuigi.js";
import { LANKY_MOVEMENT } from "./movement/remix/lanky.js";

export interface RemixPose {
  readonly characterIds: readonly number[];
  readonly actionStateIds: readonly number[];
  /**
   * The first and last frame (1-based) the pose is shown on. An action without them shows it
   * for the whole action; every attack has them.
   */
  readonly frames?: readonly [first: number, last: number];
  /** The frame the pose was taken from. */
  readonly poseFrame: number;
  /** As in AttackSkeleton: frame = actionFrameCounter + counterOffset, else + 2. */
  readonly counterOffset?: 1;
  /** A rapid jab's cycle: frames repeat this often within the action. */
  readonly loopFrames?: number;
  /** "x,y" per joint of the standing skeleton, in its order, ";"-separated. */
  readonly joints: string;
}

export interface RemixPoses {
  readonly attacks: readonly RemixPose[];
  readonly actions: readonly RemixPose[];
}

const FIGHTERS: readonly RemixPoses[] = [
  FALCO,
  GANONDORF,
  YOUNG_LINK,
  DR_MARIO,
  WARIO,
  DARK_SAMUS,
  LUCAS,
  BOWSER,
  GIGA_BOWSER,
  WOLF,
  CONKER,
  MEWTWO,
  MARTH,
  SONIC,
  SANDBAG,
  SUPER_SONIC,
  SHEIK,
  MARINA,
  KING_DEDEDE,
  GOEMON,
  PEPPY,
  SLIPPY,
  BANJO,
  METAL_LUIGI,
  EBISUMARU,
  DRAGON_KING,
  CRASH,
  PEACH,
  ROY,
  DR_LUIGI,
  LANKY,
];

export const REMIX_ATTACK_SKELETONS = FIGHTERS.flatMap((f) => f.attacks);
/** Moving, shielding, being launched and being thrown (movement/remix/). */
const MOVEMENT: readonly RemixPose[] = [
  ...FALCO_MOVEMENT,
  ...GANONDORF_MOVEMENT,
  ...YOUNG_LINK_MOVEMENT,
  ...DR_MARIO_MOVEMENT,
  ...WARIO_MOVEMENT,
  ...DARK_SAMUS_MOVEMENT,
  ...LUCAS_MOVEMENT,
  ...BOWSER_MOVEMENT,
  ...GIGA_BOWSER_MOVEMENT,
  ...WOLF_MOVEMENT,
  ...CONKER_MOVEMENT,
  ...MEWTWO_MOVEMENT,
  ...MARTH_MOVEMENT,
  ...SONIC_MOVEMENT,
  ...SANDBAG_MOVEMENT,
  ...SUPER_SONIC_MOVEMENT,
  ...SHEIK_MOVEMENT,
  ...MARINA_MOVEMENT,
  ...KING_DEDEDE_MOVEMENT,
  ...GOEMON_MOVEMENT,
  ...PEPPY_MOVEMENT,
  ...SLIPPY_MOVEMENT,
  ...BANJO_MOVEMENT,
  ...METAL_LUIGI_MOVEMENT,
  ...EBISUMARU_MOVEMENT,
  ...DRAGON_KING_MOVEMENT,
  ...CRASH_MOVEMENT,
  ...PEACH_MOVEMENT,
  ...ROY_MOVEMENT,
  ...DR_LUIGI_MOVEMENT,
  ...LANKY_MOVEMENT,
];

export const REMIX_ACTION_SKELETONS = [
  ...FIGHTERS.flatMap((f) => f.actions),
  ...MOVEMENT,
];
