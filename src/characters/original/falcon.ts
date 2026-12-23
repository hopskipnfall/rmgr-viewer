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

const FALCON_TRUE_HEIGHT = 593;

export function drawFalconPolygons(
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
  const baseSuit = isMountainTheme
    ? "#4338ca"
    : isAutumnTheme
      ? "#4a044e"
      : "#1e293b";
  const baseGold = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#f59e0b"
      : "#fbbf24";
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
  const baseHelmet = isMountainTheme
    ? "#312e81"
    : isAutumnTheme
      ? "#991b1b"
      : "#1e3a8a";
  const baseScarf = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#f97316"
      : "#fbbf24";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let suitColor = resolveColor(baseSuit, isOpponent);
  let goldColor = resolveColor(baseGold, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let helmetColor = resolveColor(baseHelmet, isOpponent);
  let scarfColor = resolveColor(baseScarf, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    suitColor = resolveColor(`hsl(${hue}, 80%, 45%)`, isOpponent);
    goldColor = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 55%)`, isOpponent);
    helmetColor = resolveColor(
      `hsl(${(hue + 20) % 360}, 85%, 40%)`,
      isOpponent,
    );
    scarfColor = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 55%)`, isOpponent);
  } else if (isRoll) {
    suitColor = resolveColor(baseSuit, isOpponent, 0.45);
    goldColor = resolveColor(baseGold, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
    skinColor = resolveColor(baseSkin, isOpponent, 0.45);
    helmetColor = resolveColor(baseHelmet, isOpponent, 0.45);
    scarfColor = resolveColor(baseScarf, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    FALCON_TRUE_HEIGHT,
    0x07,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;
  const dir = rig.dir;

  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const head = jointPt(rig, 2);
  const headTop = jointPt(rig, 3);
  const faceFront = jointPt(rig, 4);
  const lHand = jointPt(rig, 7);
  const lTip = jointPt(rig, 8);
  const rHand = jointPt(rig, 11);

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
        offsetPt(rig, hip, -26, 0),
        offsetPt(rig, hip, 28, 0),
        offsetPt(rig, knee, 30, 0),
        offsetPt(rig, knee, -26, 0),
      ],
      suitColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -28, 0),
        offsetPt(rig, knee, 30, 0),
        offsetPt(rig, knee, 26, -34),
        offsetPt(rig, knee, -24, -34),
      ],
      goldColor,
    );
    const toeOffset = Math.min(
      Math.max(0, (toe.x - foot.x) * (dir >= 0 ? 1 : -1)) + 8 * u,
      76 * u,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -24, -34),
        offsetPt(rig, knee, 26, -34),
        { x: foot.x + dir * (toeOffset / u) * u, y },
        { x: foot.x - dir * 30 * u, y },
      ],
      whiteColor,
      outlineColor,
      outlineWidth,
    );
  };

  // Flowing yellow scarf behind neck
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -18, -6),
      offsetPt(rig, neck, -92, 6),
      offsetPt(rig, neck, -168, -28),
      offsetPt(rig, neck, -138, -4),
      offsetPt(rig, neck, -178, 22),
      offsetPt(rig, neck, -80, 30),
      offsetPt(rig, neck, -8, 18),
    ],
    scarfColor,
    outlineColor,
    outlineWidth,
  );

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(13, 14, 15, 16);
    },
    () => {
      // Torso, gold belt, white diagonal sash
      drawPoly(
        ctx,
        [
          offsetPt(rig, pelvis, -54, -84),
          offsetPt(rig, neck, -58, -10),
          offsetPt(rig, neck, 56, -10),
          offsetPt(rig, pelvis, 50, -84),
        ],
        suitColor,
        outlineColor,
        outlineWidth,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, pelvis, -56, -64),
          offsetPt(rig, pelvis, 52, -64),
          offsetPt(rig, pelvis, 50, -88),
          offsetPt(rig, pelvis, -54, -88),
        ],
        goldColor,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -18, -8),
          offsetPt(rig, neck, 4, -8),
          offsetPt(rig, pelvis, 34, -64),
          offsetPt(rig, pelvis, 14, -64),
        ],
        whiteColor,
      );
      // Gold shoulder pauldron
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -4, 4),
          offsetPt(rig, neck, 72, -6),
          offsetPt(rig, neck, 58, -44),
          offsetPt(rig, neck, 4, -36),
        ],
        goldColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      drawLeg(17, 18, 19, 20);
    },
  );

  // Stylized arms & white gloves reaching hands
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, 34, -20),
      offsetPt(rig, lHand, 16, 10),
      offsetPt(rig, lTip, 10, 0),
      offsetPt(rig, lHand, -16, -24),
    ],
    suitColor,
    outlineColor,
    outlineWidth,
  );
  drawEllipse(
    ctx,
    (lHand.x + lTip.x) / 2,
    (lHand.y + lTip.y) / 2,
    24 * u * xs,
    24 * u,
    whiteColor,
    outlineColor,
    outlineWidth,
  );
  drawEllipse(
    ctx,
    rHand.x,
    rHand.y,
    24 * u * xs,
    24 * u,
    whiteColor,
    outlineColor,
    outlineWidth,
  );

  // Helmet, skin jaw, white visor, gold crest
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -44, -2),
      offsetPt(rig, head, -34, 52),
      headTop,
      faceFront,
      offsetPt(rig, head, 16, -16),
    ],
    helmetColor,
    outlineColor,
    outlineWidth,
  );
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -4, -4),
      offsetPt(rig, head, 38, -2),
      offsetPt(rig, head, 32, -26),
      offsetPt(rig, head, -2, -24),
    ],
    skinColor,
  );
  if (rig.absDir > 0.15) {
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 10, 32),
        offsetPt(rig, faceFront, 0, -2),
        offsetPt(rig, head, 44, 6),
        offsetPt(rig, head, 14, 8),
      ],
      whiteColor,
      outlineColor,
      0.8,
    );
  }
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, 44, 50),
      offsetPt(rig, headTop, -18, -4),
      offsetPt(rig, head, -18, 48),
      offsetPt(rig, head, 12, 42),
    ],
    goldColor,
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
