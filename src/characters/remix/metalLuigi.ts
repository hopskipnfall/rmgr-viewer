import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "./common.js";
import { drawCharacterStateAuras, resolveColor } from "./common.js";
import {
  addPt,
  basisPt,
  boneBasis,
  dotPt,
  drawEllipse,
  drawOrderedSides,
  drawOrientedEllipse,
  drawOrientedLimb,
  drawPoly,
  jointPt,
  lenPt,
  makeFacingBasis,
  makeJointRig,
  midPt,
  mulPt,
  normPt,
  offsetPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "../original/jointDraw.js";

const METAL_LUIGI_TRUE_HEIGHT = 487;
const METAL_LUIGI_HEAD_LEN = 212;

interface MetalLuigiPalette {
  light: string;
  mid: string;
  slate: string;
  dark: string;
  outline: string;
  outlineWidth: number;
}

function drawMetalLuigiAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  pal: MetalLuigiPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Joint indices (metalLuigi 0x45, len=20)
  const pelvis = j(0);
  const neck = j(1);
  const headTop = j(2);
  const faceFront = j(3);
  const lSh = j(4);
  const lElb = j(5);
  const lHand = j(6);
  const lTip = j(7);
  const rSh = j(8);
  const rElb = j(9);
  const rHand = j(10);
  const rTip = j(11);
  const lHip = j(12);
  const lKnee = j(13);
  const lFoot = j(14);
  const lToe = j(15);
  const rHip = j(16);
  const rKnee = j(17);
  const rFoot = j(18);
  const rToe = j(19);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const headBasis = makeFacingBasis(
    neck,
    headTop,
    faceFront,
    worldUp,
    worldFwd,
  );
  const headUp = headBasis.up;
  const headFwd = headBasis.fwd;
  const hs = Math.max(
    0.85,
    lenPt(subPt(headTop, neck)) / (u * METAL_LUIGI_HEAD_LEN),
  );

  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const torsoRight = perpPt(torsoUp);
  const torsoFwdSign = dotPt(headFwd, torsoRight) >= -0.05 ? 1 : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const thigh = boneBasis(hip, knee, mulPt(torsoUp, -1));
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      25 * u,
      23 * u,
      pal.slate,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
    );
    drawEllipse(ctx, knee.x, knee.y, 22 * u, 22 * u, pal.slate);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      23 * u,
      21 * u,
      pal.slate,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
    );
    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const shoeDir = footLen > 10 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    // Scale metallic boot up cleanly for oversized kicks (jab3, dsmash)
    const shoeRx = Math.max(46 * u, Math.min(115 * u, 26 * u + footLen * 0.48));
    const shoeRy = Math.max(22 * u, Math.min(54 * u, 16 * u + footLen * 0.18));
    const shoeCenter =
      footLen > 10 * u ? addPt(foot, mulPt(shoeDir, footLen * 0.48)) : foot;
    drawOrientedEllipse(
      ctx,
      shoeCenter,
      shoeRx,
      shoeRy,
      shoeDir,
      pal.dark,
      pal.outline,
      pal.outlineWidth,
    );
    // Flat chrome toe highlight
    drawOrientedEllipse(
      ctx,
      addPt(shoeCenter, mulPt(shoeDir, shoeRx * 0.18)),
      shoeRx * 0.42,
      shoeRy * 0.36,
      shoeDir,
      pal.mid,
    );
  };

  const drawArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
  ) => {
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      19 * u,
      17 * u,
      pal.mid,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 16 * u, 16 * u, pal.mid);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      17 * u,
      15.5 * u,
      pal.mid,
      pal.outline,
      pal.outlineWidth,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const gloveDir =
      tipLen > 8 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    // Oversized chrome fists on jab1/2, fsmash, usmash, super-jump-punch
    const gloveRx = Math.max(29 * u, Math.min(112 * u, 16 * u + tipLen * 0.42));
    const gloveRy = Math.max(27 * u, Math.min(82 * u, 16 * u + tipLen * 0.3));
    const gloveCenter =
      tipLen > 8 * u ? addPt(hand, mulPt(gloveDir, tipLen * 0.45)) : hand;
    drawOrientedEllipse(
      ctx,
      gloveCenter,
      gloveRx,
      gloveRy,
      gloveDir,
      pal.light,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const hipMid = midPt(lHip, rHip);
    const bot = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-16 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.7),
      ),
    );
    const top = addPt(neck, mulPt(torsoUp, -6 * u));
    const hw = 52 * u;

    // Silver shirt
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -hw, 0),
        basisPt(top, torsoFwd, torsoUp, hw, 0),
        basisPt(bot, torsoFwd, torsoUp, hw, 0),
        basisPt(bot, torsoFwd, torsoUp, -hw, 0),
      ],
      pal.mid,
      pal.outline,
      pal.outlineWidth,
    );
    // Dark steel overalls bib
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -hw * 0.78, -10 * u),
        basisPt(top, torsoFwd, torsoUp, hw * 0.78, -10 * u),
        basisPt(bot, torsoFwd, torsoUp, hw * 0.92, 0),
        basisPt(bot, torsoFwd, torsoUp, -hw * 0.92, 0),
      ],
      pal.slate,
      pal.outline,
      pal.outlineWidth,
    );
    // Flat vertical chrome sheen strip
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -12 * u, -10 * u),
        basisPt(top, torsoFwd, torsoUp, 12 * u, -10 * u),
        basisPt(bot, torsoFwd, torsoUp, 14 * u, 0),
        basisPt(bot, torsoFwd, torsoUp, -10 * u, 0),
      ],
      pal.light,
    );
    // Chrome button
    const btnPos = basisPt(top, torsoFwd, torsoUp, hw * 0.45, -34 * u);
    drawEllipse(
      ctx,
      btnPos.x,
      btnPos.y,
      12 * u,
      12 * u,
      pal.light,
      pal.outline,
      0.8,
    );
  };

  const drawHead = () => {
    const headCenter = basisPt(neck, headFwd, headUp, 10 * u * hs, 74 * u * hs);
    drawOrientedEllipse(
      ctx,
      headCenter,
      68 * u * hs,
      72 * u * hs,
      headFwd,
      pal.mid,
      pal.outline,
      pal.outlineWidth,
    );
    // Flat specular chrome cheek band
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -16 * u * hs, 124 * u * hs),
        basisPt(neck, headFwd, headUp, 18 * u * hs, 124 * u * hs),
        basisPt(neck, headFwd, headUp, 10 * u * hs, 24 * u * hs),
        basisPt(neck, headFwd, headUp, -24 * u * hs, 24 * u * hs),
      ],
      pal.light,
    );

    // Big metal nose
    const nosePos = basisPt(neck, headFwd, headUp, 102 * u * hs, 64 * u * hs);
    drawOrientedEllipse(
      ctx,
      nosePos,
      30 * u * hs,
      23 * u * hs,
      headFwd,
      pal.mid,
      pal.outline,
      pal.outlineWidth,
    );

    // Dark slate mustache
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, 28 * u * hs, 48 * u * hs),
        basisPt(neck, headFwd, headUp, 98 * u * hs, 42 * u * hs),
        basisPt(neck, headFwd, headUp, 88 * u * hs, 24 * u * hs),
        basisPt(neck, headFwd, headUp, 28 * u * hs, 30 * u * hs),
      ],
      pal.dark,
    );

    // Eye
    const eyePos = basisPt(neck, headFwd, headUp, 44 * u * hs, 92 * u * hs);
    drawOrientedEllipse(
      ctx,
      eyePos,
      11 * u * hs,
      20 * u * hs,
      headFwd,
      pal.dark,
    );

    // Metallic Luigi cap dome & visor
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -64 * u * hs, 102 * u * hs),
        basisPt(neck, headFwd, headUp, -68 * u * hs, 188 * u * hs),
        basisPt(neck, headFwd, headUp, 0, 212 * u * hs),
        basisPt(neck, headFwd, headUp, 78 * u * hs, 182 * u * hs),
        basisPt(neck, headFwd, headUp, 66 * u * hs, 126 * u * hs),
        basisPt(neck, headFwd, headUp, 128 * u * hs, 134 * u * hs),
        basisPt(neck, headFwd, headUp, 100 * u * hs, 114 * u * hs),
        basisPt(neck, headFwd, headUp, -50 * u * hs, 102 * u * hs),
      ],
      pal.dark,
      pal.outline,
      pal.outlineWidth,
    );
    // Flat chrome cap sheen panel
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -40 * u * hs, 128 * u * hs),
        basisPt(neck, headFwd, headUp, -18 * u * hs, 192 * u * hs),
        basisPt(neck, headFwd, headUp, 8 * u * hs, 196 * u * hs),
        basisPt(neck, headFwd, headUp, 32 * u * hs, 142 * u * hs),
        basisPt(neck, headFwd, headUp, -4 * u * hs, 118 * u * hs),
      ],
      pal.light,
    );
  };

  const leftIsNear = !facingRight;
  const farLeg = leftIsNear
    ? { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe }
    : { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe };
  const nearLeg = leftIsNear
    ? { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe }
    : { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe };
  const farArm = leftIsNear
    ? { sh: rSh, elb: rElb, hand: rHand, tip: rTip }
    : { sh: lSh, elb: lElb, hand: lHand, tip: lTip };
  const nearArm = leftIsNear
    ? { sh: lSh, elb: lElb, hand: lHand, tip: lTip }
    : { sh: rSh, elb: rElb, hand: rHand, tip: rTip };

  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorso();
  drawHead();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

export function drawMetalLuigiPolygons(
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
    inCombo && !taunting ? x + (actionFrameCounter % 2 === 0 ? 1.0 : -1.0) : x;
  const facingRight = effectiveDir >= 0;
  if (taunting) {
    const spinAngle = actionFrameCounter * 0.125 * (facingRight ? 1 : -1);
    ctx.translate(posX, centerY);
    ctx.rotate(spinAngle);
    ctx.translate(-posX, -centerY);
  }

  const isMountain = backgroundTheme === "mountain";
  const isAutumn = backgroundTheme === "autumn";

  // Flat-colored metallic chrome/silver/slate palette (NO gradients, per GUIDE.md)
  const baseLight = isMountain ? "#f1f5f9" : isAutumn ? "#f5f5f4" : "#eef2f6";
  const baseMid = isMountain ? "#cbd5e1" : isAutumn ? "#d6d3d1" : "#bdc5ce";
  const baseSlate = isMountain ? "#64748b" : isAutumn ? "#57534e" : "#5a6573";
  const baseDark = isMountain ? "#334155" : isAutumn ? "#292524" : "#2f3947";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.9)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.9)"
      : "rgba(15, 23, 42, 0.85)";

  let light = resolveColor(baseLight, isOpponent);
  let mid = resolveColor(baseMid, isOpponent);
  let slate = resolveColor(baseSlate, isOpponent);
  let dark = resolveColor(baseDark, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 14) % 360;
    light = resolveColor(`hsl(${hue}, 65%, 82%)`, isOpponent);
    mid = resolveColor(`hsl(${hue}, 40%, 66%)`, isOpponent);
  } else if (isRoll) {
    light = resolveColor(baseLight, isOpponent, 0.45);
    mid = resolveColor(baseMid, isOpponent, 0.45);
    slate = resolveColor(baseSlate, isOpponent, 0.45);
    dark = resolveColor(baseDark, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    METAL_LUIGI_TRUE_HEIGHT,
    0x45,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawMetalLuigiAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      {
        light,
        mid,
        slate,
        dark,
        outline,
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

  // Joint indices (metalLuigi 0x45, len=20)
  // 0 pelvis, 1 neck, 2 head_top, 3 face_front
  // left (-1): 4 sh, 5 elb, 6 hand, 7 tip; 12 hip, 13 knee, 14 foot, 15 toe
  // right (+1): 8 sh, 9 elb, 10 hand, 11 tip; 16 hip, 17 knee, 18 foot, 19 toe
  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const headTop = jointPt(rig, 2);
  const faceFront = jointPt(rig, 3);

  const drawLeg = (hipI: number, footI: number, toeI: number) => {
    const hip = jointPt(rig, hipI);
    const foot = jointPt(rig, footI);
    const toe = jointPt(rig, toeI);
    // Steel overall leg
    drawOrientedLimb(
      ctx,
      hip,
      foot,
      26 * u * xs,
      24 * u * xs,
      slate,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      12 * u,
      6 * u,
    );
    // Flat metallic boot
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2,
      y - 18 * u,
      46 * u * xs,
      22 * u,
      dark,
      outline,
      outlineWidth,
    );
  };

  const drawGlove = (
    shI: number,
    elbI: number,
    handI: number,
    tipI: number,
  ) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    const tip = jointPt(rig, tipI);
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      21 * u * xs,
      20 * u * xs,
      mid,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      6 * u,
      6 * u,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      20 * u * xs,
      19 * u * xs,
      mid,
      outline,
      outlineWidth,
      { x: 1, y: 0 },
      5 * u,
      6 * u,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) / 2,
      (hand.y + tip.y) / 2,
      30 * u * xs,
      28 * u,
      light,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Metallic silver shirt + dark steel overalls (following idle.png chunky upright stance)
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -54 * xs, -10),
        offsetPt(rig, neck, 46 * xs, -10),
        offsetPt(rig, pelvis, 54 * xs, -14),
        offsetPt(rig, pelvis, -54 * xs, -14),
      ],
      mid,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -42 * xs, -26),
        offsetPt(rig, neck, 42 * xs, -26),
        offsetPt(rig, pelvis, 50 * xs, -14),
        offsetPt(rig, pelvis, -50 * xs, -14),
      ],
      slate,
      outline,
      outlineWidth,
    );
    // Flat vertical chrome sheen strip across torso
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -12 * xs, -18),
        offsetPt(rig, neck, 12 * xs, -18),
        offsetPt(rig, pelvis, 16 * xs, -10),
        offsetPt(rig, pelvis, -8 * xs, -10),
      ],
      light,
    );
    // Chrome button
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 26 * u * xs,
      neck.y + 52 * u,
      12 * u * xs,
      12 * u,
      light,
      outline,
      0.8,
    );

    // Chrome Luigi head
    drawEllipse(
      ctx,
      neck.x + rig.dir * 8 * u * xs,
      neck.y - 78 * u,
      68 * u * xs,
      74 * u,
      mid,
      outline,
      outlineWidth,
    );
    // Flat specular cheek band for unmistakable metal look
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -18 * xs, 132),
        offsetPt(rig, neck, 18 * xs, 132),
        offsetPt(rig, neck, 10 * xs, 28),
        offsetPt(rig, neck, -26 * xs, 28),
      ],
      light,
    );

    // Big metal nose reaching face_front
    drawEllipse(
      ctx,
      faceFront.x - rig.dir * 22 * u * xs,
      faceFront.y,
      34 * u * xs,
      24 * u,
      mid,
      outline,
      outlineWidth,
    );

    // Dark steel mustache & eye
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 28 * xs, 52),
        offsetPt(rig, neck, 94 * xs, 44),
        offsetPt(rig, neck, 84 * xs, 26),
        offsetPt(rig, neck, 28 * xs, 34),
      ],
      dark,
    );
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        neck.x + rig.dir * 42 * u * xs,
        neck.y - 98 * u,
        11 * u * xs,
        20 * u,
        dark,
      );
    }

    // Classic rounded metallic Luigi cap dome & bold visor reaching head_top
    ctx.beginPath();
    ctx.moveTo(neck.x - rig.dir * 66 * u * xs, neck.y - 102 * u);
    ctx.quadraticCurveTo(
      neck.x - rig.dir * 76 * u * xs,
      headTop.y + 8 * u,
      headTop.x,
      headTop.y + 2 * u,
    );
    ctx.quadraticCurveTo(
      neck.x + rig.dir * 96 * u * xs,
      headTop.y + 18 * u,
      neck.x + rig.dir * 68 * u * xs,
      neck.y - 126 * u,
    );
    ctx.lineTo(neck.x + rig.dir * 130 * u * xs, neck.y - 134 * u);
    ctx.lineTo(neck.x + rig.dir * 102 * u * xs, neck.y - 114 * u);
    ctx.lineTo(neck.x - rig.dir * 52 * u * xs, neck.y - 102 * u);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = outlineWidth;
    ctx.stroke();
    // Bright flat chrome cap sheen panel
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -44 * xs, 128),
        offsetPt(rig, neck, -20 * xs, 198),
        offsetPt(rig, headTop, 6 * xs, -16),
        offsetPt(rig, neck, 34 * xs, 142),
        offsetPt(rig, neck, -4 * xs, 118),
      ],
      light,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(12, 14, 15);
      drawGlove(4, 5, 6, 7);
    },
    drawBodyAndHead,
    () => {
      drawLeg(16, 18, 19);
      drawGlove(8, 9, 10, 11);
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
