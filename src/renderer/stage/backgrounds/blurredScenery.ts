import type { Camera } from "../../../camera.js";
import type { BackgroundBufferState } from "./backgroundRenderer.js";

/** Spare pixels around the buffer, so blurring doesn't fade the edges. */
export const SCENERY_MARGIN = 32;

/** The scenery buffer blurred by `blurPx`, made once and then kept. */
export function blurredAt(
  bufferState: BackgroundBufferState,
  buffer: HTMLCanvasElement,
  blurPx: number,
): HTMLCanvasElement {
  let blurred = bufferState.blurred?.get(blurPx);
  if (!blurred) {
    blurred = document.createElement("canvas");
    blurred.width = buffer.width;
    blurred.height = buffer.height;
    const blurCtx = blurred.getContext("2d");
    if (blurCtx) {
      blurCtx.filter = `blur(${blurPx}px)`;
      blurCtx.drawImage(buffer, 0, 0);
      (bufferState.blurred ??= new Map()).set(blurPx, blurred);
    }
  }
  return blurred;
}

/**
 * Draws a scenic background: painted once per canvas size and light mode, then
 * blurred by how close the camera is. Blurring the whole canvas costs more
 * than everything else in a frame, so the blurred pictures are kept too.
 */
export function drawBlurredScenery(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  isLight: boolean,
  bufferState: BackgroundBufferState,
  camera: Camera | undefined,
  renderScenery: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    isLight: boolean,
  ) => void,
): void {
  const w = canvas.width;
  const h = canvas.height;
  const margin = SCENERY_MARGIN;
  const bufW = w + margin * 2;
  const bufH = h + margin * 2;

  if (
    !bufferState.canvas ||
    bufferState.canvas.width !== bufW ||
    bufferState.canvas.height !== bufH ||
    bufferState.dirty ||
    bufferState.isLight !== isLight
  ) {
    if (!bufferState.canvas && typeof document !== "undefined") {
      bufferState.canvas = document.createElement("canvas");
    }
    if (bufferState.canvas) {
      bufferState.canvas.width = bufW;
      bufferState.canvas.height = bufH;
      const bCtx = bufferState.canvas.getContext("2d");
      if (bCtx) renderScenery(bCtx, bufW, bufH, isLight);
    }
    bufferState.isLight = isLight;
    bufferState.dirty = false;
    bufferState.blurred = undefined;
  }

  if (!bufferState.canvas) {
    renderScenery(ctx, w, h, isLight);
    return;
  }

  // Depth of field: up to 5.5px of blur close up, 0.5px in wide shots, in
  // half-pixel steps so that each is only computed once.
  const pxPerUnit = camera ? camera.worldLengthToScreen(1) : 0.3;
  const closeness = Math.max(0, Math.min(1, (pxPerUnit - 0.12) / 0.33));
  const blurPx = Math.round((0.5 + closeness * 5.0) * 2) / 2;

  const blurred = blurredAt(bufferState, bufferState.canvas, blurPx);
  ctx.drawImage(blurred, -margin, -margin);
}
