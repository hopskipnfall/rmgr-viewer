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

const DK_TRUE_HEIGHT = 747;

export function drawDonkeyKongPolygons(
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
  const baseFur = isMountainTheme
    ? "#6366f1"
    : isAutumnTheme
      ? "#451a03"
      : "#78350f";
  const baseSkin = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fde68a"
      : "#fed7aa";
  const baseTie = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#dc2626"
      : "#dc2626";
  const baseEmblem = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#facc15"
      : "#facc15";
  const baseOutline = isMountainTheme
    ? "rgba(30, 27, 75, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let furColor = resolveColor(baseFur, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let tieRed = resolveColor(baseTie, isOpponent);
  let tieYellow = resolveColor(baseEmblem, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    furColor = resolveColor(`hsl(${hue}, 80%, 35%)`, isOpponent);
    tieRed = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 55%)`, isOpponent);
  } else if (isRoll) {
    furColor = resolveColor(baseFur, isOpponent, 0.45);
    skinColor = resolveColor(baseSkin, isOpponent, 0.45);
    tieRed = resolveColor(baseTie, isOpponent, 0.45);
    tieYellow = resolveColor(baseEmblem, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    DK_TRUE_HEIGHT,
    0x02,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;

  const pelvis = jointPt(rig, 0);
  const back = jointPt(rig, 1);
  const neck = jointPt(rig, 2);
  const headTop = jointPt(rig, 3);
  const faceFront = jointPt(rig, 4);
  const lHand = jointPt(rig, 7);
  const lFoot = jointPt(rig, 15);
  const lToe = jointPt(rig, 16);
  const rFoot = jointPt(rig, 19);
  const rToe = jointPt(rig, 20);

  const drawFoot = (foot: { x: number }, toe: { x: number }, shift: number) => {
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2 + rig.dir * shift * u * xs,
      y - 36 * u,
      95 * u * xs,
      42 * u,
      furColor,
      outlineColor,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Hunched massive gorilla torso leaning from back/pelvis up to neck
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -88, -60),
        offsetPt(rig, back, -12, 110),
        offsetPt(rig, neck, -26, 20),
        offsetPt(rig, neck, 76, -60),
        offsetPt(rig, pelvis, 140, -100),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    // One chunky simple slanted gorilla arm down toward the knuckles
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -86, -42),
        offsetPt(rig, neck, 16, -78),
        offsetPt(rig, lHand, 36, -98),
        offsetPt(rig, lHand, -62, -98),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );

    // Tan chest plate & red DK tie
    drawEllipse(
      ctx,
      neck.x - rig.dir * 4 * u,
      neck.y + 148 * u,
      74 * u * xs,
      88 * u,
      skinColor,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -22, -98),
        offsetPt(rig, neck, 28, -98),
        offsetPt(rig, neck, 44, -220),
        offsetPt(rig, neck, 8, -248),
        offsetPt(rig, neck, -24, -206),
      ],
      tieRed,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      neck.x + rig.dir * 12 * u,
      neck.y + 178 * u,
      16 * u * xs,
      12 * u,
      tieYellow,
    );

    // Head with iconic hair peak reaching head_top
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -110, -24),
        offsetPt(rig, neck, -68, 128),
        headTop,
        offsetPt(rig, neck, 108, 110),
        offsetPt(rig, neck, 130, -40),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    // Tan face oval reaching face_front
    drawEllipse(
      ctx,
      (neck.x + faceFront.x) / 2,
      (neck.y + faceFront.y) / 2 + 24 * u,
      108 * u * xs,
      68 * u,
      skinColor,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => drawFoot(lFoot, lToe, 28),
    drawBodyAndHead,
    () => drawFoot(rFoot, rToe, -42),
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
