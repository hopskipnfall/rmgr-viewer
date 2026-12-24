import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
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
} from "./jointDraw.js";

const MARIO_TRUE_HEIGHT = 447;
const MARIO_HEAD_LEN = 198;

export interface PlumberPalette {
  shirt: string;
  overalls: string;
  gold: string;
  white: string;
  skin: string;
  shoes: string;
  hair: string;
  outline: string;
  outlineWidth: number;
}

/**
 * Shared posed-attack renderer for Mario & Luigi (identical 20-joint layout,
 * US & JP proportions via `neck -> head_top` head scaling).
 */
export function drawPlumberAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  _actionStateId: number,
  pal: PlumberPalette,
  refHeadLen: number,
  torsoHW: number,
  isLuigi: boolean,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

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
      25 * u,
      23 * u,
      pal.overalls,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
    );
    drawEllipse(ctx, knee.x, knee.y, 22 * u, 22 * u, pal.overalls);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      23 * u,
      21 * u,
      pal.overalls,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
    );
    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const shoeDir = footLen > 10 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    // Scale shoe size up for oversized kicks (e.g. jab3!)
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
      pal.shoes,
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
      19 * u,
      17 * u,
      pal.shirt,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 16 * u, 16 * u, pal.shirt);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      17 * u,
      15.5 * u,
      pal.shirt,
      pal.outline,
      pal.outlineWidth,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const gloveDir =
      tipLen > 8 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    // Scale glove up for oversized punches (jab1/2, fsmash!)
    const gloveRx = Math.max(29 * u, Math.min(110 * u, 16 * u + tipLen * 0.42));
    const gloveRy = Math.max(27 * u, Math.min(82 * u, 16 * u + tipLen * 0.3));
    const gloveCenter =
      tipLen > 8 * u ? addPt(hand, mulPt(gloveDir, tipLen * 0.45)) : hand;
    drawOrientedEllipse(
      ctx,
      gloveCenter,
      gloveRx,
      gloveRy,
      gloveDir,
      pal.white,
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
    const hw = torsoHW * u;
    const bibHW = hw * 0.78;
    const bibBotHW = hw * 0.92;

    // Shirt
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -hw, 0),
        basisPt(top, torsoFwd, torsoUp, hw, 0),
        basisPt(bot, torsoFwd, torsoUp, hw, 0),
        basisPt(bot, torsoFwd, torsoUp, -hw, 0),
      ],
      pal.shirt,
      pal.outline,
      pal.outlineWidth,
    );
    // Overalls bib
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -bibHW, -10 * u),
        basisPt(top, torsoFwd, torsoUp, bibHW, -10 * u),
        basisPt(bot, torsoFwd, torsoUp, bibBotHW, 0),
        basisPt(bot, torsoFwd, torsoUp, -bibBotHW, 0),
      ],
      pal.overalls,
      pal.outline,
      pal.outlineWidth,
    );
    // Gold overall button
    const btnPos = basisPt(top, torsoFwd, torsoUp, hw * 0.45, -34 * u);
    drawEllipse(ctx, btnPos.x, btnPos.y, 12 * u, 12 * u, pal.gold);
  };

  const drawHead = () => {
    const headCenter = basisPt(neck, headFwd, headUp, 12 * u * hs, 74 * u * hs);
    drawOrientedEllipse(
      ctx,
      headCenter,
      (isLuigi ? 70 : 76) * u * hs,
      (isLuigi ? 72 : 66) * u * hs,
      headFwd,
      pal.skin,
    );

    // Big round nose
    const nosePos = basisPt(
      neck,
      headFwd,
      headUp,
      (isLuigi ? 104 : 108) * u * hs,
      64 * u * hs,
    );
    drawOrientedEllipse(
      ctx,
      nosePos,
      (isLuigi ? 30 : 32) * u * hs,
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
        basisPt(neck, headFwd, headUp, 32 * u * hs, 46 * u * hs),
        basisPt(neck, headFwd, headUp, 108 * u * hs, 46 * u * hs),
        basisPt(neck, headFwd, headUp, 110 * u * hs, 26 * u * hs),
        basisPt(neck, headFwd, headUp, 48 * u * hs, 26 * u * hs),
      ],
      pal.hair,
    );

    // Eye
    const eyePos = basisPt(neck, headFwd, headUp, 48 * u * hs, 90 * u * hs);
    drawOrientedEllipse(
      ctx,
      eyePos,
      14 * u * hs,
      23 * u * hs,
      headFwd,
      pal.overalls,
    );
    const glintPos = basisPt(neck, headFwd, headUp, 53 * u * hs, 96 * u * hs);
    drawOrientedEllipse(
      ctx,
      glintPos,
      6 * u * hs,
      9 * u * hs,
      headFwd,
      pal.white,
    );

    // Cap dome & visor anchored to headTop
    const capTopDist = Math.max(
      (isLuigi ? 195 : 178) * u * hs,
      dotPt(subPt(headTop, neck), headUp),
    );
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -58 * u * hs, 96 * u * hs),
        basisPt(neck, headFwd, headUp, -66 * u * hs, capTopDist * 0.78),
        basisPt(neck, headFwd, headUp, 16 * u * hs, capTopDist),
        basisPt(neck, headFwd, headUp, 98 * u * hs, capTopDist * 0.76),
        basisPt(neck, headFwd, headUp, 56 * u * hs, 114 * u * hs),
      ],
      pal.shirt,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, 36 * u * hs, 128 * u * hs),
        basisPt(neck, headFwd, headUp, 138 * u * hs, 118 * u * hs),
        basisPt(neck, headFwd, headUp, 98 * u * hs, 102 * u * hs),
      ],
      pal.shirt,
      pal.outline,
      pal.outlineWidth,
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

export function drawMarioPolygons(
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
  const baseRed = isMountainTheme
    ? "#f43f5e"
    : isAutumnTheme
      ? "#dc2626"
      : "#dc2626";
  const baseBlue = isMountainTheme
    ? "#4f46e5"
    : isAutumnTheme
      ? "#292524"
      : "#2563eb";
  const baseGold = isMountainTheme
    ? "#38bdf8"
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

  let redColor = resolveColor(baseRed, isOpponent);
  let blueColor = resolveColor(baseBlue, isOpponent);
  let goldColor = resolveColor(baseGold, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let brownColor = resolveColor(baseBrown, isOpponent);
  let hairColor = resolveColor(baseHair, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    redColor = resolveColor(`hsl(${hue}, 85%, 50%)`, isOpponent);
    blueColor = resolveColor(`hsl(${(hue + 180) % 360}, 80%, 45%)`, isOpponent);
  } else if (isRoll) {
    redColor = resolveColor(baseRed, isOpponent, 0.45);
    blueColor = resolveColor(baseBlue, isOpponent, 0.45);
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
    MARIO_TRUE_HEIGHT,
    0x00,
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
        shirt: redColor,
        overalls: blueColor,
        gold: goldColor,
        white: whiteColor,
        skin: skinColor,
        shoes: brownColor,
        hair: hairColor,
        outline: outlineColor,
        outlineWidth,
      },
      MARIO_HEAD_LEN,
      58,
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

  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const headTop = jointPt(rig, 2);
  const faceFront = jointPt(rig, 3);
  const hs = Math.max(1, neck.y - headTop.y) / (u * 198);

  const drawLeg = (hipI: number, footI: number, toeI: number) => {
    const hip = jointPt(rig, hipI);
    const foot = jointPt(rig, footI);
    const toe = jointPt(rig, toeI);
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2,
      y - 16 * u,
      50 * u * xs,
      22 * u,
      brownColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, hip, -26, 6),
        offsetPt(rig, hip, 26, 6),
        offsetPt(rig, foot, 24, 18),
        offsetPt(rig, foot, -24, 18),
      ],
      blueColor,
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
      30 * u * xs,
      30 * u,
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
        { x: pelvis.x - rig.dir * 62 * u, y: torsoTop },
        { x: pelvis.x + rig.dir * 62 * u, y: torsoTop },
        { x: pelvis.x + rig.dir * 62 * u, y: torsoBot },
        { x: pelvis.x - rig.dir * 62 * u, y: torsoBot },
      ],
      redColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: pelvis.x - rig.dir * 48 * u, y: torsoTop + 10 * u },
        { x: pelvis.x + rig.dir * 48 * u, y: torsoTop + 10 * u },
        { x: pelvis.x + rig.dir * 56 * u, y: torsoBot },
        { x: pelvis.x - rig.dir * 56 * u, y: torsoBot },
      ],
      blueColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 28 * u,
      torsoTop + 34 * u,
      13 * u * xs,
      13 * u,
      goldColor,
    );

    // Head
    drawEllipse(
      ctx,
      neck.x + rig.dir * 14 * u * hs,
      neck.y - 72 * u * hs,
      78 * u * hs * xs,
      68 * u * hs,
      skinColor,
    );

    // Big Mario nose
    drawEllipse(
      ctx,
      faceFront.x - rig.dir * 16 * u * hs,
      faceFront.y,
      34 * u * hs * xs,
      24 * u * hs,
      skinColor,
      outlineColor,
      outlineWidth,
    );

    // Mustache
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 34 * hs, 46 * hs),
        offsetPt(rig, neck, 108 * hs, 46 * hs),
        offsetPt(rig, neck, 114 * hs, 26 * hs),
        offsetPt(rig, neck, 50 * hs, 26 * hs),
      ],
      hairColor,
    );

    // Eye
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        neck.x + rig.dir * 50 * u * hs,
        neck.y - 88 * u * hs,
        14 * u * hs * xs,
        24 * u * hs,
        blueColor,
      );
      drawEllipse(
        ctx,
        neck.x + rig.dir * 55 * u * hs,
        neck.y - 94 * u * hs,
        6 * u * hs * xs,
        9 * u * hs,
        resolveColor("#ffffff", isOpponent),
      );
    }

    // Red cap dome & visor
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -58 * hs, 94 * hs),
        offsetPt(rig, neck, -68 * hs, 148 * hs),
        headTop,
        offsetPt(rig, neck, 102 * hs, 146 * hs),
        offsetPt(rig, neck, 58 * hs, 114 * hs),
      ],
      redColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 36 * hs, 128 * hs),
        offsetPt(rig, neck, 140 * hs, 118 * hs),
        offsetPt(rig, neck, 102 * hs, 104 * hs),
      ],
      redColor,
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
