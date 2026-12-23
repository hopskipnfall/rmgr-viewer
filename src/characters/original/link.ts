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

const LINK_TRUE_HEIGHT = 559;

export function drawLinkPolygons(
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
  const baseTunic = isMountainTheme
    ? "#6366f1"
    : isAutumnTheme
      ? "#dc2626"
      : "#16a34a";
  const baseHair = isMountainTheme
    ? "#fde047"
    : isAutumnTheme
      ? "#fbbf24"
      : "#facc15";
  const baseSkin = isMountainTheme
    ? "#fce7f3"
    : isAutumnTheme
      ? "#fed7aa"
      : "#fed7aa";
  const baseLeather = isMountainTheme
    ? "#3b0764"
    : isAutumnTheme
      ? "#451a03"
      : "#78350f";
  const baseShield = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#1c1917"
      : "#1e3a8a";
  const baseShieldSilver = isMountainTheme
    ? "#f1f5f9"
    : isAutumnTheme
      ? "#f59e0b"
      : "#cbd5e1";
  const baseWhite = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fffbeb"
      : "#f8fafc";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let tunicGreen = resolveColor(baseTunic, isOpponent);
  let blondeHair = resolveColor(baseHair, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let leatherBrown = resolveColor(baseLeather, isOpponent);
  let shieldBlue = resolveColor(baseShield, isOpponent);
  let shieldSilver = resolveColor(baseShieldSilver, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    tunicGreen = resolveColor(`hsl(${hue}, 85%, 45%)`, isOpponent);
    shieldBlue = resolveColor(
      `hsl(${(hue + 180) % 360}, 80%, 45%)`,
      isOpponent,
    );
  } else if (isRoll) {
    tunicGreen = resolveColor(baseTunic, isOpponent, 0.45);
    blondeHair = resolveColor(baseHair, isOpponent, 0.45);
    skinColor = resolveColor(baseSkin, isOpponent, 0.45);
    leatherBrown = resolveColor(baseLeather, isOpponent, 0.45);
    shieldBlue = resolveColor(baseShield, isOpponent, 0.45);
    shieldSilver = resolveColor(baseShieldSilver, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    LINK_TRUE_HEIGHT,
    0x05,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;

  const pelvis = jointPt(rig, 0);
  const chest = jointPt(rig, 1);
  const neck = jointPt(rig, 2);
  const head = jointPt(rig, 3);
  const headTop = jointPt(rig, 4);
  const faceFront = jointPt(rig, 5);
  const capTip = jointPt(rig, 23);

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
        offsetPt(rig, hip, -20, 0),
        offsetPt(rig, hip, 20, 0),
        offsetPt(rig, knee, 18, 0),
        offsetPt(rig, knee, -18, 0),
      ],
      whiteColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -24, 0),
        offsetPt(rig, knee, 28, 0),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x - rig.dir * 24 * u, y },
      ],
      leatherBrown,
      outlineColor,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Hylian shield on back
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -32, -8),
        offsetPt(rig, neck, -98, -12),
        offsetPt(rig, pelvis, -88, 12),
        offsetPt(rig, pelvis, -26, 20),
      ],
      shieldBlue,
      shieldSilver,
      1.5,
    );

    // Floppy green cap trailing to cap_tip
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -28, 36),
        capTip,
        headTop,
        offsetPt(rig, head, 62, 54),
      ],
      tunicGreen,
      outlineColor,
      outlineWidth,
    );

    // Green tunic & brown belt
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -52, -4),
        offsetPt(rig, neck, 52, -4),
        offsetPt(rig, pelvis, 68, -68),
        offsetPt(rig, pelvis, -58, -68),
      ],
      tunicGreen,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, chest, -48, 0),
        offsetPt(rig, chest, 52, 0),
        offsetPt(rig, chest, 52, -24),
        offsetPt(rig, chest, -48, -24),
      ],
      leatherBrown,
    );

    // Head, pointed elf ear, blonde hair bangs
    drawEllipse(
      ctx,
      head.x + rig.dir * 18 * u,
      head.y - 24 * u,
      58 * u * xs,
      48 * u,
      skinColor,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -22, 18),
        offsetPt(rig, head, -74, 34),
        offsetPt(rig, head, -24, 0),
      ],
      skinColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -24, 58),
        faceFront,
        offsetPt(rig, head, 68, 22),
        offsetPt(rig, head, 12, 34),
      ],
      blondeHair,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => drawLeg(14, 15, 16, 17),
    drawBodyAndHead,
    () => drawLeg(18, 19, 20, 21),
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
