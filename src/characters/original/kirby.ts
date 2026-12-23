import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
import {
  drawEllipse,
  drawOrderedSides,
  jointPt,
  makeJointRig,
} from "./jointDraw.js";

const KIRBY_TRUE_HEIGHT = 292;

export function drawKirbyPolygons(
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
  const basePink = isMountainTheme
    ? "#fbcfe8"
    : isAutumnTheme
      ? "#fde68a"
      : "#f472b6";
  const baseFoot = isMountainTheme
    ? "#c026d3"
    : isAutumnTheme
      ? "#dc2626"
      : "#e11d48";
  const baseCheek = isMountainTheme
    ? "#f43f5e"
    : isAutumnTheme
      ? "#f87171"
      : "#fb7185";
  const baseEye = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#f59e0b"
      : "#3b82f6";
  const baseMouth = isMountainTheme
    ? "#701a75"
    : isAutumnTheme
      ? "#991b1b"
      : "#be123c";
  const baseOutline = isMountainTheme
    ? "rgba(49, 16, 66, 0.75)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let pinkColor = resolveColor(basePink, isOpponent);
  let redFootColor = resolveColor(baseFoot, isOpponent);
  let cheekColor = resolveColor(baseCheek, isOpponent);
  let eyeBlue = resolveColor(baseEye, isOpponent);
  let mouthColor = resolveColor(baseMouth, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    pinkColor = resolveColor(`hsl(${hue}, 85%, 65%)`, isOpponent);
    redFootColor = resolveColor(
      `hsl(${(hue + 45) % 360}, 90%, 55%)`,
      isOpponent,
    );
  } else if (isRoll) {
    pinkColor = resolveColor(basePink, isOpponent, 0.45);
    redFootColor = resolveColor(baseFoot, isOpponent, 0.45);
    cheekColor = resolveColor(baseCheek, isOpponent, 0.45);
    eyeBlue = resolveColor(baseEye, isOpponent, 0.45);
    mouthColor = resolveColor(baseMouth, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    KIRBY_TRUE_HEIGHT,
    0x08,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;
  const dir = rig.dir;

  const body = jointPt(rig, 0);
  const headTop = jointPt(rig, 1);
  const rSh = jointPt(rig, 6);
  const rHand = jointPt(rig, 7);
  const rTip = jointPt(rig, 8);
  const lFoot = jointPt(rig, 9);
  const lToe = jointPt(rig, 10);
  const rFoot = jointPt(rig, 11);
  const rToe = jointPt(rig, 12);

  // JP Kirby scales cleanly up (~302u vs 292u)!
  const s = Math.max(0.85, (y - headTop.y) / (u * KIRBY_TRUE_HEIGHT));
  const cy = (headTop.y + (y - 32 * u * s)) / 2;
  const ry = Math.max(1, (y - 32 * u * s - headTop.y) / 2);

  drawOrderedSides(
    rig.facingRight,
    () => {
      // Far foot & stubby arm peeking subtly on the far front/side behind sphere
      drawEllipse(
        ctx,
        (rFoot.x + rToe.x) / 2,
        y - 30 * u * s,
        68 * u * s * xs,
        32 * u * s,
        redFootColor,
        outlineColor,
        outlineWidth,
      );
      drawEllipse(
        ctx,
        body.x + dir * 116 * u * s,
        cy + 12 * u * s,
        26 * u * s * xs,
        30 * u * s,
        pinkColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      // Main pink ball (sits on top of feet, reaches head_top)
      drawEllipse(
        ctx,
        body.x,
        cy,
        130 * u * s * xs,
        ry,
        pinkColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      // Near foot & stubby arm on side/back joint, completely clear of eyes, cheeks & mouth
      drawEllipse(
        ctx,
        (lFoot.x + lToe.x) / 2,
        y - 30 * u * s,
        72 * u * s * xs,
        32 * u * s,
        redFootColor,
        outlineColor,
        outlineWidth,
      );
      drawEllipse(
        ctx,
        rHand.x + dir * 12 * u * s,
        (rSh.y + rTip.y) / 2,
        30 * u * s * xs,
        42 * u * s,
        pinkColor,
        outlineColor,
        outlineWidth,
      );
    },
  );

  // Face: Rosy Cheeks, Two Blue Eyes, Open Smile (always unobstructed on front of sphere)
  drawEllipse(
    ctx,
    body.x + dir * 42 * u * s,
    cy + 20 * u * s,
    22 * u * s * xs,
    14 * u * s,
    cheekColor,
  );
  drawEllipse(
    ctx,
    body.x + dir * 110 * u * s,
    cy + 20 * u * s,
    18 * u * s * xs,
    14 * u * s,
    cheekColor,
  );

  if (rig.absDir > 0.15) {
    const darkColor = resolveColor("#18181b", isOpponent);
    const whiteColor = resolveColor("#ffffff", isOpponent);
    const drawEye = (ex: number, rx: number, ryE: number) => {
      drawEllipse(ctx, ex, cy - 28 * u * s, rx * xs, ryE, darkColor);
      drawEllipse(ctx, ex, cy - 12 * u * s, rx * 0.85 * xs, ryE * 0.5, eyeBlue);
      drawEllipse(
        ctx,
        ex + dir * 2 * u * s,
        cy - 42 * u * s,
        rx * 0.45 * xs,
        ryE * 0.34,
        whiteColor,
      );
    };
    drawEye(body.x + dir * 68 * u * s, 14 * u * s, 32 * u * s);
    drawEye(body.x + dir * 104 * u * s, 12 * u * s, 29 * u * s);

    // Open smile / mouth between eyes
    ctx.beginPath();
    ctx.arc(
      body.x + dir * 88 * u * s,
      cy + 24 * u * s,
      Math.max(0.1, 14 * u * s),
      0,
      Math.PI,
    );
    ctx.fillStyle = mouthColor;
    ctx.fill();
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 0.8;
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
