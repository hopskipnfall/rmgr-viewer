import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
import {
  drawEllipse,
  drawOrderedSides,
  drawPoly,
  jointPt,
  makeJointRig,
  offsetPt,
} from "./jointDraw.js";

const JIGGLYPUFF_TRUE_HEIGHT = 335;

export function drawJigglypuffPolygons(
  ctx: CanvasRenderingContext2D,
  backgroundTheme: BackgroundTheme,
  x: number,
  y: number,
  _topY: number,
  centerY: number,
  halfWidth: number,
  heightPx: number,
  effectiveDir: number,
  _playerColor: string,
  state: CharacterAnimState,
  idleSkeleton?: CharacterSkeleton | null,
  worldUnit?: number,
): void {
  const { taunting, inCombo, isRoll, isOpponent, actionFrameCounter } = state;
  ctx.save();
  const posX =
    inCombo && !taunting ? x + (actionFrameCounter % 2 === 0 ? 1.2 : -1.2) : x;
  const facingRight = effectiveDir >= 0;
  if (taunting) {
    const spinAngle = actionFrameCounter * 0.125 * (facingRight ? 1 : -1);
    ctx.translate(posX, centerY);
    ctx.rotate(spinAngle);
    ctx.translate(-posX, -centerY);
  }

  const isMountainTheme = backgroundTheme === "mountain";
  const isAutumnTheme = backgroundTheme === "autumn";
  const baseLightPink = isMountainTheme
    ? "#fae8ff"
    : isAutumnTheme
      ? "#fed7aa"
      : "#f9a8d4";
  const baseDeepPink = isMountainTheme
    ? "#f0abfc"
    : isAutumnTheme
      ? "#f59e0b"
      : "#f472b6";
  const baseInnerEar = isMountainTheme
    ? "#3b0764"
    : isAutumnTheme
      ? "#4a044e"
      : "#3f3f46";
  const baseTealEye = isMountainTheme
    ? "#22d3ee"
    : isAutumnTheme
      ? "#10b981"
      : "#14b8a6";
  const baseOutline = isMountainTheme
    ? "rgba(49, 16, 66, 0.75)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let lightPink = resolveColor(baseLightPink, isOpponent);
  let deepPink = resolveColor(baseDeepPink, isOpponent);
  let innerEar = resolveColor(baseInnerEar, isOpponent);
  let tealEye = resolveColor(baseTealEye, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    lightPink = resolveColor(`hsl(${hue}, 85%, 75%)`, isOpponent);
    deepPink = resolveColor(`hsl(${(hue + 30) % 360}, 90%, 65%)`, isOpponent);
  } else if (isRoll) {
    lightPink = resolveColor(baseLightPink, isOpponent, 0.45);
    deepPink = resolveColor(baseDeepPink, isOpponent, 0.45);
    innerEar = resolveColor(baseInnerEar, isOpponent, 0.45);
    tealEye = resolveColor(baseTealEye, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    JIGGLYPUFF_TRUE_HEIGHT,
    0x0a,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;
  const dir = rig.dir;

  const body = jointPt(rig, 0);
  const headTop = jointPt(rig, 1);
  const lFoot = jointPt(rig, 9);
  const lToe = jointPt(rig, 10);
  const rFoot = jointPt(rig, 11);
  const rToe = jointPt(rig, 12);

  const cy = (headTop.y + (y - 4 * u)) / 2;
  const ry = Math.max(1, (y - 4 * u - headTop.y) / 2);

  // Back ear peeking near top
  drawPoly(
    ctx,
    [
      offsetPt(rig, headTop, 56, -24),
      offsetPt(rig, headTop, 94, 4),
      offsetPt(rig, headTop, 98, -42),
    ],
    lightPink,
    outlineColor,
    outlineWidth,
  );
  drawPoly(
    ctx,
    [
      offsetPt(rig, headTop, 68, -28),
      offsetPt(rig, headTop, 90, -6),
      offsetPt(rig, headTop, 90, -38),
    ],
    innerEar,
  );

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawEllipse(
        ctx,
        (lFoot.x + lToe.x) / 2,
        y - 18 * u,
        50 * u * xs,
        20 * u,
        deepPink,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      // Round body sphere
      drawEllipse(
        ctx,
        body.x,
        cy,
        152 * u * xs,
        ry,
        lightPink,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      drawEllipse(
        ctx,
        (rFoot.x + rToe.x) / 2,
        y - 18 * u,
        48 * u * xs,
        20 * u,
        deepPink,
        outlineColor,
        outlineWidth,
      );
    },
  );

  // Near ear
  drawPoly(
    ctx,
    [
      offsetPt(rig, headTop, -78, -56),
      offsetPt(rig, headTop, -34, 4),
      offsetPt(rig, headTop, 4, -56),
    ],
    lightPink,
    outlineColor,
    outlineWidth,
  );
  drawPoly(
    ctx,
    [
      offsetPt(rig, headTop, -56, -50),
      offsetPt(rig, headTop, -34, -8),
      offsetPt(rig, headTop, -10, -50),
    ],
    innerEar,
  );

  // Forehead swirl tuft
  const s0 = offsetPt(rig, headTop, 28, -42);
  const s1 = offsetPt(rig, headTop, 88, 12);
  const s2 = offsetPt(rig, headTop, 134, -36);
  const s3 = offsetPt(rig, headTop, 62, -62);
  const s4 = offsetPt(rig, headTop, 84, -76);
  ctx.beginPath();
  ctx.moveTo(s0.x, s0.y);
  ctx.quadraticCurveTo(s1.x, s1.y, s2.x, s2.y);
  ctx.quadraticCurveTo(s3.x, s3.y, s4.x, s4.y);
  ctx.closePath();
  ctx.fillStyle = deepPink;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // Two big shiny teal eyes & cute smile
  if (rig.absDir > 0.15) {
    const whiteColor = resolveColor("#ffffff", isOpponent);
    const drawEye = (ex: number, ey: number, r: number) => {
      drawEllipse(ctx, ex, ey, r * xs, r, tealEye, outlineColor, 1);
      drawEllipse(
        ctx,
        ex + dir * r * 0.2,
        ey - r * 0.24,
        r * 0.38 * xs,
        r * 0.38,
        whiteColor,
      );
      drawEllipse(
        ctx,
        ex - dir * r * 0.14,
        ey + r * 0.24,
        r * 0.16 * xs,
        r * 0.16,
        whiteColor,
      );
    };
    drawEye(body.x + dir * 56 * u, cy - 12 * u, 34 * u);
    drawEye(body.x + dir * 120 * u, cy - 8 * u, 28 * u);

    ctx.beginPath();
    ctx.arc(
      body.x + dir * 92 * u,
      cy + 28 * u,
      Math.max(0.1, 16 * u),
      0,
      Math.PI,
    );
    ctx.strokeStyle = resolveColor("#be123c", isOpponent);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  drawCharacterStateAuras(
    ctx,
    posX,
    y,
    halfWidth,
    heightPx,
    effectiveDir,
    state,
  );
  ctx.restore();
}
