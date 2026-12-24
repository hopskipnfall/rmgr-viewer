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

const LUCAS_TRUE_HEIGHT = 449;

interface LucasPalette {
  hair: string;
  skin: string;
  red: string;
  stripe: string;
  shorts: string;
  sock: string;
  dark: string;
  wood: string;
  snake: string;
  outline: string;
  outlineWidth: number;
}

function drawLucasAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: LucasPalette,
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
  const hs = Math.max(0.85, lenPt(subPt(headTop, neck)) / (u * 212));

  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const torsoRight = perpPt(torsoUp);
  const torsoFwdSign = dotPt(headFwd, torsoRight) >= -0.05 ? 1 : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  const drawWoodenStick = () => {
    // Lucas's forward smash (0xcc) swings a wooden stick forward (no joint)
    if (actionStateId !== 0xcc) return;
    const grip = rHand;
    const sDir = normPt(subPt(rHand, lHand), worldFwd);
    const tailEnd = addPt(grip, mulPt(sDir, -45 * u));
    const tipEnd = addPt(grip, mulPt(sDir, 265 * u));
    drawOrientedLimb(
      ctx,
      tailEnd,
      tipEnd,
      11 * u,
      30 * u,
      pal.wood,
      pal.outline,
      pal.outlineWidth,
      sDir,
    );
    // Subtle wood grain highlight strip
    drawOrientedLimb(
      ctx,
      addPt(grip, mulPt(sDir, 18 * u)),
      addPt(grip, mulPt(sDir, 240 * u)),
      4 * u,
      9 * u,
      pal.skin,
      undefined,
      0,
      sDir,
    );
  };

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
      20 * u,
      16 * u,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      6 * u,
      2 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 15 * u, 15 * u, pal.skin);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      14 * u,
      13 * u,
      pal.sock,
      pal.outline,
      1,
      shin.dir,
    );
    // Red & yellow sneaker — scales up for oversized kicks (fair, jab3!)
    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 8 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const rx = Math.max(36 * u, Math.min(95 * u, 18 * u + fl * 0.52));
    const ry = Math.max(19 * u, Math.min(44 * u, 14 * u + fl * 0.16));
    const center = fl > 8 * u ? addPt(foot, mulPt(fDir, fl * 0.48)) : foot;
    drawOrientedEllipse(
      ctx,
      center,
      rx,
      ry,
      fDir,
      pal.red,
      pal.outline,
      pal.outlineWidth,
    );
    const toeCap = addPt(center, mulPt(fDir, rx * 0.55));
    drawOrientedEllipse(ctx, toeCap, rx * 0.36, ry * 0.72, fDir, pal.stripe);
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
      16 * u,
      13 * u,
      pal.red,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 13 * u, 13 * u, pal.skin);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      13 * u,
      12 * u,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    const tipVec = subPt(tip, hand);
    const tl = lenPt(tipVec);
    const hDir = tl > 6 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const hCenter =
      tl > 6 * u ? addPt(hand, mulPt(hDir, Math.min(tl * 0.45, 22 * u))) : hand;
    drawOrientedEllipse(
      ctx,
      hCenter,
      Math.max(19 * u, Math.min(42 * u, 14 * u + tl * 0.35)),
      Math.max(19 * u, Math.min(34 * u, 14 * u + tl * 0.25)),
      hDir,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const hipMid = midPt(lHip, rHip);
    const shortsBot = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-34 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.9 - 18 * u),
      ),
    );
    // Flared violet shorts
    drawPoly(
      ctx,
      [
        basisPt(pelvis, torsoFwd, torsoUp, -56 * u, 12 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 58 * u, 12 * u),
        basisPt(shortsBot, torsoFwd, torsoUp, 74 * u, 0),
        basisPt(shortsBot, torsoFwd, torsoUp, -72 * u, 0),
      ],
      pal.shorts,
      pal.outline,
      pal.outlineWidth,
    );
    // Striped red & yellow shirt
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -44 * u, 2 * u),
        basisPt(neck, torsoFwd, torsoUp, 44 * u, 0),
        basisPt(pelvis, torsoFwd, torsoUp, 64 * u, 0),
        basisPt(pelvis, torsoFwd, torsoUp, -66 * u, 0),
      ],
      pal.red,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -48 * u, -22 * u),
        basisPt(neck, torsoFwd, torsoUp, 48 * u, -22 * u),
        basisPt(neck, torsoFwd, torsoUp, 54 * u, -40 * u),
        basisPt(neck, torsoFwd, torsoUp, -54 * u, -40 * u),
      ],
      pal.stripe,
    );
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -56 * u, -52 * u),
        basisPt(neck, torsoFwd, torsoUp, 56 * u, -52 * u),
        basisPt(neck, torsoFwd, torsoUp, 60 * u, -66 * u),
        basisPt(neck, torsoFwd, torsoUp, -60 * u, -66 * u),
      ],
      pal.stripe,
    );
  };

  const drawHead = () => {
    const headC = basisPt(neck, headFwd, headUp, 8 * u * hs, 88 * u * hs);
    drawOrientedEllipse(
      ctx,
      headC,
      78 * u * hs,
      82 * u * hs,
      headFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Tiny black oval eye
    const eyeC = basisPt(neck, headFwd, headUp, 62 * u * hs, 88 * u * hs);
    drawOrientedEllipse(ctx, eyeC, 6 * u * hs, 13 * u * hs, headFwd, pal.dark);
    // Iconic big blonde swooping hair dome & front peak matching approved Idle
    const topH = Math.max(
      188 * u * hs,
      Math.min(220 * u * hs, dotPt(subPt(headTop, neck), headUp)),
    );
    const peakFwd = Math.max(
      88 * u * hs,
      Math.min(110 * u * hs, dotPt(subPt(faceFront, neck), headFwd)),
    );
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -64 * u * hs, 24 * u * hs),
        basisPt(neck, headFwd, headUp, -86 * u * hs, 98 * u * hs),
        basisPt(neck, headFwd, headUp, -68 * u * hs, 160 * u * hs),
        basisPt(neck, headFwd, headUp, -18 * u * hs, topH - 2 * u * hs),
        basisPt(neck, headFwd, headUp, 38 * u * hs, topH - 6 * u * hs),
        basisPt(neck, headFwd, headUp, peakFwd + 2 * u * hs, 148 * u * hs),
        basisPt(neck, headFwd, headUp, peakFwd + 4 * u * hs, 120 * u * hs),
        basisPt(neck, headFwd, headUp, 22 * u * hs, 92 * u * hs),
        basisPt(neck, headFwd, headUp, -18 * u * hs, 70 * u * hs),
      ],
      pal.hair,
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
  drawWoodenStick();
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

export function drawLucasPolygons(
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

  const baseHair = isMountain ? "#fde047" : isAutumn ? "#facc15" : "#ffe742";
  const baseSkin = isMountain ? "#fde68a" : isAutumn ? "#fed7aa" : "#f7ce9c";
  const baseRed = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#f70000";
  const baseStripe = isMountain ? "#fde047" : isAutumn ? "#fbbf24" : "#f7ef00";
  const baseShorts = isMountain ? "#818cf8" : isAutumn ? "#5b21b6" : "#6d3bdd";
  const baseSock = isMountain ? "#f8fafc" : isAutumn ? "#fffbeb" : "#f7f7f7";
  const baseDark = isMountain ? "#0f172a" : isAutumn ? "#1c1917" : "#18181b";
  const baseWood = isMountain ? "#a16207" : isAutumn ? "#78350f" : "#854d0e";
  const baseSnake = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#e11d48";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let hair = resolveColor(baseHair, isOpponent);
  let skin = resolveColor(baseSkin, isOpponent);
  let red = resolveColor(baseRed, isOpponent);
  let stripe = resolveColor(baseStripe, isOpponent);
  let shorts = resolveColor(baseShorts, isOpponent);
  let sock = resolveColor(baseSock, isOpponent);
  let dark = resolveColor(baseDark, isOpponent);
  let wood = resolveColor(baseWood, isOpponent);
  let snake = resolveColor(baseSnake, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    hair = resolveColor(`hsl(${hue}, 95%, 60%)`, isOpponent);
    shorts = resolveColor(`hsl(${(hue + 180) % 360}, 75%, 52%)`, isOpponent);
    red = resolveColor(`hsl(${(hue + 80) % 360}, 90%, 52%)`, isOpponent);
  } else if (isRoll) {
    hair = resolveColor(baseHair, isOpponent, 0.45);
    skin = resolveColor(baseSkin, isOpponent, 0.45);
    red = resolveColor(baseRed, isOpponent, 0.45);
    stripe = resolveColor(baseStripe, isOpponent, 0.45);
    shorts = resolveColor(baseShorts, isOpponent, 0.45);
    sock = resolveColor(baseSock, isOpponent, 0.45);
    dark = resolveColor(baseDark, isOpponent, 0.45);
    wood = resolveColor(baseWood, isOpponent, 0.45);
    snake = resolveColor(baseSnake, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    LUCAS_TRUE_HEIGHT,
    0x26,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawLucasAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        hair,
        skin,
        red,
        stripe,
        shorts,
        sock,
        dark,
        wood,
        snake,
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
      20 * u,
      16 * u,
      skin,
      outline,
      outlineWidth,
    );
    // White ankle sock
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      14 * u,
      13 * u,
      sock,
      outline,
      outlineWidth,
    );
    // Red & yellow sneaker
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -20, 14),
        offsetPt(rig, foot, 14, 18),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x - rig.dir * 26 * u, y },
      ],
      red,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, 2, 18),
        offsetPt(rig, foot, 14, 18),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x + rig.dir * 22 * u, y },
      ],
      stripe,
    );
  };

  const drawArm = (shI: number, elbI: number, handI: number, tipI: number) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    const tip = jointPt(rig, tipI);
    drawOrientedLimb(ctx, sh, elb, 16 * u, 13 * u, red, outline, outlineWidth);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      13 * u,
      12 * u,
      skin,
      outline,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) * 0.5,
      (hand.y + tip.y) * 0.5,
      20 * u * xs,
      20 * u,
      skin,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Flared violet shorts
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -60, 12),
        offsetPt(rig, pelvis, 62, 12),
        offsetPt(rig, pelvis, 80, -64),
        offsetPt(rig, pelvis, -78, -64),
      ],
      shorts,
      outline,
      outlineWidth,
    );
    // Striped red & yellow shirt
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -44, 0),
        offsetPt(rig, neck, 44, -2),
        offsetPt(rig, pelvis, 66, -2),
        offsetPt(rig, pelvis, -70, -2),
      ],
      red,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -50, -24),
        offsetPt(rig, neck, 50, -24),
        offsetPt(rig, neck, 56, -42),
        offsetPt(rig, neck, -56, -42),
      ],
      stripe,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -60, -56),
        offsetPt(rig, neck, 60, -56),
        offsetPt(rig, neck, 64, -70),
        offsetPt(rig, neck, -64, -70),
      ],
      stripe,
    );

    // Big cute round peach head
    drawEllipse(
      ctx,
      neck.x + rig.dir * 8 * u,
      neck.y - 90 * u,
      82 * u * xs,
      86 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Tiny black oval eye
    drawEllipse(
      ctx,
      neck.x + rig.dir * 66 * u,
      neck.y - 92 * u,
      6 * u * xs,
      14 * u,
      dark,
    );

    // Iconic big blonde swooping hair dome & front peak curving to face_front
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -68, 22),
        offsetPt(rig, neck, -94, 106),
        offsetPt(rig, neck, -78, 174),
        offsetPt(rig, headTop, -32, 16),
        offsetPt(rig, headTop, 28, 12),
        offsetPt(rig, faceFront, 4, 24),
        offsetPt(rig, faceFront, 6, -4),
        offsetPt(rig, neck, 22, 86),
        offsetPt(rig, neck, -20, 68),
      ],
      hair,
      outline,
      outlineWidth,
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
