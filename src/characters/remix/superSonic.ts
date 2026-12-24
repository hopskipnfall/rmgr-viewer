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

const SUPER_SONIC_TRUE_HEIGHT = 515;

interface SuperSonicPalette {
  gold: string;
  goldShade: string;
  tan: string;
  red: string;
  white: string;
  crimson: string;
  dark: string;
  outline: string;
  outlineWidth: number;
}

const SUPER_SONIC_SPIN_STATES = new Set([
  0xc0, // dash
  0xf6,
  0xf9, // spin-dash charging
  0xf7, // spin-dash rolling
  0xfa,
  0xfb, // spin-dash air
]);

function drawSuperSonicAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: SuperSonicPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const pelvis = j(0);
  const lSh = j(2);
  const lElb = j(3);
  const lHand = j(4);
  const lTip = j(5);
  const neck = j(6);
  const head = j(7);
  const quillTip = j(8);
  const rSh = j(9);
  const rElb = j(10);
  const rHand = j(11);
  const rTip = j(12);
  const lHip = j(13);
  const lKnee = j(14);
  const lFoot = j(15);
  const lToe = j(16);
  const rHip = j(17);
  const rKnee = j(18);
  const rFoot = j(19);
  const rToe = j(20);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  if (SUPER_SONIC_SPIN_STATES.has(actionStateId)) {
    const center = midPt(pelvis, head);
    const r = 140 * u;
    const isCharging = actionStateId === 0xf6 || actionStateId === 0xf9;
    const spinBase = isCharging ? (facingRight ? -0.45 : Math.PI + 0.45) : 0;
    const spikePts: JointPoint[] = [];
    const numSpikes = 8;
    for (let i = 0; i < numSpikes; i++) {
      const a0 = spinBase + (i / numSpikes) * Math.PI * 2;
      const aTip = a0 + (facingRight ? -0.25 : 0.25);
      const a1 = spinBase + ((i + 0.5) / numSpikes) * Math.PI * 2;
      spikePts.push({
        x: center.x + Math.cos(a0) * r * 0.78,
        y: center.y + Math.sin(a0) * r * 0.78,
      });
      spikePts.push({
        x: center.x + Math.cos(aTip) * r * 1.56,
        y: center.y + Math.sin(aTip) * r * 1.48,
      });
      spikePts.push({
        x: center.x + Math.cos(a1) * r * 0.88,
        y: center.y + Math.sin(a1) * r * 0.88,
      });
    }
    drawPoly(ctx, spikePts, pal.gold, pal.outline, pal.outlineWidth);
    drawEllipse(
      ctx,
      center.x,
      center.y,
      r * 0.96,
      r * 0.92,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(
      ctx,
      center.x,
      center.y,
      r * 0.62,
      r * 0.58,
      pal.gold,
      pal.white,
      3.2 * u,
    );
    drawEllipse(ctx, center.x, center.y, r * 0.36, r * 0.33, pal.gold);
    const shoeC = basisPt(center, worldFwd, worldUp, r * 0.34, -r * 0.68);
    drawOrientedEllipse(
      ctx,
      shoeC,
      42 * u,
      20 * u,
      normPt({ x: worldFwd.x, y: 0.25 }, worldFwd),
      pal.red,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      shoeC,
      10 * u,
      18 * u,
      normPt({ x: worldFwd.x, y: 0.25 }, worldFwd),
      pal.white,
    );
    return;
  }

  const torsoAxis = boneBasis(pelvis, neck, worldUp);
  const torsoUp = torsoAxis.length > 18 * u ? torsoAxis.dir : worldUp;
  const torsoRight = perpPt(torsoUp);
  // `quill_tip` (8) is an upturned BACK quill — so (head - quillTip) points roughly forward!
  const qVec = subPt(head, quillTip);
  const qProj = dotPt(qVec, torsoRight);
  const torsoFwdSign =
    actionStateId === 0xd3
      ? dotPt(worldFwd, torsoRight) >= 0
        ? 1
        : -1
      : Math.abs(qProj) >= 16 * u
        ? qProj >= 0
          ? 1
          : -1
        : dotPt(worldFwd, torsoRight) >= 0
          ? 1
          : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  const headAxis = boneBasis(neck, head, torsoUp);
  const headUp = headAxis.length > 14 * u ? headAxis.dir : torsoUp;
  const headRight = perpPt(headUp);
  const hqProj = dotPt(qVec, headRight);
  const headFwd =
    Math.abs(hqProj) >= 14 * u
      ? mulPt(headRight, hqProj >= 0 ? 1 : -1)
      : mulPt(headRight, dotPt(torsoFwd, headRight) >= 0 ? 1 : -1);

  const drawShoe = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      18 * u,
      15 * u,
      pal.goldShade,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, knee.x, knee.y, 14 * u, 14 * u, pal.goldShade);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      15 * u,
      14 * u,
      pal.goldShade,
      pal.outline,
      pal.outlineWidth,
    );
    const fv = subPt(toe, foot);
    const fl = lenPt(fv);
    const sDir = fl > 10 * u ? normPt(fv, torsoFwd) : torsoFwd;
    const sN = perpPt(sDir);
    const isBigShoe = fl > 175 * u;
    const hwHeel = isBigShoe ? 26 * u : 22 * u;
    const hwToe = isBigShoe ? 38 * u : 20 * u;
    const shoeLen = isBigShoe
      ? fl * 0.94
      : Math.min(110 * u, Math.max(76 * u, fl * 0.68));
    const cuffC = addPt(foot, mulPt(sDir, -4 * u));
    drawOrientedEllipse(
      ctx,
      cuffC,
      20 * u,
      18 * u,
      sDir,
      pal.white,
      pal.outline,
      pal.outlineWidth,
    );
    const heel = addPt(foot, mulPt(sDir, -14 * u));
    const tip = addPt(foot, mulPt(sDir, shoeLen));
    const sMid = midPt(heel, tip);
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(sN, -hwHeel)),
        addPt(tip, mulPt(sN, -hwToe)),
        addPt(tip, mulPt(sN, hwToe)),
        addPt(heel, mulPt(sN, hwHeel)),
      ],
      pal.red,
      pal.outline,
      pal.outlineWidth,
    );
    const stHW = isBigShoe ? 18 * u : 10 * u;
    const stH = (hwHeel + hwToe) * 0.48;
    drawPoly(
      ctx,
      [
        addPt(addPt(sMid, mulPt(sDir, -stHW)), mulPt(sN, -stH)),
        addPt(addPt(sMid, mulPt(sDir, stHW)), mulPt(sN, -stH)),
        addPt(addPt(sMid, mulPt(sDir, stHW)), mulPt(sN, stH)),
        addPt(addPt(sMid, mulPt(sDir, -stHW)), mulPt(sN, stH)),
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
      14 * u,
      12 * u,
      pal.tan,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 12 * u, 12 * u, pal.tan);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      12 * u,
      12 * u,
      pal.tan,
      pal.outline,
      pal.outlineWidth,
    );
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const gDir =
      tl > 6 * u ? normPt(tv, boneBasis(elb, hand, torsoFwd).dir) : torsoFwd;
    const isBigGlove =
      actionStateId >= 0xca && actionStateId <= 0xce && tl > 70 * u;
    const rx = isBigGlove
      ? Math.max(58 * u, tl * 0.56)
      : Math.max(30 * u, Math.min(44 * u, 24 * u + tl * 0.28));
    const ry = isBigGlove ? rx * 0.82 : 28 * u;
    drawOrientedEllipse(
      ctx,
      addPt(hand, mulPt(gDir, Math.min(tl * 0.45, rx * 0.65))),
      rx,
      ry,
      gDir,
      pal.white,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const tc = midPt(pelvis, neck);
    drawOrientedEllipse(
      ctx,
      tc,
      50 * u,
      44 * u,
      torsoUp,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(tc, torsoFwd, torsoUp, 18 * u, -2 * u),
      36 * u,
      24 * u,
      torsoUp,
      pal.tan,
    );
  };

  const drawHead = () => {
    // Dramatic soaring upturned golden Super Sonic quills
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 30 * u, 108 * u),
        basisPt(head, headFwd, headUp, -55 * u, 218 * u),
        basisPt(head, headFwd, headUp, -70 * u, 128 * u),
        basisPt(head, headFwd, headUp, -172 * u, 185 * u),
        basisPt(head, headFwd, headUp, -110 * u, 70 * u),
        basisPt(head, headFwd, headUp, -205 * u, 42 * u),
        basisPt(head, headFwd, headUp, -92 * u, -15 * u),
        basisPt(head, headFwd, headUp, -155 * u, -68 * u),
        basisPt(head, headFwd, headUp, -28 * u, -70 * u),
        basisPt(head, headFwd, headUp, 92 * u, -46 * u),
        basisPt(head, headFwd, headUp, 98 * u, 26 * u),
        basisPt(head, headFwd, headUp, 78 * u, 82 * u),
      ],
      pal.gold,
      pal.outline,
      pal.outlineWidth,
    );
    // Perky golden ear
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 8 * u, 70 * u),
        basisPt(head, headFwd, headUp, 44 * u, 124 * u),
        basisPt(head, headFwd, headUp, 60 * u, 66 * u),
      ],
      pal.gold,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 20 * u, 74 * u),
        basisPt(head, headFwd, headUp, 42 * u, 106 * u),
        basisPt(head, headFwd, headUp, 52 * u, 70 * u),
      ],
      pal.tan,
    );
    // Tan muzzle
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 68 * u, -32 * u),
      44 * u,
      28 * u,
      headFwd,
      pal.tan,
      pal.outline,
      pal.outlineWidth,
    );
    // Fierce crimson eye + furrowed brow + black nose
    const ec = basisPt(head, headFwd, headUp, 64 * u, 18 * u);
    drawOrientedEllipse(
      ctx,
      ec,
      28 * u,
      44 * u,
      headUp,
      pal.white,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(ec, headFwd, headUp, 12 * u, -2 * u),
      11 * u,
      19 * u,
      headUp,
      pal.crimson,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(ec, headFwd, headUp, 15 * u, -2 * u),
      6 * u,
      11 * u,
      headUp,
      pal.dark,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 36 * u, 68 * u),
        basisPt(head, headFwd, headUp, 100 * u, 36 * u),
        basisPt(head, headFwd, headUp, 98 * u, 58 * u),
      ],
      pal.goldShade,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 104 * u, -24 * u),
        basisPt(head, headFwd, headUp, 134 * u, -18 * u),
        basisPt(head, headFwd, headUp, 134 * u, -36 * u),
        basisPt(head, headFwd, headUp, 102 * u, -38 * u),
      ],
      pal.dark,
    );
  };

  const leftIsNear = !facingRight;
  const farArm = leftIsNear
    ? { sh: rSh, elb: rElb, hand: rHand, tip: rTip }
    : { sh: lSh, elb: lElb, hand: lHand, tip: lTip };
  const nearArm = leftIsNear
    ? { sh: lSh, elb: lElb, hand: lHand, tip: lTip }
    : { sh: rSh, elb: rElb, hand: rHand, tip: rTip };
  const farLeg = leftIsNear
    ? { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe }
    : { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe };
  const nearLeg = leftIsNear
    ? { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe }
    : { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe };

  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawShoe(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawTorso();
  drawShoe(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawHead();
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

/**
 * SUPER SONIC (0x3D): Golden-yellow Super Sonic with upturned soaring quills
 * (`quill_tip` rises to y=519), fierce crimson eye, white gloves, red shoes.
 */
export function drawSuperSonicPolygons(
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

  const baseGold = isMountain ? "#fef08a" : isAutumn ? "#facc15" : "#facc15";
  const baseGoldShade = isMountain
    ? "#eab308"
    : isAutumn
      ? "#ca8a04"
      : "#eab308";
  const baseTan = isMountain ? "#fde68a" : isAutumn ? "#fcd34d" : "#f0d890";
  const baseRed = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#ef4444";
  const baseWhite = isMountain ? "#fdf4ff" : isAutumn ? "#fffbeb" : "#ffffff";
  const baseCrimson = isMountain ? "#e11d48" : isAutumn ? "#b91c1c" : "#dc2626";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let goldColor = resolveColor(baseGold, isOpponent);
  let goldShade = resolveColor(baseGoldShade, isOpponent);
  let tanColor = resolveColor(baseTan, isOpponent);
  let redColor = resolveColor(baseRed, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  let crimsonColor = resolveColor(baseCrimson, isOpponent);
  const darkColor = resolveColor("#0f172a", isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    goldColor = resolveColor(`hsl(${hue}, 92%, 60%)`, isOpponent);
    goldShade = resolveColor(`hsl(${hue}, 85%, 45%)`, isOpponent);
  } else if (isRoll) {
    goldColor = resolveColor(baseGold, isOpponent, 0.45);
    goldShade = resolveColor(baseGoldShade, isOpponent, 0.45);
    tanColor = resolveColor(baseTan, isOpponent, 0.45);
    redColor = resolveColor(baseRed, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
    crimsonColor = resolveColor(baseCrimson, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    SUPER_SONIC_TRUE_HEIGHT,
    0x3d,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawSuperSonicAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        gold: goldColor,
        goldShade,
        tan: tanColor,
        red: redColor,
        white: whiteColor,
        crimson: crimsonColor,
        dark: darkColor,
        outline: outlineColor,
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
  const dir = rig.dir;

  const waist = jointPt(rig, 1);
  const lSh = jointPt(rig, 2);
  const lElb = jointPt(rig, 3);
  const lHand = jointPt(rig, 4);
  const lTip = jointPt(rig, 5);
  const head = jointPt(rig, 7);
  const quillTip = jointPt(rig, 8);
  const rSh = jointPt(rig, 9);
  const rElb = jointPt(rig, 10);
  const rHand = jointPt(rig, 11);
  const rTip = jointPt(rig, 12);
  const lHip = jointPt(rig, 13);
  const lKnee = jointPt(rig, 14);
  const lFoot = jointPt(rig, 15);
  const lToe = jointPt(rig, 16);
  const rHip = jointPt(rig, 17);
  const rKnee = jointPt(rig, 18);
  const rFoot = jointPt(rig, 19);
  const rToe = jointPt(rig, 20);

  const drawShoe = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
    isBack: boolean,
  ) => {
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      18 * u * xs,
      15 * u * xs,
      goldShade,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      15 * u * xs,
      14 * u * xs,
      goldShade,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      foot.x,
      foot.y - 6 * u,
      26 * u * xs,
      20 * u,
      whiteColor,
      outlineColor,
      outlineWidth,
    );
    const sBack = foot.x - dir * (isBack ? 32 : 24) * u;
    const sFront = isBack ? toe.x + dir * 24 * u : toe.x - dir * 8 * u;
    drawPoly(
      ctx,
      [
        { x: sBack, y: y - 1 * u },
        { x: sFront, y: y - 1 * u },
        { x: sFront - dir * 24 * u, y: y - 62 * u },
        { x: sBack, y: y - 66 * u },
      ],
      redColor,
      outlineColor,
      outlineWidth,
    );
    const stripeX = (sBack + sFront) / 2 - dir * (isBack ? 6 : 14) * u;
    drawPoly(
      ctx,
      [
        { x: stripeX - dir * 10 * u, y: y - 2 * u },
        { x: stripeX + dir * 10 * u, y: y - 2 * u },
        { x: stripeX + dir * 10 * u, y: y - 61 * u },
        { x: stripeX - dir * 10 * u, y: y - 63 * u },
      ],
      whiteColor,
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
      15 * u * xs,
      13 * u * xs,
      tanColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      13 * u * xs,
      12 * u * xs,
      tanColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) / 2,
      (hand.y + tip.y) / 2,
      34 * u * xs,
      30 * u,
      whiteColor,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawArm(lSh, lElb, lHand, lTip);
      drawShoe(lHip, lKnee, lFoot, lToe, false);
    },
    () => {
      drawEllipse(
        ctx,
        waist.x + dir * 18 * u,
        waist.y - 30 * u,
        46 * u * xs,
        52 * u,
        goldColor,
        outlineColor,
        outlineWidth,
      );
      drawEllipse(
        ctx,
        waist.x + dir * 36 * u,
        waist.y - 32 * u,
        24 * u * xs,
        38 * u,
        tanColor,
      );
    },
    () => {
      drawShoe(rHip, rKnee, rFoot, rToe, true);
      drawArm(rSh, rElb, rHand, rTip);
    },
  );

  // Dramatic fanned-out upturned golden quills soaring to quill_tip (y=519)
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, 40, 166),
      quillTip,
      offsetPt(rig, quillTip, 44, -96),
      offsetPt(rig, quillTip, -22, -168),
      offsetPt(rig, head, -76, 62),
      offsetPt(rig, quillTip, 108, -286),
      offsetPt(rig, head, -32, -8),
      offsetPt(rig, head, 100, 12),
      offsetPt(rig, head, 104, 88),
      offsetPt(rig, head, 84, 142),
    ],
    goldColor,
    outlineColor,
    outlineWidth,
  );

  // Perky golden ear
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, 10, 126),
      offsetPt(rig, head, 48, 178),
      offsetPt(rig, head, 62, 122),
    ],
    goldColor,
    outlineColor,
    outlineWidth,
  );
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, 22, 128),
      offsetPt(rig, head, 46, 160),
      offsetPt(rig, head, 54, 124),
    ],
    tanColor,
  );

  // Tan muzzle
  drawEllipse(
    ctx,
    head.x + dir * 74 * u,
    head.y - 26 * u,
    46 * u * xs,
    29 * u,
    tanColor,
    outlineColor,
    outlineWidth,
  );

  // Fierce crimson eye + furrowed brow + black pointy nose
  if (rig.absDir > 0.15) {
    drawEllipse(
      ctx,
      head.x + dir * 68 * u,
      head.y - 78 * u,
      30 * u * xs,
      46 * u,
      whiteColor,
      outlineColor,
      outlineWidth,
      -0.1 * dir,
    );
    drawEllipse(
      ctx,
      head.x + dir * 82 * u,
      head.y - 76 * u,
      12 * u * xs,
      20 * u,
      crimsonColor,
    );
    drawEllipse(
      ctx,
      head.x + dir * 85 * u,
      head.y - 76 * u,
      6 * u * xs,
      11 * u,
      darkColor,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 38, 128),
        offsetPt(rig, head, 104, 96),
        offsetPt(rig, head, 102, 118),
      ],
      goldShade,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 108, 36),
        offsetPt(rig, head, 140, 42),
        offsetPt(rig, head, 140, 24),
        offsetPt(rig, head, 106, 22),
      ],
      darkColor,
    );
  }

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
