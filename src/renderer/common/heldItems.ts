import {
  ITKind,
  ItemLinkId,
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
  /** True when the game does not draw the holder's item right now. */
  hidden: boolean;
}

/**
 * Heavy items (nITWeightHeavy: Crate and Barrel) are carried overhead at
 * joint_itemheavy_id rather than in the hand. Remix heavy items are not
 * identifiable from the recorded kind, so they draw in the hand.
 */
export function isHeavyItem(item: ItemUpdate): boolean {
  return (
    item.linkId === ItemLinkId.Item &&
    (item.kind === ITKind.Crate || item.kind === ITKind.Barrel)
  );
}

/** Heavy items sit centred above the head, as a fraction of body height. */
const HEAVY_HEIGHT_FRACTION = 1.1;

// Action states in which the game hides the holder's item (the fighter is
// invisible or off-screen: is_invisible / itDisplayCheckItemVisible). Ids are
// the rmgr ActionStateId values (decomp nFTCommonStatus minus 16 here).
const ACTION_BARREL_CANNON = 61;
const ACTION_CAPTURE_WAIT_KIRBY = 174; // inside Kirby after inhale
const ACTION_CAPTURE_YOSHI = 177; // being swallowed by Yoshi
const ACTION_YOSHI_EGG = 178;

export function isItemHiddenAction(actionStateId: number): boolean {
  return (
    actionStateId === ACTION_BARREL_CANNON ||
    actionStateId === ACTION_CAPTURE_WAIT_KIRBY ||
    actionStateId === ACTION_CAPTURE_YOSHI ||
    actionStateId === ACTION_YOSHI_EGG
  );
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
  const heavy = isHeavyItem(item);
  return {
    x: heavy
      ? state.positionX
      : state.positionX + dir * (size.width / 2) * HAND_FORWARD_HALF_WIDTHS,
    y:
      state.positionY +
      height * (heavy ? HEAVY_HEIGHT_FRACTION : HAND_HEIGHT_FRACTION),
    facingRight: dir > 0,
    holderPort,
    hidden: isItemHiddenAction(state.actionStateId),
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

/** Whether to draw Link's synthetic special for this state on this replay. */
export function shouldDrawLinkSpecial(
  specialType: "spin_attack" | "bomb" | null,
  replay: Replay | null | undefined,
): boolean {
  if (!specialType) return false;
  return specialType !== "bomb" || shouldDrawSyntheticHeldItem(replay);
}
