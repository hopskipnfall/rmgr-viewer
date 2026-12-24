/** Sizes and durations used only for drawing. */

/**
 * Kill switch for the whole visualization (both the dot and the
 * ledge-strip highlight), since computeLedgeGrabCandidates() is the single
 * point both draw calls read from. Was temporarily false while a suspected
 * bug in the reach-offset distance was investigated (with the remix
 * agent) - confirmed resolved 2026-08-29, re-enabled.
 */
export const LEDGE_GRAB_VISUALIZATION_ENABLED = true;

/**
 * Radius of the ledge-grab check-point dot, in world units (not screen
 * pixels) - so it shrinks/grows with the camera the same way a character
 * marker does (camera.worldLengthToScreen()), instead of staying a fixed
 * pixel size that looks correct at one specific zoom level and wrong at
 * every other one (e.g. the more zoomed-out framing a narrower mobile
 * viewport needs).
 *
 * 70 was an uncalibrated first guess and rendered roughly 2x the size of
 * the original fixed-6px dot at a typical zoom level - this value is
 * chosen to land close to that original, already-reasonable size instead.
 */
export const LEDGE_GRAB_DOT_RADIUS_WORLD_UNITS = 30;

/**
 * Samus's Charge Shot radius in world units at full charge (scale 700 / 30 = 23.33).
 * Calibrated so a full charge shot has a radius of 130 world units (diameter = 260
 * world units, matching Samus's 256 world-unit height), with lower charges scaled
 * proportionally down to level 0 (~56 world units diameter).
 */
export const CHARGE_SHOT_FULL_CHARGE_RADIUS_WORLD = 130;

/**
 * Pixel-per-world-unit conversion factor for weapon and item markers.
 */
export const MARKER_TUNING_PX_PER_WORLD_UNIT = 0.38;

export const EXPLOSION_DURATION = 24;

export const EGG_EXPLOSION_DURATION = 22;
