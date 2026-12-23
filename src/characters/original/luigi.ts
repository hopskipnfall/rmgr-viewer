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
import { drawPlumberAttackPose } from "./mario.js";

const LUIGI_TRUE_HEIGHT = 514;
const LUIGI_HEAD_LEN = 219;

export function drawLuigiPolygons(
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
  attackActionStateId?: number,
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
    ? "#2dd4bf"
    : isAutumnTheme
      ? "#15803d"
      : "#16a34a";
  const baseNavy = isMountainTheme
    ? "#3730a3"
    : isAutumnTheme
      ? "#292524"
      : "#1e3a8a";
  const baseGold = isMountainTheme
    ? "#ec4899"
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

  let greenColor = resolveColor(baseGreen, isOpponent);
  let navyColor = resolveColor(baseNavy, isOpponent);
  let goldColor = resolveColor(baseGold, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let brownColor = resolveColor(baseBrown, isOpponent);
  let hairColor = resolveColor(baseHair, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    greenColor = resolveColor(`hsl(${hue}, 85%, 45%)`, isOpponent);
    navyColor = resolveColor(`hsl(${(hue + 180) % 360}, 80%, 40%)`, isOpponent);
  } else if (isRoll) {
    greenColor = resolveColor(baseGreen, isOpponent, 0.45);
    navyColor = resolveColor(baseNavy, isOpponent, 0.45);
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
    LUIGI_TRUE_HEIGHT,
    0x04,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawPlumberAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        shirt: greenColor,
        overalls: navyColor,
        gold: goldColor,
        white: whiteColor,
        skin: skinColor,
        shoes: brownColor,
        hair: hairColor,
        outline: outlineColor,
        outlineWidth,
      },
      LUIGI_HEAD_LEN,
      54,
      true,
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
    return;
  }

  const u = rig.unit;
  const xs = rig.xScale;

  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const headTop = jointPt(rig, 2);
  const faceFront = jointPt(rig, 3);
  const hs = Math.max(1, neck.y - headTop.y) / (u * 219);

  const drawLeg = (hipI: number, footI: number, toeI: number) => {
    const hip = jointPt(rig, hipI);
    const foot = jointPt(rig, footI);
    const toe = jointPt(rig, toeI);
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2,
      y - 16 * u,
      48 * u * xs,
      22 * u,
      brownColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, hip, -25, 6),
        offsetPt(rig, hip, 25, 6),
        offsetPt(rig, foot, 23, 18),
        offsetPt(rig, foot, -23, 18),
      ],
      navyColor,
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
      29 * u * xs,
      29 * u,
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
        { x: pelvis.x - rig.dir * 56 * u, y: torsoTop },
        { x: pelvis.x + rig.dir * 56 * u, y: torsoTop },
        { x: pelvis.x + rig.dir * 56 * u, y: torsoBot },
        { x: pelvis.x - rig.dir * 56 * u, y: torsoBot },
      ],
      greenColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: pelvis.x - rig.dir * 44 * u, y: torsoTop + 14 * u },
        { x: pelvis.x + rig.dir * 44 * u, y: torsoTop + 14 * u },
        { x: pelvis.x + rig.dir * 52 * u, y: torsoBot },
        { x: pelvis.x - rig.dir * 52 * u, y: torsoBot },
      ],
      navyColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 26 * u,
      torsoTop + 42 * u,
      13 * u * xs,
      13 * u,
      goldColor,
    );

    // Head
    drawEllipse(
      ctx,
      neck.x + rig.dir * 12 * u * hs,
      neck.y - 78 * u * hs,
      72 * u * hs * xs,
      74 * u * hs,
      skinColor,
    );
    drawEllipse(
      ctx,
      faceFront.x - rig.dir * 16 * u * hs,
      faceFront.y,
      32 * u * hs * xs,
      24 * u * hs,
      skinColor,
      outlineColor,
      outlineWidth,
    );

    // Wavy mustache
    const m0 = offsetPt(rig, neck, 34 * hs, 50 * hs);
    const mc = offsetPt(rig, neck, 72 * hs, 64 * hs);
    const m1 = offsetPt(rig, neck, 112 * hs, 48 * hs);
    const m2 = offsetPt(rig, neck, 102 * hs, 28 * hs);
    ctx.beginPath();
    ctx.moveTo(m0.x, m0.y);
    ctx.quadraticCurveTo(mc.x, mc.y, m1.x, m1.y);
    ctx.lineTo(m2.x, m2.y);
    ctx.closePath();
    ctx.fillStyle = hairColor;
    ctx.fill();

    // Eye
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        neck.x + rig.dir * 48 * u * hs,
        neck.y - 96 * u * hs,
        14 * u * hs * xs,
        24 * u * hs,
        navyColor,
      );
      drawEllipse(
        ctx,
        neck.x + rig.dir * 52 * u * hs,
        neck.y - 102 * u * hs,
        6 * u * hs * xs,
        9 * u * hs,
        resolveColor("#ffffff", isOpponent),
      );
    }

    // Green cap dome & visor
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -56 * hs, 100 * hs),
        offsetPt(rig, neck, -64 * hs, 166 * hs),
        headTop,
        offsetPt(rig, neck, 98 * hs, 164 * hs),
        offsetPt(rig, neck, 54 * hs, 126 * hs),
      ],
      greenColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 34 * hs, 142 * hs),
        offsetPt(rig, neck, 134 * hs, 132 * hs),
        offsetPt(rig, neck, 98 * hs, 116 * hs),
      ],
      greenColor,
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
