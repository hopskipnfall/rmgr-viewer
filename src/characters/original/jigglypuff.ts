import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
import {
  basisPt,
  dotPt,
  drawEllipse,
  drawOrderedSides,
  drawOrientedEllipse,
  drawPoly,
  jointPt,
  lenPt,
  makeFacingBasis,
  makeJointRig,
  midPt,
  normPt,
  offsetPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "./jointDraw.js";

const JIGGLYPUFF_TRUE_HEIGHT = 335;

interface PuffPalette {
  lightPink: string;
  deepPink: string;
  innerEar: string;
  tealEye: string;
  white: string;
  mouth: string;
  outline: string;
  outlineWidth: number;
}

function drawJigglypuffAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: PuffPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const body = j(0);
  const headTop = j(1);
  const faceFront = j(2);
  const lSh = j(3);
  const lHand = j(4);
  const lTip = j(5);
  const rSh = j(6);
  const rHand = j(7);
  const rTip = j(8);
  const lFoot = j(9);
  const lToe = j(10);
  const rFoot = j(11);
  const rToe = j(12);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const faceBasis = makeFacingBasis(
    body,
    headTop,
    faceFront,
    worldUp,
    worldFwd,
  );
  const headUp = faceBasis.up;
  const headFwd = faceBasis.fwd;
  const sphereR = 140 * u;

  const isFrontView = actionStateId === 0xd0;
  const earUp = isFrontView ? worldUp : headUp;
  const earFwd = isFrontView ? worldFwd : headFwd;

  // Back ear is clearly visible behind sphere in most poses
  const drawBackEar = () => {
    const baseA = isFrontView ? 34 : 26;
    const tipX = isFrontView ? 88 : 78;
    const baseB = isFrontView ? 104 : 86;
    drawPoly(
      ctx,
      [
        basisPt(body, earFwd, earUp, baseA * u, sphereR * 0.72),
        basisPt(body, earFwd, earUp, tipX * u, sphereR + 36 * u),
        basisPt(body, earFwd, earUp, baseB * u, sphereR * 0.56),
      ],
      pal.lightPink,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(body, earFwd, earUp, (baseA + 16) * u, sphereR * 0.74),
        basisPt(body, earFwd, earUp, (tipX - 4) * u, sphereR + 20 * u),
        basisPt(body, earFwd, earUp, (baseB - 10) * u, sphereR * 0.62),
      ],
      pal.innerEar,
    );
  };

  const drawNearEar = () => {
    const baseA = isFrontView ? -104 : -78;
    const tipX = isFrontView ? -88 : -32;
    const baseB = isFrontView ? -34 : 8;
    drawPoly(
      ctx,
      [
        basisPt(
          body,
          earFwd,
          earUp,
          baseA * u,
          sphereR * (isFrontView ? 0.56 : 0.62),
        ),
        basisPt(
          body,
          earFwd,
          earUp,
          tipX * u,
          sphereR + (isFrontView ? 36 : 40) * u,
        ),
        basisPt(body, earFwd, earUp, baseB * u, sphereR * 0.72),
      ],
      pal.lightPink,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(
          body,
          earFwd,
          earUp,
          (baseA + 16) * u,
          sphereR * (isFrontView ? 0.62 : 0.66),
        ),
        basisPt(body, earFwd, earUp, (tipX + 4) * u, sphereR + 22 * u),
        basisPt(body, earFwd, earUp, (baseB - 16) * u, sphereR * 0.72),
      ],
      pal.innerEar,
    );
  };

  const drawFoot = (foot: JointPoint, toe: JointPoint) => {
    const vec = subPt(toe, foot);
    const fl = lenPt(vec);
    const fDir = fl > 8 * u ? normPt(vec, headFwd) : headFwd;
    const isLongKick = fl > 120 * u;
    const rx = isLongKick
      ? fl * 0.56 + 18 * u
      : Math.max(48 * u, fl * 0.56 + 20 * u);
    const ry = isLongKick ? 26 * u : 24 * u;
    const center = fl > 8 * u ? midPt(foot, toe) : foot;
    drawOrientedEllipse(
      ctx,
      center,
      rx,
      ry,
      fDir,
      pal.deepPink,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawArm = (sh: JointPoint, hand: JointPoint, tip: JointPoint) => {
    const root = {
      x: body.x + (sh.x - body.x) * 0.76,
      y: body.y + (sh.y - body.y) * 0.76,
    };
    const armVec = subPt(tip, root);
    const al = lenPt(armVec);
    const aDir = al > 8 * u ? normPt(armVec, headFwd) : headFwd;
    const isSlap = al > 110 * u;
    const rx = isSlap
      ? al * 0.55
      : Math.max(30 * u, Math.min(48 * u, al * 0.52));
    const ry = isSlap ? 24 * u : 25 * u;
    const center = isSlap ? midPt(root, tip) : midPt(root, midPt(hand, tip));
    drawOrientedEllipse(
      ctx,
      center,
      rx,
      ry,
      aDir,
      pal.lightPink,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawSwirl = () => {
    const s0 = basisPt(
      body,
      earFwd,
      earUp,
      (isFrontView ? -14 : 12) * u,
      sphereR * 0.72,
    );
    const s1 = basisPt(
      body,
      earFwd,
      earUp,
      (isFrontView ? 22 : 72) * u,
      sphereR + 28 * u,
    );
    const s2 = basisPt(
      body,
      earFwd,
      earUp,
      (isFrontView ? 48 : 114) * u,
      sphereR * 0.76,
    );
    const s3 = basisPt(
      body,
      earFwd,
      earUp,
      (isFrontView ? 4 : 44) * u,
      sphereR * 0.52,
    );
    const s4 = basisPt(
      body,
      earFwd,
      earUp,
      (isFrontView ? 20 : 66) * u,
      sphereR * 0.42,
    );
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.quadraticCurveTo(s1.x, s1.y, s2.x, s2.y);
    ctx.quadraticCurveTo(s3.x, s3.y, s4.x, s4.y);
    ctx.closePath();
    ctx.fillStyle = pal.deepPink;
    ctx.fill();
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = pal.outlineWidth;
    ctx.stroke();
  };

  const drawFace = () => {
    // In getup-facedown (0x4f) and jab2 (0xbf), Puff is mostly turned away; keep minimal swirl visible
    if (actionStateId === 0x4f) return;

    const frontShift = isFrontView ? 0 : 62 * u;
    const isSing = actionStateId === 0xe8 || actionStateId === 0xe9;
    const isRest = actionStateId === 0xea || actionStateId === 0xeb;

    const drawClosedEye = (along: number, rx: number, arcUp: boolean) => {
      const e = basisPt(body, earFwd, earUp, along, 10 * u);
      const angle = Math.atan2(earFwd.y, earFwd.x);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(angle);
      if (dotPt(earUp, perpPt(earFwd)) > 0) {
        ctx.scale(1, -1);
      }
      ctx.beginPath();
      if (arcUp) {
        // Gentle downward-curving closed eyelash arc (serene singing eyes)
        ctx.arc(
          0,
          -rx * 0.15,
          Math.max(0.1, rx * 0.78),
          0.18 * Math.PI,
          0.82 * Math.PI,
        );
      } else {
        // Peaceful sleeping eyelid arc
        ctx.moveTo(-rx * 0.72, 0);
        ctx.quadraticCurveTo(0, rx * 0.42, rx * 0.72, 0);
      }
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = Math.max(1.5, 9 * u);
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    };

    const drawEye = (along: number, r: number) => {
      const e = basisPt(body, earFwd, earUp, along, 10 * u);
      drawOrientedEllipse(ctx, e, r, r, earFwd, pal.tealEye, pal.outline, 1);
      const hi1 = basisPt(e, earFwd, earUp, r * 0.2, r * 0.24);
      const hi2 = basisPt(e, earFwd, earUp, -r * 0.14, -r * 0.24);
      drawOrientedEllipse(ctx, hi1, r * 0.36, r * 0.36, earFwd, pal.white);
      drawOrientedEllipse(ctx, hi2, r * 0.16, r * 0.16, earFwd, pal.white);
    };

    if (isSing || isRest) {
      drawClosedEye(frontShift - 18 * u, 30 * u, isSing);
      drawClosedEye(frontShift + 42 * u, 25 * u, isSing);
    } else if (isFrontView) {
      drawEye(-50 * u, 32 * u);
      drawEye(50 * u, 32 * u);
    } else {
      drawEye(frontShift - 18 * u, 32 * u);
      drawEye(frontShift + 42 * u, 26 * u);
    }

    // Mouth: tiny open "O" for Sing, calm tiny dot for Rest, smile otherwise
    const mouthC = basisPt(
      body,
      earFwd,
      earUp,
      isFrontView ? 0 : frontShift + 14 * u,
      -28 * u,
    );
    if (isSing) {
      drawOrientedEllipse(
        ctx,
        mouthC,
        13 * u,
        17 * u,
        earFwd,
        pal.mouth,
        pal.outline,
        0.9,
      );
      return;
    }
    if (isRest) {
      drawOrientedEllipse(ctx, mouthC, 8 * u, 6 * u, earFwd, pal.mouth);
      return;
    }
    const angle = Math.atan2(earFwd.y, earFwd.x);
    ctx.save();
    ctx.translate(mouthC.x, mouthC.y);
    ctx.rotate(angle);
    if (dotPt(earUp, perpPt(earFwd)) > 0) {
      ctx.scale(1, -1);
    }
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.1, 14 * u), 0, Math.PI);
    ctx.strokeStyle = pal.mouth;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  };

  const leftIsNear = !facingRight;
  const farFoot = leftIsNear ? { f: rFoot, t: rToe } : { f: lFoot, t: lToe };
  const nearFoot = leftIsNear ? { f: lFoot, t: lToe } : { f: rFoot, t: rToe };
  const farArm = leftIsNear
    ? { s: rSh, h: rHand, t: rTip }
    : { s: lSh, h: lHand, t: lTip };
  const nearArm = leftIsNear
    ? { s: lSh, h: lHand, t: lTip }
    : { s: rSh, h: rHand, t: rTip };

  drawBackEar();
  drawFoot(farFoot.f, farFoot.t);
  drawArm(farArm.s, farArm.h, farArm.t);
  // Iconic Jigglypuff round pink puff sphere
  drawEllipse(
    ctx,
    body.x,
    body.y,
    sphereR * 1.04,
    sphereR * 0.96,
    pal.lightPink,
    pal.outline,
    pal.outlineWidth,
  );
  drawNearEar();
  drawSwirl();
  drawFace();
  drawFoot(nearFoot.f, nearFoot.t);
  drawArm(nearArm.s, nearArm.h, nearArm.t);
}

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

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawJigglypuffAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        lightPink,
        deepPink,
        innerEar,
        tealEye,
        white: resolveColor("#ffffff", isOpponent),
        mouth: resolveColor("#be123c", isOpponent),
        outline: outlineColor,
        outlineWidth,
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
    return;
  }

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
