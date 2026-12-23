import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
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

const NESS_TRUE_HEIGHT = 434;

interface NessPalette {
  capRed: string;
  brimBlue: string;
  stripeYellow: string;
  stripeBlue: string;
  backpackBrown: string;
  skin: string;
  white: string;
  wood: string;
  dark: string;
  outline: string;
  outlineWidth: number;
}

function drawNessAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: NessPalette,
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
  const hasWeapon = skeleton.length >= 21;
  const weaponPt = hasWeapon ? j(20) : rTip;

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
    addPt(neck, mulPt(headFwd, 150 * u)),
    worldUp,
    headFwd,
  );
  const torsoUp = torsoBasis.up;
  const torsoFwd = torsoBasis.fwd;

  const drawBat = () => {
    if (!hasWeapon) return;
    const batAxis = boneBasis(rHand, weaponPt, headFwd);
    if (batAxis.length < 16 * u) return;
    const bDir = batAxis.dir;
    const handleStart = addPt(rHand, mulPt(bDir, -14 * u));
    const gripEnd = lerpPt(handleStart, weaponPt, 0.28);
    // Dark wrapped bat grip
    drawOrientedLimb(
      ctx,
      handleStart,
      gripEnd,
      14 * u,
      18 * u,
      pal.dark,
      pal.outline,
      pal.outlineWidth,
      bDir,
    );
    // Warm wooden tapered barrel extending to bat_tip
    drawOrientedLimb(
      ctx,
      gripEnd,
      weaponPt,
      18 * u,
      46 * u,
      pal.wood,
      pal.outline,
      pal.outlineWidth,
      bDir,
    );
    // Subtle decorative stripe rings near the sweet spot
    for (const t of [0.76, 0.86]) {
      const bandA = lerpPt(handleStart, weaponPt, t);
      const bandB = lerpPt(handleStart, weaponPt, t + 0.03);
      const hw = 14 * u + (46 - 14) * u * t;
      drawOrientedLimb(
        ctx,
        bandA,
        bandB,
        hw,
        hw,
        pal.stripeYellow,
        undefined,
        0,
        bDir,
      );
    }
  };

  const drawYoyo = () => {
    if (!hasWeapon) return;
    // Crisp string from r_hand to yoyo joint
    ctx.beginPath();
    ctx.moveTo(rHand.x, rHand.y);
    ctx.lineTo(weaponPt.x, weaponPt.y);
    ctx.strokeStyle = pal.white;
    ctx.lineWidth = Math.max(1.2, 5 * u);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rHand.x, rHand.y);
    ctx.lineTo(weaponPt.x, weaponPt.y);
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = Math.max(0.6, 1.5 * u);
    ctx.stroke();

    // Bold spinning golden yo-yo puck
    drawEllipse(
      ctx,
      weaponPt.x,
      weaponPt.y,
      46 * u,
      46 * u,
      pal.stripeYellow,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(
      ctx,
      weaponPt.x,
      weaponPt.y,
      26 * u,
      26 * u,
      pal.dark,
      pal.stripeYellow,
      1.2,
    );
    drawEllipse(ctx, weaponPt.x, weaponPt.y, 10 * u, 10 * u, pal.stripeYellow);
  };

  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const thigh = boneBasis(hip, knee, mulPt(torsoUp, -1));
    const shin = boneBasis(knee, foot, thigh.dir);
    // Blue shorts leg
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      28 * u,
      24 * u,
      pal.stripeBlue,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      10 * u,
      2 * u,
    );
    // White sock
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      17 * u,
      15 * u,
      pal.white,
      pal.outline,
      1,
      shin.dir,
    );
    // Red oval shoe stretching cleanly along foot -> toe
    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 8 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const rx = Math.max(38 * u, Math.min(68 * u, fl * 0.56 + 20 * u));
    const ry = 21 * u;
    const center = fl > 8 * u ? midPt(foot, toe) : foot;
    drawOrientedEllipse(
      ctx,
      center,
      rx,
      ry,
      fDir,
      pal.capRed,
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
      18 * u,
      15 * u,
      pal.stripeYellow,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      15 * u,
      14 * u,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    const tipVec = subPt(tip, hand);
    const tl = lenPt(tipVec);
    const handDir = tl > 6 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const handC =
      tl > 6 * u
        ? addPt(hand, mulPt(handDir, Math.min(tl * 0.4, 16 * u)))
        : hand;
    drawOrientedEllipse(
      ctx,
      handC,
      21 * u,
      18 * u,
      handDir,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawBackpack = () => {
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -78 * u, -6 * u),
        basisPt(neck, torsoFwd, torsoUp, -32 * u, -6 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -28 * u, -4 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -74 * u, -4 * u),
      ],
      pal.backpackBrown,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    // Blue shorts pelvis block
    drawPoly(
      ctx,
      [
        basisPt(pelvis, torsoFwd, torsoUp, -56 * u, 10 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 56 * u, 10 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 52 * u, -52 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -52 * u, -52 * u),
      ],
      pal.stripeBlue,
      pal.outline,
      pal.outlineWidth,
    );
    // Yellow striped shirt
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -54 * u, 2 * u),
        basisPt(neck, torsoFwd, torsoUp, 54 * u, 2 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 56 * u, 10 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -56 * u, 10 * u),
      ],
      pal.stripeYellow,
      pal.outline,
      pal.outlineWidth,
    );
    // Blue chest stripe
    const stripeTop = lerpPt(neck, pelvis, 0.34);
    const stripeBot = lerpPt(neck, pelvis, 0.64);
    drawPoly(
      ctx,
      [
        basisPt(stripeTop, torsoFwd, torsoUp, -54 * u, 0),
        basisPt(stripeTop, torsoFwd, torsoUp, 54 * u, 0),
        basisPt(stripeBot, torsoFwd, torsoUp, 55 * u, 0),
        basisPt(stripeBot, torsoFwd, torsoUp, -55 * u, 0),
      ],
      pal.stripeBlue,
    );
  };

  const drawHead = () => {
    const hLen = Math.max(176 * u, lenPt(subPt(headTop, neck)));
    const headC = basisPt(neck, headFwd, headUp, 14 * u, hLen * 0.44);

    // Big round warm skin head
    drawOrientedEllipse(ctx, headC, 76 * u, 82 * u, headFwd, pal.skin);

    // Iconic black oval eye & cute smile
    const eyeC = basisPt(headC, headFwd, headUp, 40 * u, 4 * u);
    drawOrientedEllipse(ctx, eyeC, 11 * u, 17 * u, headFwd, pal.dark);

    const smileC = basisPt(headC, headFwd, headUp, 34 * u, -30 * u);
    const angle = Math.atan2(headFwd.y, headFwd.x);
    ctx.save();
    ctx.translate(smileC.x, smileC.y);
    ctx.rotate(angle);
    if (dotPt(headUp, perpPt(headFwd)) > 0) {
      ctx.scale(1, -1);
    }
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.1, 13 * u), 0, Math.PI);
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Red baseball cap dome reaching head_top
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -66 * u, hLen * 0.6),
        basisPt(neck, headFwd, headUp, -52 * u, hLen * 0.92),
        basisPt(neck, headFwd, headUp, 4 * u, hLen),
        basisPt(neck, headFwd, headUp, 86 * u, hLen * 0.84),
        basisPt(neck, headFwd, headUp, 62 * u, hLen * 0.6),
      ],
      pal.capRed,
      pal.outline,
      pal.outlineWidth,
    );

    // Bold blue baseball cap brim extending prominently forward!
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, 28 * u, hLen * 0.7),
        basisPt(neck, headFwd, headUp, 144 * u, hLen * 0.64),
        basisPt(neck, headFwd, headUp, 86 * u, hLen * 0.54),
      ],
      pal.brimBlue,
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

  // Draw backpack behind body
  drawBackpack();
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorso();
  drawHead();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);

  // Weapon overlays (bat on fsmash, yo-yo + string on usmash & dsmash)
  if (actionStateId === 0xcc) {
    drawBat();
  } else if (actionStateId === 0xcf || actionStateId === 0xd0) {
    drawYoyo();
  }
}

export function drawNessPolygons(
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
  const baseCapRed = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#dc2626"
      : "#dc2626";
  const baseBrimBlue = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#292524"
      : "#2563eb";
  const baseStripeYellow = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#f59e0b"
      : "#facc15";
  const baseStripeBlue = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#991b1b"
      : "#1e3a8a";
  const baseBackpackBrown = isMountainTheme
    ? "#818cf8"
    : isAutumnTheme
      ? "#d97706"
      : "#92400e";
  const baseSkin = isMountainTheme
    ? "#fce7f3"
    : isAutumnTheme
      ? "#fed7aa"
      : "#fed7aa";
  const baseWhite = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fffbeb"
      : "#f8fafc";
  const baseWood = isMountainTheme
    ? "#fde047"
    : isAutumnTheme
      ? "#f59e0b"
      : "#d6a360";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let capRed = resolveColor(baseCapRed, isOpponent);
  let brimBlue = resolveColor(baseBrimBlue, isOpponent);
  let stripeYellow = resolveColor(baseStripeYellow, isOpponent);
  let stripeBlue = resolveColor(baseStripeBlue, isOpponent);
  let backpackBrown = resolveColor(baseBackpackBrown, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  let woodColor = resolveColor(baseWood, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    capRed = resolveColor(`hsl(${hue}, 85%, 55%)`, isOpponent);
    stripeYellow = resolveColor(
      `hsl(${(hue + 60) % 360}, 90%, 55%)`,
      isOpponent,
    );
  } else if (isRoll) {
    capRed = resolveColor(baseCapRed, isOpponent, 0.45);
    brimBlue = resolveColor(baseBrimBlue, isOpponent, 0.45);
    stripeYellow = resolveColor(baseStripeYellow, isOpponent, 0.45);
    stripeBlue = resolveColor(baseStripeBlue, isOpponent, 0.45);
    backpackBrown = resolveColor(baseBackpackBrown, isOpponent, 0.45);
    skinColor = resolveColor(baseSkin, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
    woodColor = resolveColor(baseWood, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    NESS_TRUE_HEIGHT,
    0x0b,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawNessAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        capRed,
        brimBlue,
        stripeYellow,
        stripeBlue,
        backpackBrown,
        skin: skinColor,
        white: whiteColor,
        wood: woodColor,
        dark: resolveColor("#18181b", isOpponent),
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

  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const headTop = jointPt(rig, 2);
  const lFoot = jointPt(rig, 14);
  const lToe = jointPt(rig, 15);
  const rFoot = jointPt(rig, 18);
  const rToe = jointPt(rig, 19);

  // Backpack
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -80, -4),
      offsetPt(rig, neck, -32, -4),
      offsetPt(rig, pelvis, -28, -4),
      offsetPt(rig, pelvis, -78, -4),
    ],
    backpackBrown,
    outlineColor,
    outlineWidth,
  );

  const drawSockShoe = (
    foot: { x: number; y: number },
    toe: { x: number; y: number },
  ) => {
    drawPoly(
      ctx,
      [
        { x: foot.x - dir * 16 * u, y: pelvis.y + 68 * u },
        { x: foot.x + dir * 16 * u, y: pelvis.y + 68 * u },
        { x: foot.x + dir * 16 * u, y: y - 16 * u },
        { x: foot.x - dir * 16 * u, y: y - 16 * u },
      ],
      whiteColor,
    );
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2,
      y - 16 * u,
      42 * u * xs,
      20 * u,
      capRed,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawSockShoe(lFoot, lToe);
    },
    () => {
      // Blue shorts
      drawPoly(
        ctx,
        [
          offsetPt(rig, pelvis, -58, 10),
          offsetPt(rig, pelvis, 58, 10),
          offsetPt(rig, pelvis, 58, -68),
          offsetPt(rig, pelvis, -58, -68),
        ],
        stripeBlue,
        outlineColor,
        outlineWidth,
      );
      // Yellow & blue striped shirt
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -56, 2),
          offsetPt(rig, neck, 56, 2),
          offsetPt(rig, pelvis, 58, 10),
          offsetPt(rig, pelvis, -58, 10),
        ],
        stripeYellow,
        outlineColor,
        outlineWidth,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -56, -28),
          offsetPt(rig, neck, 56, -28),
          offsetPt(rig, neck, 56, -54),
          offsetPt(rig, neck, -56, -54),
        ],
        stripeBlue,
      );
    },
    () => {
      drawSockShoe(rFoot, rToe);
    },
  );

  // Big round head
  const headCy = neck.y - 84 * u;
  drawEllipse(
    ctx,
    neck.x + dir * 16 * u,
    headCy,
    78 * u * xs,
    86 * u,
    skinColor,
  );

  // Eye & smile
  if (rig.absDir > 0.15) {
    drawEllipse(
      ctx,
      neck.x + dir * 58 * u,
      headCy - 4 * u,
      11 * u * xs,
      17 * u,
      resolveColor("#18181b", isOpponent),
    );
    ctx.beginPath();
    ctx.arc(
      neck.x + dir * 50 * u,
      headCy + 34 * u,
      Math.max(0.1, 14 * u),
      0,
      Math.PI,
    );
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Red cap dome
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -68, 118),
      offsetPt(rig, neck, -54, 184),
      headTop,
      offsetPt(rig, neck, 94, 166),
      offsetPt(rig, neck, 62, 118),
    ],
    capRed,
    outlineColor,
    outlineWidth,
  );

  // Bold blue baseball cap brim extending prominently forward like the original drawing
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, 28, 138),
      offsetPt(rig, neck, 146, 128),
      offsetPt(rig, neck, 90, 108),
    ],
    brimBlue,
    outlineColor,
    outlineWidth,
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
