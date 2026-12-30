import type { PortIndex, Replay } from "@hopskipnfall/rmgr";
import { getPlaybackFrame } from "../../playbackTimeline.js";
import { isPikachuCharacter } from "../common/index.js";

/**
 * How far a launched fighter's whole body is turned. The poses (skeletons/) hold the limbs still
 * with the body level, since the game turns the body all through these states. Being launched
 * straight up (0x36) is left still: the game turns the body on two axes at once, which a flat
 * drawing can't follow.
 */

/** Launched rolling, head first. */
const DAMAGE_FLY_ROLL = 0x37;
const TUMBLE = 0x39;

/** Frames the tumble animation takes to turn once, head backward: within one for most fighters. */
const TUMBLE_TURN_FRAMES = 29;
const PIKACHU_TUMBLE_TURN_FRAMES = 21;

/** Hitlag holds a fighter still for no longer than this before a launch moves it. */
const LONGEST_HITLAG = 40;

/**
 * The way the fighter is moving, measured from its positions: the recorded velocity leaves out
 * knockback. While hitlag holds it still, this is the way it is about to go.
 */
function movement(
  replay: Replay,
  frameIndex: number,
  port: PortIndex,
): { x: number; y: number } | null {
  for (let i = frameIndex; i <= frameIndex + LONGEST_HITLAG; i++) {
    const state = getPlaybackFrame(replay, i)?.ports[port]?.state;
    const before = getPlaybackFrame(replay, i - 1)?.ports[port]?.state;
    if (!state || !before) return null;
    if (i > frameIndex && state.actionStateId !== DAMAGE_FLY_ROLL) return null;
    const x = state.positionX - before.positionX;
    const y = state.positionY - before.positionY;
    if (Math.hypot(x, y) > 0.01) return { x, y };
  }
  return null;
}

/** Radians to turn the body by on screen, clockwise. */
export function launchedBodyTurn(
  post: {
    readonly characterId: number;
    readonly actionStateId: number;
    readonly actionFrameCounter: number;
    readonly facingDirection: 1 | -1;
  },
  port: PortIndex,
  replay?: Replay | null,
  frameIndex?: number,
): number {
  switch (post.actionStateId) {
    case TUMBLE:
      return (
        (-post.facingDirection * post.actionFrameCounter * 2 * Math.PI) /
        (isPikachuCharacter(post.characterId)
          ? PIKACHU_TUMBLE_TURN_FRAMES
          : TUMBLE_TURN_FRAMES)
      );
    case DAMAGE_FLY_ROLL: {
      if (!replay || frameIndex === undefined) return 0;
      const moved = movement(replay, frameIndex, port);
      return moved ? Math.atan2(moved.x, moved.y) : 0;
    }
    default:
      return 0;
  }
}
