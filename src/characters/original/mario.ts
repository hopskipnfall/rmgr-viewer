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

const MARIO_TRUE_HEIGHT = 447;

export function drawMarioPolygons(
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
  const baseRed = isMountainTheme
    ? "#f43f5e"
    : isAutumnTheme
      ? "#dc2626"
      : "#dc2626";
  const baseBlue = isMountainTheme
    ? "#4f46e5"
    : isAutumnTheme
      ? "#292524"
      : "#2563eb";
  const baseGold = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#f59e0b"
      : "#facc15";
  const baseWhite = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fffbeb"
      : "#f8fafc";
  const baseSkin = isMountainTheme
    ? "#fce7f3"
    : isAutumnTheme
      ? "#fed7aa"
      : "#fed7aa";
  const baseBrown = isMountainTheme
    ? "#311042"
    : isAutumnTheme
      ? "#78350f"
      : "#78350f";
  const baseHair = isMountainTheme
    ? "#1e1b4b"
    : isAutumnTheme
      ? "#1c1917"
      : "#1c1917";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let redColor = resolveColor(baseRed, isOpponent);
  let blueColor = resolveColor(baseBlue, isOpponent);
  let goldColor = resolveColor(baseGold, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let brownColor = resolveColor(baseBrown, isOpponent);
  let hairColor = resolveColor(baseHair, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    redColor = resolveColor(`hsl(${hue}, 85%, 50%)`, isOpponent);
    blueColor = resolveColor(`hsl(${(hue + 180) % 360}, 80%, 45%)`, isOpponent);
  } else if (isRoll) {
    redColor = resolveColor(baseRed, isOpponent, 0.45);
    blueColor = resolveColor(baseBlue, isOpponent, 0.45);
    goldColor = resolveColor(baseGold, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
    skinColor = resolveColor(baseSkin, isOpponent, 0.45);
    brownColor = resolveColor(baseBrown, isOpponent, 0.45);
    hairColor = resolveColor(baseHair, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    MARIO_TRUE_HEIGHT,
    0x00,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;

  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const headTop = jointPt(rig, 2);
  const faceFront = jointPt(rig, 3);
  const hs = Math.max(1, neck.y - headTop.y) / (u * 198);

  const drawLeg = (hipI: number, footI: number, toeI: number) => {
    const hip = jointPt(rig, hipI);
    const foot = jointPt(rig, footI);
    const toe = jointPt(rig, toeI);
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2,
      y - 16 * u,
      50 * u * xs,
      22 * u,
      brownColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, hip, -26, 6),
        offsetPt(rig, hip, 26, 6),
        offsetPt(rig, foot, 24, 18),
        offsetPt(rig, foot, -24, 18),
      ],
      blueColor,
      outlineColor,
      outlineWidth,
    );
  };

  const drawGlove = (handI: number, tipI: number) => {
    const hand = jointPt(rig, handI);
    const tip = jointPt(rig, tipI);
    drawEllipse(
      ctx,
      (hand.x + tip.x) / 2,
      (hand.y + tip.y) / 2,
      30 * u * xs,
      30 * u,
      whiteColor,
      outlineColor,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    const torsoTop = neck.y + 8 * u;
    const torsoBot = pelvis.y + 18 * u;
    drawPoly(
      ctx,
      [
        { x: pelvis.x - rig.dir * 62 * u, y: torsoTop },
        { x: pelvis.x + rig.dir * 62 * u, y: torsoTop },
        { x: pelvis.x + rig.dir * 62 * u, y: torsoBot },
        { x: pelvis.x - rig.dir * 62 * u, y: torsoBot },
      ],
      redColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: pelvis.x - rig.dir * 48 * u, y: torsoTop + 10 * u },
        { x: pelvis.x + rig.dir * 48 * u, y: torsoTop + 10 * u },
        { x: pelvis.x + rig.dir * 56 * u, y: torsoBot },
        { x: pelvis.x - rig.dir * 56 * u, y: torsoBot },
      ],
      blueColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 28 * u,
      torsoTop + 34 * u,
      13 * u * xs,
      13 * u,
      goldColor,
    );

    // Head
    drawEllipse(
      ctx,
      neck.x + rig.dir * 14 * u * hs,
      neck.y - 72 * u * hs,
      78 * u * hs * xs,
      68 * u * hs,
      skinColor,
    );

    // Big Mario nose
    drawEllipse(
      ctx,
      faceFront.x - rig.dir * 16 * u * hs,
      faceFront.y,
      34 * u * hs * xs,
      24 * u * hs,
      skinColor,
      outlineColor,
      outlineWidth,
    );

    // Mustache
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 34 * hs, 46 * hs),
        offsetPt(rig, neck, 108 * hs, 46 * hs),
        offsetPt(rig, neck, 114 * hs, 26 * hs),
        offsetPt(rig, neck, 50 * hs, 26 * hs),
      ],
      hairColor,
    );

    // Eye
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        neck.x + rig.dir * 50 * u * hs,
        neck.y - 88 * u * hs,
        14 * u * hs * xs,
        24 * u * hs,
        blueColor,
      );
      drawEllipse(
        ctx,
        neck.x + rig.dir * 55 * u * hs,
        neck.y - 94 * u * hs,
        6 * u * hs * xs,
        9 * u * hs,
        resolveColor("#ffffff", isOpponent),
      );
    }

    // Red cap dome & visor
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -58 * hs, 94 * hs),
        offsetPt(rig, neck, -68 * hs, 148 * hs),
        headTop,
        offsetPt(rig, neck, 102 * hs, 146 * hs),
        offsetPt(rig, neck, 58 * hs, 114 * hs),
      ],
      redColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 36 * hs, 128 * hs),
        offsetPt(rig, neck, 140 * hs, 118 * hs),
        offsetPt(rig, neck, 102 * hs, 104 * hs),
      ],
      redColor,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(12, 14, 15);
      drawGlove(6, 7);
    },
    drawBodyAndHead,
    () => {
      drawLeg(16, 18, 19);
      drawGlove(10, 11);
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
