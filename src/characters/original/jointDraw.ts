import {
  getCharacterSkeleton,
  type CharacterSkeleton,
} from "../../renderer/characters/skeletonPose.js";

export interface JointPoint {
  readonly x: number;
  readonly y: number;
}

export interface JointRig {
  readonly joints: CharacterSkeleton;
  readonly unit: number;
  readonly originX: number;
  readonly originY: number;
  readonly dir: number;
  readonly absDir: number;
  /** Clamped horizontal scale so round shapes stay readable mid-turn. */
  readonly xScale: number;
  readonly facingRight: boolean;
}

/**
 * Resolves the skeleton and world-to-screen unit for an original fighter.
 * Falls back to the fighter's US idle skeleton and `heightPx / trueHeight`
 * for legacy 11-argument callers (tests, SVG generator).
 */
export function makeJointRig(
  originX: number,
  originY: number,
  dir: number,
  heightPx: number,
  trueHeight: number,
  fallbackCharacterId: number,
  idleSkeleton?: CharacterSkeleton | null,
  worldUnit?: number,
): JointRig {
  const joints = idleSkeleton ?? getCharacterSkeleton(fallbackCharacterId)!;
  const unit = worldUnit ?? heightPx / trueHeight;
  const absDir = Math.abs(dir);
  return {
    joints,
    unit,
    originX,
    originY,
    dir,
    absDir,
    xScale: Math.max(0.25, absDir),
    facingRight: dir >= 0,
  };
}

/** Converts a skeleton joint index to canvas screen coordinates. */
export function jointPt(rig: JointRig, index: number): JointPoint {
  const j = rig.joints[index]!;
  return {
    x: rig.originX + rig.dir * j.x * rig.unit,
    y: rig.originY - j.y * rig.unit,
  };
}

/** Offsets from a point in world units (+x forward, +y up). */
export function offsetPt(
  rig: JointRig,
  base: JointPoint,
  dx: number,
  dy: number,
): JointPoint {
  return {
    x: base.x + rig.dir * dx * rig.unit,
    y: base.y - dy * rig.unit,
  };
}

/**
 * Draws left/middle/right parts in camera depth order.
 * Facing right: left (side -1) is far, right (side +1) is near.
 * Facing left: right (side +1) is far, left (side -1) is near.
 */
export function drawOrderedSides(
  facingRight: boolean,
  drawLeft: () => void,
  drawMiddle: () => void,
  drawRight: () => void,
): void {
  if (facingRight) {
    drawLeft();
    drawMiddle();
    drawRight();
  } else {
    drawRight();
    drawMiddle();
    drawLeft();
  }
}

export function drawPoly(
  ctx: CanvasRenderingContext2D,
  pts: readonly JointPoint[],
  fill: string,
  stroke?: string,
  lineWidth = 1.2,
): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i]!.x, pts[i]!.y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function drawEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.2,
  rotation = 0,
): void {
  ctx.beginPath();
  ctx.ellipse(
    cx,
    cy,
    Math.max(0.1, Math.abs(rx)),
    Math.max(0.1, Math.abs(ry)),
    rotation,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}
