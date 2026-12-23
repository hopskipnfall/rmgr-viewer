import type { Camera } from "../../../camera.js";
import type { BackgroundTheme } from "../../common/index.js";
import { drawGridBackground, type GridLayout } from "./gridBackground.js";
import { blurredAt, SCENERY_MARGIN } from "./blurredScenery.js";
import { drawMountainBackground } from "./mountainBackground.js";
import { drawBeachBackground } from "./beachBackground.js";
import { drawAutumnBackground } from "./autumnBackground.js";

export interface BackgroundBufferState {
  canvas?: HTMLCanvasElement;
  dirty: boolean;
  isLight?: boolean;
  /** The buffer blurred, by blur radius in pixels. */
  blurred?: Map<number, HTMLCanvasElement>;
}

export class BackgroundRenderer {
  private bufferState: BackgroundBufferState = { dirty: true };

  invalidateBuffer(): void {
    this.bufferState.dirty = true;
  }

  drawGridBackground(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    isLight: boolean,
    grid?: GridLayout,
  ): void {
    drawGridBackground(ctx, canvas, isLight, grid);
  }

  /**
   * Fills a `size` square at the origin with a soft copy of one square patch of
   * the scenic background as last drawn, given in canvas pixels.
   */
  drawSceneryPatch(
    ctx: CanvasRenderingContext2D,
    patch: { x: number; y: number; side: number },
    size: number,
  ): void {
    if (!this.bufferState.canvas) return;
    ctx.drawImage(
      blurredAt(this.bufferState, this.bufferState.canvas, 3),
      patch.x + SCENERY_MARGIN,
      patch.y + SCENERY_MARGIN,
      patch.side,
      patch.side,
      0,
      0,
      size,
      size,
    );
  }

  drawMountainBackground(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    isLight: boolean,
    camera?: Camera,
  ): void {
    drawMountainBackground(ctx, canvas, isLight, this.bufferState, camera);
  }

  drawBeachBackground(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    isLight: boolean,
    camera?: Camera,
  ): void {
    drawBeachBackground(ctx, canvas, isLight, this.bufferState, camera);
  }

  drawAutumnBackground(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    isLight: boolean,
    camera?: Camera,
  ): void {
    drawAutumnBackground(ctx, canvas, isLight, this.bufferState, camera);
  }

  drawBackground(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    theme: BackgroundTheme,
    isLight: boolean,
    camera?: Camera,
  ): void {
    if (theme === "grid") {
      this.drawGridBackground(ctx, canvas, isLight);
    } else if (theme === "beach") {
      this.drawBeachBackground(ctx, canvas, isLight, camera);
    } else if (theme === "autumn") {
      this.drawAutumnBackground(ctx, canvas, isLight, camera);
    } else {
      this.drawMountainBackground(ctx, canvas, isLight, camera);
    }
  }
}
