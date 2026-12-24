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

const WARIO_TRUE_HEIGHT = 515;

interface WarioPalette {
  yellow: string;
  purple: string;
  skin: string;
  pink: string;
  white: string;
  green: string;
  hair: string;
  dark: string;
  blue: string;
  outline: string;
  outlineWidth: number;
}

function drawWarioAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  pal: WarioPalette,
): void {
  const facingRight = dir >= 0;
  const dirSign = facingRight ? 1 : -1;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Wario joint order:
  // 0 pelvis | 1..4 L arm | 5 neck, 6 head, 7 head_top | 8..11 R arm
  // 12..16 L leg (14 ankle, 15 foot, 16 toe) | 17..20 R leg (19 foot, 20 toe)
  const pelvis = j(0);
  const lSh = j(1);
  const lElb = j(2);
  const lHand = j(3);
  const lTip = j(4);
  const neck = j(5);
  const head = j(6);
  const headTop = j(7);
  const rSh = j(8);
  const rElb = j(9);
  const rHand = j(10);
  const rTip = j(11);
  const lHip = j(12);
  const lKnee = j(13);
  const lFoot = j(15);
  const lToe = j(16);
  const rHip = j(17);
  const rKnee = j(18);
  const rFoot = j(19);
  const rToe = j(20);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const torsoFwd = mulPt(perpPt(torsoUp), dirSign);

  // On idle, Wario's head -> head_top leans ~28 deg forward of vertical.
  // Rotate it back by ~24 deg so his face stands upright cleanly while still
  // rotating accurately on upside-down/horizontal attacks (dsmash, uair, getup).
  const rawHeadUp = normPt(subPt(headTop, head), torsoUp);
  const unTilt = -0.42 * dirSign;
  const ca = Math.cos(unTilt);
  const sa = Math.sin(unTilt);
  const headUp: JointPoint = {
    x: rawHeadUp.x * ca - rawHeadUp.y * sa,
    y: rawHeadUp.x * sa + rawHeadUp.y * ca,
  };
  const headFwd = mulPt(perpPt(headUp), dirSign);

  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const thigh = boneBasis(hip, knee, mulPt(torsoUp, -1));
    const shin = boneBasis(knee, foot, thigh.dir);
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      36 * u,
      30 * u,
      pal.purple,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      8 * u,
      4 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 28 * u, 28 * u, pal.purple);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      28 * u,
      24 * u,
      pal.purple,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
    );
    // Pointed green Wario shoe — scales generously on huge kicks (jab3, fair!)
    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 10 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const fPerp = perpPt(fDir);
    const isHugeKick = fl > 130 * u;
    const reach = isHugeKick
      ? Math.min(fl * 0.92 + 24 * u, 290 * u)
      : Math.max(66 * u, fl + 12 * u);
    const heelHW = isHugeKick ? Math.min(68 * u, 28 * u + fl * 0.14) : 28 * u;
    const toeHW = isHugeKick ? Math.min(34 * u, 14 * u + fl * 0.08) : 13 * u;
    const heel = addPt(foot, mulPt(fDir, -24 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -heelHW)),
        addPt(tip, mulPt(fPerp, -toeHW)),
        addPt(tip, mulPt(fPerp, toeHW)),
        addPt(heel, mulPt(fPerp, heelHW)),
      ],
      pal.green,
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
    const upper = boneBasis(sh, elb, torsoFwd);
    const fore = boneBasis(elb, hand, upper.dir);
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      28 * u,
      23 * u,
      pal.yellow,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 22 * u, 22 * u, pal.yellow);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      23 * u,
      20 * u,
      pal.yellow,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    // White Wario glove — scales generously on huge punches (uair, dtilt, corkscrew, ftilt!)
    const tipVec = subPt(tip, hand);
    const tl = lenPt(tipVec);
    const gDir = tl > 8 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const gloveRx = Math.max(34 * u, Math.min(126 * u, 20 * u + tl * 0.48));
    const gloveRy = Math.max(32 * u, Math.min(92 * u, 20 * u + tl * 0.34));
    const gloveC = tl > 8 * u ? addPt(hand, mulPt(gDir, tl * 0.46)) : hand;
    drawOrientedEllipse(
      ctx,
      gloveC,
      gloveRx,
      gloveRy,
      gDir,
      pal.white,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const hipMid = midPt(lHip, rHip);
    const bellyC = midPt(pelvis, hipMid);
    // Yellow shirt upper shoulders
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -78 * u, 0),
        basisPt(neck, torsoFwd, torsoUp, 66 * u, 0),
        basisPt(pelvis, torsoFwd, torsoUp, 74 * u, 10 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -88 * u, 10 * u),
      ],
      pal.yellow,
      pal.outline,
      pal.outlineWidth,
    );
    // Stout round purple overalls belly
    drawOrientedEllipse(
      ctx,
      bellyC,
      96 * u,
      86 * u,
      torsoFwd,
      pal.purple,
      pal.outline,
      pal.outlineWidth,
    );
    // Overalls strap
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -2 * u, -2 * u),
        basisPt(neck, torsoFwd, torsoUp, 28 * u, -2 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 32 * u, 30 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 0, 30 * u),
      ],
      pal.purple,
    );
  };

  const drawHead = () => {
    // Brown back hair
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -90 * u, 108 * u),
        basisPt(head, headFwd, headUp, -100 * u, 24 * u),
        basisPt(head, headFwd, headUp, -50 * u, 18 * u),
        basisPt(head, headFwd, headUp, -32 * u, 106 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    // Wide peach head
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -60 * u, 134 * u),
        basisPt(head, headFwd, headUp, 90 * u, 128 * u),
        basisPt(head, headFwd, headUp, 98 * u, 14 * u),
        basisPt(head, headFwd, headUp, -56 * u, 10 * u),
      ],
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold pink Wario nose
    const noseC = basisPt(head, headFwd, headUp, 96 * u, 82 * u);
    drawOrientedEllipse(
      ctx,
      noseC,
      36 * u,
      25 * u,
      headFwd,
      pal.pink,
      pal.outline,
      pal.outlineWidth,
    );
    // Wide grin strip
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 8 * u, 48 * u),
        basisPt(head, headFwd, headUp, 86 * u, 52 * u),
        basisPt(head, headFwd, headUp, 84 * u, 30 * u),
        basisPt(head, headFwd, headUp, 14 * u, 30 * u),
      ],
      pal.white,
      pal.outline,
      1,
    );
    // Iconic spiky zig-zag black mustache
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -6 * u, 78 * u),
        basisPt(head, headFwd, headUp, 20 * u, 62 * u),
        basisPt(head, headFwd, headUp, 44 * u, 72 * u),
        basisPt(head, headFwd, headUp, 70 * u, 56 * u),
        basisPt(head, headFwd, headUp, 96 * u, 62 * u),
        basisPt(head, headFwd, headUp, 76 * u, 42 * u),
        basisPt(head, headFwd, headUp, 46 * u, 56 * u),
        basisPt(head, headFwd, headUp, 18 * u, 46 * u),
        basisPt(head, headFwd, headUp, -12 * u, 64 * u),
      ],
      pal.dark,
    );
    // Crisp eye
    const eyeC = basisPt(head, headFwd, headUp, 58 * u, 108 * u);
    drawOrientedEllipse(ctx, eyeC, 10 * u, 12 * u, headFwd, pal.dark);
    // Big yellow cap & brim
    const capTop = Math.max(195 * u, dotPt(subPt(headTop, head), headUp));
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -108 * u, 126 * u),
        basisPt(head, headFwd, headUp, -92 * u, 160 * u),
        basisPt(head, headFwd, headUp, -18 * u, capTop + 12 * u),
        basisPt(head, headFwd, headUp, 54 * u, capTop + 4 * u),
        basisPt(head, headFwd, headUp, 92 * u, capTop - 22 * u),
        basisPt(head, headFwd, headUp, 124 * u, 134 * u),
        basisPt(head, headFwd, headUp, 12 * u, 126 * u),
      ],
      pal.yellow,
      pal.outline,
      pal.outlineWidth,
    );
    // Blue W emblem on front of cap
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 38 * u, 168 * u),
        basisPt(head, headFwd, headUp, 52 * u, 140 * u),
        basisPt(head, headFwd, headUp, 64 * u, 158 * u),
        basisPt(head, headFwd, headUp, 78 * u, 140 * u),
        basisPt(head, headFwd, headUp, 92 * u, 168 * u),
        basisPt(head, headFwd, headUp, 78 * u, 168 * u),
        basisPt(head, headFwd, headUp, 64 * u, 148 * u),
        basisPt(head, headFwd, headUp, 52 * u, 168 * u),
      ],
      pal.blue,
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

export function drawWarioPolygons(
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

  const baseYellow = isMountain ? "#fde047" : isAutumn ? "#eab308" : "#ffe700";
  const basePurple = isMountain ? "#9333ea" : isAutumn ? "#7e22ce" : "#9300b8";
  const baseSkin = isMountain ? "#fde68a" : isAutumn ? "#fed7aa" : "#f7de94";
  const basePink = isMountain ? "#fb7185" : isAutumn ? "#f43f5e" : "#ff5a7b";
  const baseWhite = isMountain ? "#f8fafc" : isAutumn ? "#fffbeb" : "#ffffff";
  const baseGreen = isMountain ? "#16a34a" : isAutumn ? "#15803d" : "#007000";
  const baseHair = isMountain ? "#78350f" : isAutumn ? "#713f12" : "#85560a";
  const baseDark = isMountain ? "#0f172a" : isAutumn ? "#1c1917" : "#080010";
  const baseBlue = isMountain ? "#38bdf8" : isAutumn ? "#2563eb" : "#0084ff";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let yellow = resolveColor(baseYellow, isOpponent);
  let purple = resolveColor(basePurple, isOpponent);
  let skin = resolveColor(baseSkin, isOpponent);
  let pink = resolveColor(basePink, isOpponent);
  let white = resolveColor(baseWhite, isOpponent);
  let green = resolveColor(baseGreen, isOpponent);
  let hair = resolveColor(baseHair, isOpponent);
  let dark = resolveColor(baseDark, isOpponent);
  let blue = resolveColor(baseBlue, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    yellow = resolveColor(`hsl(${hue}, 95%, 55%)`, isOpponent);
    purple = resolveColor(`hsl(${(hue + 140) % 360}, 85%, 42%)`, isOpponent);
    green = resolveColor(`hsl(${(hue + 240) % 360}, 80%, 35%)`, isOpponent);
  } else if (isRoll) {
    yellow = resolveColor(baseYellow, isOpponent, 0.45);
    purple = resolveColor(basePurple, isOpponent, 0.45);
    skin = resolveColor(baseSkin, isOpponent, 0.45);
    pink = resolveColor(basePink, isOpponent, 0.45);
    white = resolveColor(baseWhite, isOpponent, 0.45);
    green = resolveColor(baseGreen, isOpponent, 0.45);
    hair = resolveColor(baseHair, isOpponent, 0.45);
    dark = resolveColor(baseDark, isOpponent, 0.45);
    blue = resolveColor(baseBlue, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    WARIO_TRUE_HEIGHT,
    0x21,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawWarioAttackPose(ctx, posX, y, idleSkeleton, rig.unit, effectiveDir, {
      yellow,
      purple,
      skin,
      pink,
      white,
      green,
      hair,
      dark,
      blue,
      outline,
      outlineWidth,
    });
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

  // Wario joint order:
  // 0 pelvis | 1..4 L arm | 5 neck, 6 head, 7 head_top | 8..11 R arm
  // 12..16 L leg (16 toe) | 17..20 R leg (20 toe)
  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 5);
  const head = jointPt(rig, 6);
  const headTop = jointPt(rig, 7);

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
      36 * u,
      30 * u,
      purple,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      28 * u,
      24 * u,
      purple,
      outline,
      outlineWidth,
    );
    // Pointed green Wario shoe curling up toward toe
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -38, 32),
        offsetPt(rig, foot, 8, 28),
        offsetPt(rig, toe, 2, 4),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x - rig.dir * 38 * u, y },
      ],
      green,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (shI: number, elbI: number, handI: number, tipI: number) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    const tip = jointPt(rig, tipI);
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      30 * u,
      24 * u,
      yellow,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      24 * u,
      20 * u,
      yellow,
      outline,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) * 0.5,
      (hand.y + tip.y) * 0.5,
      36 * u * xs,
      34 * u,
      white,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Yellow shirt upper shoulders
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -88, -6),
        offsetPt(rig, neck, 68, -4),
        offsetPt(rig, pelvis, 78, 12),
        offsetPt(rig, pelvis, -96, 12),
      ],
      yellow,
      outline,
      outlineWidth,
    );
    // Stout round purple overalls belly
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 4 * u,
      pelvis.y + 8 * u,
      108 * u * xs,
      90 * u,
      purple,
      outline,
      outlineWidth,
    );
    // Overalls strap
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -2, -4),
        offsetPt(rig, neck, 28, -4),
        offsetPt(rig, pelvis, 32, 34),
        offsetPt(rig, pelvis, 0, 34),
      ],
      purple,
    );

    // Wide peach head + brown back hair
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -92, 108),
        offsetPt(rig, head, -102, 24),
        offsetPt(rig, head, -52, 18),
        offsetPt(rig, head, -34, 106),
      ],
      hair,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -62, 134),
        offsetPt(rig, head, 92, 128),
        offsetPt(rig, head, 100, 14),
        offsetPt(rig, head, -58, 10),
      ],
      skin,
      outline,
      outlineWidth,
    );
    // Bold pink Wario nose
    drawEllipse(
      ctx,
      head.x + rig.dir * 98 * u,
      head.y - 82 * u,
      38 * u * xs,
      26 * u,
      pink,
      outline,
      outlineWidth,
    );
    // Wide grin strip
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 8, 48),
        offsetPt(rig, head, 88, 52),
        offsetPt(rig, head, 86, 30),
        offsetPt(rig, head, 14, 30),
      ],
      white,
      outline,
      1,
    );
    // Iconic spiky zig-zag black mustache
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -6, 78),
        offsetPt(rig, head, 20, 62),
        offsetPt(rig, head, 44, 72),
        offsetPt(rig, head, 70, 56),
        offsetPt(rig, head, 96, 62),
        offsetPt(rig, head, 76, 42),
        offsetPt(rig, head, 46, 56),
        offsetPt(rig, head, 18, 46),
        offsetPt(rig, head, -12, 64),
      ],
      dark,
    );
    // Crisp eye
    drawEllipse(
      ctx,
      head.x + rig.dir * 60 * u,
      head.y - 108 * u,
      10 * u * xs,
      12 * u,
      dark,
    );

    // Big stout yellow cap & brim curving cleanly up to crown peak
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -110, 126),
        offsetPt(rig, head, -94, 158),
        offsetPt(rig, headTop, -78, 28),
        offsetPt(rig, headTop, -24, 24),
        offsetPt(rig, headTop, 14, -4),
        offsetPt(rig, head, 124, 134),
        offsetPt(rig, head, 12, 126),
      ],
      yellow,
      outline,
      outlineWidth,
    );
    // Blue W emblem accent on front of cap
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 38, 168),
        offsetPt(rig, head, 52, 140),
        offsetPt(rig, head, 64, 158),
        offsetPt(rig, head, 78, 140),
        offsetPt(rig, head, 92, 168),
        offsetPt(rig, head, 78, 168),
        offsetPt(rig, head, 64, 148),
        offsetPt(rig, head, 52, 168),
      ],
      blue,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(12, 13, 14, 16);
      drawArm(1, 2, 3, 4);
    },
    drawBodyAndHead,
    () => {
      drawLeg(17, 18, 19, 20);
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
