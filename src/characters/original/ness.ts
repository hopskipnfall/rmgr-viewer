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

const NESS_TRUE_HEIGHT = 434;

export function drawNessPolygons(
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
  const baseCapRed = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#dc2626"
      : "#dc2626";
  const baseBrimBlue = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#292524"
      : "#2563eb";
  const baseStripeYellow = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#f59e0b"
      : "#facc15";
  const baseStripeBlue = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#991b1b"
      : "#1e3a8a";
  const baseBackpackBrown = isMountainTheme
    ? "#818cf8"
    : isAutumnTheme
      ? "#d97706"
      : "#92400e";
  const baseSkin = isMountainTheme
    ? "#fce7f3"
    : isAutumnTheme
      ? "#fed7aa"
      : "#fed7aa";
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

  let capRed = resolveColor(baseCapRed, isOpponent);
  let brimBlue = resolveColor(baseBrimBlue, isOpponent);
  let stripeYellow = resolveColor(baseStripeYellow, isOpponent);
  let stripeBlue = resolveColor(baseStripeBlue, isOpponent);
  let backpackBrown = resolveColor(baseBackpackBrown, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    capRed = resolveColor(`hsl(${hue}, 85%, 55%)`, isOpponent);
    stripeYellow = resolveColor(
      `hsl(${(hue + 60) % 360}, 90%, 55%)`,
      isOpponent,
    );
  } else if (isRoll) {
    capRed = resolveColor(baseCapRed, isOpponent, 0.45);
    brimBlue = resolveColor(baseBrimBlue, isOpponent, 0.45);
    stripeYellow = resolveColor(baseStripeYellow, isOpponent, 0.45);
    stripeBlue = resolveColor(baseStripeBlue, isOpponent, 0.45);
    backpackBrown = resolveColor(baseBackpackBrown, isOpponent, 0.45);
    skinColor = resolveColor(baseSkin, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    NESS_TRUE_HEIGHT,
    0x0b,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;
  const dir = rig.dir;

  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const headTop = jointPt(rig, 2);
  const lFoot = jointPt(rig, 14);
  const lToe = jointPt(rig, 15);
  const rFoot = jointPt(rig, 18);
  const rToe = jointPt(rig, 19);

  // Backpack
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -80, -4),
      offsetPt(rig, neck, -32, -4),
      offsetPt(rig, pelvis, -28, -4),
      offsetPt(rig, pelvis, -78, -4),
    ],
    backpackBrown,
    outlineColor,
    outlineWidth,
  );

  const drawSockShoe = (
    foot: { x: number; y: number },
    toe: { x: number; y: number },
  ) => {
    drawPoly(
      ctx,
      [
        { x: foot.x - dir * 16 * u, y: pelvis.y + 68 * u },
        { x: foot.x + dir * 16 * u, y: pelvis.y + 68 * u },
        { x: foot.x + dir * 16 * u, y: y - 16 * u },
        { x: foot.x - dir * 16 * u, y: y - 16 * u },
      ],
      whiteColor,
    );
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2,
      y - 16 * u,
      42 * u * xs,
      20 * u,
      capRed,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawSockShoe(lFoot, lToe);
    },
    () => {
      // Blue shorts
      drawPoly(
        ctx,
        [
          offsetPt(rig, pelvis, -58, 10),
          offsetPt(rig, pelvis, 58, 10),
          offsetPt(rig, pelvis, 58, -68),
          offsetPt(rig, pelvis, -58, -68),
        ],
        stripeBlue,
        outlineColor,
        outlineWidth,
      );
      // Yellow & blue striped shirt
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -56, 2),
          offsetPt(rig, neck, 56, 2),
          offsetPt(rig, pelvis, 58, 10),
          offsetPt(rig, pelvis, -58, 10),
        ],
        stripeYellow,
        outlineColor,
        outlineWidth,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -56, -28),
          offsetPt(rig, neck, 56, -28),
          offsetPt(rig, neck, 56, -54),
          offsetPt(rig, neck, -56, -54),
        ],
        stripeBlue,
      );
    },
    () => {
      drawSockShoe(rFoot, rToe);
    },
  );

  // Big round head
  const headCy = neck.y - 84 * u;
  drawEllipse(
    ctx,
    neck.x + dir * 16 * u,
    headCy,
    78 * u * xs,
    86 * u,
    skinColor,
  );

  // Eye & smile
  if (rig.absDir > 0.15) {
    drawEllipse(
      ctx,
      neck.x + dir * 58 * u,
      headCy - 4 * u,
      11 * u * xs,
      17 * u,
      resolveColor("#18181b", isOpponent),
    );
    ctx.beginPath();
    ctx.arc(
      neck.x + dir * 50 * u,
      headCy + 34 * u,
      Math.max(0.1, 14 * u),
      0,
      Math.PI,
    );
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Red cap dome
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -68, 118),
      offsetPt(rig, neck, -54, 184),
      headTop,
      offsetPt(rig, neck, 94, 166),
      offsetPt(rig, neck, 62, 118),
    ],
    capRed,
    outlineColor,
    outlineWidth,
  );

  // Bold blue baseball cap brim extending prominently forward like the original drawing
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, 28, 138),
      offsetPt(rig, neck, 146, 128),
      offsetPt(rig, neck, 90, 108),
    ],
    brimBlue,
    outlineColor,
    outlineWidth,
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
