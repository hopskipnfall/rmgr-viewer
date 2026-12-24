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

const PEPPY_TRUE_HEIGHT = 576;

interface PeppyPalette {
  fur: string;
  muzzle: string;
  jacket: string;
  crimson: string;
  boots: string;
  glove: string;
  revolverBody: string;
  revolverAccent: string;
  nose: string;
  eyeWhite: string;
  eyeIris: string;
  outline: string;
  outlineWidth: number;
}

function drawPeppyAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: PeppyPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Joint indices (peppy 0x42, len=20)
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

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const torsoRight = perpPt(torsoUp);
  const torsoFwdSign = dotPt(worldFwd, torsoRight) >= -0.05 ? 1 : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  const headUp = normPt(subPt(headTop, head), torsoUp);
  const headRight = perpPt(headUp);
  const headFwd =
    dotPt(torsoFwd, headRight) >= 0 ? headRight : mulPt(headRight, -1);

  const drawRevolver = (hand: JointPoint, elb: JointPoint) => {
    const aimRaw = subPt(hand, elb);
    const aim = lenPt(aimRaw) > 8 * u ? normPt(aimRaw, headFwd) : headFwd;
    const upPerpRaw = perpPt(aim);
    const gunUp =
      dotPt(upPerpRaw, worldUp) >= 0 ? upPerpRaw : mulPt(upPerpRaw, -1);

    // Grip angled down from hand
    drawPoly(
      ctx,
      [
        basisPt(hand, aim, gunUp, -16 * u, 10 * u),
        basisPt(hand, aim, gunUp, 12 * u, 8 * u),
        basisPt(hand, aim, gunUp, 2 * u, -30 * u),
        basisPt(hand, aim, gunUp, -24 * u, -26 * u),
      ],
      pal.nose,
      pal.outline,
      pal.outlineWidth,
    );
    // Frame + long barrel
    drawPoly(
      ctx,
      [
        basisPt(hand, aim, gunUp, -12 * u, 30 * u),
        basisPt(hand, aim, gunUp, 118 * u, 28 * u),
        basisPt(hand, aim, gunUp, 118 * u, 8 * u),
        basisPt(hand, aim, gunUp, -12 * u, 6 * u),
      ],
      pal.revolverBody,
      pal.outline,
      pal.outlineWidth,
    );
    // Cylinder accent
    drawOrientedEllipse(
      ctx,
      basisPt(hand, aim, gunUp, 28 * u, 18 * u),
      19 * u,
      14 * u,
      aim,
      pal.revolverAccent,
      pal.outline,
      0.9,
    );
  };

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
      32 * u,
      28 * u,
      pal.crimson,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      14 * u,
      10 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 24 * u, 24 * u, pal.crimson);

    const shin = boneBasis(knee, foot, thigh.dir);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      24 * u,
      20 * u,
      pal.boots,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
      6 * u,
      4 * u,
    );

    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const bootDir = footLen > 12 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const bootReach =
      footLen > 12 * u ? Math.min(footLen + 14 * u, 96 * u) : 64 * u;
    const bootPerp = perpPt(bootDir);
    const heel = addPt(foot, mulPt(bootDir, -24 * u));
    const tip = addPt(foot, mulPt(bootDir, bootReach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(bootPerp, -19 * u)),
        addPt(tip, mulPt(bootPerp, -12 * u)),
        addPt(tip, mulPt(bootPerp, 12 * u)),
        addPt(heel, mulPt(bootPerp, 19 * u)),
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
    withRevolver: boolean,
  ) => {
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      21 * u,
      19 * u,
      pal.jacket,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      10 * u,
      8 * u,
    );
    drawEllipse(ctx, elb.x, elb.y, 18 * u, 18 * u, pal.jacket);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      19 * u,
      17 * u,
      pal.jacket,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      6 * u,
      6 * u,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const gloveDir =
      tipLen > 6 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    const gloveCenter =
      tipLen > 6 * u
        ? addPt(hand, mulPt(gloveDir, Math.min(tipLen * 0.45, 22 * u)))
        : hand;
    drawOrientedEllipse(
      ctx,
      gloveCenter,
      Math.max(22 * u, Math.min(34 * u, 16 * u + tipLen * 0.24)),
      Math.max(20 * u, Math.min(28 * u, 15 * u + tipLen * 0.16)),
      gloveDir,
      pal.glove,
      pal.outline,
      pal.outlineWidth,
    );
    if (withRevolver) {
      drawRevolver(hand, elb);
    }
  };

  const drawTorso = () => {
    const hipMid = midPt(lHip, rHip);
    const pelvisBot = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-18 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.7),
      ),
    );
    // Flared Star Fox trench coat with high popped collar
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -104 * u, 60 * u),
        basisPt(neck, torsoFwd, torsoUp, 40 * u, 2 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 56 * u, -6 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -24 * u, -14 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -138 * u, -68 * u),
        basisPt(neck, torsoFwd, torsoUp, -52 * u, -2 * u),
      ],
      pal.jacket,
      pal.outline,
      pal.outlineWidth,
    );
    // Crimson pilot jumpsuit chest strip
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, 8 * u, -4 * u),
        basisPt(neck, torsoFwd, torsoUp, 50 * u, -16 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 48 * u, -6 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -8 * u, -6 * u),
      ],
      pal.crimson,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    const earLen = Math.max(200 * u, lenPt(subPt(headTop, head)));
    const headCenter = basisPt(head, headFwd, headUp, 8 * u, 74 * u);

    // Back ear
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -40 * u, 118 * u),
        basisPt(head, headFwd, headUp, -44 * u, earLen - 6 * u),
        basisPt(head, headFwd, headUp, -6 * u, 134 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    // Front ear
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -12 * u, 128 * u),
        basisPt(head, headFwd, headUp, -10 * u, earLen + 4 * u),
        basisPt(head, headFwd, headUp, 38 * u, 182 * u),
        basisPt(head, headFwd, headUp, 26 * u, 122 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    // Warm cream inner ear sliver
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 12 * u, 142 * u),
        basisPt(head, headFwd, headUp, -4 * u, earLen - 12 * u),
        basisPt(head, headFwd, headUp, 26 * u, 142 * u),
      ],
      pal.muzzle,
    );

    // Grey hare head
    drawOrientedEllipse(
      ctx,
      headCenter,
      68 * u,
      78 * u,
      headUp,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    // Cream muzzle
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 26 * u, 98 * u),
        basisPt(head, headFwd, headUp, 122 * u, 78 * u),
        basisPt(head, headFwd, headUp, 94 * u, 16 * u),
        basisPt(head, headFwd, headUp, 40 * u, -2 * u),
        basisPt(head, headFwd, headUp, 22 * u, 42 * u),
      ],
      pal.muzzle,
      pal.outline,
      pal.outlineWidth,
    );
    // Nose tip
    const nosePt = basisPt(head, headFwd, headUp, 112 * u, 76 * u);
    drawOrientedEllipse(ctx, nosePt, 10 * u, 7 * u, headFwd, pal.nose);
    // Eye
    const eyePt = basisPt(head, headFwd, headUp, 50 * u, 110 * u);
    drawOrientedEllipse(
      ctx,
      eyePt,
      12 * u,
      17 * u,
      headFwd,
      pal.eyeWhite,
      pal.outline,
      0.9,
    );
    const irisPt = basisPt(head, headFwd, headUp, 54 * u, 108 * u);
    drawOrientedEllipse(ctx, irisPt, 6 * u, 10 * u, headFwd, pal.eyeIris);
  };

  const hasRevolver = actionStateId === 0xed || actionStateId === 0xf3;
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
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip, false);
  drawTorso();
  drawHead();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip, hasRevolver);
}

export function drawPeppyPolygons(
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

  const baseFur = isMountain ? "#64748b" : isAutumn ? "#57534e" : "#606060";
  const baseMuzzle = isMountain ? "#fef3c7" : isAutumn ? "#fde68a" : "#efe6a6";
  const baseJacket = isMountain ? "#e2e8f0" : isAutumn ? "#fef3c7" : "#e3e4d1";
  const baseCrimson = isMountain ? "#9f1239" : isAutumn ? "#7f1d1d" : "#880010";
  const baseBoots = isMountain ? "#f1f5f9" : isAutumn ? "#fafaf9" : "#f8fafc";
  const baseGlove = isMountain ? "#334155" : isAutumn ? "#292524" : "#3f3f46";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let fur = resolveColor(baseFur, isOpponent);
  let muzzle = resolveColor(baseMuzzle, isOpponent);
  let jacket = resolveColor(baseJacket, isOpponent);
  let crimson = resolveColor(baseCrimson, isOpponent);
  let boots = resolveColor(baseBoots, isOpponent);
  let glove = resolveColor(baseGlove, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 12) % 360;
    jacket = resolveColor(`hsl(${hue}, 80%, 75%)`, isOpponent);
    crimson = resolveColor(`hsl(${(hue + 160) % 360}, 80%, 38%)`, isOpponent);
  } else if (isRoll) {
    fur = resolveColor(baseFur, isOpponent, 0.45);
    muzzle = resolveColor(baseMuzzle, isOpponent, 0.45);
    jacket = resolveColor(baseJacket, isOpponent, 0.45);
    crimson = resolveColor(baseCrimson, isOpponent, 0.45);
    boots = resolveColor(baseBoots, isOpponent, 0.45);
    glove = resolveColor(baseGlove, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    PEPPY_TRUE_HEIGHT,
    0x42,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawPeppyAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        fur,
        muzzle,
        jacket,
        crimson,
        boots,
        glove,
        revolverBody: resolveColor(
          isRoll ? "#475569" : "#334155",
          isOpponent,
          isRoll ? 0.45 : 1,
        ),
        revolverAccent: resolveColor(
          isRoll ? "#d97706" : "#f59e0b",
          isOpponent,
          isRoll ? 0.45 : 1,
        ),
        nose: resolveColor("#1a1a18", isOpponent, isRoll ? 0.45 : 1),
        eyeWhite: resolveColor("#f8fafc", isOpponent, isRoll ? 0.45 : 1),
        eyeIris: resolveColor("#166534", isOpponent, isRoll ? 0.45 : 1),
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

  // Joint indices (peppy 0x42, len=20)
  // 0 pelvis, 5 neck, 6 head, 7 head_top
  // left (-1): 1 sh, 2 elb, 3 hand, 4 tip; 12 hip, 13 knee, 14 foot, 15 toe
  // right (+1): 8 sh, 9 elb, 10 hand, 11 tip; 16 hip, 17 knee, 18 foot, 19 toe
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
    // Crimson pilot trousers
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      36 * u * xs,
      34 * u * xs,
      crimson,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      18 * u,
      14 * u,
    );
    // White Star Fox boot (ankle cuff + angled foot wedge)
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -24 * xs, -18),
        offsetPt(rig, knee, 28 * xs, -14),
        offsetPt(rig, foot, 22 * xs, 12),
        offsetPt(rig, toe, 16 * xs, 0),
        offsetPt(rig, foot, -44 * xs, -6),
        offsetPt(rig, foot, -20 * xs, 18),
      ],
      boots,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (shI: number, elbI: number, handI: number) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    // Cream jacket sleeve
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      24 * u * xs,
      24 * u * xs,
      jacket,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      10 * u,
      8 * u,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      22 * u * xs,
      20 * u * xs,
      jacket,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      6 * u,
      4 * u,
    );
    // Dark grey glove
    drawEllipse(
      ctx,
      hand.x + rig.dir * 8 * u * xs,
      hand.y + 8 * u,
      26 * u * xs,
      24 * u,
      glove,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Tall upright hare ear reaching head_top (y=573)
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -16 * xs, 152),
        offsetPt(rig, head, -18 * xs, 212),
        headTop,
        offsetPt(rig, head, 44 * xs, 195),
        offsetPt(rig, head, 30 * xs, 138),
      ],
      fur,
      outline,
      outlineWidth,
    );
    // Subtle warm inner ear sliver
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 18 * xs, 160),
        offsetPt(rig, headTop, -4 * xs, -12),
        offsetPt(rig, head, 30 * xs, 156),
      ],
      muzzle,
    );

    // Cream Star Fox coat with flared tail + high popped collar
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -108 * xs, 66),
        offsetPt(rig, neck, 38 * xs, -4),
        offsetPt(rig, pelvis, 60 * xs, -26),
        offsetPt(rig, pelvis, -26 * xs, -36),
        offsetPt(rig, pelvis, -148 * xs, -98),
        offsetPt(rig, neck, -54 * xs, -4),
      ],
      jacket,
      outline,
      outlineWidth,
    );
    // Crimson pilot jumpsuit chest strip
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 10 * xs, -8),
        offsetPt(rig, neck, 56 * xs, -22),
        offsetPt(rig, pelvis, 54 * xs, -26),
        offsetPt(rig, pelvis, -6 * xs, -26),
      ],
      crimson,
      outline,
      outlineWidth,
    );

    // Rounded grey hare head
    drawEllipse(
      ctx,
      head.x + rig.dir * 8 * u * xs,
      head.y - 78 * u,
      68 * u * xs,
      82 * u,
      fur,
      outline,
      outlineWidth,
    );
    // Cream-yellow hare muzzle jutting forward
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 28 * xs, 104),
        offsetPt(rig, head, 126 * xs, 82),
        offsetPt(rig, head, 96 * xs, 16),
        offsetPt(rig, head, 44 * xs, -4),
        offsetPt(rig, head, 24 * xs, 44),
      ],
      muzzle,
      outline,
      outlineWidth,
    );
    // Nose tip & wise eye
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        head.x + rig.dir * 114 * u * xs,
        head.y - 80 * u,
        10 * u * xs,
        7 * u,
        resolveColor("#1a1a18", isOpponent),
      );
      drawEllipse(
        ctx,
        head.x + rig.dir * 52 * u * xs,
        head.y - 118 * u,
        12 * u * xs,
        18 * u,
        resolveColor("#f8fafc", isOpponent),
        outline,
        0.9,
      );
      drawEllipse(
        ctx,
        head.x + rig.dir * 56 * u * xs,
        head.y - 116 * u,
        6 * u * xs,
        10 * u,
        resolveColor("#166534", isOpponent),
      );
    }
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(12, 13, 14, 15);
      drawArm(1, 2, 3);
    },
    drawBodyAndHead,
    () => {
      drawLeg(16, 17, 18, 19);
      drawArm(8, 9, 10);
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
