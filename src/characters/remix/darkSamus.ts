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

const DARK_SAMUS_TRUE_HEIGHT = 573;

interface DarkSamusPalette {
  armor: string;
  mid: string;
  light: string;
  cyan: string;
  glow: string;
  outline: string;
  outlineWidth: number;
}

function drawDarkSamusAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: DarkSamusPalette,
): void {
  const facingRight = dir >= 0;
  const dirSign = facingRight ? 1 : -1;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Dark Samus joint order:
  // 0 pelvis | 1..5 L arm (2 sh, 3 elb, 4 hand, 5 tip) | 6 head, 7 head_back
  // 8..11 R arm (9 sh, 10 cannon, 11 cannon_tip) | 12..15 L leg | 16..19 R leg
  const pelvis = j(0);
  const lSh = j(2);
  const lElb = j(3);
  const lHand = j(4);
  const lTip = j(5);
  const head = j(6);
  const headBack = j(7);
  const rSh = j(9);
  const cannon = j(10);
  const cannonTip = j(11);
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

  const torsoUp = normPt(subPt(head, pelvis), worldUp);
  const headLook = subPt(head, headBack);
  const headFwd =
    lenPt(headLook) > 10 * u
      ? normPt(headLook, worldFwd)
      : mulPt(perpPt(torsoUp), dirSign);
  // In canvas coords (+y down), rotating headFwd CCW by 90 deg gives up when facing right
  const headUp = mulPt(perpPt(headFwd), -dirSign);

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
    const shin = boneBasis(knee, foot, thigh.dir);
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      32 * u,
      25 * u,
      pal.mid,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      8 * u,
      4 * u,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      26 * u,
      18 * u,
      pal.armor,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
    );
    // Glowing Phazon knee node
    drawOrientedEllipse(
      ctx,
      knee,
      13 * u,
      17 * u,
      shin.dir,
      pal.glow,
      pal.cyan,
      1.2,
    );
    // Angular armored foot
    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 10 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 8 * u, 56 * u) : 56 * u;
    const heel = addPt(foot, mulPt(fDir, -24 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -19 * u)),
        addPt(tip, mulPt(fPerp, -10 * u)),
        addPt(tip, mulPt(fPerp, 10 * u)),
        addPt(heel, mulPt(fPerp, 19 * u)),
      ],
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawPauldron = (sh: JointPoint) => {
    drawOrientedEllipse(
      ctx,
      sh,
      36 * u,
      32 * u,
      torsoFwd,
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      addPt(sh, mulPt(torsoUp, 4 * u)),
      13 * u,
      9 * u,
      torsoFwd,
      pal.cyan,
    );
    drawEllipse(
      ctx,
      sh.x - torsoFwd.x * 16 * u,
      sh.y - torsoFwd.y * 16 * u,
      8 * u,
      7 * u,
      pal.glow,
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
      17 * u,
      pal.mid,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawOrientedLimb(
      ctx,
      lElb,
      lHand,
      17 * u,
      14 * u,
      pal.armor,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    drawPauldron(lSh);
    const tipVec = subPt(lTip, lHand);
    const tl = lenPt(tipVec);
    const gDir = tl > 6 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const gPerp = perpPt(gDir);
    const tipPt = addPt(lHand, mulPt(gDir, Math.max(28 * u, tl + 10 * u)));
    drawPoly(
      ctx,
      [
        addPt(lHand, mulPt(gPerp, -14 * u)),
        tipPt,
        addPt(lHand, mulPt(gPerp, 14 * u)),
      ],
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawRightArmAndCannon = () => {
    const upper = boneBasis(rSh, cannon, torsoFwd);
    drawOrientedLimb(
      ctx,
      rSh,
      cannon,
      22 * u,
      19 * u,
      pal.mid,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawPauldron(rSh);

    const cannonVec = subPt(cannonTip, cannon);
    const cLen = lenPt(cannonVec);
    const cDir = cLen > 24 * u ? normPt(cannonVec, upper.dir) : upper.dir;
    const cNorm = perpPt(cDir);
    const back = addPt(cannon, mulPt(cDir, -14 * u));
    const muzzle =
      cLen > 24 * u ? cannonTip : addPt(cannon, mulPt(cDir, 118 * u));

    // Chunky tapered Phazon arm cannon
    drawPoly(
      ctx,
      [
        addPt(back, mulPt(cNorm, -30 * u)),
        addPt(addPt(muzzle, mulPt(cDir, -28 * u)), mulPt(cNorm, -22 * u)),
        muzzle,
        addPt(addPt(muzzle, mulPt(cDir, -28 * u)), mulPt(cNorm, 22 * u)),
        addPt(back, mulPt(cNorm, 30 * u)),
      ],
      pal.mid,
      pal.outline,
      pal.outlineWidth,
    );
    // Glowing cyan muzzle tip & energy vein strip
    drawPoly(
      ctx,
      [
        addPt(addPt(muzzle, mulPt(cDir, -48 * u)), mulPt(cNorm, -15 * u)),
        muzzle,
        addPt(addPt(muzzle, mulPt(cDir, -48 * u)), mulPt(cNorm, 15 * u)),
      ],
      pal.glow,
      pal.cyan,
      1.2,
    );
    drawOrientedLimb(
      ctx,
      addPt(cannon, mulPt(cDir, 22 * u)),
      addPt(muzzle, mulPt(cDir, -46 * u)),
      4.5 * u,
      4.5 * u,
      pal.cyan,
      undefined,
      0,
      cDir,
    );
  };

  const drawTorso = () => {
    const hipMid = midPt(lHip, rHip);
    const waist = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-26 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.8),
      ),
    );
    // Sleek dark pelvis core
    drawPoly(
      ctx,
      [
        basisPt(pelvis, torsoFwd, torsoUp, -44 * u, 16 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 26 * u, 12 * u),
        basisPt(waist, torsoFwd, torsoUp, 22 * u, -10 * u),
        basisPt(waist, torsoFwd, torsoUp, -42 * u, -8 * u),
      ],
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
    // Forward-angled Phazon chest armor
    drawPoly(
      ctx,
      [
        basisPt(head, torsoFwd, torsoUp, -40 * u, -24 * u),
        basisPt(head, torsoFwd, torsoUp, 56 * u, -46 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 28 * u, 14 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -44 * u, 16 * u),
      ],
      pal.mid,
      pal.outline,
      pal.outlineWidth,
    );
    // Subtle chest Phazon core dot
    const core = basisPt(
      midPt(head, pelvis),
      torsoFwd,
      torsoUp,
      20 * u,
      10 * u,
    );
    drawEllipse(ctx, core.x, core.y, 8 * u, 8 * u, pal.cyan);
  };

  const drawHead = () => {
    // Sleek dark domed helmet anchored along headBack -> head
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -76 * u, 18 * u),
        basisPt(head, headFwd, headUp, -24 * u, 56 * u),
        basisPt(head, headFwd, headUp, 32 * u, 38 * u),
        basisPt(head, headFwd, headUp, 48 * u, -24 * u),
        basisPt(head, headFwd, headUp, -32 * u, -34 * u),
        basisPt(head, headFwd, headUp, -72 * u, -24 * u),
      ],
      pal.light,
      pal.outline,
      pal.outlineWidth,
    );
    // Glowing cyan visor slit
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -2 * u, 18 * u),
        basisPt(head, headFwd, headUp, 42 * u, -18 * u),
        basisPt(head, headFwd, headUp, 26 * u, -26 * u),
        basisPt(head, headFwd, headUp, -8 * u, 6 * u),
      ],
      pal.cyan,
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
    drawRightArmAndCannon();
  } else {
    drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
    drawRightArmAndCannon();
    drawTorso();
    drawHead();
    drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
    drawLeftArm();
  }
}

export function drawDarkSamusPolygons(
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

  const baseArmor = isMountain ? "#1e293b" : isAutumn ? "#1c242b" : "#1a2d36";
  const baseMid = isMountain ? "#334155" : isAutumn ? "#2d3c44" : "#314a52";
  const baseLight = isMountain ? "#64748b" : isAutumn ? "#506570" : "#526b7b";
  const baseCyan = isMountain ? "#38bdf8" : isAutumn ? "#0ea5e9" : "#2cbef2";
  const baseGlow = isMountain ? "#e0f2fe" : isAutumn ? "#bae6fd" : "#c7f4ff";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.9)"
    : isAutumn
      ? "rgba(15, 23, 42, 0.85)"
      : "rgba(0, 0, 0, 0.72)";

  let armor = resolveColor(baseArmor, isOpponent);
  let mid = resolveColor(baseMid, isOpponent);
  let light = resolveColor(baseLight, isOpponent);
  let cyan = resolveColor(baseCyan, isOpponent);
  let glow = resolveColor(baseGlow, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    cyan = resolveColor(`hsl(${hue}, 95%, 58%)`, isOpponent);
    glow = resolveColor(`hsl(${(hue + 20) % 360}, 95%, 82%)`, isOpponent);
  } else if (isRoll) {
    armor = resolveColor(baseArmor, isOpponent, 0.45);
    mid = resolveColor(baseMid, isOpponent, 0.45);
    light = resolveColor(baseLight, isOpponent, 0.45);
    cyan = resolveColor(baseCyan, isOpponent, 0.45);
    glow = resolveColor(baseGlow, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    DARK_SAMUS_TRUE_HEIGHT,
    0x22,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawDarkSamusAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        armor,
        mid,
        light,
        cyan,
        glow,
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

  // Dark Samus joint order:
  // 0 pelvis | 1..5 L arm | 6 head, 7 head_back
  // 8..11 R arm (10 cannon, 11 cannon_tip) | 12..15 L leg | 16..19 R leg
  const pelvis = jointPt(rig, 0);
  const head = jointPt(rig, 6);
  const headBack = jointPt(rig, 7);
  const lSh = jointPt(rig, 2);
  const rSh = jointPt(rig, 9);
  const cannon = jointPt(rig, 10);
  const cannonTip = jointPt(rig, 11);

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
      28 * u,
      mid,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      28 * u,
      18 * u,
      armor,
      outline,
      outlineWidth,
    );
    // Glowing Phazon knee node
    drawEllipse(
      ctx,
      knee.x,
      knee.y + 18 * u,
      11 * u * xs,
      16 * u,
      glow,
      cyan,
      1.2,
    );
    // Angular armored foot
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -32, 22),
        offsetPt(rig, foot, 12, 20),
        { x: toe.x + rig.dir * 6 * u, y },
        { x: foot.x - rig.dir * 38 * u, y },
      ],
      armor,
      outline,
      outlineWidth,
    );
  };

  const drawLeftArm = () => {
    const elb = jointPt(rig, 3);
    const hand = jointPt(rig, 4);
    const tip = jointPt(rig, 5);
    drawOrientedLimb(ctx, lSh, elb, 22 * u, 18 * u, mid, outline, outlineWidth);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      18 * u,
      15 * u,
      armor,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, hand, -8, 18),
        offsetPt(rig, tip, 28, 2),
        offsetPt(rig, hand, -6, -12),
      ],
      armor,
      outline,
      outlineWidth,
    );
  };

  const drawRightArmAndCannon = () => {
    // Upper arm strut down to cannon elbow
    drawOrientedLimb(
      ctx,
      rSh,
      cannon,
      24 * u,
      20 * u,
      mid,
      outline,
      outlineWidth,
    );
    // Chunky tapered Phazon arm cannon pointing forward
    drawPoly(
      ctx,
      [
        offsetPt(rig, cannon, -12, 34),
        offsetPt(rig, cannonTip, -34, 22),
        offsetPt(rig, cannonTip, 2, 0),
        offsetPt(rig, cannonTip, -34, -22),
        offsetPt(rig, cannon, -12, -32),
      ],
      mid,
      outline,
      outlineWidth,
    );
    // Glowing cyan muzzle tip & energy vein strip
    drawPoly(
      ctx,
      [
        offsetPt(rig, cannonTip, -56, 16),
        offsetPt(rig, cannonTip, 2, 0),
        offsetPt(rig, cannonTip, -56, -16),
      ],
      glow,
      cyan,
      1.2,
    );
    drawOrientedLimb(
      ctx,
      offsetPt(rig, cannon, 26, 4),
      offsetPt(rig, cannonTip, -58, 2),
      4.5 * u,
      4.5 * u,
      cyan,
    );
  };

  const drawBodyAndHead = () => {
    // Sleek dark pelvis & waist core
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -48, 20),
        offsetPt(rig, pelvis, 24, 16),
        offsetPt(rig, pelvis, 18, -76),
        offsetPt(rig, pelvis, -46, -72),
      ],
      armor,
      outline,
      outlineWidth,
    );
    // Forward-angled Phazon chest armor
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -42, -26),
        offsetPt(rig, head, 62, -62),
        offsetPt(rig, pelvis, 24, 18),
        offsetPt(rig, pelvis, -46, 20),
      ],
      mid,
      outline,
      outlineWidth,
    );
    // Sleek dark domed helmet reaching full silhouette height
    drawPoly(
      ctx,
      [
        offsetPt(rig, headBack, -18, 22),
        offsetPt(rig, head, -24, 58),
        offsetPt(rig, head, 30, 40),
        offsetPt(rig, head, 48, -28),
        offsetPt(rig, head, -34, -36),
        offsetPt(rig, headBack, -14, -26),
      ],
      light,
      outline,
      outlineWidth,
    );
    // Glowing cyan visor slit
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -2, 18),
        offsetPt(rig, head, 42, -22),
        offsetPt(rig, head, 26, -30),
        offsetPt(rig, head, -8, 6),
      ],
      cyan,
    );
    // Iconic bulbous Phazon shoulder pauldron with cyan spots
    drawPoly(
      ctx,
      [
        offsetPt(rig, rSh, -54, 14),
        offsetPt(rig, rSh, -12, 46),
        offsetPt(rig, rSh, 40, 12),
        offsetPt(rig, rSh, 16, -42),
        offsetPt(rig, rSh, -46, -32),
      ],
      armor,
      outline,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      rSh.x - rig.dir * 8 * u,
      rSh.y - 12 * u,
      14 * u * xs,
      10 * u,
      cyan,
    );
    drawEllipse(
      ctx,
      rSh.x - rig.dir * 32 * u,
      rSh.y + 4 * u,
      9 * u * xs,
      8 * u,
      glow,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(12, 13, 14, 15);
      drawLeftArm();
    },
    drawBodyAndHead,
    () => {
      drawLeg(16, 17, 18, 19);
      drawRightArmAndCannon();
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
