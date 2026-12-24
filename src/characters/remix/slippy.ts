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

const SLIPPY_TRUE_HEIGHT = 437;

interface SlippyPalette {
  green: string;
  jaw: string;
  indigo: string;
  cap: string;
  pack: string;
  boots: string;
  nozzle: string;
  gunBody: string;
  gunAccent: string;
  eyeWhite: string;
  eyeIris: string;
  outline: string;
  outlineWidth: number;
}

function drawSlippyAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: SlippyPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Joint indices (slippy 0x43, len=20)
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

  const drawBlasterRifle = () => {
    // Tall sci-fi sniper/blaster rifle strapped vertically behind shoulder (per actions.png blaster / blaster-air)
    const anchor = basisPt(neck, torsoFwd, torsoUp, -92 * u, 24 * u);
    // Main stock & receiver body
    drawPoly(
      ctx,
      [
        basisPt(anchor, torsoFwd, torsoUp, -28 * u, -172 * u),
        basisPt(anchor, torsoFwd, torsoUp, 18 * u, -162 * u),
        basisPt(anchor, torsoFwd, torsoUp, 12 * u, 122 * u),
        basisPt(anchor, torsoFwd, torsoUp, -34 * u, 114 * u),
      ],
      pal.gunBody,
      pal.outline,
      pal.outlineWidth,
    );
    // Long upper barrel
    drawPoly(
      ctx,
      [
        basisPt(anchor, torsoFwd, torsoUp, -22 * u, 116 * u),
        basisPt(anchor, torsoFwd, torsoUp, 0, 118 * u),
        basisPt(anchor, torsoFwd, torsoUp, -10 * u, 232 * u),
        basisPt(anchor, torsoFwd, torsoUp, -28 * u, 228 * u),
      ],
      pal.nozzle,
      pal.outline,
      pal.outlineWidth,
    );
    // Red glowing accent rail
    drawPoly(
      ctx,
      [
        basisPt(anchor, torsoFwd, torsoUp, -6 * u, -90 * u),
        basisPt(anchor, torsoFwd, torsoUp, 6 * u, -90 * u),
        basisPt(anchor, torsoFwd, torsoUp, -2 * u, 146 * u),
        basisPt(anchor, torsoFwd, torsoUp, -14 * u, 146 * u),
      ],
      pal.gunAccent,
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
      36 * u,
      34 * u,
      pal.indigo,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      14 * u,
      12 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 28 * u, 28 * u, pal.indigo);

    const shin = boneBasis(knee, foot, thigh.dir);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      26 * u,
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
      footLen > 12 * u ? Math.min(footLen + 14 * u, 108 * u) : 64 * u;
    const bootPerp = perpPt(bootDir);
    const heel = addPt(foot, mulPt(bootDir, -26 * u));
    const tip = addPt(foot, mulPt(bootDir, bootReach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(bootPerp, -22 * u)),
        addPt(tip, mulPt(bootPerp, -16 * u)),
        addPt(tip, mulPt(bootPerp, 16 * u)),
        addPt(heel, mulPt(bootPerp, 22 * u)),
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
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      23 * u,
      22 * u,
      pal.jaw,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      10 * u,
      8 * u,
    );
    drawEllipse(ctx, elb.x, elb.y, 20 * u, 20 * u, pal.jaw);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      22 * u,
      20 * u,
      pal.jaw,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      6 * u,
      6 * u,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const fistDir =
      tipLen > 6 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    // Slippy's big blocky green frog fists scale up cleanly on jab1/jab2/utilt
    const fistRx = Math.max(32 * u, Math.min(72 * u, 24 * u + tipLen * 0.42));
    const fistRy = Math.max(30 * u, Math.min(62 * u, 22 * u + tipLen * 0.34));
    const fistCenter =
      tipLen > 6 * u
        ? addPt(hand, mulPt(fistDir, Math.min(tipLen * 0.45, 36 * u)))
        : hand;
    drawOrientedEllipse(
      ctx,
      fistCenter,
      fistRx,
      fistRy,
      fistDir,
      pal.green,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorsoAndJetpack = () => {
    const hipMid = midPt(lHip, rHip);
    const pelvisBot = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-18 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.7),
      ),
    );
    // Thruster jetpack mounted on back
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -104 * u, 40 * u),
        basisPt(neck, torsoFwd, torsoUp, -74 * u, -46 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -90 * u, -62 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -142 * u, -8 * u),
      ],
      pal.jaw,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -104 * u, 22 * u),
        basisPt(neck, torsoFwd, torsoUp, -74 * u, -24 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -82 * u, -2 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -148 * u, -2 * u),
        basisPt(neck, torsoFwd, torsoUp, -138 * u, -24 * u),
      ],
      pal.pack,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(pelvisBot, torsoFwd, torsoUp, -148 * u, -2 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -82 * u, -2 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -74 * u, -28 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -158 * u, -28 * u),
      ],
      pal.nozzle,
      pal.outline,
      pal.outlineWidth,
    );

    // Cream jacket torso
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -64 * u, 6 * u),
        basisPt(neck, torsoFwd, torsoUp, 64 * u, 6 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 68 * u, -8 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -68 * u, -8 * u),
      ],
      pal.jaw,
      pal.outline,
      pal.outlineWidth,
    );
    // Indigo vest center & waistband
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, 10 * u, 4 * u),
        basisPt(neck, torsoFwd, torsoUp, 58 * u, 4 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 62 * u, -8 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -62 * u, -8 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -62 * u, 16 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 16 * u, 16 * u),
      ],
      pal.indigo,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    const capTop = Math.max(138 * u, lenPt(subPt(headTop, head)));
    // Sloping green frog head
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -76 * u, -8 * u),
        basisPt(head, headFwd, headUp, -40 * u, 96 * u),
        basisPt(head, headFwd, headUp, 6 * u, 122 * u),
        basisPt(head, headFwd, headUp, 106 * u, 48 * u),
        basisPt(head, headFwd, headUp, -14 * u, -10 * u),
      ],
      pal.green,
      pal.outline,
      pal.outlineWidth,
    );
    // Cream-yellow frog jaw underside
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -22 * u, -8 * u),
        basisPt(head, headFwd, headUp, 106 * u, 48 * u),
        basisPt(head, headFwd, headUp, 88 * u, -4 * u),
        basisPt(head, headFwd, headUp, 6 * u, -14 * u),
      ],
      pal.jaw,
      pal.outline,
      pal.outlineWidth,
    );
    // Red pilot cap dome & visor
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -44 * u, 90 * u),
        basisPt(head, headFwd, headUp, -34 * u, 124 * u),
        basisPt(head, headFwd, headUp, 8 * u, capTop),
        basisPt(head, headFwd, headUp, 92 * u, 118 * u),
        basisPt(head, headFwd, headUp, 24 * u, 106 * u),
      ],
      pal.cap,
      pal.outline,
      pal.outlineWidth,
    );
    // Eye
    const eyePt = basisPt(head, headFwd, headUp, 12 * u, 94 * u);
    drawOrientedEllipse(
      ctx,
      eyePt,
      10 * u,
      20 * u,
      headFwd,
      pal.eyeWhite,
      pal.outline,
      0.9,
    );
    const irisPt = basisPt(head, headFwd, headUp, 15 * u, 94 * u);
    drawOrientedEllipse(ctx, irisPt, 5 * u, 10 * u, headFwd, pal.eyeIris);
  };

  const hasBlaster = actionStateId === 0xe1 || actionStateId === 0xe2;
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

  if (hasBlaster) drawBlasterRifle();
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorsoAndJetpack();
  drawHead();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

export function drawSlippyPolygons(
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

  // True N64 model colors from idle.png & palette.json
  const baseGreen = isMountain ? "#16a34a" : isAutumn ? "#15803d" : "#21ba45";
  const baseJaw = isMountain ? "#fef3c7" : isAutumn ? "#fde68a" : "#e8e8a0";
  const baseIndigo = isMountain ? "#312e81" : isAutumn ? "#334155" : "#3f3e79";
  const baseCap = isMountain ? "#b91c1c" : isAutumn ? "#991b1b" : "#b91c1c";
  const basePack = isMountain ? "#38bdf8" : isAutumn ? "#2563eb" : "#427bf7";
  const baseBoots = isMountain ? "#f1f5f9" : isAutumn ? "#fafaf9" : "#f8fafc";
  const baseNozzle = isMountain ? "#475569" : isAutumn ? "#44403c" : "#64748b";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let green = resolveColor(baseGreen, isOpponent);
  let jaw = resolveColor(baseJaw, isOpponent);
  let indigo = resolveColor(baseIndigo, isOpponent);
  let cap = resolveColor(baseCap, isOpponent);
  let pack = resolveColor(basePack, isOpponent);
  let boots = resolveColor(baseBoots, isOpponent);
  let nozzle = resolveColor(baseNozzle, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 14) % 360;
    cap = resolveColor(`hsl(${hue}, 85%, 48%)`, isOpponent);
    pack = resolveColor(`hsl(${(hue + 180) % 360}, 85%, 55%)`, isOpponent);
  } else if (isRoll) {
    green = resolveColor(baseGreen, isOpponent, 0.45);
    jaw = resolveColor(baseJaw, isOpponent, 0.45);
    indigo = resolveColor(baseIndigo, isOpponent, 0.45);
    cap = resolveColor(baseCap, isOpponent, 0.45);
    pack = resolveColor(basePack, isOpponent, 0.45);
    boots = resolveColor(baseBoots, isOpponent, 0.45);
    nozzle = resolveColor(baseNozzle, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    SLIPPY_TRUE_HEIGHT,
    0x43,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawSlippyAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        green,
        jaw,
        indigo,
        cap,
        pack,
        boots,
        nozzle,
        gunBody: resolveColor("#334155", isOpponent, isRoll ? 0.45 : 1),
        gunAccent: resolveColor("#dc2626", isOpponent, isRoll ? 0.45 : 1),
        eyeWhite: resolveColor("#f8fafc", isOpponent, isRoll ? 0.45 : 1),
        eyeIris: resolveColor("#1e293b", isOpponent, isRoll ? 0.45 : 1),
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

  // Joint indices (slippy 0x43, len=20)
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
    // Chunky indigo flight suit pants
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      40 * u * xs,
      40 * u * xs,
      indigo,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      22 * u,
      20 * u,
    );
    // White Star Fox boot wedge
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -24 * xs, -24),
        offsetPt(rig, knee, 28 * xs, -22),
        offsetPt(rig, foot, 20 * xs, 10),
        offsetPt(rig, toe, 12 * xs, 0),
        offsetPt(rig, foot, -38 * xs, -4),
        offsetPt(rig, foot, -18 * xs, 20),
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
    // Cream flight sleeve
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      26 * u * xs,
      25 * u * xs,
      jaw,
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
      24 * u * xs,
      22 * u * xs,
      jaw,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      6 * u,
      6 * u,
    );
    // Big blocky green frog fist
    drawEllipse(
      ctx,
      hand.x + rig.dir * 8 * u * xs,
      hand.y - 4 * u,
      36 * u * xs,
      34 * u,
      green,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Blue thruster jetpack on back
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -108 * xs, 46),
        offsetPt(rig, neck, -84 * xs, -58),
        offsetPt(rig, pelvis, -96 * xs, -94),
        offsetPt(rig, pelvis, -148 * xs, -26),
      ],
      jaw,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -108 * xs, 26),
        offsetPt(rig, neck, -80 * xs, -34),
        offsetPt(rig, pelvis, -86 * xs, -20),
        offsetPt(rig, pelvis, -158 * xs, -20),
        offsetPt(rig, neck, -146 * xs, -34),
      ],
      pack,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -158 * xs, -20),
        offsetPt(rig, pelvis, -86 * xs, -20),
        offsetPt(rig, pelvis, -76 * xs, -48),
        offsetPt(rig, pelvis, -172 * xs, -48),
      ],
      nozzle,
      outline,
      outlineWidth,
    );

    // Stout cream jacket torso
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -68 * xs, 6),
        offsetPt(rig, neck, 68 * xs, 6),
        offsetPt(rig, pelvis, 74 * xs, -20),
        offsetPt(rig, pelvis, -74 * xs, -20),
      ],
      jaw,
      outline,
      outlineWidth,
    );
    // Indigo vest center + waist band
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 10 * xs, 4),
        offsetPt(rig, neck, 62 * xs, 4),
        offsetPt(rig, pelvis, 66 * xs, -22),
        offsetPt(rig, pelvis, -68 * xs, -22),
        offsetPt(rig, pelvis, -68 * xs, 4),
        offsetPt(rig, pelvis, 16 * xs, 4),
      ],
      indigo,
      outline,
      outlineWidth,
    );

    // Big sloping green frog head
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -84 * xs, -12),
        offsetPt(rig, head, -42 * xs, 104),
        offsetPt(rig, head, 6 * xs, 130),
        offsetPt(rig, head, 114 * xs, 52),
        offsetPt(rig, head, -18 * xs, -12),
      ],
      green,
      outline,
      outlineWidth,
    );
    // Cream-yellow frog jaw underside
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -26 * xs, -12),
        offsetPt(rig, head, 114 * xs, 52),
        offsetPt(rig, head, 92 * xs, -6),
        offsetPt(rig, head, 6 * xs, -16),
      ],
      jaw,
      outline,
      outlineWidth,
    );

    // Red pilot cap dome & long visor reaching head_top
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -46 * xs, 96),
        offsetPt(rig, head, -38 * xs, 132),
        offsetPt(rig, head, 6 * xs, 146),
        headTop,
        offsetPt(rig, head, 24 * xs, 114),
      ],
      cap,
      outline,
      outlineWidth,
    );

    // Eye on side of frog head
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        head.x + rig.dir * 8 * u * xs,
        head.y - 100 * u,
        10 * u * xs,
        22 * u,
        resolveColor("#f8fafc", isOpponent),
        outline,
        0.9,
      );
      drawEllipse(
        ctx,
        head.x + rig.dir * 11 * u * xs,
        head.y - 100 * u,
        5 * u * xs,
        11 * u,
        resolveColor("#1e293b", isOpponent),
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
