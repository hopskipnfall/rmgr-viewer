import type { PortIndex, Replay, StateFrame } from "@hopskipnfall/rmgr";
import { getPlaybackFrame } from "./playbackTimeline.js";

/**
 * Fighters' entrances before GO. The game hides each one until its turn. It then clears the
 * fighter's facing and moves the tracked position along with whatever brings the fighter in, as
 * far as 5000 units away, before putting it back on its starting spot.
 */

/** Waiting, invisible, for its turn to enter. */
const ENTRY_WAIT = 0x05;
const IDLE = 0x0a;

/** Frames a fighter takes to pop up. */
const POP_FRAMES = 16;

export type Entrance =
  | { readonly phase: "waiting" }
  | {
      readonly phase: "entering";
      /** The fighter standing on its starting spot, facing the way it will start. */
      readonly state: StateFrame;
      /** Frames since its turn came. */
      readonly age: number;
    };

/** The entrance a fighter is making, or null once it has made it. */
export function entranceAt(
  replay: Replay,
  index: number,
  port: PortIndex,
): Entrance | null {
  const stateAt = (i: number) =>
    getPlaybackFrame(replay, i)?.ports[port]?.state;
  const state = stateAt(index);
  if (!state) return null;
  if (state.actionStateId === ENTRY_WAIT) return { phase: "waiting" };
  // Only an entrance leaves a fighter facing neither way, which the type doesn't allow for.
  if ((state.facingDirection as number) !== 0) return null;

  for (let age = 0; ; age++) {
    const before = stateAt(index - age - 1);
    if (!before) return { phase: "waiting" };
    if ((before.facingDirection as number) !== 0) {
      return {
        phase: "entering",
        state: {
          ...state,
          positionX: before.positionX,
          positionY: before.positionY,
          facingDirection: before.facingDirection,
          actionStateId: IDLE,
          actionFrameCounter: 0,
        },
        age,
      };
    }
  }
}

/** The fighter's height while popping up, 1 being full: a little past it, then back. */
export function entrancePop(age: number): number {
  const t = Math.min(1, (age + 1) / POP_FRAMES);
  const overshoot = 1.7;
  return 1 + (overshoot + 1) * (t - 1) ** 3 + overshoot * (t - 1) ** 2;
}
