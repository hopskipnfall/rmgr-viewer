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

export function subPt(a: JointPoint, b: JointPoint): JointPoint {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function addPt(a: JointPoint, b: JointPoint): JointPoint {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function mulPt(v: JointPoint, s: number): JointPoint {
  return { x: v.x * s, y: v.y * s };
}

export function dotPt(a: JointPoint, b: JointPoint): number {
  return a.x * b.x + a.y * b.y;
}

export function lenPt(v: JointPoint): number {
  return Math.hypot(v.x, v.y);
}

export function normPt(v: JointPoint, fallback: JointPoint): JointPoint {
  const l = Math.hypot(v.x, v.y);
  return l > 1e-4 ? { x: v.x / l, y: v.y / l } : fallback;
}

export function perpPt(v: JointPoint): JointPoint {
  return { x: -v.y, y: v.x };
}

export function basisPt(
  origin: JointPoint,
  fwd: JointPoint,
  up: JointPoint,
  along: number,
  across: number,
): JointPoint {
  return {
    x: origin.x + fwd.x * along + up.x * across,
    y: origin.y + fwd.y * along + up.y * across,
  };
}

export function midPt(a: JointPoint, b: JointPoint): JointPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function lerpPt(a: JointPoint, b: JointPoint, t: number): JointPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function worldPt(
  originX: number,
  originY: number,
  dir: number,
  u: number,
  x: number,
  y: number,
): JointPoint {
  return { x: originX + dir * x * u, y: originY - y * u };
}

export interface BoneBasis {
  readonly dir: JointPoint;
  readonly normal: JointPoint;
  readonly length: number;
}

/** Unit direction, perpendicular normal, and pixel length from `a` to `b`. */
export function boneBasis(
  a: JointPoint,
  b: JointPoint,
  fallbackDir: JointPoint = { x: 1, y: 0 },
): BoneBasis {
  const v = subPt(b, a);
  const length = lenPt(v);
  const dir =
    length > 1e-4 ? { x: v.x / length, y: v.y / length } : fallbackDir;
  return { dir, normal: perpPt(dir), length };
}

/**
 * Draws a tapered flat polygon segment from `a` to `b` with half-widths `hwA` and `hwB`.
 * Optionally extends past `a` / `b` along the bone axis by `extA` / `extB`.
 */
export function drawOrientedLimb(
  ctx: CanvasRenderingContext2D,
  a: JointPoint,
  b: JointPoint,
  hwA: number,
  hwB: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.2,
  fallbackDir: JointPoint = { x: 1, y: 0 },
  extA = 0,
  extB = 0,
): void {
  const { dir, normal } = boneBasis(a, b, fallbackDir);
  const start = extA !== 0 ? addPt(a, mulPt(dir, -extA)) : a;
  const end = extB !== 0 ? addPt(b, mulPt(dir, extB)) : b;
  drawPoly(
    ctx,
    [
      addPt(start, mulPt(normal, -hwA)),
      addPt(start, mulPt(normal, hwA)),
      addPt(end, mulPt(normal, hwB)),
      addPt(end, mulPt(normal, -hwB)),
    ],
    fill,
    stroke,
    lineWidth,
  );
}

/**
 * Draws an ellipse centered at `center` whose `rx` axis points along `alongDir`.
 */
export function drawOrientedEllipse(
  ctx: CanvasRenderingContext2D,
  center: JointPoint,
  rx: number,
  ry: number,
  alongDir: JointPoint,
  fill: string,
  stroke?: string,
  lineWidth = 1.2,
): void {
  const angle = Math.atan2(alongDir.y, alongDir.x);
  drawEllipse(ctx, center.x, center.y, rx, ry, fill, stroke, lineWidth, angle);
}

/**
 * Computes a consistent (fwd, up) 2D basis for a torso/head from its vertical
 * axis and a forward reference vector so horizontal and inverted poses stay
 * correctly oriented without mirroring inside out.
 */
export function makeFacingBasis(
  origin: JointPoint,
  top: JointPoint,
  front: JointPoint,
  fallbackUp: JointPoint,
  fallbackFwd: JointPoint,
  minFwdLen = 0.05,
): { up: JointPoint; fwd: JointPoint } {
  const up = normPt(subPt(top, origin), fallbackUp);
  const look = subPt(front, origin);
  const proj = subPt(look, mulPt(up, dotPt(look, up)));
  const lookLen = lenPt(look);
  if (lenPt(proj) > Math.max(1e-3, lookLen * minFwdLen)) {
    return { up, fwd: normPt(proj, fallbackFwd) };
  }
  const right = perpPt(up);
  const sign = dotPt(fallbackFwd, right) >= 0 ? 1 : -1;
  return { up, fwd: mulPt(right, sign) };
}
