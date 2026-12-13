import {
  isItemHeld,
  type Frame,
  type ItemUpdate,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";
import { characterSize } from "../../characterSizes.js";
import { isCrouchState } from "./actionStates.js";

/**
 * Where a held item sits: the holder's hand in world coordinates (Y up),
 * plus the holder's facing so directional shapes can mirror.
 */
export interface HeldItemPlacement {
  x: number;
  y: number;
  facingRight: boolean;
  holderPort: PortIndex;
}

/** How far in front of the holder's centerline the hand sits, in half-widths. */
const HAND_FORWARD_HALF_WIDTHS = 1.3;
/** Hand height above the holder's feet, as a fraction of body height. */
const HAND_HEIGHT_FRACTION = 0.72;

/**
 * Placement for an item with `holderPort` set, taken from the holder's
 * position in `frame`. `null` when the item is not held, or the holder has no
 * state in this frame. A held item's own `positionX/Y` are a constant model
 * offset (RMGR_SPEC §5.3), never world coordinates, so they are not used.
 */
export function getHeldItemPlacement(
  item: ItemUpdate,
  frame: Frame | undefined,
): HeldItemPlacement | null {
  if (!isItemHeld(item) || !frame) return null;
  const holderPort = item.holderPort as PortIndex;
  const state = frame.ports[holderPort]?.state;
  if (!state) return null;
  const size = characterSize(state.characterId);
  const height = size.height * (isCrouchState(state.actionStateId) ? 0.5 : 1);
  const dir = state.facingDirection >= 0 ? 1 : -1;
  return {
    x: state.positionX + dir * (size.width / 2) * HAND_FORWARD_HALF_WIDTHS,
    y: state.positionY + height * HAND_HEIGHT_FRACTION,
    facingRight: dir > 0,
    holderPort,
  };
}

/**
 * World position of an item for analytics and drawing: its recorded position
 * when free, the holder's hand when held, `null` when held but the holder is
 * missing from the frame (never the bogus held-model offset).
 */
export function getItemWorldPosition(
  item: ItemUpdate,
  frame: Frame | undefined,
): { x: number; y: number } | null {
  if (!isItemHeld(item)) return { x: item.positionX, y: item.positionY };
  const placement = getHeldItemPlacement(item, frame);
  return placement ? { x: placement.x, y: placement.y } : null;
}

/** True when `frame` records an item held by `port`. */
export function isPortHoldingItem(
  frame: Frame | undefined,
  port: PortIndex,
): boolean {
  return (frame?.items ?? []).some(
    (it) => isItemHeld(it) && it.holderPort === port,
  );
}

/**
 * Whether the character renderer should draw its own approximation of a held
 * item (Link's pulled bomb). On v7+ files the recorded held item is drawn
 * instead, so the approximation is suppressed to avoid a double bomb.
 */
export function shouldDrawSyntheticHeldItem(
  replay: Replay | null | undefined,
): boolean {
  return !replay?.hasItemHolderData;
}
