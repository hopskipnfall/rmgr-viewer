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
  lerpPt,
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

const CRASH_TRUE_HEIGHT = 500;

interface CrashPalette {
  orange: string;
  belly: string;
  muzzle: string;
  shorts: string;
  shoes: string;
  brown: string;
  white: string;
  nose: string;
  iris: string;
  outline: string;
  outlineWidth: number;
}

function drawCrashAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: CrashPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Joint indices (crash 0x48, len=29)
  const waist = j(1);
  const lSh = j(2);
  const lElb = j(3);
  const lHand = j(4);
  const lTip = j(5);
  const neck = j(6);
  const snout = j(7);
  const faceFront = j(8);
  const brow1 = j(9);
  const brow1Tip = j(10);
  const brow2 = j(11);
  const brow2Tip = j(12);
  const lEar = j(13);
  const lEarTip = j(14);
  const rEar = j(15);
  const rEarTip = j(16);
  const rSh = j(17);
  const rElb = j(18);
  const rHand = j(19);
  const rTip = j(20);
  const lHip = j(21);
  const lKnee = j(22);
  const lFoot = j(23);
  const lToe = j(24);
  const rHip = j(25);
  const rKnee = j(26);
  const rFoot = j(27);
  const rToe = j(28);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const hips = midPt(lHip, rHip);
  const torsoBase = midPt(hips, waist);
  const torsoUp = normPt(subPt(neck, torsoBase), worldUp);
  const torsoRight = perpPt(torsoUp);
  const torsoFwdSign = dotPt(worldFwd, torsoRight) >= -0.05 ? 1 : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  // Head basis along neck -> face_front (snout)
  const snoutVec = subPt(faceFront, neck);
  const snoutLen = lenPt(snoutVec);
  const headFwd = snoutLen > 18 * u ? normPt(snoutVec, torsoFwd) : torsoFwd;
  const browRef = subPt(midPt(brow1, brow2), neck);
  const rawHeadPerp = perpPt(headFwd);
  const headUp =
    dotPt(rawHeadPerp, lenPt(browRef) > 8 * u ? browRef : torsoUp) >= 0
      ? rawHeadPerp
      : mulPt(rawHeadPerp, -1);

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
      34 * u,
      32 * u,
      pal.shorts,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      14 * u,
      14 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 26 * u, 26 * u, pal.shorts);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      20 * u,
      18 * u,
      pal.orange,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      4 * u,
      4 * u,
    );

    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const shoeDir = footLen > 12 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const reach =
      footLen > 12 * u ? Math.min(footLen + 14 * u, 118 * u) : 72 * u;
    const shoePerp = perpPt(shoeDir);
    const soleSide = dotPt(shoePerp, worldUp) >= 0 ? -1 : 1;
    const heel = addPt(foot, mulPt(shoeDir, -24 * u));
    const tip = addPt(foot, mulPt(shoeDir, reach));

    // Chunky red sneaker
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(shoePerp, soleSide * 20 * u)),
        addPt(heel, mulPt(shoePerp, -soleSide * 26 * u)),
        addPt(tip, mulPt(shoePerp, -soleSide * 18 * u)),
        addPt(tip, mulPt(shoePerp, soleSide * 20 * u)),
      ],
      pal.shoes,
      pal.outline,
      pal.outlineWidth,
    );
    // Crisp white sole stripe
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(shoePerp, soleSide * 20 * u)),
        addPt(heel, mulPt(shoePerp, soleSide * 8 * u)),
        addPt(tip, mulPt(shoePerp, soleSide * 8 * u)),
        addPt(tip, mulPt(shoePerp, soleSide * 20 * u)),
      ],
      pal.white,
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
      pal.orange,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      8 * u,
      6 * u,
    );
    drawEllipse(ctx, elb.x, elb.y, 16 * u, 16 * u, pal.orange);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      17 * u,
      15 * u,
      pal.orange,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      6 * u,
      4 * u,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const gloveDir =
      tipLen > 8 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    const gloveCenter =
      tipLen > 8 * u
        ? addPt(hand, mulPt(gloveDir, Math.min(tipLen * 0.45, 26 * u)))
        : hand;
    drawOrientedEllipse(
      ctx,
      gloveCenter,
      Math.max(26 * u, Math.min(44 * u, 18 * u + tipLen * 0.25)),
      Math.max(22 * u, Math.min(34 * u, 16 * u + tipLen * 0.16)),
      gloveDir,
      pal.brown,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -66 * u, 8 * u),
        basisPt(neck, torsoFwd, torsoUp, 40 * u, 12 * u),
        basisPt(waist, torsoFwd, torsoUp, 28 * u, -16 * u),
        basisPt(waist, torsoFwd, torsoUp, -36 * u, -12 * u),
      ],
      pal.orange,
      pal.outline,
      pal.outlineWidth,
    );
    // Warm golden belly patch
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -4 * u, -34 * u),
        basisPt(neck, torsoFwd, torsoUp, 34 * u, -20 * u),
        basisPt(waist, torsoFwd, torsoUp, 24 * u, -4 * u),
        basisPt(waist, torsoFwd, torsoUp, -6 * u, -18 * u),
      ],
      pal.belly,
    );
    // Blue shorts waist bridge anchored to moving hips so torso flows into legs cleanly
    const shortsBot =
      lenPt(subPt(hips, waist)) > 18 * u
        ? hips
        : addPt(waist, mulPt(torsoUp, -32 * u));
    drawPoly(
      ctx,
      [
        basisPt(waist, torsoFwd, torsoUp, -42 * u, -6 * u),
        basisPt(waist, torsoFwd, torsoUp, 36 * u, -6 * u),
        basisPt(shortsBot, torsoFwd, torsoUp, 40 * u, -20 * u),
        basisPt(shortsBot, torsoFwd, torsoUp, -44 * u, -20 * u),
      ],
      pal.shorts,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    // Ears on dedicated joints (back ear first)
    const drawEar = (eb: JointPoint, et: JointPoint) => {
      const eDir = boneBasis(eb, et, headUp).dir;
      const ePerp = perpPt(eDir);
      drawPoly(
        ctx,
        [
          addPt(eb, mulPt(ePerp, -14 * u)),
          addPt(et, mulPt(eDir, 6 * u)),
          addPt(eb, mulPt(ePerp, 14 * u)),
        ],
        pal.brown,
        pal.outline,
        pal.outlineWidth,
      );
    };
    drawEar(lEar, lEarTip);

    // Big orange head with signature spiky mohawk
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -50 * u, -6 * u),
        basisPt(neck, headFwd, headUp, -8 * u, 60 * u),
        basisPt(neck, headFwd, headUp, 22 * u, 98 * u),
        basisPt(neck, headFwd, headUp, 56 * u, 88 * u),
        basisPt(neck, headFwd, headUp, 78 * u, 134 * u),
        basisPt(neck, headFwd, headUp, 92 * u, 90 * u),
        basisPt(neck, headFwd, headUp, 122 * u, 142 * u),
        basisPt(neck, headFwd, headUp, 128 * u, 90 * u),
        basisPt(neck, headFwd, headUp, 168 * u, 112 * u),
        basisPt(neck, headFwd, headUp, 126 * u, 58 * u),
        basisPt(neck, headFwd, headUp, 112 * u, 10 * u),
        basisPt(neck, headFwd, headUp, 40 * u, -12 * u),
      ],
      pal.orange,
      pal.outline,
      pal.outlineWidth,
    );

    // Long pinkish-peach snout following snout (7) -> face_front (8)
    const snoutBase = lerpPt(neck, snout, 0.5);
    const snoutTip = addPt(faceFront, mulPt(headFwd, -10 * u));
    drawPoly(
      ctx,
      [
        basisPt(snoutBase, headFwd, headUp, 0, 26 * u),
        basisPt(snoutTip, headFwd, headUp, 0, 12 * u),
        basisPt(snoutTip, headFwd, headUp, 4 * u, -14 * u),
        basisPt(snoutBase, headFwd, headUp, 0, -28 * u),
      ],
      pal.muzzle,
      pal.outline,
      pal.outlineWidth,
    );
    // Black pointed nose tip
    drawOrientedEllipse(ctx, snoutTip, 18 * u, 11 * u, headFwd, pal.nose);

    // Expressive white cartoon eye + green iris
    const eyePt = basisPt(neck, headFwd, headUp, 78 * u, 54 * u);
    drawOrientedEllipse(
      ctx,
      eyePt,
      14 * u,
      24 * u,
      headFwd,
      pal.white,
      pal.outline,
      0.9,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(neck, headFwd, headUp, 83 * u, 52 * u),
      7 * u,
      11 * u,
      headFwd,
      pal.iris,
    );

    // Thick dark brown bushy eyebrows anchored to brow joints
    drawOrientedLimb(
      ctx,
      brow1,
      brow1Tip,
      13 * u,
      11 * u,
      pal.brown,
      pal.outline,
      0.9,
    );
    drawOrientedLimb(
      ctx,
      brow2,
      brow2Tip,
      13 * u,
      11 * u,
      pal.brown,
      pal.outline,
      0.9,
    );
    drawEar(rEar, rEarTip);
  };

  const drawSpinSwirls = () => {
    // Crisp flat-vector motion arcs on Crash's signature Spin special (0xdf, 0xe0)
    if (actionStateId !== 0xdf && actionStateId !== 0xe0) return;
    ctx.save();
    ctx.strokeStyle = pal.white;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 4.5 * u;
    ctx.lineCap = "round";
    for (const dy of [-28 * u, 26 * u]) {
      ctx.beginPath();
      ctx.ellipse(
        waist.x,
        waist.y + dy,
        135 * u,
        24 * u,
        0,
        Math.PI * 0.15,
        Math.PI * 0.9,
      );
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(
        waist.x,
        waist.y + dy,
        118 * u,
        20 * u,
        0,
        Math.PI * 1.15,
        Math.PI * 1.85,
      );
      ctx.stroke();
    }
    ctx.restore();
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
  drawSpinSwirls();
}

export function drawCrashPolygons(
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

  // Colors from crash/palette.json & idle.png
  const baseOrange = isMountain ? "#ea580c" : isAutumn ? "#c2410c" : "#f33208";
  const baseBelly = isMountain ? "#fbbf24" : isAutumn ? "#f59e0b" : "#ef9c21";
  const baseMuzzle = isMountain ? "#fed7aa" : isAutumn ? "#fdba74" : "#ffa296";
  const baseShorts = isMountain ? "#2563eb" : isAutumn ? "#1d4ed8" : "#2163f7";
  const baseShoes = isMountain ? "#b91c1c" : isAutumn ? "#991b1b" : "#a81810";
  const baseBrown = isMountain ? "#451a03" : isAutumn ? "#292524" : "#3b1600";
  const baseWhite = isMountain ? "#f8fafc" : isAutumn ? "#fefce8" : "#f8fafc";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let orange = resolveColor(baseOrange, isOpponent);
  let belly = resolveColor(baseBelly, isOpponent);
  let muzzle = resolveColor(baseMuzzle, isOpponent);
  let shorts = resolveColor(baseShorts, isOpponent);
  let shoes = resolveColor(baseShoes, isOpponent);
  let brown = resolveColor(baseBrown, isOpponent);
  let white = resolveColor(baseWhite, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 16) % 360;
    shorts = resolveColor(`hsl(${hue}, 90%, 52%)`, isOpponent);
    shoes = resolveColor(`hsl(${(hue + 140) % 360}, 85%, 45%)`, isOpponent);
  } else if (isRoll) {
    orange = resolveColor(baseOrange, isOpponent, 0.45);
    belly = resolveColor(baseBelly, isOpponent, 0.45);
    muzzle = resolveColor(baseMuzzle, isOpponent, 0.45);
    shorts = resolveColor(baseShorts, isOpponent, 0.45);
    shoes = resolveColor(baseShoes, isOpponent, 0.45);
    brown = resolveColor(baseBrown, isOpponent, 0.45);
    white = resolveColor(baseWhite, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    CRASH_TRUE_HEIGHT,
    0x48,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawCrashAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        orange,
        belly,
        muzzle,
        shorts,
        shoes,
        brown,
        white,
        nose: resolveColor("#0a0a0d", isOpponent, isRoll ? 0.45 : 1),
        iris: resolveColor("#15803d", isOpponent, isRoll ? 0.45 : 1),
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

  // Joint indices (crash 0x48, len=29)
  // 0 pelvis, 1 waist, 6 neck, 7 snout, 8 face_front
  // 9..10 brow1, 11..12 brow2; 13..14 l_ear, 15..16 r_ear
  // left (-1): 2 sh, 3 elb, 4 hand, 5 tip; 21 hip, 22 knee, 23 foot, 24 toe
  // right (+1): 17 sh, 18 elb, 19 hand, 20 tip; 25 hip, 26 knee, 27 foot, 28 toe
  const waist = jointPt(rig, 1);
  const neck = jointPt(rig, 6);
  const snout = jointPt(rig, 7);
  const faceFront = jointPt(rig, 8);
  const browBase = jointPt(rig, 9);
  const browTip = jointPt(rig, 10);
  const earBase = jointPt(rig, 15);
  const earTip = jointPt(rig, 16);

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
    // Blue denim shorts leg
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      36 * u * xs,
      38 * u * xs,
      shorts,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      18 * u,
      26 * u,
    );
    // Big chunky red sneaker + crisp white sole
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -28 * xs, 44),
        offsetPt(rig, foot, 12 * xs, 34),
        offsetPt(rig, toe, 2 * xs, 28),
        offsetPt(rig, toe, 10 * xs, -2),
        offsetPt(rig, foot, -38 * xs, -22),
      ],
      shoes,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -38 * xs, -8),
        offsetPt(rig, toe, 8 * xs, 12),
        offsetPt(rig, toe, 10 * xs, -2),
        offsetPt(rig, foot, -38 * xs, -22),
      ],
      white,
    );
  };

  const drawArm = (shI: number, elbI: number, handI: number) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    // Skinny orange Crash arm bent at elbow
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      20 * u * xs,
      18 * u * xs,
      orange,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      8 * u,
      8 * u,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      17 * u * xs,
      16 * u * xs,
      orange,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      6 * u,
      4 * u,
    );
    // Dark brown fingerless glove with orange hand edge
    drawPoly(
      ctx,
      [
        offsetPt(rig, hand, -28 * xs, 4),
        offsetPt(rig, hand, 30 * xs, -4),
        offsetPt(rig, hand, 42 * xs, -68),
        offsetPt(rig, hand, -14 * xs, -72),
      ],
      brown,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Hunched V-shaped orange torso leaning forward
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -76 * xs, 10),
        offsetPt(rig, neck, 38 * xs, 16),
        offsetPt(rig, waist, 24 * xs, -18),
        offsetPt(rig, waist, -38 * xs, -14),
      ],
      orange,
      outline,
      outlineWidth,
    );
    // Warm golden belly patch
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -2 * xs, -42),
        offsetPt(rig, neck, 34 * xs, -26),
        offsetPt(rig, waist, 22 * xs, -6),
        offsetPt(rig, waist, -6 * xs, -22),
      ],
      belly,
    );

    // Big orange head with signature spiky mohawk reaching y≈499
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -54 * xs, -6),
        offsetPt(rig, neck, -10 * xs, 64),
        offsetPt(rig, neck, 24 * xs, 104),
        offsetPt(rig, neck, 60 * xs, 92),
        offsetPt(rig, neck, 82 * xs, 140),
        offsetPt(rig, neck, 98 * xs, 94),
        offsetPt(rig, neck, 128 * xs, 148),
        offsetPt(rig, neck, 134 * xs, 94),
        offsetPt(rig, neck, 180 * xs, 118),
        offsetPt(rig, neck, 136 * xs, 62),
        offsetPt(rig, neck, 122 * xs, 10),
        offsetPt(rig, neck, 44 * xs, -14),
      ],
      orange,
      outline,
      outlineWidth,
    );

    // Long pinkish-peach snout reaching face_front
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 44 * xs, -24),
        offsetPt(rig, snout, -32 * xs, 34),
        offsetPt(rig, faceFront, -44 * xs, 0),
        offsetPt(rig, faceFront, -58 * xs, -14),
        offsetPt(rig, snout, -18 * xs, -36),
        offsetPt(rig, neck, 66 * xs, -58),
      ],
      muzzle,
      outline,
      outlineWidth,
    );
    // Bold black pointed nose
    drawPoly(
      ctx,
      [
        offsetPt(rig, faceFront, -62 * xs, 0),
        offsetPt(rig, faceFront, -26 * xs, 12),
        offsetPt(rig, faceFront, 2 * xs, -2),
        offsetPt(rig, faceFront, -36 * xs, -18),
      ],
      resolveColor("#0a0a0d", isOpponent),
    );

    // Expressive cartoon eye + green iris
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        browBase.x - rig.dir * 34 * u * xs,
        browBase.y + 42 * u,
        16 * u * xs,
        28 * u,
        white,
        outline,
        0.9,
      );
      drawEllipse(
        ctx,
        browBase.x - rig.dir * 29 * u * xs,
        browBase.y + 44 * u,
        7 * u * xs,
        12 * u,
        resolveColor("#15803d", isOpponent),
      );
    }

    // Thick dark brown bushy eyebrow anchored to brow joints
    drawOrientedLimb(
      ctx,
      browBase,
      browTip,
      14 * u * xs,
      12 * u * xs,
      brown,
      outline,
      0.9,
    );

    // Small pointed dark-lined ear anchored to ear joints
    drawPoly(
      ctx,
      [
        offsetPt(rig, earBase, -22 * xs, -8),
        offsetPt(rig, earTip, 2 * xs, 4),
        offsetPt(rig, earBase, 14 * xs, -2),
        offsetPt(rig, earBase, -6 * xs, -20),
      ],
      brown,
      outline,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(21, 22, 23, 24);
      drawArm(2, 3, 4);
    },
    drawBodyAndHead,
    () => {
      drawLeg(25, 26, 27, 28);
      drawArm(17, 18, 19);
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
