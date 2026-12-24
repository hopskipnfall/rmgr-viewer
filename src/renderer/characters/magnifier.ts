/**
 * The game's magnifying glass for off-screen fighters (ssb-decomp-re:
 * ft/ftdisplaymain.c, if/ifcommon.c, gm/gmcamera.c): a bubble on the edge of
 * the view, styled like the stage theme's platforms, with a pointer toward the
 * fighter carrying a dot of the player's colour.
 *
 * Differences from the game:
 * - Inside is a second camera on the world around the fighter: background,
 *   blast zone, stage, everyone nearby and their effects. The game shows the
 *   fighter alone on a plain colour.
 * - "Off screen" means outside the whole canvas, which is often wider than the
 *   game's 15:11 picture, so nobody already visible gets a bubble.
 * - The fighter's normal drawing in the world is left alone (the game skips
 *   it): attacks and projectiles reaching into view are useful here.
 * - No side chevrons or warning sound.
 */

import { Camera } from "../../camera.js";
import { characterSize } from "../../../packages/smash-analysis/src/index.js";
import { addPaletteStops, platformPalette } from "../common/platformPalette.js";
import type { BackgroundTheme } from "../common/themes.js";
import {
  CAM_OFFSET_Y,
  DEFAULT_CAM_OFFSET_Y,
} from "../../originalCameraData.js";

/** The game's picture, in its own pixels. */
const GAME_WIDTH = 300;
const GAME_HEIGHT = 220;

/** The bubble points at this far above the feet. */
const LOOK_HEIGHT = 300;
/** World units across the inside of the bubble (the game's own is 900). */
export const LENS_SPAN = 1400;
const MAX_SCALE = 3;
/** The most background the window shows, as a share of the canvas. */
const MAX_PATCH = 0.3;

/**
 * States in which the game draws no bubble: dead, out of stocks, entry and
 * rebirth (0x00-0x09), and those where the fighter is invisible (in a barrel
 * or pipe, inside Kirby or spat out as a star, or in Yoshi's egg).
 */
const SUPPRESSED_STATES: ReadonlySet<number> = new Set([
  0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x3d, 0x3f, 0xae,
  0xaf, 0xb0, 0xb2,
]);

export interface MagnifierFighter {
  readonly positionX: number;
  readonly positionY: number;
  readonly characterId: number;
  readonly actionStateId: number;
  readonly stocksRemaining: number;
}

/** Where to draw one bubble, in canvas pixels. */
export interface MagnifierLayout {
  readonly x: number;
  readonly y: number;
  /** Outer edge of the ring. */
  readonly radius: number;
  /** The window the fighter shows through. */
  readonly innerRadius: number;
  /** Direction of the pointer, radians, canvas coordinates (Y down). */
  readonly angle: number;
  /** Pointer tip and base distance from the centre, and base half-width. */
  readonly tip: number;
  readonly base: number;
  readonly halfWidth: number;
  /** The world point at the middle of the window: the fighter's body. */
  readonly lensX: number;
  readonly lensY: number;
}

/**
 * The bubble for a fighter on this frame, or null if the fighter is in view or
 * the game wouldn't show one. A function of the fighter and the camera only.
 */
export function computeMagnifier(
  camera: Camera,
  canvasWidth: number,
  canvasHeight: number,
  fighter: MagnifierFighter,
  goodName?: string,
): MagnifierLayout | null {
  if (
    SUPPRESSED_STATES.has(fighter.actionStateId) ||
    fighter.stocksRemaining < 0
  ) {
    return null;
  }

  // The game tests a point above the feet, pulled toward where it's looking.
  const offset = CAM_OFFSET_Y[fighter.characterId] ?? DEFAULT_CAM_OFFSET_Y;
  const center = camera.screenToWorld(canvasWidth / 2, canvasHeight / 2);
  let testX = fighter.positionX;
  let testY = fighter.positionY + offset;
  const distance = Math.hypot(center.x - testX, center.y - testY);
  if (distance > offset) {
    testX += ((center.x - testX) / distance) * offset;
    testY += ((center.y - testY) / distance) * offset;
  }
  const test = camera.worldToScreen(testX, testY);
  if (
    test.x >= 0 &&
    test.x <= canvasWidth &&
    test.y >= 0 &&
    test.y <= canvasHeight
  ) {
    return null;
  }

  // Canvas pixels per game pixel.
  const unit = Math.min(canvasWidth / GAME_WIDTH, canvasHeight / GAME_HEIGHT);
  // The game shrinks the bubble as its camera backs away; in canvas terms,
  // with the number of pixels a world unit covers.
  const scale = Math.min(
    MAX_SCALE,
    ((100 / 3) * camera.worldLengthToScreen(1)) / unit,
  );
  const px = scale * unit;

  const look = camera.worldToScreen(
    fighter.positionX,
    fighter.positionY + LOOK_HEIGHT,
  );
  const dx = look.x - canvasWidth / 2;
  const dy = look.y - canvasHeight / 2;
  // The centre is where the ray toward the fighter meets an inset rectangle.
  const insetX = canvasWidth / 2 - (20 * scale + 5) * unit;
  const insetY = canvasHeight / 2 - 20 * px;
  const reach = Math.min(
    dx === 0 ? Infinity : insetX / Math.abs(dx),
    dy === 0 ? Infinity : insetY / Math.abs(dy),
  );
  const k = Number.isFinite(reach) ? reach : 0;

  return {
    x: canvasWidth / 2 + dx * k,
    y: canvasHeight / 2 + dy * k,
    radius: 11 * px,
    innerRadius: 9 * px,
    angle: Math.atan2(dy, dx),
    tip: 20 * px,
    base: 13 * px,
    halfWidth: 3 * px,
    lensX: fighter.positionX,
    lensY:
      fighter.positionY +
      characterSize(fighter.characterId, goodName).height / 2,
  };
}

/**
 * The square of the main view's background to show behind a bubble: what's
 * there around the fighter, or, the fighter being off screen, the nearest of
 * the picture to them. It covers the same ground as the window, within reason.
 */
export function lensPatch(
  camera: Camera,
  canvasWidth: number,
  canvasHeight: number,
  layout: MagnifierLayout,
): { x: number; y: number; side: number } {
  const side = Math.min(
    camera.worldLengthToScreen(LENS_SPAN),
    MAX_PATCH * Math.min(canvasWidth, canvasHeight),
  );
  const at = camera.worldToScreen(layout.lensX, layout.lensY);
  const inside = (v: number, length: number) =>
    Math.min(Math.max(v - side / 2, 0), length - side);
  return {
    x: inside(at.x, canvasWidth),
    y: inside(at.y, canvasHeight),
    side,
  };
}

export interface MagnifierStyle {
  theme: BackgroundTheme;
  isLight: boolean;
  /** Whose bubble it is: a dot in the pointer. */
  playerColor: string;
}

/**
 * Draws one bubble, made like the theme's platforms: two gradient bands either
 * side of a bright core. `drawView` draws the world through the camera it's
 * given, on a `size` square, on a context already clipped and moved to the
 * window.
 */
export function drawMagnifier(
  ctx: CanvasRenderingContext2D,
  layout: MagnifierLayout,
  { theme, isLight, playerColor }: MagnifierStyle,
  drawView: (lensCamera: Camera, size: number) => void,
): void {
  const { x, y, radius, innerRadius, angle, tip, base, halfWidth } = layout;
  const palette = platformPalette(theme, isLight);
  const outline = isLight ? "rgba(15, 23, 42, 0.45)" : "rgba(0, 0, 0, 0.6)";
  const rim = Math.max(1.5, radius * 0.04);
  // Stroked, not stacked discs: the pixels inside are the lens's to fill.
  const ring = (from: number, to: number, style: string | CanvasGradient) => {
    ctx.beginPath();
    ctx.arc(x, y, (from + to) / 2, 0, Math.PI * 2);
    ctx.strokeStyle = style;
    ctx.lineWidth = to - from;
    ctx.stroke();
  };

  ctx.save();
  // Across the ring and pointer alike, so they read as one object.
  const gradient = ctx.createLinearGradient(
    x - radius,
    y - radius,
    x + radius,
    y + radius,
  );
  addPaletteStops(gradient, palette);

  const band = (radius - innerRadius) / 3;
  // Each band reaches a little under its neighbour, leaving no seams.
  ring(radius - 0.5, radius + rim, outline);
  ring(innerRadius - 0.5, innerRadius + band + 0.5, gradient);
  ring(radius - band, radius, gradient);
  ring(radius - 2 * band - 0.25, radius - band + 0.25, palette.core);

  const size = innerRadius * 2;
  const lens = new Camera(size, size);
  lens.showRect({
    centerX: layout.lensX,
    centerY: layout.lensY,
    width: LENS_SPAN,
    height: LENS_SPAN,
  });
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, innerRadius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x - innerRadius, y - innerRadius);
  drawView(lens, size);
  ctx.restore();

  // Unrotated points, so the gradient lines up with the ring's.
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const point = (along: number, across: number) => ({
    x: x + along * cos - across * sin,
    y: y + along * sin + across * cos,
  });
  const triangle = (
    tipAt: number,
    baseAt: number,
    half: number,
  ): { x: number; y: number }[] => [
    point(tipAt, 0),
    point(baseAt, half),
    point(baseAt, -half),
  ];
  const trace = ([first, second, third]: { x: number; y: number }[]) => {
    ctx.beginPath();
    ctx.moveTo(first!.x, first!.y);
    ctx.lineTo(second!.x, second!.y);
    ctx.lineTo(third!.x, third!.y);
    ctx.closePath();
  };
  const length = tip - base;

  ctx.lineJoin = "round";
  trace(triangle(tip, base, halfWidth));
  ctx.strokeStyle = outline;
  ctx.lineWidth = rim * 4;
  ctx.stroke();
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = palette.core;
  ctx.lineWidth = rim;
  ctx.stroke();
  const dot = point(base + length * 0.34, 0);
  ctx.beginPath();
  ctx.arc(dot.x, dot.y, halfWidth * 0.3, 0, Math.PI * 2);
  ctx.strokeStyle = outline;
  ctx.lineWidth = rim * 2;
  ctx.stroke();
  ctx.fillStyle = playerColor;
  ctx.fill();
  ctx.restore();
}
