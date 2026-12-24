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

const MARINA_TRUE_HEIGHT = 539;

interface MarinaPalette {
  armor: string;
  crimson: string;
  ribbonTip: string;
  hair: string;
  skin: string;
  eye: string;
  outline: string;
  outlineWidth: number;
}

function drawMarinaAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: MarinaPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const pelvis = j(0);
  const waist = j(1);
  const lSh = j(2);
  const lElb = j(3);
  const lHand = j(4);
  const lTip = j(5);
  const neck = j(6);
  const head = j(7);
  const ribbon1 = j(8);
  const ribbonTipPt = j(9);
  const rSh = j(10);
  const rElb = j(11);
  const rHand = j(12);
  const rTip = j(13);
  const lHip = j(14);
  const lKnee = j(15);
  const lFoot = j(16);
  const rHip = j(17);
  const rKnee = j(18);
  const rFoot = j(19);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const torsoRight = perpPt(torsoUp);
  let fwdHint = worldFwd;
  if (actionStateId === 0xd3) {
    fwdHint = worldFwd;
  } else {
    const ribVec = subPt(ribbonTipPt, head);
    // Ribbons generally trail backward behind head when horizontal
    if (
      Math.abs(dotPt(ribVec, torsoRight)) > 160 * u &&
      Math.abs(dotPt(torsoUp, worldUp)) > 0.5
    ) {
      fwdHint =
        dotPt(ribVec, torsoRight) <= 0 ? torsoRight : mulPt(torsoRight, -1);
    } else if (dotPt(torsoUp, worldUp) < -0.3) {
      // Upside-down poses (e.g. air throws, getup-faceup)
      fwdHint = mulPt(torsoRight, dotPt(torsoRight, worldFwd) >= 0 ? 1 : -1);
    }
  }
  const torsoBasis = makeFacingBasis(
    pelvis,
    neck,
    addPt(neck, mulPt(fwdHint, 160 * u)),
    worldUp,
    fwdHint,
  );
  const tUp = torsoBasis.up;
  const tFwd = torsoBasis.fwd;

  // Marina's head joint (7) sits near the base of the skull/jaw; neck->head gives head up
  const nhLen = lenPt(subPt(head, neck));
  const hUp = nhLen > 12 * u ? normPt(subPt(head, neck), tUp) : tUp;
  let hFwd = perpPt(hUp);
  if (dotPt(hFwd, tFwd) < 0) hFwd = mulPt(hFwd, -1);

  const drawLeg = (hip: JointPoint, knee: JointPoint, foot: JointPoint) => {
    const thigh = boneBasis(hip, knee, mulPt(tUp, -1));
    const shin = boneBasis(knee, foot, thigh.dir);
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      36 * u,
      24 * u,
      pal.crimson,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      8 * u,
      2 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 22 * u, 22 * u, pal.crimson);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      20 * u,
      5 * u,
      pal.crimson,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
    );
  };

  const drawArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
  ) => {
    const upper = boneBasis(sh, elb, tFwd);
    const fore = boneBasis(elb, hand, upper.dir);
    // Crimson inner joint connector so gauntlet never floats off pauldron
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      16 * u,
      16 * u,
      pal.crimson,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    // Huge rounded off-white robotic shoulder pauldron
    const shMid = midPt(sh, elb);
    drawOrientedEllipse(
      ctx,
      shMid,
      54 * u,
      48 * u,
      upper.dir,
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
    // Chunky boxy white gauntlet / fist anchored tightly to hand & tip
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const fDir = tl > 8 * u ? normPt(tv, fore.dir) : fore.dir;
    const fistC =
      tl > 8 * u ? addPt(hand, mulPt(fDir, Math.min(tl * 0.48, 28 * u))) : hand;
    drawOrientedEllipse(
      ctx,
      fistC,
      46 * u,
      34 * u,
      fDir,
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold blue/crimson knuckle gem accent
    drawOrientedEllipse(ctx, fistC, 18 * u, 14 * u, fDir, pal.eye);
    drawOrientedEllipse(ctx, fistC, 10 * u, 8 * u, fDir, pal.armor);
  };

  const drawRibbons = () => {
    const anchor = basisPt(head, hFwd, hUp, -36 * u, 118 * u);
    const seg1 = lenPt(subPt(ribbon1, anchor));
    const seg2 = lenPt(subPt(ribbonTipPt, ribbon1));
    if (seg1 + seg2 < 30 * u) return;
    const r1Dir = boneBasis(anchor, ribbon1, mulPt(hFwd, -1)).dir;
    const r1N = perpPt(r1Dir);
    const r2Dir = boneBasis(ribbon1, ribbonTipPt, r1Dir).dir;
    const r2N = perpPt(r2Dir);

    const drawSingleRibbon = (spreadMid: number, spreadTip: number) => {
      const m = addPt(ribbon1, mulPt(r1N, spreadMid * u));
      const t = addPt(ribbonTipPt, mulPt(r2N, spreadTip * u));
      const tipStart = addPt(
        t,
        mulPt(r2Dir, -Math.min(54 * u, Math.max(24 * u, seg2 * 0.25))),
      );
      // Smooth tapered cream ribbon
      drawPoly(
        ctx,
        [
          addPt(anchor, mulPt(r1N, -5 * u)),
          addPt(m, mulPt(r1N, -8 * u)),
          addPt(t, mulPt(r2N, -12 * u)),
          addPt(t, mulPt(r2N, 12 * u)),
          addPt(m, mulPt(r1N, 8 * u)),
          addPt(anchor, mulPt(r1N, 5 * u)),
        ],
        pal.armor,
        pal.outline,
        0.8,
      );
      // Bold crimson pointed tip
      drawPoly(
        ctx,
        [
          addPt(tipStart, mulPt(r2N, -11 * u)),
          addPt(t, mulPt(r2N, -12 * u)),
          addPt(t, mulPt(r2Dir, 10 * u)),
          addPt(t, mulPt(r2N, 12 * u)),
          addPt(tipStart, mulPt(r2N, 11 * u)),
        ],
        pal.ribbonTip,
        pal.outline,
        0.6,
      );
    };

    drawSingleRibbon(-10, -28);
    drawSingleRibbon(12, 30);
  };

  const drawTorso = () => {
    // Dark crimson inner waist
    drawPoly(
      ctx,
      [
        basisPt(waist, tFwd, tUp, -42 * u, 24 * u),
        basisPt(waist, tFwd, tUp, 42 * u, 24 * u),
        basisPt(waist, tFwd, tUp, 34 * u, -24 * u),
        basisPt(waist, tFwd, tUp, -34 * u, -24 * u),
      ],
      pal.crimson,
      pal.outline,
      pal.outlineWidth,
    );
    // White chest plate
    drawPoly(
      ctx,
      [
        basisPt(neck, tFwd, tUp, -52 * u, 2 * u),
        basisPt(neck, tFwd, tUp, 54 * u, 2 * u),
        basisPt(waist, tFwd, tUp, 48 * u, 20 * u),
        basisPt(waist, tFwd, tUp, -46 * u, 20 * u),
      ],
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
    // Flared white skirt hem
    drawPoly(
      ctx,
      [
        basisPt(waist, tFwd, tUp, -50 * u, 8 * u),
        basisPt(waist, tFwd, tUp, 50 * u, 8 * u),
        basisPt(waist, tFwd, tUp, 84 * u, -26 * u),
        basisPt(waist, tFwd, tUp, -84 * u, -26 * u),
      ],
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    const headC = basisPt(head, hFwd, hUp, 22 * u, 68 * u);
    drawOrientedEllipse(
      ctx,
      headC,
      62 * u,
      58 * u,
      hFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Bright blue anime eye
    const eyeC = basisPt(headC, hFwd, hUp, 32 * u, 6 * u);
    drawOrientedEllipse(
      ctx,
      eyeC,
      16 * u,
      20 * u,
      hFwd,
      pal.eye,
      pal.outline,
      0.8,
    );
    // Emerald green bob hair
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -72 * u, 48 * u),
        basisPt(head, hFwd, hUp, -56 * u, 120 * u),
        basisPt(head, hFwd, hUp, 62 * u, 118 * u),
        basisPt(head, hFwd, hUp, 90 * u, 62 * u),
        basisPt(head, hFwd, hUp, 64 * u, 86 * u),
        basisPt(head, hFwd, hUp, 28 * u, 72 * u),
        basisPt(head, hFwd, hUp, 12 * u, 18 * u),
        basisPt(head, hFwd, hUp, -20 * u, 48 * u),
        basisPt(head, hFwd, hUp, -54 * u, 18 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    // White robot headband cap with crimson crown patch
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -42 * u, 108 * u),
        basisPt(head, hFwd, hUp, -34 * u, 158 * u),
        basisPt(head, hFwd, hUp, 48 * u, 154 * u),
        basisPt(head, hFwd, hUp, 78 * u, 100 * u),
      ],
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -26 * u, 158 * u),
        basisPt(head, hFwd, hUp, 48 * u, 154 * u),
        basisPt(head, hFwd, hUp, 30 * u, 126 * u),
        basisPt(head, hFwd, hUp, -10 * u, 134 * u),
      ],
      pal.ribbonTip,
    );
    // Side wing/ear triangle
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -56 * u, 106 * u),
        basisPt(head, hFwd, hUp, -44 * u, 154 * u),
        basisPt(head, hFwd, hUp, -22 * u, 118 * u),
      ],
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
  };

  drawRibbons();
  const leftIsNear = !facingRight;
  if (!leftIsNear) {
    drawArm(lSh, lElb, lHand, lTip);
    drawLeg(lHip, lKnee, lFoot);
    drawTorso();
    drawHead();
    drawLeg(rHip, rKnee, rFoot);
    drawArm(rSh, rElb, rHand, rTip);
  } else {
    drawArm(rSh, rElb, rHand, rTip);
    drawLeg(rHip, rKnee, rFoot);
    drawTorso();
    drawHead();
    drawLeg(lHip, lKnee, lFoot);
    drawArm(lSh, lElb, lHand, lTip);
  }
}

/**
 * MARINA (0x3F) — Stylized minimalist idle aligned to real joints.
 * Mischief Makers robotic heroine matching Smash Remix idle.png:
 * chunky off-white armor pauldrons & gauntlets, flared white waist skirt over
 * dark crimson pointed cone legs, emerald green bob hair, white/crimson cap,
 * and two long trailing cream-to-crimson ribbons.
 */
export function drawMarinaPolygons(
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
    const shake =
      Math.sin(actionFrameCounter * 0.6) * 0.12 * (facingRight ? 1 : -1);
    ctx.translate(posX, centerY);
    ctx.rotate(shake);
    ctx.translate(-posX, -centerY);
  }

  const isMountain = backgroundTheme === "mountain";
  const isAutumn = backgroundTheme === "autumn";

  const baseArmor = isMountain ? "#f1f5f9" : isAutumn ? "#fef3c7" : "#efded6";
  const baseCrimson = isMountain ? "#9f1239" : isAutumn ? "#7f1d1d" : "#760406";
  const baseRibbonTip = isMountain
    ? "#f43f5e"
    : isAutumn
      ? "#dc2626"
      : "#b52129";
  const baseHair = isMountain ? "#10b981" : isAutumn ? "#059669" : "#00cb51";
  const baseSkin = "#ffda8b";
  const baseEye = isMountain ? "#38bdf8" : isAutumn ? "#2563eb" : "#3173c6";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(15, 23, 42, 0.72)";

  const alpha = isRoll ? 0.45 : 1;
  const armor = resolveColor(baseArmor, isOpponent, alpha);
  let crimson = resolveColor(baseCrimson, isOpponent, alpha);
  const ribbonTip = resolveColor(baseRibbonTip, isOpponent, alpha);
  let hair = resolveColor(baseHair, isOpponent, alpha);
  const skin = resolveColor(baseSkin, isOpponent, alpha);
  const eye = resolveColor(baseEye, isOpponent, alpha);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 16) % 360;
    hair = resolveColor(`hsl(${hue}, 85%, 48%)`, isOpponent);
    crimson = resolveColor(`hsl(${(hue + 180) % 360}, 75%, 38%)`, isOpponent);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    MARINA_TRUE_HEIGHT,
    0x3f,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawMarinaAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        armor,
        crimson,
        ribbonTip,
        hair,
        skin,
        eye,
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
  const dir = rig.dir;

  const waist = jointPt(rig, 1);
  const lSh = jointPt(rig, 2);
  const lElb = jointPt(rig, 3);
  const lHand = jointPt(rig, 4);
  const lTip = jointPt(rig, 5);
  const neck = jointPt(rig, 6);
  const head = jointPt(rig, 7);
  const ribbon1 = jointPt(rig, 8);
  const ribbonTipPt = jointPt(rig, 9);
  const rSh = jointPt(rig, 10);
  const rElb = jointPt(rig, 11);
  const rHand = jointPt(rig, 12);
  const rTip = jointPt(rig, 13);

  const drawLeg = (hipI: number, kneeI: number, footI: number) => {
    const hip = jointPt(rig, hipI);
    const knee = jointPt(rig, kneeI);
    const foot = jointPt(rig, footI);
    // Chunky flared crimson thigh
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      36 * u,
      24 * u,
      crimson,
      outline,
      outlineWidth,
      undefined,
      8 * u,
      0,
    );
    // Iconic tapered pointed cone lower leg
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      20 * u,
      5 * u,
      crimson,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (
    sh: typeof lSh,
    elb: typeof lElb,
    hand: typeof lHand,
    tip: typeof lTip,
  ) => {
    // Crimson inner joint connector so gauntlet never floats off pauldron
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      16 * u,
      16 * u,
      crimson,
      outline,
      outlineWidth,
    );
    // Huge rounded off-white robotic shoulder pauldron
    drawOrientedEllipse(
      ctx,
      { x: (sh.x + elb.x) / 2, y: (sh.y + elb.y) / 2 - 4 * u },
      56 * u * rig.xScale,
      50 * u,
      boneBasis(sh, elb).dir,
      armor,
      outline,
      outlineWidth,
    );
    // Chunky boxy white gauntlet / fist anchored tightly to hand & tip
    const fDir = boneBasis(hand, tip).dir;
    const mid = { x: (hand.x + tip.x) / 2, y: (hand.y + tip.y) / 2 };
    drawOrientedEllipse(
      ctx,
      mid,
      46 * u * rig.xScale,
      32 * u,
      fDir,
      armor,
      outline,
      outlineWidth,
    );
    // Bold crimson knuckle accent
    drawEllipse(
      ctx,
      mid.x,
      mid.y + 6 * u,
      18 * u * rig.xScale,
      10 * u,
      ribbonTip,
    );
  };

  const drawRibbons = () => {
    const anchor = offsetPt(rig, head, -42, 118);
    // Graceful upper flowing ribbon (cream fading to bold crimson tip)
    drawPoly(
      ctx,
      [
        anchor,
        offsetPt(rig, ribbon1, -18, 6),
        offsetPt(rig, ribbonTipPt, -88, -12),
        offsetPt(rig, ribbonTipPt, -62, -4),
        offsetPt(rig, ribbon1, -12, -8),
        offsetPt(rig, anchor, 0, -10),
      ],
      armor,
      outline,
      0.8,
    );
    // Second lower ribbon slightly offset
    drawPoly(
      ctx,
      [
        offsetPt(rig, anchor, 4, -8),
        offsetPt(rig, ribbon1, 4, -10),
        offsetPt(rig, ribbonTipPt, -6, 0),
        offsetPt(rig, ribbonTipPt, 22, 6),
        offsetPt(rig, ribbon1, 18, -22),
        offsetPt(rig, anchor, 4, -16),
      ],
      armor,
      outline,
      0.8,
    );
    // Bold crimson spear tips on both ribbons
    drawPoly(
      ctx,
      [
        offsetPt(rig, ribbonTipPt, -98, -20),
        offsetPt(rig, ribbonTipPt, -66, 4),
        offsetPt(rig, ribbonTipPt, -52, -4),
      ],
      ribbonTip,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, ribbonTipPt, -16, -2),
        offsetPt(rig, ribbonTipPt, 24, 18),
        offsetPt(rig, ribbonTipPt, 16, 0),
      ],
      ribbonTip,
    );
  };

  const drawBodyAndHead = () => {
    // Dark crimson inner waist
    drawPoly(
      ctx,
      [
        offsetPt(rig, waist, -42, 24),
        offsetPt(rig, waist, 42, 24),
        offsetPt(rig, waist, 34, -22),
        offsetPt(rig, waist, -34, -22),
      ],
      crimson,
      outline,
      outlineWidth,
    );
    // White chest plate
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -54, -2),
        offsetPt(rig, neck, 56, -2),
        offsetPt(rig, waist, 50, 22),
        offsetPt(rig, waist, -48, 22),
      ],
      armor,
      outline,
      outlineWidth,
    );
    // Iconic flared white skirt hem
    drawPoly(
      ctx,
      [
        offsetPt(rig, waist, -52, 8),
        offsetPt(rig, waist, 52, 8),
        offsetPt(rig, waist, 86, -26),
        offsetPt(rig, waist, -86, -26),
      ],
      armor,
      outline,
      outlineWidth,
    );

    // Big anime head
    const headC = { x: head.x + dir * 24 * u, y: head.y - 68 * u };
    drawEllipse(
      ctx,
      headC.x,
      headC.y,
      62 * u * rig.xScale,
      58 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Bold bright blue anime eye
    drawEllipse(
      ctx,
      headC.x + dir * 32 * u,
      headC.y - 6 * u,
      16 * u * rig.xScale,
      20 * u,
      eye,
      outline,
      0.8,
    );
    // Emerald green bob hair sweeping back & forward bangs
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -74, 48),
        offsetPt(rig, head, -58, 120),
        offsetPt(rig, head, 62, 118),
        offsetPt(rig, head, 92, 62),
        offsetPt(rig, head, 66, 86),
        offsetPt(rig, head, 28, 72),
        offsetPt(rig, head, 12, 18),
        offsetPt(rig, head, -20, 48),
        offsetPt(rig, head, -56, 18),
      ],
      hair,
      outline,
      outlineWidth,
    );
    // White robot headband cap with crimson crown patch
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -42, 108),
        offsetPt(rig, head, -34, 158),
        offsetPt(rig, head, 48, 154),
        offsetPt(rig, head, 78, 100),
      ],
      armor,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -26, 158),
        offsetPt(rig, head, 48, 154),
        offsetPt(rig, head, 30, 126),
        offsetPt(rig, head, -10, 134),
      ],
      ribbonTip,
    );
    // Cute white side wing/ear triangle
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -56, 106),
        offsetPt(rig, head, -44, 154),
        offsetPt(rig, head, -22, 118),
      ],
      armor,
      outline,
      outlineWidth,
    );
  };

  drawRibbons();
  drawOrderedSides(
    rig.facingRight,
    () => {
      drawArm(lSh, lElb, lHand, lTip);
      drawLeg(14, 15, 16);
    },
    drawBodyAndHead,
    () => {
      drawLeg(17, 18, 19);
      drawArm(rSh, rElb, rHand, rTip);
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
