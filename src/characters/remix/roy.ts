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

const ROY_TRUE_HEIGHT = 590;

interface RoyPalette {
  hair: string;
  tunic: string;
  cape: string;
  capeLining: string;
  thigh: string;
  gold: string;
  blade: string;
  leather: string;
  skin: string;
  outline: string;
  outlineWidth: number;
}

function drawRoyAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: RoyPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const waist = j(1);
  const lSh = j(2);
  const lElb = j(3);
  const lHand = j(4);
  const lTip = j(5);
  const neck = j(6);
  const head = j(7);
  const headTop = j(8);
  const rSh = j(9);
  const rElb = j(10);
  const rHand = j(11);
  const swordBase = j(12);
  const swordTip = j(13);
  const cape1 = j(14);
  const cape2 = j(15);
  const cape3 = j(16);
  const capeTip = j(17);
  const rPauldron = j(18);
  const rPauldronTip = j(19);
  const lPauldron = j(20);
  const lPauldronTip = j(21);
  const lHip = j(22);
  const lKnee = j(23);
  const lFoot = j(24);
  const lToe = j(25);
  const rHip = j(26);
  const rKnee = j(27);
  const rFoot = j(28);
  const rToe = j(29);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const hips = midPt(lHip, rHip);
  const footFwdVec = addPt(subPt(lToe, lFoot), subPt(rToe, rFoot));
  const capeTrailVec = subPt(capeTip, cape1);
  const torsoUp = normPt(subPt(neck, hips), worldUp);
  const torsoRight = perpPt(torsoUp);
  let fwdHint = worldFwd;
  if (actionStateId === 0xd3 || actionStateId === 0x4f) {
    fwdHint = mulPt(worldFwd, -1);
  } else if (
    lenPt(footFwdVec) > 25 * u &&
    Math.abs(dotPt(footFwdVec, torsoRight)) > 15 * u
  ) {
    fwdHint =
      dotPt(footFwdVec, torsoRight) >= 0 ? torsoRight : mulPt(torsoRight, -1);
  } else if (lenPt(capeTrailVec) > 40 * u) {
    fwdHint =
      dotPt(capeTrailVec, torsoRight) <= 0 ? torsoRight : mulPt(torsoRight, -1);
  }
  const torsoBasis = makeFacingBasis(
    hips,
    neck,
    addPt(neck, mulPt(fwdHint, 160 * u)),
    worldUp,
    fwdHint,
  );
  const tUp = torsoBasis.up;
  const tFwd = torsoBasis.fwd;

  const headBasis = makeFacingBasis(
    head,
    headTop,
    addPt(head, mulPt(tFwd, 140 * u)),
    tUp,
    tFwd,
  );
  const hUp = headBasis.up;
  const hFwd = headBasis.fwd;

  const drawCape = () => {
    const chain = [cape1, cape2, cape3, capeTip];
    const widths = [16 * u, 28 * u, 42 * u, 54 * u];
    const normals: JointPoint[] = [];
    for (let i = 0; i < chain.length; i++) {
      const a = chain[Math.max(0, i - 1)]!;
      const b = chain[Math.min(chain.length - 1, i + 1)]!;
      const d = boneBasis(a, b, mulPt(tUp, -1)).dir;
      let n = perpPt(d);
      if (i > 0 && dotPt(n, normals[i - 1]!) < 0) n = mulPt(n, -1);
      normals.push(n);
    }
    const cLen =
      lenPt(subPt(cape2, cape1)) +
      lenPt(subPt(cape3, cape2)) +
      lenPt(subPt(capeTip, cape3));
    if (cLen < 20 * u) return;

    const liningLeft: JointPoint[] = [];
    const liningRight: JointPoint[] = [];
    const outerLeft: JointPoint[] = [];
    const outerRight: JointPoint[] = [];
    const backSign = dotPt(normals[0]!, tFwd) >= 0 ? 1 : -1;
    for (let i = 0; i < chain.length; i++) {
      const p = chain[i]!;
      const n = mulPt(normals[i]!, backSign);
      const w = widths[i]!;
      const shift = i === 0 ? 2 * u : (5 + i * 6) * u;
      liningLeft.push(addPt(p, mulPt(n, -w * 0.55 + shift)));
      liningRight.push(addPt(p, mulPt(n, w * 0.78 + shift)));
      outerLeft.push(addPt(p, mulPt(n, -w * 0.85)));
      outerRight.push(addPt(p, mulPt(n, w * 0.62)));
    }
    drawPoly(
      ctx,
      [...liningLeft, ...liningRight.reverse()],
      pal.capeLining,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [...outerLeft, ...outerRight.reverse()],
      pal.cape,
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
    const thigh = boneBasis(hip, knee, mulPt(tUp, -1));
    const shin = boneBasis(knee, foot, thigh.dir);
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      22 * u,
      20 * u,
      pal.thigh,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      8 * u,
      4 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 19 * u, 19 * u, pal.thigh);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      25 * u,
      23 * u,
      pal.tunic,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
      6 * u,
      6 * u,
    );
    // Gold greave stripe oriented along shin
    drawOrientedLimb(
      ctx,
      addPt(knee, mulPt(shin.dir, 14 * u)),
      addPt(knee, mulPt(shin.dir, 34 * u)),
      26 * u,
      26 * u,
      pal.gold,
      pal.outline,
      0.8,
      shin.dir,
    );
    const fVec = subPt(toe, foot);
    const fl = lenPt(fVec);
    const fDir = fl > 10 * u ? normPt(fVec, tFwd) : tFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 10 * u, 50 * u) : 50 * u;
    const heel = addPt(foot, mulPt(fDir, -20 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -20 * u)),
        addPt(tip, mulPt(fPerp, -13 * u)),
        addPt(tip, mulPt(fPerp, 13 * u)),
        addPt(heel, mulPt(fPerp, 20 * u)),
      ],
      pal.tunic,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawSword = () => {
    const sword = boneBasis(swordBase, swordTip, tFwd);
    if (sword.length < 30 * u) return;
    const bDir = sword.dir;
    const bN = sword.normal;

    // Gold hilt & pommel
    const gripEnd = addPt(swordBase, mulPt(bDir, -58 * u));
    drawOrientedLimb(
      ctx,
      gripEnd,
      swordBase,
      12 * u,
      12 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      bDir,
    );
    drawEllipse(
      ctx,
      gripEnd.x,
      gripEnd.y,
      15 * u,
      15 * u,
      pal.capeLining,
      pal.outline,
      pal.outlineWidth,
    );

    // Binding Blade — bold silver blade with gold fuller
    const tipShoulder = addPt(swordBase, mulPt(bDir, sword.length * 0.8));
    drawPoly(
      ctx,
      [
        addPt(swordBase, mulPt(bN, -28 * u)),
        addPt(tipShoulder, mulPt(bN, -22 * u)),
        swordTip,
        addPt(tipShoulder, mulPt(bN, 22 * u)),
        addPt(swordBase, mulPt(bN, 28 * u)),
      ],
      pal.blade,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      addPt(swordBase, mulPt(bDir, 18 * u)),
      addPt(swordBase, mulPt(bDir, sword.length * 0.62)),
      7 * u,
      5 * u,
      pal.gold,
      undefined,
      0,
      bDir,
    );

    // Ornate gold crossguard
    drawOrientedLimb(
      ctx,
      addPt(swordBase, mulPt(bN, -54 * u)),
      addPt(swordBase, mulPt(bN, 54 * u)),
      18 * u,
      16 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      bN,
    );
  };

  const drawArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
    withSword: boolean,
  ) => {
    const upper = boneBasis(sh, elb, tFwd);
    const fore = boneBasis(elb, hand, upper.dir);
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      16 * u,
      14 * u,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    // Dark sleeve cap
    drawOrientedLimb(
      ctx,
      sh,
      addPt(sh, mulPt(upper.dir, upper.length * 0.38)),
      18 * u,
      16 * u,
      pal.leather,
      undefined,
      0,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 14 * u, 14 * u, pal.skin);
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
    // Blue wrist cuff
    drawOrientedLimb(
      ctx,
      addPt(elb, mulPt(fore.dir, fore.length * 0.55)),
      hand,
      16 * u,
      16 * u,
      pal.tunic,
      pal.outline,
      0.8,
      fore.dir,
    );
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const handDir = tl > 6 * u ? normPt(tv, fore.dir) : fore.dir;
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
  };

  const drawPauldron = (p: JointPoint, tip: JointPoint) => {
    const b = boneBasis(p, tip, tFwd);
    const ext = Math.max(b.length, 32 * u);
    const end = addPt(p, mulPt(b.dir, ext));
    drawOrientedLimb(
      ctx,
      p,
      end,
      21 * u,
      15 * u,
      pal.tunic,
      pal.gold,
      1.8,
      b.dir,
      8 * u,
      8 * u,
    );
  };

  const drawTorso = () => {
    const skirtBase = addPt(hips, mulPt(tUp, -56 * u));
    drawPoly(
      ctx,
      [
        basisPt(neck, tFwd, tUp, -52 * u, 0),
        basisPt(neck, tFwd, tUp, 52 * u, 0),
        basisPt(waist, tFwd, tUp, 44 * u, 0),
        basisPt(waist, tFwd, tUp, -42 * u, 0),
      ],
      pal.tunic,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(waist, tFwd, tUp, -44 * u, 0),
        basisPt(waist, tFwd, tUp, 46 * u, 0),
        basisPt(skirtBase, tFwd, tUp, 62 * u, 0),
        basisPt(skirtBase, tFwd, tUp, -56 * u, 0),
      ],
      pal.tunic,
      pal.gold,
      1.6,
    );
    drawPoly(
      ctx,
      [
        basisPt(waist, tFwd, tUp, -46 * u, 9 * u),
        basisPt(waist, tFwd, tUp, 48 * u, 9 * u),
        basisPt(waist, tFwd, tUp, 48 * u, -10 * u),
        basisPt(waist, tFwd, tUp, -46 * u, -10 * u),
      ],
      pal.leather,
    );
  };

  const drawHead = () => {
    const hLen = Math.max(82 * u, lenPt(subPt(headTop, head)));
    const headC = midPt(head, addPt(head, mulPt(hUp, hLen * 0.52)));
    drawOrientedEllipse(
      ctx,
      headC,
      48 * u,
      44 * u,
      hUp,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold fiery red spiky hair!
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -40 * u, 8 * u),
        basisPt(head, hFwd, hUp, -70 * u, hLen * 0.52),
        basisPt(head, hFwd, hUp, -46 * u, hLen * 0.68),
        basisPt(head, hFwd, hUp, -74 * u, hLen * 1.12),
        basisPt(head, hFwd, hUp, -26 * u, hLen * 1.16),
        basisPt(head, hFwd, hUp, -12 * u, hLen * 1.38),
        basisPt(head, hFwd, hUp, 12 * u, hLen * 1.02),
        basisPt(head, hFwd, hUp, 34 * u, hLen * 1.24),
        basisPt(head, hFwd, hUp, 52 * u, hLen * 0.62),
        basisPt(head, hFwd, hUp, 20 * u, hLen * 0.58),
        basisPt(head, hFwd, hUp, -14 * u, hLen * 0.08),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    // Blue headband across brow
    drawOrientedLimb(
      ctx,
      basisPt(head, hFwd, hUp, -40 * u, hLen * 0.56),
      basisPt(head, hFwd, hUp, 34 * u, hLen * 0.66),
      7 * u,
      7 * u,
      pal.tunic,
      pal.outline,
      0.8,
    );
  };

  const leftIsNear = !facingRight;
  drawCape();
  if (!leftIsNear) {
    drawArm(lSh, lElb, lHand, lTip, false);
    drawLeg(lHip, lKnee, lFoot, lToe);
    drawPauldron(lPauldron, lPauldronTip);
    drawLeg(rHip, rKnee, rFoot, rToe);
    drawTorso();
    drawHead();
    drawPauldron(rPauldron, rPauldronTip);
    drawArm(rSh, rElb, rHand, rHand, true);
  } else {
    drawArm(rSh, rElb, rHand, rHand, true);
    drawLeg(rHip, rKnee, rFoot, rToe);
    drawPauldron(rPauldron, rPauldronTip);
    drawLeg(lHip, lKnee, lFoot, lToe);
    drawTorso();
    drawHead();
    drawPauldron(lPauldron, lPauldronTip);
    drawArm(lSh, lElb, lHand, lTip, false);
  }
}

/**
 * ROY (0x4A) — Stylized minimalist idle aligned to real joints.
 * Turned three-quarter back stance matching Smash Remix idle.png:
 * fiery red spiky hair + blue headband, navy/gold armor, indigo-purple cape
 * with crimson lining, light grey trousers, and ornate gold Binding Blade.
 */
export function drawRoyPolygons(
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

  const baseHair = isMountain ? "#f43f5e" : isAutumn ? "#ea580c" : "#d62118";
  const baseTunic = isMountain ? "#3730a3" : isAutumn ? "#1e293b" : "#3952ce";
  const baseCape = isMountain ? "#4c1d95" : isAutumn ? "#581c87" : "#5a31a5";
  const baseCapeLining = isMountain
    ? "#be123c"
    : isAutumn
      ? "#991b1b"
      : "#c60000";
  const baseThigh = isMountain ? "#e2e8f0" : isAutumn ? "#d6d3d1" : "#ceced6";
  const baseGold = isMountain ? "#fde047" : isAutumn ? "#f59e0b" : "#ffce00";
  const baseBlade = isMountain ? "#e0f2fe" : isAutumn ? "#fef3c7" : "#94adc6";
  const baseLeather = isMountain ? "#44403c" : isAutumn ? "#451a03" : "#5a424a";
  const baseSkin = "#ffdead";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(15, 23, 42, 0.72)";

  const alpha = isRoll ? 0.45 : 1;
  let hair = resolveColor(baseHair, isOpponent, alpha);
  const tunic = resolveColor(baseTunic, isOpponent, alpha);
  let cape = resolveColor(baseCape, isOpponent, alpha);
  const capeLining = resolveColor(baseCapeLining, isOpponent, alpha);
  const thigh = resolveColor(baseThigh, isOpponent, alpha);
  const gold = resolveColor(baseGold, isOpponent, alpha);
  const blade = resolveColor(baseBlade, isOpponent, alpha);
  const leather = resolveColor(baseLeather, isOpponent, alpha);
  const skin = resolveColor(baseSkin, isOpponent, alpha);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    hair = resolveColor(`hsl(${hue}, 90%, 52%)`, isOpponent);
    cape = resolveColor(`hsl(${(hue + 200) % 360}, 75%, 45%)`, isOpponent);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    ROY_TRUE_HEIGHT,
    0x4a,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawRoyAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        hair,
        tunic,
        cape,
        capeLining,
        thigh,
        gold,
        blade,
        leather,
        skin,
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
  const headTop = jointPt(rig, 8);
  const rSh = jointPt(rig, 9);
  const rElb = jointPt(rig, 10);
  const rHand = jointPt(rig, 11);
  const swordBase = jointPt(rig, 12);
  const swordTip = jointPt(rig, 13);
  const cape1 = jointPt(rig, 14);
  const cape2 = jointPt(rig, 15);
  const cape3 = jointPt(rig, 16);
  const capeTip = jointPt(rig, 17);
  const rPauldron = jointPt(rig, 18);
  const rPauldronTip = jointPt(rig, 19);
  const lPauldron = jointPt(rig, 20);
  const lPauldronTip = jointPt(rig, 21);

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
      22 * u,
      20 * u,
      thigh,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      26 * u,
      24 * u,
      tunic,
      outline,
      outlineWidth,
      undefined,
      10 * u,
      6 * u,
    );
    // Gold greave stripe
    drawOrientedLimb(
      ctx,
      offsetPt(rig, knee, 0, -14),
      offsetPt(rig, knee, 0, -34),
      26 * u,
      26 * u,
      gold,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -24, 14),
        offsetPt(rig, foot, 24, 18),
        { x: toe.x + dir * 8 * u, y: Math.min(y, toe.y + 4 * u) },
        { x: foot.x - dir * 24 * u, y: Math.min(y, foot.y + 10 * u) },
      ],
      tunic,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (
    sh: typeof lSh,
    elb: typeof lElb,
    hand: typeof lHand,
    tip: typeof lTip,
    withSword: boolean,
  ) => {
    drawOrientedLimb(ctx, sh, elb, 16 * u, 14 * u, skin, outline, outlineWidth);
    // Dark sleeve cap
    drawOrientedLimb(
      ctx,
      sh,
      { x: sh.x + (elb.x - sh.x) * 0.36, y: sh.y + (elb.y - sh.y) * 0.36 },
      18 * u,
      16 * u,
      leather,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      15 * u,
      14 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Blue wrist cuff
    drawOrientedLimb(
      ctx,
      {
        x: elb.x + (hand.x - elb.x) * 0.55,
        y: elb.y + (hand.y - elb.y) * 0.55,
      },
      hand,
      16 * u,
      16 * u,
      tunic,
      outline,
      0.8,
    );
    drawOrientedEllipse(
      ctx,
      { x: (hand.x + tip.x) / 2, y: (hand.y + tip.y) / 2 },
      18 * u * rig.xScale,
      16 * u,
      boneBasis(elb, hand).dir,
      skin,
      outline,
      outlineWidth,
    );
    if (withSword) {
      const sword = boneBasis(swordBase, swordTip);
      const bDir = sword.dir;
      const bN = sword.normal;
      // Gold hilt
      drawOrientedLimb(
        ctx,
        addPt(swordBase, mulPt(bDir, -48 * u)),
        swordBase,
        9 * u,
        9 * u,
        gold,
        outline,
        outlineWidth,
      );
      // Binding Blade (broader blade with gold fuller)
      const tipShoulder = addPt(swordBase, mulPt(bDir, sword.length * 0.85));
      drawPoly(
        ctx,
        [
          addPt(swordBase, mulPt(bN, -18 * u)),
          addPt(tipShoulder, mulPt(bN, -15 * u)),
          swordTip,
          addPt(tipShoulder, mulPt(bN, 15 * u)),
          addPt(swordBase, mulPt(bN, 18 * u)),
        ],
        blade,
        outline,
        outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        addPt(swordBase, mulPt(bDir, 18 * u)),
        addPt(swordBase, mulPt(bDir, sword.length * 0.62)),
        5 * u,
        4 * u,
        gold,
      );
      // Ornate gold crossguard
      drawOrientedLimb(
        ctx,
        addPt(swordBase, mulPt(bN, -40 * u)),
        addPt(swordBase, mulPt(bN, 40 * u)),
        15 * u,
        12 * u,
        gold,
        outline,
        outlineWidth,
      );
    }
  };

  const drawPauldron = (p: typeof rPauldron, tip: typeof rPauldronTip) => {
    const sgn = Math.sign(tip.x - p.x) * dir;
    drawPoly(
      ctx,
      [
        offsetPt(rig, p, -12 * sgn, 14),
        offsetPt(rig, tip, 8 * sgn, 10),
        offsetPt(rig, tip, 14 * sgn, -14),
        offsetPt(rig, p, -8 * sgn, -16),
      ],
      tunic,
      gold,
      2.0,
    );
  };

  const drawBackAndHead = () => {
    // Blue tunic + flared coat skirt
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -54, -4),
        offsetPt(rig, neck, 56, -4),
        offsetPt(rig, waist, 44, -12),
        offsetPt(rig, waist, -42, -12),
      ],
      tunic,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, waist, -44, -10),
        offsetPt(rig, waist, 46, -10),
        offsetPt(rig, waist, 64, -90),
        offsetPt(rig, waist, -58, -90),
      ],
      tunic,
      gold,
      1.6,
    );
    // Brown leather belt
    drawPoly(
      ctx,
      [
        offsetPt(rig, waist, -46, 6),
        offsetPt(rig, waist, 48, 6),
        offsetPt(rig, waist, 48, -12),
        offsetPt(rig, waist, -46, -12),
      ],
      leather,
    );

    // Crimson cape lining peeking down the side/hem
    drawPoly(
      ctx,
      [
        offsetPt(rig, cape1, -18, 0),
        offsetPt(rig, cape1, 20, -4),
        offsetPt(rig, cape3, 36, 0),
        offsetPt(rig, capeTip, 56, -12),
        offsetPt(rig, capeTip, -32, -14),
        offsetPt(rig, cape3, -18, 0),
      ],
      capeLining,
      outline,
      outlineWidth,
    );
    // Indigo-purple outer cape (slimmer so blue tunic & grey thighs pop)
    drawPoly(
      ctx,
      [
        offsetPt(rig, cape1, -36, 8),
        offsetPt(rig, cape1, 26, 4),
        offsetPt(rig, cape2, 24, 0),
        offsetPt(rig, cape3, 28, 0),
        offsetPt(rig, capeTip, 48, -6),
        offsetPt(rig, capeTip, -16, -6),
        offsetPt(rig, cape2, -8, 0),
      ],
      cape,
      outline,
      outlineWidth,
    );

    drawPauldron(lPauldron, lPauldronTip);
    drawPauldron(rPauldron, rPauldronTip);

    // Head
    drawEllipse(
      ctx,
      (head.x + headTop.x) / 2,
      head.y - 42 * u,
      46 * u * rig.xScale,
      50 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Bold fiery red spiky hair!
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -42, 4),
        offsetPt(rig, head, -68, 42),
        offsetPt(rig, head, -46, 56),
        offsetPt(rig, head, -70, 96),
        offsetPt(rig, head, -26, 102),
        offsetPt(rig, headTop, -56, 8),
        offsetPt(rig, headTop, -14, 18),
        offsetPt(rig, headTop, 8, -16),
        offsetPt(rig, headTop, 30, 8),
        offsetPt(rig, head, 48, 42),
        offsetPt(rig, head, 18, 48),
        offsetPt(rig, head, -16, -2),
      ],
      hair,
      outline,
      outlineWidth,
    );
    // Blue headband peeking crisply across hair
    drawOrientedLimb(
      ctx,
      offsetPt(rig, head, -42, 46),
      offsetPt(rig, head, 30, 56),
      7 * u,
      7 * u,
      tunic,
      outline,
      0.8,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawArm(lSh, lElb, lHand, lTip, false);
      drawLeg(22, 23, 24, 25);
    },
    () => {
      drawLeg(26, 27, 28, 29);
      drawBackAndHead();
    },
    () => {
      drawArm(rSh, rElb, rHand, rHand, true);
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
