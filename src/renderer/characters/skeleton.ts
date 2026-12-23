import type { CharacterSkeleton, Outlines } from "./skeletonPose.js";

/**
 * Debug view of a fighter's real skeleton: placing and drawing it. Which pose to draw is
 * skeletonPose.ts's job.
 */

/** World units from the tracked position up to the highest joint. */
export function skeletonHeight(skeleton: CharacterSkeleton): number {
  return Math.max(...skeleton.map((joint) => joint.y));
}

/**
 * Joint positions in world units from the tracked position, +x to the right and +y up.
 * `facing` is 1 for right and -1 for left; in between, the fighter is part way through turning.
 * `lying` turns the standing pose flat on its back, centred on the tracked position.
 */
export function placeSkeleton(
  skeleton: CharacterSkeleton,
  facing: number,
  lying = false,
): { x: number; y: number }[] {
  const height = lying ? skeletonHeight(skeleton) : 0;
  const back = lying ? Math.min(...skeleton.map((joint) => joint.x)) : 0;
  return skeleton.map((joint) =>
    lying
      ? { x: (height / 2 - joint.y) * facing, y: joint.x - back }
      : { x: joint.x * facing, y: joint.y },
  );
}

const OUTLINE = "rgba(2, 6, 23, 0.85)";

/**
 * Draws the skeleton at true scale, `pxPerUnit` being the camera's. The side turned away from
 * the camera is drawn first, thinner and dimmed, then the middle, then the near side.
 */
export function drawCharacterSkeleton(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  pxPerUnit: number,
  facing: number,
  color: string,
  skeleton: CharacterSkeleton,
  lying = false,
): void {
  const points = placeSkeleton(skeleton, facing, lying).map((p) => ({
    x: originX + p.x * pxPerUnit,
    y: originY - p.y * pxPerUnit,
  }));
  // Widths follow the zoom, within what stays readable.
  const width = Math.min(3.4, Math.max(1.7, pxPerUnit * 14));

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const alpha = ctx.globalAlpha;
  // Turning round turns the other side of the body to the camera.
  const toCamera = facing >= 0 ? 1 : -1;

  for (const depth of [-1, 0, 1]) {
    const line = depth < 0 ? width * 0.75 : width;
    const radius = line * 0.75;
    const joints = skeleton
      .map((joint, i) => ({ joint, i }))
      .filter(({ joint }) => joint.side * toCamera === depth);
    for (const outline of [true, false]) {
      ctx.globalAlpha = !outline && depth < 0 ? alpha * 0.55 : alpha;
      ctx.strokeStyle = outline ? OUTLINE : color;
      ctx.fillStyle = outline ? OUTLINE : color;
      ctx.lineWidth = outline ? line + 1.8 : line;
      ctx.beginPath();
      for (const { joint, i } of joints) {
        if (joint.parent < 0) continue;
        const from = points[joint.parent]!;
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(points[i]!.x, points[i]!.y);
      }
      ctx.stroke();
      for (const { joint, i } of joints) {
        const r =
          (joint.parent < 0 ? radius * 1.35 : radius) + (outline ? 0.9 : 0);
        ctx.beginPath();
        ctx.arc(points[i]!.x, points[i]!.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/** Draws what the fighter holds, over the skeleton and placed as it is. */
export function drawHeldOutlines(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  pxPerUnit: number,
  facing: number,
  color: string,
  outlines: Outlines,
): void {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  for (const outline of outlines) {
    ctx.beginPath();
    for (const { x, y } of outline) {
      ctx.lineTo(originX + x * facing * pxPerUnit, originY - y * pxPerUnit);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}
