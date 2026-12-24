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

const DR_MARIO_TRUE_HEIGHT = 436;
const DR_MARIO_HEAD_LEN = 198;

interface DoctorPalette {
  coat: string;
  brown: string;
  skin: string;
  tie: string;
  silver: string;
  dark: string;
  outline: string;
  outlineWidth: number;
}

function drawDoctorAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  pal: DoctorPalette,
  refHeadLen: number,
  isLuigi: boolean,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // 0 pelvis | 1 neck | 2 head_top | 3 face_front
  // 4..7 L arm | 8..11 R arm | 12..15 L leg | 16..19 R leg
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
  const hs = Math.max(0.85, lenPt(subPt(headTop, neck)) / (u * refHeadLen));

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
      26 * u,
      23 * u,
      pal.coat,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
    );
    drawEllipse(ctx, knee.x, knee.y, 22 * u, 22 * u, pal.coat);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      23 * u,
      21 * u,
      pal.coat,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
    );
    // Scale shoe up generously for oversized kicks (jab3, dsmash, uair!)
    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const shoeDir = footLen > 10 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const shoeRx = Math.max(46 * u, Math.min(125 * u, 26 * u + footLen * 0.5));
    const shoeRy = Math.max(22 * u, Math.min(60 * u, 16 * u + footLen * 0.22));
    const shoeCenter =
      footLen > 10 * u ? addPt(foot, mulPt(shoeDir, footLen * 0.48)) : foot;
    drawOrientedEllipse(
      ctx,
      shoeCenter,
      shoeRx,
      shoeRy,
      shoeDir,
      pal.brown,
      pal.outline,
      pal.outlineWidth,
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
      21 * u,
      18 * u,
      pal.coat,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 17 * u, 17 * u, pal.coat);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      18 * u,
      16 * u,
      pal.coat,
      pal.outline,
      pal.outlineWidth,
    );
    // Scale fist up generously for oversized punches (jab1/2, fsmash, fair!)
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const gloveDir =
      tipLen > 8 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    const gloveRx = Math.max(29 * u, Math.min(138 * u, 16 * u + tipLen * 0.48));
    const gloveRy = Math.max(27 * u, Math.min(96 * u, 16 * u + tipLen * 0.34));
    const gloveCenter =
      tipLen > 8 * u ? addPt(hand, mulPt(gloveDir, tipLen * 0.45)) : hand;
    drawOrientedEllipse(
      ctx,
      gloveCenter,
      gloveRx,
      gloveRy,
      gloveDir,
      pal.coat,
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
        Math.min(-34 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.8 - 22 * u),
      ),
    );
    const top = addPt(neck, mulPt(torsoUp, -4 * u));
    const topHW = (isLuigi ? 46 : 54) * u;
    const botHW = (isLuigi ? 76 : 84) * u;

    // White lab coat flaring below hips
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -topHW, 0),
        basisPt(top, torsoFwd, torsoUp, topHW, 0),
        basisPt(bot, torsoFwd, torsoUp, botHW, 0),
        basisPt(bot, torsoFwd, torsoUp, -botHW, 0),
      ],
      pal.coat,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold red/green tie
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, topHW * 0.38, 0),
        basisPt(top, torsoFwd, torsoUp, topHW * 0.78, -2 * u),
        basisPt(pelvis, torsoFwd, torsoUp, botHW * 0.65, 16 * u),
        basisPt(pelvis, torsoFwd, torsoUp, botHW * 0.44, 20 * u),
      ],
      pal.tie,
    );
    // Silver stethoscope disc
    const stethC = basisPt(pelvis, torsoFwd, torsoUp, botHW * 0.72, 6 * u);
    drawEllipse(
      ctx,
      stethC.x,
      stethC.y,
      13 * u,
      13 * u,
      pal.silver,
      pal.dark,
      1.2,
    );
  };

  const drawHead = () => {
    const headCenter = basisPt(
      neck,
      headFwd,
      headUp,
      10 * u * hs,
      (isLuigi ? 84 : 78) * u * hs,
    );
    drawOrientedEllipse(
      ctx,
      headCenter,
      (isLuigi ? 72 : 78) * u * hs,
      (isLuigi ? 86 : 78) * u * hs,
      headFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Big round nose
    const noseC = basisPt(
      neck,
      headFwd,
      headUp,
      (isLuigi ? 96 : 98) * u * hs,
      62 * u * hs,
    );
    drawOrientedEllipse(
      ctx,
      noseC,
      31 * u * hs,
      23 * u * hs,
      headFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Mustache
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, 26 * u * hs, 44 * u * hs),
        basisPt(neck, headFwd, headUp, 92 * u * hs, 46 * u * hs),
        basisPt(neck, headFwd, headUp, 88 * u * hs, 20 * u * hs),
        basisPt(neck, headFwd, headUp, 34 * u * hs, 22 * u * hs),
      ],
      pal.dark,
    );
    // Eye
    const eyeC = basisPt(neck, headFwd, headUp, 52 * u * hs, 92 * u * hs);
    drawOrientedEllipse(ctx, eyeC, 9 * u * hs, 16 * u * hs, headFwd, pal.dark);
    // Rounded brown hair cap up to headTop matching approved Idle peak
    const capTop = Math.max(
      (isLuigi ? 210 : 194) * u * hs,
      Math.min(
        (isLuigi ? 236 : 218) * u * hs,
        dotPt(subPt(headTop, neck), headUp),
      ),
    );
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -76 * u * hs, 124 * u * hs),
        basisPt(neck, headFwd, headUp, -92 * u * hs, 28 * u * hs),
        basisPt(neck, headFwd, headUp, -42 * u * hs, 28 * u * hs),
        basisPt(neck, headFwd, headUp, -20 * u * hs, 76 * u * hs),
        basisPt(neck, headFwd, headUp, 66 * u * hs, 130 * u * hs),
        basisPt(neck, headFwd, headUp, 48 * u * hs, capTop - 8 * u * hs),
        basisPt(neck, headFwd, headUp, -28 * u * hs, capTop - 26 * u * hs),
      ],
      pal.brown,
      pal.outline,
      pal.outlineWidth,
    );
    // Silver head mirror band flush along hairline + forehead reflector disc
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -82 * u * hs, 76 * u * hs),
        basisPt(neck, headFwd, headUp, 72 * u * hs, 134 * u * hs),
        basisPt(neck, headFwd, headUp, 74 * u * hs, 118 * u * hs),
        basisPt(neck, headFwd, headUp, -78 * u * hs, 60 * u * hs),
      ],
      pal.silver,
      pal.dark,
      1,
    );
    const mirrorC = basisPt(
      neck,
      headFwd,
      headUp,
      (isLuigi ? 74 : 78) * u * hs,
      (isLuigi ? 156 : 144) * u * hs,
    );
    drawOrientedEllipse(
      ctx,
      mirrorC,
      9 * u * hs,
      28 * u * hs,
      headFwd,
      pal.silver,
      pal.dark,
      1.2,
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

export function drawDrMarioPolygons(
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

  const isMountain = backgroundTheme === "mountain";
  const isAutumn = backgroundTheme === "autumn";

  const baseCoat = isMountain ? "#f8fafc" : isAutumn ? "#fffbeb" : "#f0f0f8";
  const baseBrown = isMountain ? "#7c2d12" : isAutumn ? "#78350f" : "#7d2900";
  const baseSkin = isMountain ? "#fde68a" : isAutumn ? "#fed7aa" : "#f7de94";
  const baseTie = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#f70000";
  const baseSilver = isMountain ? "#cbd5e1" : isAutumn ? "#d6d3d1" : "#d4d4d4";
  const baseDark = isMountain ? "#0f172a" : isAutumn ? "#1c1917" : "#18181b";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let coat = resolveColor(baseCoat, isOpponent);
  let brown = resolveColor(baseBrown, isOpponent);
  let skin = resolveColor(baseSkin, isOpponent);
  let tie = resolveColor(baseTie, isOpponent);
  let silver = resolveColor(baseSilver, isOpponent);
  let dark = resolveColor(baseDark, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    tie = resolveColor(`hsl(${hue}, 90%, 52%)`, isOpponent);
    brown = resolveColor(`hsl(${(hue + 40) % 360}, 70%, 30%)`, isOpponent);
  } else if (isRoll) {
    coat = resolveColor(baseCoat, isOpponent, 0.45);
    brown = resolveColor(baseBrown, isOpponent, 0.45);
    skin = resolveColor(baseSkin, isOpponent, 0.45);
    tie = resolveColor(baseTie, isOpponent, 0.45);
    silver = resolveColor(baseSilver, isOpponent, 0.45);
    dark = resolveColor(baseDark, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    DR_MARIO_TRUE_HEIGHT,
    0x20,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawDoctorAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      {
        coat,
        brown,
        skin,
        tie,
        silver,
        dark,
        outline,
        outlineWidth,
      },
      DR_MARIO_HEAD_LEN,
      false,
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

  // 0 pelvis | 1 neck | 2 head_top | 3 face_front
  // 4..7 L arm | 8..11 R arm | 12..15 L leg | 16..19 R leg
  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const headTop = jointPt(rig, 2);
  const faceFront = jointPt(rig, 3);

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
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      28 * u,
      26 * u,
      coat,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      26 * u,
      22 * u,
      coat,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -32, 24),
        offsetPt(rig, foot, 30, 22),
        { x: toe.x + rig.dir * 6 * u, y },
        { x: foot.x - rig.dir * 42 * u, y },
      ],
      brown,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (shI: number, elbI: number, handI: number, tipI: number) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    const tip = jointPt(rig, tipI);
    drawOrientedLimb(ctx, sh, elb, 24 * u, 20 * u, coat, outline, outlineWidth);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      20 * u,
      18 * u,
      coat,
      outline,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) * 0.5,
      (hand.y + tip.y) * 0.5,
      30 * u * xs,
      30 * u,
      coat,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Crisp white lab coat flaring below hips
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -54, 4),
        offsetPt(rig, neck, 56, 2),
        offsetPt(rig, pelvis, 86, -68),
        offsetPt(rig, pelvis, -86, -68),
      ],
      coat,
      outline,
      outlineWidth,
    );
    // Bold red tie + stethoscope dot
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 20, 4),
        offsetPt(rig, neck, 44, 2),
        offsetPt(rig, pelvis, 60, 12),
        offsetPt(rig, pelvis, 42, 16),
      ],
      tie,
    );
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 66 * u,
      pelvis.y + 8 * u,
      14 * u * xs,
      14 * u,
      silver,
      dark,
      1.2,
    );

    // Peach head base
    drawEllipse(
      ctx,
      neck.x + rig.dir * 10 * u,
      neck.y - 78 * u,
      80 * u * xs,
      82 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Big round nose nestled smoothly on face
    drawEllipse(
      ctx,
      faceFront.x - rig.dir * 34 * u,
      faceFront.y,
      34 * u * xs,
      24 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Eye + iconic bold black mustache
    drawEllipse(
      ctx,
      neck.x + rig.dir * 54 * u,
      neck.y - 90 * u,
      9 * u * xs,
      16 * u,
      dark,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 28, 38),
        offsetPt(rig, neck, 94, 42),
        offsetPt(rig, neck, 90, 14),
        offsetPt(rig, neck, 34, 18),
      ],
      dark,
    );

    // Rounded brown hair cap hugging the head cleanly up to head_top
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -76, 124),
        offsetPt(rig, neck, -94, 26),
        offsetPt(rig, neck, -42, 24),
        offsetPt(rig, neck, -20, 74),
        offsetPt(rig, neck, 68, 128),
        offsetPt(rig, headTop, 36, -18),
        offsetPt(rig, headTop, -46, -42),
      ],
      brown,
      outline,
      outlineWidth,
    );
    // Silver head mirror band flush along hairline & forehead reflector disc
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -82, 74),
        offsetPt(rig, neck, 72, 134),
        offsetPt(rig, neck, 74, 118),
        offsetPt(rig, neck, -78, 58),
      ],
      silver,
      dark,
      1,
    );
    drawEllipse(
      ctx,
      neck.x + rig.dir * 78 * u,
      neck.y - 144 * u,
      9 * u * xs,
      28 * u,
      silver,
      dark,
      1.2,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(12, 13, 14, 15);
      drawArm(4, 5, 6, 7);
    },
    drawBodyAndHead,
    () => {
      drawLeg(16, 17, 18, 19);
      drawArm(8, 9, 10, 11);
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
