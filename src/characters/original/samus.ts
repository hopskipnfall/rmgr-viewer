import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
import {
  addPt,
  basisPt,
  boneBasis,
  drawEllipse,
  drawOrderedSides,
  drawOrientedEllipse,
  drawOrientedLimb,
  drawPoly,
  jointPt,
  lenPt,
  lerpPt,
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

const SAMUS_TRUE_HEIGHT = 569;

interface SamusPalette {
  armorOrange: string;
  armorRed: string;
  pauldronYellow: string;
  visorGreen: string;
  cannonGreen: string;
  outline: string;
  outlineWidth: number;
}

function drawSamusAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  pal: SamusPalette,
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
  // Note: Samus has no r_elbow joint because of the arm cannon!
  const rSh = j(8);
  const rHand = j(9);
  const rTip = j(10);
  const lHip = j(11);
  const lKnee = j(12);
  const lFoot = j(13);
  const lToe = j(14);
  const rHip = j(15);
  const rKnee = j(16);
  const rFoot = j(17);
  const rToe = j(18);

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

  const torsoBasis = makeFacingBasis(
    pelvis,
    neck,
    addPt(neck, mulPt(headFwd, 200 * u)),
    worldUp,
    headFwd,
  );
  const torsoUp = torsoBasis.up;
  const torsoFwd = torsoBasis.fwd;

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
      30 * u,
      26 * u,
      pal.pauldronYellow,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      10 * u,
      6 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 26 * u, 26 * u, pal.pauldronYellow);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      28 * u,
      24 * u,
      pal.armorOrange,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
      4 * u,
      4 * u,
    );

    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 10 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 10 * u, 56 * u) : 56 * u;
    const heel = addPt(foot, mulPt(fDir, -20 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -22 * u)),
        addPt(tip, mulPt(fPerp, -15 * u)),
        addPt(tip, mulPt(fPerp, 15 * u)),
        addPt(heel, mulPt(fPerp, 22 * u)),
      ],
      pal.armorOrange,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawLeftArm = () => {
    const upper = boneBasis(lSh, lElb, torsoFwd);
    const fore = boneBasis(lElb, lHand, upper.dir);
    drawOrientedLimb(
      ctx,
      lSh,
      lElb,
      20 * u,
      18 * u,
      pal.armorOrange,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, lElb.x, lElb.y, 18 * u, 18 * u, pal.armorOrange);
    drawOrientedLimb(
      ctx,
      lElb,
      lHand,
      18 * u,
      17 * u,
      pal.armorOrange,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    drawEllipse(
      ctx,
      lSh.x,
      lSh.y,
      38 * u,
      38 * u,
      pal.pauldronYellow,
      pal.outline,
      pal.outlineWidth,
    );
    const tipVec = subPt(lTip, lHand);
    const tipLen = lenPt(tipVec);
    const fistDir = tipLen > 8 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const fistC =
      tipLen > 8 * u
        ? addPt(lHand, mulPt(fistDir, Math.min(tipLen * 0.4, 18 * u)))
        : lHand;
    drawOrientedEllipse(
      ctx,
      fistC,
      26 * u,
      21 * u,
      fistDir,
      pal.armorOrange,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawRightArmCannon = () => {
    const upper = boneBasis(rSh, rHand, torsoFwd);
    const cannonVec = subPt(rTip, rHand);
    const cLen = lenPt(cannonVec);
    const cDir = cLen > 8 * u ? normPt(cannonVec, upper.dir) : upper.dir;
    // Anchor upper arm from shoulder to the back of the cannon
    drawOrientedLimb(
      ctx,
      rSh,
      rHand,
      21 * u,
      20 * u,
      pal.armorOrange,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    // Iconic yellow shoulder pauldron
    drawEllipse(
      ctx,
      rSh.x,
      rSh.y,
      38 * u,
      38 * u,
      pal.pauldronYellow,
      pal.outline,
      pal.outlineWidth,
    );
    // Green arm cannon barrel anchored at r_hand extending through r_hand_tip
    const back = addPt(rHand, mulPt(cDir, -20 * u));
    const muzzle = cLen > 24 * u ? rTip : addPt(rHand, mulPt(cDir, 108 * u));
    drawOrientedLimb(
      ctx,
      back,
      muzzle,
      25 * u,
      29 * u,
      pal.cannonGreen,
      pal.outline,
      pal.outlineWidth,
      cDir,
    );
    // Bright visor-green muzzle opening
    drawOrientedEllipse(
      ctx,
      muzzle,
      11 * u,
      26 * u,
      cDir,
      pal.visorGreen,
      pal.outline,
      1,
    );
  };

  const drawTorso = () => {
    // Yellow pelvis block
    drawPoly(
      ctx,
      [
        basisPt(pelvis, torsoFwd, torsoUp, -48 * u, 22 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 48 * u, 22 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 38 * u, -62 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -46 * u, -62 * u),
      ],
      pal.pauldronYellow,
      pal.outline,
      pal.outlineWidth,
    );
    // Red chest plate
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -52 * u, -4 * u),
        basisPt(neck, torsoFwd, torsoUp, 48 * u, -4 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 48 * u, 16 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -46 * u, 16 * u),
      ],
      pal.armorRed,
      pal.outline,
      pal.outlineWidth,
    );
    // Green chest gem
    const gemC = basisPt(midPt(pelvis, neck), torsoFwd, torsoUp, 22 * u, 6 * u);
    drawOrientedEllipse(ctx, gemC, 15 * u, 15 * u, torsoFwd, pal.visorGreen);
  };

  const drawHead = () => {
    const hLen = Math.max(88 * u, lenPt(subPt(headTop, neck)));
    const fLen = Math.max(84 * u, lenPt(subPt(faceFront, neck)));
    // Angular red helmet
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -40 * u, 2 * u),
        basisPt(neck, headFwd, headUp, -38 * u, hLen * 0.62),
        basisPt(neck, headFwd, headUp, 0, hLen),
        basisPt(neck, headFwd, headUp, 46 * u, hLen * 0.72),
        basisPt(neck, headFwd, headUp, fLen * 0.85, hLen * 0.25),
        basisPt(neck, headFwd, headUp, 28 * u, -8 * u),
      ],
      pal.armorRed,
      pal.outline,
      pal.outlineWidth,
    );
    // Green T-visor
    const vStart = lerpPt(neck, faceFront, 0.35);
    drawPoly(
      ctx,
      [
        basisPt(vStart, headFwd, headUp, -10 * u, hLen * 0.34),
        basisPt(vStart, headFwd, headUp, fLen * 0.56, hLen * 0.44),
        basisPt(vStart, headFwd, headUp, fLen * 0.46, hLen * 0.22),
        basisPt(vStart, headFwd, headUp, 0, hLen * 0.16),
      ],
      pal.visorGreen,
      pal.outline,
      1,
    );
  };

  const leftIsNear = !facingRight;
  const farLeg = leftIsNear
    ? { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe }
    : { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe };
  const nearLeg = leftIsNear
    ? { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe }
    : { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe };

  if (facingRight) {
    drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
    drawLeftArm();
    drawTorso();
    drawHead();
    drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
    drawRightArmCannon();
  } else {
    drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
    drawRightArmCannon();
    drawTorso();
    drawHead();
    drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
    drawLeftArm();
  }
}

export function drawSamusPolygons(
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
  const baseArmorOrange = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#f59e0b"
      : "#ea580c";
  const baseArmorRed = isMountainTheme
    ? "#db2777"
    : isAutumnTheme
      ? "#dc2626"
      : "#c2410c";
  const basePauldronYellow = isMountainTheme
    ? "#818cf8"
    : isAutumnTheme
      ? "#fbbf24"
      : "#eab308";
  const baseVisorGreen = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#10b981"
      : "#22c55e";
  const baseCannonGreen = isMountainTheme
    ? "#22d3ee"
    : isAutumnTheme
      ? "#059669"
      : "#15803d";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let armorOrange = resolveColor(baseArmorOrange, isOpponent);
  let armorRed = resolveColor(baseArmorRed, isOpponent);
  let pauldronYellow = resolveColor(basePauldronYellow, isOpponent);
  let visorGreen = resolveColor(baseVisorGreen, isOpponent);
  let cannonGreen = resolveColor(baseCannonGreen, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    armorOrange = resolveColor(`hsl(${hue}, 90%, 55%)`, isOpponent);
    pauldronYellow = resolveColor(
      `hsl(${(hue + 60) % 360}, 95%, 55%)`,
      isOpponent,
    );
    visorGreen = resolveColor(
      `hsl(${(hue + 180) % 360}, 90%, 55%)`,
      isOpponent,
    );
  } else if (isRoll) {
    armorOrange = resolveColor(baseArmorOrange, isOpponent, 0.45);
    armorRed = resolveColor(baseArmorRed, isOpponent, 0.45);
    pauldronYellow = resolveColor(basePauldronYellow, isOpponent, 0.45);
    visorGreen = resolveColor(baseVisorGreen, isOpponent, 0.45);
    cannonGreen = resolveColor(baseCannonGreen, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    SAMUS_TRUE_HEIGHT,
    0x03,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawSamusAttackPose(ctx, posX, y, idleSkeleton, rig.unit, effectiveDir, {
      armorOrange,
      armorRed,
      pauldronYellow,
      visorGreen,
      cannonGreen,
      outline: outlineColor,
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

  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const headTop = jointPt(rig, 2);
  const faceFront = jointPt(rig, 3);
  const lSh = jointPt(rig, 4);
  const rSh = jointPt(rig, 8);
  const rHand = jointPt(rig, 9);
  const rTip = jointPt(rig, 10);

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
    drawPoly(
      ctx,
      [
        offsetPt(rig, hip, -32, 0),
        offsetPt(rig, hip, 32, 0),
        offsetPt(rig, knee, 28, 0),
        offsetPt(rig, knee, -28, 0),
      ],
      pauldronYellow,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -26, 0),
        offsetPt(rig, knee, 32, 0),
        offsetPt(rig, foot, 24, 0),
        offsetPt(rig, foot, -26, 0),
      ],
      armorOrange,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -30, 24),
        offsetPt(rig, toe, 6, 18),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x - rig.dir * 32 * u, y },
      ],
      armorOrange,
      outlineColor,
      outlineWidth,
    );
  };

  const drawLeftShoulder = () => {
    drawEllipse(
      ctx,
      lSh.x - rig.dir * 42 * u,
      lSh.y + 4 * u,
      38 * u * xs,
      38 * u,
      pauldronYellow,
      outlineColor,
      outlineWidth,
    );
  };

  const drawRightArm = () => {
    drawEllipse(
      ctx,
      rSh.x - rig.dir * 6 * u,
      rSh.y - 16 * u,
      38 * u * xs,
      38 * u,
      pauldronYellow,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, rHand, -8, 26),
        offsetPt(rig, rTip, 0, 28),
        offsetPt(rig, rTip, 0, -28),
        offsetPt(rig, rHand, -8, -26),
      ],
      cannonGreen,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(ctx, rTip.x, rTip.y, 12 * u * xs, 24 * u, visorGreen);
  };

  const drawBodyAndHead = () => {
    // Yellow pelvis block
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -54, 18),
        offsetPt(rig, pelvis, 48, 18),
        offsetPt(rig, pelvis, 38, -86),
        offsetPt(rig, pelvis, -52, -86),
      ],
      pauldronYellow,
      outlineColor,
      outlineWidth,
    );
    // Red chest plate & green chest gem
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -52, -6),
        offsetPt(rig, neck, 48, -6),
        offsetPt(rig, pelvis, 48, 18),
        offsetPt(rig, pelvis, -46, 18),
      ],
      armorRed,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 22 * u,
      (pelvis.y + neck.y) / 2 + 4 * u,
      16 * u * xs,
      16 * u,
      visorGreen,
    );
    // Helmet & green T-visor
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -38, -4),
        offsetPt(rig, neck, -36, 36),
        headTop,
        offsetPt(rig, neck, 46, 32),
        offsetPt(rig, faceFront, 6, 8),
        offsetPt(rig, neck, 26, -12),
      ],
      armorRed,
      outlineColor,
      outlineWidth,
    );
    if (rig.absDir > 0.15) {
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, 10, 20),
          offsetPt(rig, faceFront, 8, 28),
          offsetPt(rig, faceFront, 0, 10),
          offsetPt(rig, neck, 18, 6),
        ],
        visorGreen,
        outlineColor,
        outlineWidth,
      );
    }
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(11, 12, 13, 14);
      drawLeftShoulder();
    },
    drawBodyAndHead,
    () => {
      drawLeg(15, 16, 17, 18);
      drawRightArm();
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
