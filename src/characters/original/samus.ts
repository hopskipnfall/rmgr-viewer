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

const SAMUS_TRUE_HEIGHT = 569;

export function drawSamusPolygons(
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
  const baseArmorOrange = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#f59e0b"
      : "#ea580c";
  const baseArmorRed = isMountainTheme
    ? "#db2777"
    : isAutumnTheme
      ? "#dc2626"
      : "#c2410c";
  const basePauldronYellow = isMountainTheme
    ? "#818cf8"
    : isAutumnTheme
      ? "#fbbf24"
      : "#eab308";
  const baseVisorGreen = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#10b981"
      : "#22c55e";
  const baseCannonGreen = isMountainTheme
    ? "#22d3ee"
    : isAutumnTheme
      ? "#059669"
      : "#15803d";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let armorOrange = resolveColor(baseArmorOrange, isOpponent);
  let armorRed = resolveColor(baseArmorRed, isOpponent);
  let pauldronYellow = resolveColor(basePauldronYellow, isOpponent);
  let visorGreen = resolveColor(baseVisorGreen, isOpponent);
  let cannonGreen = resolveColor(baseCannonGreen, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    armorOrange = resolveColor(`hsl(${hue}, 90%, 55%)`, isOpponent);
    pauldronYellow = resolveColor(
      `hsl(${(hue + 60) % 360}, 95%, 55%)`,
      isOpponent,
    );
    visorGreen = resolveColor(
      `hsl(${(hue + 180) % 360}, 90%, 55%)`,
      isOpponent,
    );
  } else if (isRoll) {
    armorOrange = resolveColor(baseArmorOrange, isOpponent, 0.45);
    armorRed = resolveColor(baseArmorRed, isOpponent, 0.45);
    pauldronYellow = resolveColor(basePauldronYellow, isOpponent, 0.45);
    visorGreen = resolveColor(baseVisorGreen, isOpponent, 0.45);
    cannonGreen = resolveColor(baseCannonGreen, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    SAMUS_TRUE_HEIGHT,
    0x03,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;

  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const headTop = jointPt(rig, 2);
  const faceFront = jointPt(rig, 3);
  const lSh = jointPt(rig, 4);
  const rSh = jointPt(rig, 8);
  const rHand = jointPt(rig, 9);
  const rTip = jointPt(rig, 10);

  const drawLeg = (
    hipI: number,
    kneeI: number,
    footI: number,
    toeI: number,
  ) => {
    const hip = jointPt(rig, hipI);
    const knee = jointPt(rig, kneeI);
    const foot = jointPt(rig, footI);
    const toe = jointPt(rig, toeI);
    drawPoly(
      ctx,
      [
        offsetPt(rig, hip, -32, 0),
        offsetPt(rig, hip, 32, 0),
        offsetPt(rig, knee, 28, 0),
        offsetPt(rig, knee, -28, 0),
      ],
      pauldronYellow,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -26, 0),
        offsetPt(rig, knee, 32, 0),
        offsetPt(rig, foot, 24, 0),
        offsetPt(rig, foot, -26, 0),
      ],
      armorOrange,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -30, 24),
        offsetPt(rig, toe, 6, 18),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x - rig.dir * 32 * u, y },
      ],
      armorOrange,
      outlineColor,
      outlineWidth,
    );
  };

  const drawLeftShoulder = () => {
    drawEllipse(
      ctx,
      lSh.x - rig.dir * 42 * u,
      lSh.y + 4 * u,
      38 * u * xs,
      38 * u,
      pauldronYellow,
      outlineColor,
      outlineWidth,
    );
  };

  const drawRightArm = () => {
    drawEllipse(
      ctx,
      rSh.x - rig.dir * 6 * u,
      rSh.y - 16 * u,
      38 * u * xs,
      38 * u,
      pauldronYellow,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, rHand, -8, 26),
        offsetPt(rig, rTip, 0, 28),
        offsetPt(rig, rTip, 0, -28),
        offsetPt(rig, rHand, -8, -26),
      ],
      cannonGreen,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(ctx, rTip.x, rTip.y, 12 * u * xs, 24 * u, visorGreen);
  };

  const drawBodyAndHead = () => {
    // Yellow pelvis block
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -54, 18),
        offsetPt(rig, pelvis, 48, 18),
        offsetPt(rig, pelvis, 38, -86),
        offsetPt(rig, pelvis, -52, -86),
      ],
      pauldronYellow,
      outlineColor,
      outlineWidth,
    );
    // Red chest plate & green chest gem
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -52, -6),
        offsetPt(rig, neck, 48, -6),
        offsetPt(rig, pelvis, 48, 18),
        offsetPt(rig, pelvis, -46, 18),
      ],
      armorRed,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 22 * u,
      (pelvis.y + neck.y) / 2 + 4 * u,
      16 * u * xs,
      16 * u,
      visorGreen,
    );
    // Helmet & green T-visor
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -38, -4),
        offsetPt(rig, neck, -36, 36),
        headTop,
        offsetPt(rig, neck, 46, 32),
        offsetPt(rig, faceFront, 6, 8),
        offsetPt(rig, neck, 26, -12),
      ],
      armorRed,
      outlineColor,
      outlineWidth,
    );
    if (rig.absDir > 0.15) {
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, 10, 20),
          offsetPt(rig, faceFront, 8, 28),
          offsetPt(rig, faceFront, 0, 10),
          offsetPt(rig, neck, 18, 6),
        ],
        visorGreen,
        outlineColor,
        outlineWidth,
      );
    }
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(11, 12, 13, 14);
      drawLeftShoulder();
    },
    drawBodyAndHead,
    () => {
      drawLeg(15, 16, 17, 18);
      drawRightArm();
    },
  );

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
