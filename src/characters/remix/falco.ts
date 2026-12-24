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
  mulPt,
  normPt,
  offsetPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "../original/jointDraw.js";

const FALCO_TRUE_HEIGHT = 586;

interface FalcoPalette {
  feathers: string;
  jacket: string;
  pants: string;
  boots: string;
  beak: string;
  mask: string;
  trim: string;
  outline: string;
  outlineWidth: number;
}

function drawFalcoAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: FalcoPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Falco joint order:
  // 0 pelvis | 1..4 L arm | 5 neck, 6 head, 7 head_top | 8..11 R arm
  // 12..15 L leg | 16..19 R leg | 20..21 tail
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
  const lFoot = j(14);
  const lToe = j(15);
  const rHip = j(16);
  const rKnee = j(17);
  const rFoot = j(18);
  const rToe = j(19);
  const tail1 = j(20);
  const tailTip = j(21);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };
  const dirSign = facingRight ? 1 : -1;

  // Falco has no face_front joint. In 2D canvas coords (+y down), rotating `up`
  // clockwise by 90 deg (`perpPt`) gives forward when facing right, and CCW when left.
  // Keep head facing forward on bair (0xd3) and Fire Bird/peek poses so the beak
  // never flips backward in silhouette.
  const headUp = normPt(subPt(headTop, head), worldUp);
  const rawHeadFwd = mulPt(perpPt(headUp), dirSign);
  const headFwd =
    actionStateId === 0xd3
      ? dotPt(rawHeadFwd, worldFwd) >= 0
        ? rawHeadFwd
        : mulPt(rawHeadFwd, -1)
      : rawHeadFwd;

  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const rawTorsoFwd = mulPt(perpPt(torsoUp), dirSign);
  const torsoFwd =
    dotPt(rawTorsoFwd, headFwd) >= -0.25 ? rawTorsoFwd : mulPt(rawTorsoFwd, -1);

  const drawTail = () => {
    const tAxis = boneBasis(tail1, tailTip, mulPt(torsoFwd, -1));
    const tLen = Math.max(85 * u, tAxis.length);
    const tDir = tAxis.dir;
    const tNorm = tAxis.normal;
    const tipEnd = addPt(tail1, mulPt(tDir, tLen + 28 * u));
    const mid = addPt(tail1, mulPt(tDir, tLen * 0.72));
    drawPoly(
      ctx,
      [
        addPt(tail1, mulPt(tNorm, -17 * u)),
        addPt(mid, mulPt(tNorm, -22 * u)),
        tipEnd,
        addPt(mid, mulPt(tNorm, 18 * u)),
        addPt(tail1, mulPt(tNorm, 17 * u)),
      ],
      pal.feathers,
      pal.outline,
      pal.outlineWidth,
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
      34 * u,
      27 * u,
      pal.pants,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      8 * u,
      4 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 24 * u, 24 * u, pal.pants);
    // Crisp white angular shin guard
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      23 * u,
      16 * u,
      pal.boots,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
    );
    // Angular white boot pointing along foot -> toe
    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 12 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 12 * u ? Math.min(fl + 10 * u, 130 * u) : 72 * u;
    const heel = addPt(foot, mulPt(fDir, -24 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -19 * u)),
        addPt(tip, mulPt(fPerp, -6 * u)),
        addPt(tip, mulPt(fPerp, 6 * u)),
        addPt(heel, mulPt(fPerp, 19 * u)),
      ],
      pal.boots,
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
    // Upper sleeve
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      19 * u,
      18 * u,
      pal.jacket,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 17 * u, 17 * u, pal.jacket);
    // Flared Star Fox jacket forearm sleeve
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      18 * u,
      24 * u,
      pal.jacket,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    // Blue avian glove / wing-hand
    const tipVec = subPt(tip, hand);
    const tl = lenPt(tipVec);
    const gDir = tl > 8 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const gCenter =
      tl > 8 * u ? addPt(hand, mulPt(gDir, Math.min(tl * 0.45, 22 * u))) : hand;
    drawOrientedEllipse(
      ctx,
      gCenter,
      Math.max(20 * u, Math.min(34 * u, 13 * u + tl * 0.25)),
      16 * u,
      gDir,
      pal.feathers,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const hipMid = { x: (lHip.x + rHip.x) * 0.5, y: (lHip.y + rHip.y) * 0.5 };
    const pelvisBot = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-24 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.8),
      ),
    );
    // Orange pants pelvis base
    drawPoly(
      ctx,
      [
        basisPt(pelvis, torsoFwd, torsoUp, -46 * u, 4 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 46 * u, 4 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 52 * u, -6 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -44 * u, -6 * u),
      ],
      pal.pants,
      pal.outline,
      pal.outlineWidth,
    );
    // Cream Star Fox jacket torso
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -54 * u, 6 * u),
        basisPt(neck, torsoFwd, torsoUp, 48 * u, 2 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 44 * u, 0),
        basisPt(pelvis, torsoFwd, torsoUp, -46 * u, 2 * u),
      ],
      pal.jacket,
      pal.outline,
      pal.outlineWidth,
    );
    // Red chest vest stripe
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, 12 * u, 2 * u),
        basisPt(neck, torsoFwd, torsoUp, 44 * u, 0),
        basisPt(pelvis, torsoFwd, torsoUp, 40 * u, 0),
        basisPt(pelvis, torsoFwd, torsoUp, 12 * u, 0),
      ],
      pal.mask,
      pal.outline,
      pal.outlineWidth,
    );
    // Dark collar band
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -44 * u, 16 * u),
        basisPt(neck, torsoFwd, torsoUp, 34 * u, 10 * u),
        basisPt(neck, torsoFwd, torsoUp, 22 * u, -10 * u),
        basisPt(neck, torsoFwd, torsoUp, -36 * u, -6 * u),
      ],
      pal.trim,
    );
  };

  const drawHead = () => {
    const headLen = Math.max(
      175 * u,
      Math.min(260 * u, lenPt(subPt(headTop, head))),
    );
    const hs = headLen / (245 * u);
    const topTip = basisPt(head, headFwd, headUp, -42 * u * hs, headLen);
    // Tall blue avian head with bold swept-back crest
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -66 * u * hs, 8 * u * hs),
        basisPt(head, headFwd, headUp, -92 * u * hs, 134 * u * hs),
        basisPt(head, headFwd, headUp, -62 * u * hs, 178 * u * hs),
        topTip,
        basisPt(head, headFwd, headUp, 64 * u * hs, 114 * u * hs),
        basisPt(head, headFwd, headUp, 72 * u * hs, 14 * u * hs),
      ],
      pal.feathers,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold red eye mask band
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -2 * u * hs, 88 * u * hs),
        basisPt(head, headFwd, headUp, 64 * u * hs, 70 * u * hs),
        basisPt(head, headFwd, headUp, 60 * u * hs, 26 * u * hs),
        basisPt(head, headFwd, headUp, 12 * u * hs, 34 * u * hs),
      ],
      pal.mask,
    );
    // Crisp eye
    const eyeC = basisPt(head, headFwd, headUp, 42 * u * hs, 54 * u * hs);
    drawOrientedEllipse(
      ctx,
      eyeC,
      10 * u * hs,
      12 * u * hs,
      headFwd,
      pal.boots,
      pal.trim,
      1,
    );
    const pupilC = basisPt(head, headFwd, headUp, 45 * u * hs, 54 * u * hs);
    drawOrientedEllipse(ctx, pupilC, 5 * u * hs, 7 * u * hs, headFwd, pal.trim);
    // Sharp curved yellow beak
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 56 * u * hs, 52 * u * hs),
        basisPt(head, headFwd, headUp, 120 * u * hs, 22 * u * hs),
        basisPt(head, headFwd, headUp, 128 * u * hs, 2 * u * hs),
        basisPt(head, headFwd, headUp, 58 * u * hs, -4 * u * hs),
      ],
      pal.beak,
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

  // In down tilt (0xc9), draw tail in front so the sweep reads cleanly.
  if (actionStateId !== 0xc9) drawTail();
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorso();
  drawHead();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  if (actionStateId === 0xc9) drawTail();
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

export function drawFalcoPolygons(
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

  const baseFeathers = isMountain
    ? "#38bdf8"
    : isAutumn
      ? "#0284c7"
      : "#4242bd";
  const baseJacket = isMountain ? "#e2e8f0" : isAutumn ? "#fef3c7" : "#e8e8a0";
  const basePants = isMountain ? "#fb923c" : isAutumn ? "#c2410c" : "#e26c31";
  const baseBoots = isMountain ? "#f8fafc" : isAutumn ? "#fffbeb" : "#f8fafc";
  const baseBeak = isMountain ? "#fde047" : isAutumn ? "#f59e0b" : "#ffcb00";
  const baseMask = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#ed0707";
  const baseTrim = isMountain ? "#0f172a" : isAutumn ? "#292524" : "#18181b";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let feathers = resolveColor(baseFeathers, isOpponent);
  let jacket = resolveColor(baseJacket, isOpponent);
  let pants = resolveColor(basePants, isOpponent);
  let boots = resolveColor(baseBoots, isOpponent);
  let beak = resolveColor(baseBeak, isOpponent);
  let mask = resolveColor(baseMask, isOpponent);
  let trim = resolveColor(baseTrim, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    feathers = resolveColor(`hsl(${hue}, 78%, 52%)`, isOpponent);
    jacket = resolveColor(`hsl(${(hue + 120) % 360}, 70%, 82%)`, isOpponent);
    pants = resolveColor(`hsl(${(hue + 200) % 360}, 80%, 55%)`, isOpponent);
  } else if (isRoll) {
    feathers = resolveColor(baseFeathers, isOpponent, 0.45);
    jacket = resolveColor(baseJacket, isOpponent, 0.45);
    pants = resolveColor(basePants, isOpponent, 0.45);
    boots = resolveColor(baseBoots, isOpponent, 0.45);
    beak = resolveColor(baseBeak, isOpponent, 0.45);
    mask = resolveColor(baseMask, isOpponent, 0.45);
    trim = resolveColor(baseTrim, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    FALCO_TRUE_HEIGHT,
    0x1d,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawFalcoAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        feathers,
        jacket,
        pants,
        boots,
        beak,
        mask,
        trim,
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

  // Falco joint order:
  // 0 pelvis | 1..4 L arm | 5 neck, 6 head, 7 head_top | 8..11 R arm
  // 12..15 L leg | 16..19 R leg | 20..21 tail
  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 5);
  const head = jointPt(rig, 6);
  const headTop = jointPt(rig, 7);
  const tail1 = jointPt(rig, 20);
  const tailTip = jointPt(rig, 21);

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
    // Orange flight-suit thigh
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      36 * u,
      30 * u,
      pants,
      outline,
      outlineWidth,
    );
    // Crisp white angular shin guard
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      24 * u,
      15 * u,
      boots,
      outline,
      outlineWidth,
    );
    // Triangular white boot resting cleanly on ground
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -24, 16),
        offsetPt(rig, foot, 14, 16),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x - rig.dir * 42 * u, y },
      ],
      boots,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (shI: number, elbI: number, handI: number, tipI: number) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    const tip = jointPt(rig, tipI);
    // Flared cream Star Fox jacket sleeve
    drawPoly(
      ctx,
      [
        offsetPt(rig, sh, -16, 16),
        offsetPt(rig, sh, 20, 12),
        offsetPt(rig, hand, 34, -8),
        offsetPt(rig, hand, -24, -10),
        offsetPt(rig, elb, -18, 6),
      ],
      jacket,
      outline,
      outlineWidth,
    );
    // Blue avian hand / glove
    drawOrientedLimb(
      ctx,
      hand,
      tip,
      22 * u,
      13 * u,
      feathers,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Sleek swept blue tail feather extending cleanly back
    drawPoly(
      ctx,
      [
        offsetPt(rig, tail1, 14, 18),
        offsetPt(rig, tailTip, -56, 20),
        offsetPt(rig, tailTip, -24, 0),
        offsetPt(rig, tailTip, -38, -8),
        offsetPt(rig, tail1, 12, -16),
      ],
      feathers,
      outline,
      outlineWidth,
    );

    // Orange pants pelvis base so thighs meet torso seamlessly
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -46, 0),
        offsetPt(rig, pelvis, 46, -2),
        offsetPt(rig, pelvis, 58, -42),
        offsetPt(rig, pelvis, -42, -40),
      ],
      pants,
      outline,
      outlineWidth,
    );

    // Cream Star Fox jacket torso
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -56, 4),
        offsetPt(rig, neck, 46, -2),
        offsetPt(rig, pelvis, 42, -6),
        offsetPt(rig, pelvis, -46, -2),
      ],
      jacket,
      outline,
      outlineWidth,
    );
    // Red chest vest + dark collar stripe
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 10, 0),
        offsetPt(rig, neck, 44, -4),
        offsetPt(rig, pelvis, 38, -6),
        offsetPt(rig, pelvis, 10, -6),
      ],
      mask,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -42, 18),
        offsetPt(rig, neck, 32, 8),
        offsetPt(rig, neck, 18, -14),
        offsetPt(rig, neck, -34, -8),
      ],
      trim,
    );

    // Tall blue avian head with bold swept-back crest up to head_top
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -68, 8),
        offsetPt(rig, head, -92, 134),
        offsetPt(rig, head, -60, 174),
        offsetPt(rig, head, -48, 198),
        offsetPt(rig, headTop, 2, 0),
        offsetPt(rig, head, 66, 114),
        offsetPt(rig, head, 72, 12),
      ],
      feathers,
      outline,
      outlineWidth,
    );

    // Bold red eye mask band
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -2, 88),
        offsetPt(rig, head, 64, 70),
        offsetPt(rig, head, 60, 26),
        offsetPt(rig, head, 12, 34),
      ],
      mask,
    );
    // Minimal crisp eye
    drawEllipse(
      ctx,
      head.x + rig.dir * 42 * u,
      head.y - 54 * u,
      10 * u * xs,
      12 * u,
      boots,
      trim,
      1,
    );
    drawEllipse(
      ctx,
      head.x + rig.dir * 45 * u,
      head.y - 54 * u,
      5 * u * xs,
      7 * u,
      trim,
    );

    // Sharp curved yellow beak
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 56, 52),
        offsetPt(rig, head, 118, 22),
        offsetPt(rig, head, 126, 2),
        offsetPt(rig, head, 58, -4),
      ],
      beak,
      outline,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(12, 13, 14, 15);
      drawArm(1, 2, 3, 4);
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
