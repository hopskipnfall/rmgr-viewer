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
  mulPt,
  normPt,
  offsetPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "./jointDraw.js";

const LINK_TRUE_HEIGHT = 559;

interface LinkPalette {
  tunicGreen: string;
  blondeHair: string;
  skin: string;
  leatherBrown: string;
  shieldBlue: string;
  shieldSilver: string;
  white: string;
  outline: string;
  outlineWidth: number;
}

function drawLinkAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: LinkPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const pelvis = j(0);
  const chest = j(1);
  const neck = j(2);
  const head = j(3);
  const headTop = j(4);
  const faceFront = j(5);
  const lSh = j(6);
  const lElb = j(7);
  const lHand = j(8);
  const lTip = j(9);
  const rSh = j(10);
  const rElb = j(11);
  const rHand = j(12);
  const rTip = j(13);
  const lHip = j(14);
  const lKnee = j(15);
  const lFoot = j(16);
  const lToe = j(17);
  const rHip = j(18);
  const rKnee = j(19);
  const rFoot = j(20);
  const rToe = j(21);
  const capBase = skeleton.length > 22 ? j(22) : headTop;
  const capTip =
    skeleton.length > 23
      ? j(23)
      : offsetPt(
          {
            joints: skeleton,
            unit: u,
            originX: ox,
            originY: oy,
            dir,
            absDir: Math.abs(dir),
            xScale: 1,
            facingRight,
          },
          headTop,
          -140,
          -50,
        );
  const hasSword = skeleton.length >= 26;
  const swordBase = hasSword ? j(24) : lHand;
  const swordTip = hasSword ? j(25) : lTip;

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const headBasis = makeFacingBasis(
    head,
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
    addPt(neck, mulPt(headFwd, 160 * u)),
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
    // White tights
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      20 * u,
      18 * u,
      pal.white,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      8 * u,
      4 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 18 * u, 18 * u, pal.white);
    // Chunky brown boot shaft
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      24 * u,
      21 * u,
      pal.leatherBrown,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
    );
    // Boot foot
    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 10 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 10 * u, 50 * u) : 50 * u;
    const heel = addPt(foot, mulPt(fDir, -18 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -19 * u)),
        addPt(tip, mulPt(fPerp, -13 * u)),
        addPt(tip, mulPt(fPerp, 13 * u)),
        addPt(heel, mulPt(fPerp, 19 * u)),
      ],
      pal.leatherBrown,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawSword = () => {
    if (!hasSword) return;
    // On ledge hang (0x54, 0x55), sword_base->sword_tip is tiny (~23u) behind the gripping hand; skip stub
    if (actionStateId === 0x54 || actionStateId === 0x55) return;
    const blade = boneBasis(swordBase, swordTip, headFwd);
    if (blade.length < 10 * u) return;
    const bDir = blade.dir;
    const bNorm = blade.normal;

    // Hilt grip & pommel behind sword_base (bolder proportions to read cleanly at game zoom)
    const gripEnd = addPt(swordBase, mulPt(bDir, -54 * u));
    drawOrientedLimb(
      ctx,
      gripEnd,
      swordBase,
      13.5 * u,
      13.5 * u,
      pal.leatherBrown,
      pal.outline,
      pal.outlineWidth,
      bDir,
    );
    drawEllipse(
      ctx,
      gripEnd.x,
      gripEnd.y,
      17 * u,
      17 * u,
      pal.shieldBlue,
      pal.outline,
      pal.outlineWidth,
    );

    // Master Sword silver blade — ~1.9x wider with sharp tapered point
    const shoulderPt = addPt(swordBase, mulPt(bDir, blade.length * 0.78));
    drawPoly(
      ctx,
      [
        addPt(swordBase, mulPt(bNorm, -30 * u)),
        addPt(shoulderPt, mulPt(bNorm, -24 * u)),
        swordTip,
        addPt(shoulderPt, mulPt(bNorm, 24 * u)),
        addPt(swordBase, mulPt(bNorm, 30 * u)),
      ],
      pal.shieldSilver,
      pal.outline,
      pal.outlineWidth,
    );

    // Crisp, bolder center fuller highlight down the blade
    ctx.beginPath();
    ctx.moveTo(swordBase.x + bDir.x * 22 * u, swordBase.y + bDir.y * 22 * u);
    ctx.lineTo(shoulderPt.x - bDir.x * 6 * u, shoulderPt.y - bDir.y * 6 * u);
    ctx.strokeStyle = pal.white;
    ctx.lineWidth = Math.max(1.4, 8.5 * u);
    ctx.stroke();

    // Bolder blue Hylian crossguard wings right at sword_base
    drawOrientedLimb(
      ctx,
      addPt(swordBase, mulPt(bNorm, -58 * u)),
      addPt(swordBase, mulPt(bNorm, 58 * u)),
      18 * u,
      18 * u,
      pal.shieldBlue,
      pal.outline,
      pal.outlineWidth,
      bNorm,
    );
  };

  const drawShield = (elb: JointPoint, hand: JointPoint) => {
    const arm = boneBasis(elb, hand, mulPt(torsoUp, -1));
    const center = lerpPt(elb, hand, 0.72);
    const upAxis = torsoUp;
    const acrossAxis = perpPt(upAxis);
    // Keep shield slightly tilted with forearm for lively combat poses
    const sDir = normPt(
      addPt(mulPt(upAxis, 0.65), mulPt(arm.dir, 0.35)),
      upAxis,
    );
    const sPerp = perpPt(sDir);
    const shieldPts = [
      basisPt(center, sDir, sPerp, 62 * u, -48 * u),
      basisPt(center, sDir, sPerp, 62 * u, 48 * u),
      basisPt(center, sDir, sPerp, -10 * u, 44 * u),
      basisPt(center, sDir, sPerp, -68 * u, 0),
      basisPt(center, sDir, sPerp, -10 * u, -44 * u),
    ];
    void acrossAxis;
    drawPoly(ctx, shieldPts, pal.shieldBlue, pal.shieldSilver, 2.2);
    // Tiny outer dark hairline to match minimalist style on light backdrops
    drawPoly(ctx, shieldPts, "rgba(0,0,0,0)", pal.outline, 0.8);
  };

  const drawArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
    withSword: boolean,
    withShield: boolean,
  ) => {
    const upper = boneBasis(sh, elb, torsoFwd);
    const fore = boneBasis(elb, hand, upper.dir);
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      17 * u,
      15 * u,
      pal.tunicGreen,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 15 * u, 15 * u, pal.tunicGreen);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      15 * u,
      13 * u,
      pal.tunicGreen,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    const tipVec = subPt(tip, hand);
    const tl = lenPt(tipVec);
    const handDir = tl > 6 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const handC =
      tl > 6 * u
        ? addPt(hand, mulPt(handDir, Math.min(tl * 0.4, 14 * u)))
        : hand;
    drawOrientedEllipse(
      ctx,
      handC,
      18 * u,
      16 * u,
      handDir,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    if (withSword) drawSword();
    if (withShield) drawShield(elb, hand);
  };

  const drawTorso = () => {
    const skirtBase = addPt(pelvis, mulPt(torsoUp, -64 * u));
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -50 * u, 0),
        basisPt(neck, torsoFwd, torsoUp, 50 * u, 0),
        basisPt(skirtBase, torsoFwd, torsoUp, 66 * u, 0),
        basisPt(skirtBase, torsoFwd, torsoUp, -58 * u, 0),
      ],
      pal.tunicGreen,
      pal.outline,
      pal.outlineWidth,
    );
    // Brown belt across waist/chest
    drawPoly(
      ctx,
      [
        basisPt(chest, torsoFwd, torsoUp, -48 * u, 12 * u),
        basisPt(chest, torsoFwd, torsoUp, 50 * u, 12 * u),
        basisPt(chest, torsoFwd, torsoUp, 50 * u, -12 * u),
        basisPt(chest, torsoFwd, torsoUp, -48 * u, -12 * u),
      ],
      pal.leatherBrown,
    );
  };

  const drawHead = () => {
    // Floppy green cap trailing from head_top / cap_base to cap_tip
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -32 * u, 40 * u),
        capTip,
        capBase,
        basisPt(head, headFwd, headUp, 58 * u, 50 * u),
      ],
      pal.tunicGreen,
      pal.outline,
      pal.outlineWidth,
    );
    // Round head
    const headC = basisPt(head, headFwd, headUp, 14 * u, 28 * u);
    drawOrientedEllipse(ctx, headC, 56 * u, 48 * u, headFwd, pal.skin);
    // Pointed elf ear
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -20 * u, 24 * u),
        basisPt(head, headFwd, headUp, -76 * u, 42 * u),
        basisPt(head, headFwd, headUp, -22 * u, 6 * u),
      ],
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Blonde hair bangs
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -24 * u, 60 * u),
        basisPt(head, headFwd, headUp, 78 * u, 58 * u),
        basisPt(head, headFwd, headUp, 66 * u, 24 * u),
        basisPt(head, headFwd, headUp, 10 * u, 36 * u),
      ],
      pal.blondeHair,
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
    drawArm(lSh, lElb, lHand, lTip, true, false);
    drawTorso();
    drawHead();
    drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
    drawArm(rSh, rElb, rHand, rTip, false, true);
  } else {
    drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
    drawArm(rSh, rElb, rHand, rTip, false, true);
    drawTorso();
    drawHead();
    drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
    drawArm(lSh, lElb, lHand, lTip, true, false);
  }
}

export function drawLinkPolygons(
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
  const baseTunic = isMountainTheme
    ? "#6366f1"
    : isAutumnTheme
      ? "#dc2626"
      : "#16a34a";
  const baseHair = isMountainTheme
    ? "#fde047"
    : isAutumnTheme
      ? "#fbbf24"
      : "#facc15";
  const baseSkin = isMountainTheme
    ? "#fce7f3"
    : isAutumnTheme
      ? "#fed7aa"
      : "#fed7aa";
  const baseLeather = isMountainTheme
    ? "#3b0764"
    : isAutumnTheme
      ? "#451a03"
      : "#78350f";
  const baseShield = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#1c1917"
      : "#1e3a8a";
  const baseShieldSilver = isMountainTheme
    ? "#f1f5f9"
    : isAutumnTheme
      ? "#f59e0b"
      : "#cbd5e1";
  const baseWhite = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fffbeb"
      : "#f8fafc";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let tunicGreen = resolveColor(baseTunic, isOpponent);
  let blondeHair = resolveColor(baseHair, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let leatherBrown = resolveColor(baseLeather, isOpponent);
  let shieldBlue = resolveColor(baseShield, isOpponent);
  let shieldSilver = resolveColor(baseShieldSilver, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    tunicGreen = resolveColor(`hsl(${hue}, 85%, 45%)`, isOpponent);
    shieldBlue = resolveColor(
      `hsl(${(hue + 180) % 360}, 80%, 45%)`,
      isOpponent,
    );
  } else if (isRoll) {
    tunicGreen = resolveColor(baseTunic, isOpponent, 0.45);
    blondeHair = resolveColor(baseHair, isOpponent, 0.45);
    skinColor = resolveColor(baseSkin, isOpponent, 0.45);
    leatherBrown = resolveColor(baseLeather, isOpponent, 0.45);
    shieldBlue = resolveColor(baseShield, isOpponent, 0.45);
    shieldSilver = resolveColor(baseShieldSilver, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    LINK_TRUE_HEIGHT,
    0x05,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawLinkAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        tunicGreen,
        blondeHair,
        skin: skinColor,
        leatherBrown,
        shieldBlue,
        shieldSilver,
        white: whiteColor,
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

  const pelvis = jointPt(rig, 0);
  const chest = jointPt(rig, 1);
  const neck = jointPt(rig, 2);
  const head = jointPt(rig, 3);
  const headTop = jointPt(rig, 4);
  const faceFront = jointPt(rig, 5);
  const capTip = jointPt(rig, 23);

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
        offsetPt(rig, hip, -20, 0),
        offsetPt(rig, hip, 20, 0),
        offsetPt(rig, knee, 18, 0),
        offsetPt(rig, knee, -18, 0),
      ],
      whiteColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -24, 0),
        offsetPt(rig, knee, 28, 0),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x - rig.dir * 24 * u, y },
      ],
      leatherBrown,
      outlineColor,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Hylian shield on back
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -32, -8),
        offsetPt(rig, neck, -98, -12),
        offsetPt(rig, pelvis, -88, 12),
        offsetPt(rig, pelvis, -26, 20),
      ],
      shieldBlue,
      shieldSilver,
      1.5,
    );

    // Floppy green cap trailing to cap_tip
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -28, 36),
        capTip,
        headTop,
        offsetPt(rig, head, 62, 54),
      ],
      tunicGreen,
      outlineColor,
      outlineWidth,
    );

    // Green tunic & brown belt
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -52, -4),
        offsetPt(rig, neck, 52, -4),
        offsetPt(rig, pelvis, 68, -68),
        offsetPt(rig, pelvis, -58, -68),
      ],
      tunicGreen,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, chest, -48, 0),
        offsetPt(rig, chest, 52, 0),
        offsetPt(rig, chest, 52, -24),
        offsetPt(rig, chest, -48, -24),
      ],
      leatherBrown,
    );

    // Head, pointed elf ear, blonde hair bangs
    drawEllipse(
      ctx,
      head.x + rig.dir * 18 * u,
      head.y - 24 * u,
      58 * u * xs,
      48 * u,
      skinColor,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -22, 18),
        offsetPt(rig, head, -74, 34),
        offsetPt(rig, head, -24, 0),
      ],
      skinColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -24, 58),
        faceFront,
        offsetPt(rig, head, 68, 22),
        offsetPt(rig, head, 12, 34),
      ],
      blondeHair,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => drawLeg(14, 15, 16, 17),
    drawBodyAndHead,
    () => drawLeg(18, 19, 20, 21),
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
