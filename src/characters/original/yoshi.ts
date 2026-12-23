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

const YOSHI_TRUE_HEIGHT = 557;

export function drawYoshiPolygons(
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
  const baseGreen = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#facc15"
      : "#22c55e";
  const baseWhite = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fffbeb"
      : "#f8fafc";
  const baseOrangeBoot = isMountainTheme
    ? "#c084fc"
    : isAutumnTheme
      ? "#dc2626"
      : "#f97316";
  const baseRedShell = isMountainTheme
    ? "#f43f5e"
    : isAutumnTheme
      ? "#991b1b"
      : "#ef4444";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let greenColor = resolveColor(baseGreen, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  let orangeBoot = resolveColor(baseOrangeBoot, isOpponent);
  let redShell = resolveColor(baseRedShell, isOpponent);
  let outlineColor = resolveColor(baseOutline, isOpponent);
  let outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    greenColor = resolveColor(`hsl(${hue}, 85%, 50%)`, isOpponent);
    orangeBoot = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 55%)`, isOpponent);
  } else if (state.isSuperArmor) {
    // Silver / metallic chrome armor body with gleaming gold outline
    greenColor = resolveColor("#94a3b8", isOpponent);
    whiteColor = resolveColor("#f1f5f9", isOpponent);
    orangeBoot = resolveColor("#475569", isOpponent);
    redShell = resolveColor("#f59e0b", isOpponent);
    outlineColor = resolveColor("#fbbf24", isOpponent);
    outlineWidth = 2.0;
  } else if (isRoll) {
    greenColor = resolveColor(baseGreen, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
    orangeBoot = resolveColor(baseOrangeBoot, isOpponent, 0.45);
    redShell = resolveColor(baseRedShell, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    YOSHI_TRUE_HEIGHT,
    0x06,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;
  const dir = rig.dir;

  const pelvis = jointPt(rig, 0);
  const chest = jointPt(rig, 1);
  const neck = jointPt(rig, 2);
  const headTop = jointPt(rig, 3);
  const faceFront = jointPt(rig, 4);
  const lFoot = jointPt(rig, 15);
  const lToe = jointPt(rig, 16);
  const rFoot = jointPt(rig, 19);
  const rToe = jointPt(rig, 20);
  const tail1 = jointPt(rig, 21);
  const tailTip = jointPt(rig, 23);

  const darkColor = resolveColor("#18181b", isOpponent);

  if (state.isSuperArmor) {
    ctx.shadowColor = resolveColor("rgba(245, 158, 11, 0.65)", isOpponent);
    ctx.shadowBlur = 5;
  }

  const drawBoot = (
    foot: { x: number; y: number },
    toe: { x: number; y: number },
    dx: number,
    rx: number,
  ) => {
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2 + dir * dx * u,
      y - 36 * u,
      rx * u * xs,
      40 * u,
      orangeBoot,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      // Far tail & shell behind torso when facing right; still behind center either way
      drawBoot(lFoot, lToe, 28, 72);
    },
    () => {
      // Simple triangle tail reaching tail_tip
      drawPoly(
        ctx,
        [
          offsetPt(rig, pelvis, -20, -24),
          tailTip,
          offsetPt(rig, tail1, 20, 26),
        ],
        greenColor,
        outlineColor,
        outlineWidth,
      );
      // Red oval shell/saddle
      drawEllipse(
        ctx,
        tail1.x + dir * 28 * u,
        tail1.y - 6 * u,
        60 * u * xs,
        42 * u,
        redShell,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      drawBoot(rFoot, rToe, -22, 68);
    },
  );

  // Simple green body + white belly leaning along pelvis -> neck, meeting the boots
  drawPoly(
    ctx,
    [
      offsetPt(rig, pelvis, -46, -124),
      offsetPt(rig, tail1, 24, 24),
      offsetPt(rig, neck, 10, -10),
      offsetPt(rig, chest, 128, -42),
      offsetPt(rig, pelvis, 78, -132),
    ],
    greenColor,
    outlineColor,
    outlineWidth,
  );
  drawPoly(
    ctx,
    [
      offsetPt(rig, pelvis, 20, -122),
      offsetPt(rig, neck, 10, -10),
      offsetPt(rig, chest, 122, -46),
      offsetPt(rig, pelvis, 74, -128),
    ],
    whiteColor,
    state.isSuperArmor ? outlineColor : undefined,
    outlineWidth,
  );

  // Big rounded green snout reaching face_front
  drawEllipse(
    ctx,
    (neck.x + faceFront.x) / 2 + dir * 12 * u,
    (neck.y + faceFront.y) / 2 - 22 * u,
    126 * u * xs,
    88 * u,
    greenColor,
    outlineColor,
    outlineWidth,
  );

  // Nostril dot
  if (rig.absDir > 0.15) {
    if (state.isSuperArmor) ctx.shadowBlur = 0;
    drawEllipse(
      ctx,
      faceFront.x - dir * 52 * u,
      faceFront.y - 26 * u,
      9 * u * xs,
      12 * u,
      darkColor,
    );
    if (state.isSuperArmor) ctx.shadowBlur = 5;
  }

  // Cute oval eye white & pupil on top of snout bridge reaching head_top
  const eyeCx = headTop.x - dir * 10 * u;
  const eyeCy = headTop.y + 62 * u;
  drawEllipse(
    ctx,
    eyeCx,
    eyeCy,
    44 * u * xs,
    62 * u,
    whiteColor,
    outlineColor,
    outlineWidth,
  );
  if (rig.absDir > 0.15) {
    if (state.isSuperArmor) ctx.shadowBlur = 0;
    drawEllipse(
      ctx,
      eyeCx + dir * 14 * u,
      eyeCy,
      16 * u * xs,
      26 * u,
      darkColor,
    );
    if (state.isSuperArmor) ctx.shadowBlur = 5;
  }

  // Red spine along neck
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -20, 74),
      offsetPt(rig, neck, -86, 56),
      offsetPt(rig, neck, -32, 18),
    ],
    redShell,
    state.isSuperArmor ? outlineColor : undefined,
    outlineWidth,
  );

  if (state.isSuperArmor) {
    ctx.shadowBlur = 0;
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
