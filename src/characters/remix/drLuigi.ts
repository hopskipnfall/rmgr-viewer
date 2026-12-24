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

const DR_LUIGI_TRUE_HEIGHT = 510;
const DR_LUIGI_HEAD_LEN = 219;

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

function drawDoctorLuigiAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  pal: DoctorPalette,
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
  const hs = Math.max(
    0.85,
    lenPt(subPt(headTop, neck)) / (u * DR_LUIGI_HEAD_LEN),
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
    // Scale shoe up generously for oversized kicks (dsmash, dtilt, ledge!)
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
      20 * u,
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
    // Scale fist up generously for oversized punches (jab1/2, fsmash, fair, utilt!)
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
        Math.min(-34 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.8 - 24 * u),
      ),
    );
    const top = addPt(neck, mulPt(torsoUp, -4 * u));

    // Taller, slimmer white lab coat flaring below hips
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -46 * u, 0),
        basisPt(top, torsoFwd, torsoUp, 48 * u, 0),
        basisPt(bot, torsoFwd, torsoUp, 78 * u, 0),
        basisPt(bot, torsoFwd, torsoUp, -82 * u, 0),
      ],
      pal.coat,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold bright green tie
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, 22 * u, 0),
        basisPt(top, torsoFwd, torsoUp, 44 * u, -2 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 62 * u, 34 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 44 * u, 38 * u),
      ],
      pal.tie,
    );
    // Silver stethoscope disc
    const stethC = basisPt(pelvis, torsoFwd, torsoUp, 62 * u, -8 * u);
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
    const headCenter = basisPt(neck, headFwd, headUp, 12 * u * hs, 84 * u * hs);
    drawOrientedEllipse(
      ctx,
      headCenter,
      72 * u * hs,
      90 * u * hs,
      headFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Big round nose
    const noseC = basisPt(neck, headFwd, headUp, 96 * u * hs, 64 * u * hs);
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
    // Curved Luigi mustache
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, 26 * u * hs, 48 * u * hs),
        basisPt(neck, headFwd, headUp, 88 * u * hs, 52 * u * hs),
        basisPt(neck, headFwd, headUp, 84 * u * hs, 20 * u * hs),
        basisPt(neck, headFwd, headUp, 38 * u * hs, 22 * u * hs),
      ],
      pal.dark,
    );
    // Oval eye
    const eyeC = basisPt(neck, headFwd, headUp, 52 * u * hs, 102 * u * hs);
    drawOrientedEllipse(ctx, eyeC, 9 * u * hs, 17 * u * hs, headFwd, pal.dark);
    // Taller peaked brown hair hugging head up to headTop matching approved Idle peak
    const capTop = Math.max(
      214 * u * hs,
      Math.min(238 * u * hs, dotPt(subPt(headTop, neck), headUp)),
    );
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -76 * u * hs, 130 * u * hs),
        basisPt(neck, headFwd, headUp, -92 * u * hs, 30 * u * hs),
        basisPt(neck, headFwd, headUp, -42 * u * hs, 32 * u * hs),
        basisPt(neck, headFwd, headUp, -20 * u * hs, 82 * u * hs),
        basisPt(neck, headFwd, headUp, 66 * u * hs, 140 * u * hs),
        basisPt(neck, headFwd, headUp, 48 * u * hs, capTop - 8 * u * hs),
        basisPt(neck, headFwd, headUp, -24 * u * hs, capTop - 30 * u * hs),
      ],
      pal.brown,
      pal.outline,
      pal.outlineWidth,
    );
    // Silver head mirror band flush along hairline & reflector disc
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -82 * u * hs, 82 * u * hs),
        basisPt(neck, headFwd, headUp, 70 * u * hs, 144 * u * hs),
        basisPt(neck, headFwd, headUp, 72 * u * hs, 128 * u * hs),
        basisPt(neck, headFwd, headUp, -78 * u * hs, 66 * u * hs),
      ],
      pal.silver,
      pal.dark,
      1,
    );
    const mirrorC = basisPt(neck, headFwd, headUp, 74 * u * hs, 156 * u * hs);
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

export function drawDrLuigiPolygons(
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
  const baseSkin = isMountain ? "#fde68a" : isAutumn ? "#fed7aa" : "#ffe199";
  const baseTie = isMountain ? "#22c55e" : isAutumn ? "#16a34a" : "#10c600";
  const baseSilver = isMountain ? "#cbd5e1" : isAutumn ? "#d6d3d1" : "#d9d9da";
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
    tie = resolveColor(`hsl(${hue}, 90%, 48%)`, isOpponent);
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
    DR_LUIGI_TRUE_HEIGHT,
    0x4b,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawDoctorLuigiAttackPose(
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
      25 * u,
      coat,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      25 * u,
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
    drawOrientedLimb(ctx, sh, elb, 22 * u, 19 * u, coat, outline, outlineWidth);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      19 * u,
      17 * u,
      coat,
      outline,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) * 0.5,
      (hand.y + tip.y) * 0.5,
      29 * u * xs,
      29 * u,
      coat,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Taller, slimmer white lab coat flaring cleanly below pelvis
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -46, 2),
        offsetPt(rig, neck, 48, 0),
        offsetPt(rig, pelvis, 78, -68),
        offsetPt(rig, pelvis, -82, -68),
      ],
      coat,
      outline,
      outlineWidth,
    );
    // Bold bright green tie + stethoscope disc
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 22, 0),
        offsetPt(rig, neck, 44, -2),
        offsetPt(rig, pelvis, 62, 34),
        offsetPt(rig, pelvis, 44, 38),
      ],
      tie,
    );
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 66 * u,
      pelvis.y - 12 * u,
      14 * u * xs,
      14 * u,
      silver,
      dark,
      1.2,
    );

    // Taller peach head base
    drawEllipse(
      ctx,
      neck.x + rig.dir * 12 * u,
      neck.y - 84 * u,
      74 * u * xs,
      92 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Big round nose nestled smoothly on face
    drawEllipse(
      ctx,
      faceFront.x - rig.dir * 34 * u,
      faceFront.y,
      32 * u * xs,
      24 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Oval eye + curved taller Luigi mustache
    drawEllipse(
      ctx,
      neck.x + rig.dir * 52 * u,
      neck.y - 102 * u,
      9 * u * xs,
      17 * u,
      dark,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 26, 48),
        offsetPt(rig, neck, 88, 52),
        offsetPt(rig, neck, 84, 20),
        offsetPt(rig, neck, 38, 22),
      ],
      dark,
    );

    // Taller peaked brown hair hugging head cleanly up to head_top
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -76, 130),
        offsetPt(rig, neck, -94, 30),
        offsetPt(rig, neck, -42, 32),
        offsetPt(rig, neck, -20, 82),
        offsetPt(rig, neck, 66, 140),
        offsetPt(rig, headTop, 36, -16),
        offsetPt(rig, headTop, -42, -44),
      ],
      brown,
      outline,
      outlineWidth,
    );
    // Silver head mirror band flush along hairline & reflector disc
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -82, 82),
        offsetPt(rig, neck, 70, 144),
        offsetPt(rig, neck, 72, 128),
        offsetPt(rig, neck, -78, 66),
      ],
      silver,
      dark,
      1,
    );
    drawEllipse(
      ctx,
      neck.x + rig.dir * 74 * u,
      neck.y - 156 * u,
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
