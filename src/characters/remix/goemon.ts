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
  mulPt,
  normPt,
  offsetPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "../original/jointDraw.js";

const GOEMON_TRUE_HEIGHT = 560;

interface GoemonPalette {
  hair: string;
  gi: string;
  gold: string;
  white: string;
  sole: string;
  skin: string;
  black: string;
  outline: string;
  outlineWidth: number;
}

const GOEMON_PIPE_STATES = new Set([
  0x4f, 0x50, 0x5d, 0x5f, 0xbe, 0xbf, 0xdc, 0xc7, 0xc9, 0xcc, 0xcf, 0xd0, 0xd2,
  0xd3, 0xd4, 0xd5, 0xe0, 0xef, 0xf0, 0xf1, 0xf4, 0xf5, 0xf6,
]);

const GOEMON_COIN_STATES = new Set([0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xed]);

function drawGoemonAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: GoemonPalette,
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
  const headTop = j(8);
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

  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const torsoRight = perpPt(torsoUp);
  const footFwdVec = addPt(subPt(lToe, lFoot), subPt(rToe, rFoot));
  let fwdHint = worldFwd;
  if (actionStateId === 0xd3) {
    fwdHint = mulPt(worldFwd, -1);
  } else if (
    lenPt(footFwdVec) > 25 * u &&
    Math.abs(dotPt(footFwdVec, torsoRight)) > 15 * u
  ) {
    fwdHint =
      dotPt(footFwdVec, torsoRight) >= 0 ? torsoRight : mulPt(torsoRight, -1);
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

  const headBasis = makeFacingBasis(
    head,
    headTop,
    addPt(head, mulPt(tFwd, 160 * u)),
    tUp,
    tFwd,
  );
  const hUp = headBasis.up;
  const hFwd = headBasis.fwd;

  const drawPipe = () => {
    const tipVec = subPt(rTip, rHand);
    const tl = lenPt(tipVec);
    const fore = boneBasis(rElb, rHand, tFwd);
    const pDir = tl > 8 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const pStart = addPt(rHand, mulPt(pDir, -18 * u));
    const pEnd = addPt(rHand, mulPt(pDir, 198 * u));
    // Gold smoking pipe (kiseru) shaft
    drawOrientedLimb(
      ctx,
      pStart,
      pEnd,
      9 * u,
      13 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      pDir,
    );
    // Flared kiseru bowl tip
    const bowlN = perpPt(pDir);
    const bowlTop = addPt(pEnd, mulPt(bowlN, -30 * u));
    drawOrientedLimb(
      ctx,
      addPt(pEnd, mulPt(bowlN, 10 * u)),
      bowlTop,
      20 * u,
      28 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      mulPt(bowlN, -1),
    );
  };

  const drawCoin = () => {
    const tipVec = subPt(rTip, rHand);
    const tl = lenPt(tipVec);
    const fore = boneBasis(rElb, rHand, tFwd);
    const cDir = tl > 6 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const cPos = addPt(rHand, mulPt(cDir, 56 * u));
    drawOrientedEllipse(
      ctx,
      cPos,
      48 * u,
      28 * u,
      cDir,
      pal.gold,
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
      knee,
      foot,
      23 * u,
      21 * u,
      pal.white,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
      6 * u,
      4 * u,
    );
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      36 * u,
      29 * u,
      pal.gi,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      8 * u,
      4 * u,
    );
    // White geta sandal with orange sole & blue strap
    const fVec = subPt(toe, foot);
    const fl = lenPt(fVec);
    const fDir = fl > 10 * u ? normPt(fVec, tFwd) : tFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 10 * u, 52 * u) : 52 * u;
    const heel = addPt(foot, mulPt(fDir, -28 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -18 * u)),
        addPt(tip, mulPt(fPerp, -14 * u)),
        addPt(tip, mulPt(fPerp, 12 * u)),
        addPt(heel, mulPt(fPerp, 14 * u)),
      ],
      pal.white,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      addPt(heel, mulPt(fPerp, 12 * u)),
      addPt(tip, mulPt(fPerp, 10 * u)),
      6 * u,
      5 * u,
      pal.sole,
      undefined,
      0,
      fDir,
    );
    drawOrientedLimb(
      ctx,
      addPt(foot, mulPt(fPerp, -12 * u)),
      addPt(tip, mulPt(fDir, -14 * u)),
      6 * u,
      5 * u,
      pal.hair,
      undefined,
      0,
      fDir,
    );
  };

  const drawArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
    isRight: boolean,
  ) => {
    const upper = boneBasis(sh, elb, tFwd);
    const fore = boneBasis(elb, hand, upper.dir);
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      22 * u,
      20 * u,
      pal.white,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 19 * u, 19 * u, pal.white);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      22 * u,
      21 * u,
      pal.white,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    // Red cuff band
    drawOrientedLimb(
      ctx,
      addPt(elb, mulPt(fore.dir, fore.length * 0.72)),
      hand,
      23 * u,
      23 * u,
      pal.gi,
      undefined,
      0,
      fore.dir,
    );
    if (isRight && GOEMON_PIPE_STATES.has(actionStateId)) {
      drawPipe();
    } else if (isRight && GOEMON_COIN_STATES.has(actionStateId)) {
      drawCoin();
    }
    // Boxy peach fist
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const handDir = tl > 6 * u ? normPt(tv, fore.dir) : fore.dir;
    const fistEnd =
      tl > 6 * u
        ? addPt(hand, mulPt(handDir, Math.min(tl, 42 * u)))
        : addPt(hand, mulPt(fore.dir, 24 * u));
    drawOrientedLimb(
      ctx,
      hand,
      fistEnd,
      29 * u,
      25 * u,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
      handDir,
      4 * u,
      10 * u,
    );
  };

  const drawBodyAndHead = () => {
    const skirtBase = addPt(pelvis, mulPt(tUp, -32 * u));
    // Red ninja gi torso + skirt
    drawPoly(
      ctx,
      [
        basisPt(neck, tFwd, tUp, -50 * u, 4 * u),
        basisPt(neck, tFwd, tUp, 46 * u, 4 * u),
        basisPt(skirtBase, tFwd, tUp, 62 * u, 0),
        basisPt(skirtBase, tFwd, tUp, -60 * u, 0),
      ],
      pal.gi,
      pal.outline,
      pal.outlineWidth,
    );
    // Gold sash, collar trim & coin emblem
    drawOrientedLimb(
      ctx,
      basisPt(waist, tFwd, tUp, -50 * u, 4 * u),
      basisPt(waist, tFwd, tUp, 56 * u, 4 * u),
      7 * u,
      7 * u,
      pal.gold,
    );
    drawOrientedLimb(
      ctx,
      basisPt(neck, tFwd, tUp, 6 * u, 4 * u),
      basisPt(waist, tFwd, tUp, 32 * u, 4 * u),
      9 * u,
      7 * u,
      pal.gold,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(waist, tFwd, tUp, 22 * u, 4 * u),
      14 * u,
      14 * u,
      tFwd,
      pal.gold,
      pal.outline,
      0.8,
    );

    // Back black hair block + round peach head
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -60 * u, 118 * u),
        basisPt(head, hFwd, hUp, -126 * u, 32 * u),
        basisPt(head, hFwd, hUp, -56 * u, -12 * u),
        basisPt(head, hFwd, hUp, 4 * u, 24 * u),
      ],
      pal.black,
      pal.outline,
      pal.outlineWidth,
    );
    const headC = basisPt(head, hFwd, hUp, 18 * u, 68 * u);
    drawOrientedEllipse(
      ctx,
      headC,
      68 * u,
      60 * u,
      hFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Expressive eye + smirk
    const eyeC = basisPt(head, hFwd, hUp, 56 * u, 72 * u);
    drawOrientedEllipse(
      ctx,
      eyeC,
      14 * u,
      20 * u,
      hFwd,
      pal.white,
      pal.outline,
      0.8,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(eyeC, hFwd, hUp, 4 * u, 0),
      8 * u,
      13 * u,
      hFwd,
      pal.hair,
    );
    drawOrientedLimb(
      ctx,
      basisPt(head, hFwd, hUp, 42 * u, 26 * u),
      basisPt(head, hFwd, hUp, 80 * u, 34 * u),
      4 * u,
      3 * u,
      pal.black,
    );
    // Giant unmistakable spiky cobalt-blue anime hair
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -120 * u, 102 * u),
        basisPt(head, hFwd, hUp, -88 * u, 142 * u),
        basisPt(head, hFwd, hUp, -142 * u, 210 * u),
        basisPt(head, hFwd, hUp, -62 * u, 210 * u),
        basisPt(head, hFwd, hUp, -2 * u, 216 * u),
        basisPt(head, hFwd, hUp, 26 * u, 268 * u),
        basisPt(head, hFwd, hUp, 56 * u, 216 * u),
        basisPt(head, hFwd, hUp, 118 * u, 260 * u),
        basisPt(head, hFwd, hUp, 104 * u, 196 * u),
        basisPt(head, hFwd, hUp, 162 * u, 182 * u),
        basisPt(head, hFwd, hUp, 100 * u, 128 * u),
        basisPt(head, hFwd, hUp, 128 * u, 82 * u),
        basisPt(head, hFwd, hUp, 36 * u, 98 * u),
        basisPt(head, hFwd, hUp, -44 * u, 94 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const leftIsNear = !facingRight;
  if (!leftIsNear) {
    drawArm(lSh, lElb, lHand, lTip, false);
    drawLeg(lHip, lKnee, lFoot, lToe);
    drawLeg(rHip, rKnee, rFoot, rToe);
    drawBodyAndHead();
    drawArm(rSh, rElb, rHand, rTip, true);
  } else {
    drawArm(rSh, rElb, rHand, rTip, true);
    drawLeg(rHip, rKnee, rFoot, rToe);
    drawLeg(lHip, lKnee, lFoot, lToe);
    drawBodyAndHead();
    drawArm(lSh, lElb, lHand, lTip, false);
  }
}

/**
 * GOEMON (0x41) — Stylized minimalist idle aligned to real joints.
 * Mystical Ninja hero matching Smash Remix idle.png:
 * unmistakable giant spiky cobalt-blue anime hair, black hair at back,
 * bold red & gold ninja gi with chest coin, white sleeves/legs, boxy peach
 * fists, and white/orange geta sandals.
 */
export function drawGoemonPolygons(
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
    const spinAngle = actionFrameCounter * 0.2 * (facingRight ? 1 : -1);
    ctx.translate(posX, centerY);
    ctx.rotate(spinAngle);
    ctx.translate(-posX, -centerY);
  }

  const isMountain = backgroundTheme === "mountain";
  const isAutumn = backgroundTheme === "autumn";

  const baseHair = isMountain ? "#2563eb" : isAutumn ? "#1d4ed8" : "#0000d0";
  const baseGi = isMountain ? "#e11d48" : isAutumn ? "#b91c1c" : "#ce0808";
  const baseGold = isMountain ? "#fde047" : isAutumn ? "#f59e0b" : "#f7ce00";
  const baseWhite = isMountain ? "#e2e8f0" : isAutumn ? "#fef3c7" : "#dee7f7";
  const baseSole = isMountain ? "#d97706" : isAutumn ? "#9a3412" : "#b54a00";
  const baseSkin = "#ffd694";
  const baseBlack = "#181818";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(15, 23, 42, 0.75)";

  const alpha = isRoll ? 0.45 : 1;
  let hair = resolveColor(baseHair, isOpponent, alpha);
  let gi = resolveColor(baseGi, isOpponent, alpha);
  const gold = resolveColor(baseGold, isOpponent, alpha);
  const white = resolveColor(baseWhite, isOpponent, alpha);
  const sole = resolveColor(baseSole, isOpponent, alpha);
  const skin = resolveColor(baseSkin, isOpponent, alpha);
  const black = resolveColor(baseBlack, isOpponent, alpha);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 16) % 360;
    hair = resolveColor(`hsl(${hue}, 90%, 48%)`, isOpponent);
    gi = resolveColor(`hsl(${(hue + 180) % 360}, 85%, 45%)`, isOpponent);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    GOEMON_TRUE_HEIGHT,
    0x41,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawGoemonAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        hair,
        gi,
        gold,
        white,
        sole,
        skin,
        black,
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
  const rTip = jointPt(rig, 12);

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
    // White wrapped shin
    drawOrientedLimb(
      ctx,
      hip,
      foot,
      24 * u,
      22 * u,
      white,
      outline,
      outlineWidth,
    );
    // Red shorts hem covering thigh
    drawOrientedLimb(ctx, hip, knee, 36 * u, 30 * u, gi, outline, outlineWidth);
    // White geta sandal with orange sole & blue strap accent
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -32, 22),
        offsetPt(rig, foot, 18, 22),
        { x: toe.x + dir * 8 * u, y: Math.min(y, toe.y + 4 * u) },
        { x: foot.x - dir * 32 * u, y: Math.min(y, toe.y + 4 * u) },
      ],
      white,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      { x: foot.x - dir * 30 * u, y: Math.min(y, toe.y + 2 * u) },
      { x: toe.x + dir * 6 * u, y: Math.min(y, toe.y + 2 * u) },
      6 * u,
      5 * u,
      sole,
    );
    drawOrientedLimb(
      ctx,
      offsetPt(rig, foot, -6, 20),
      offsetPt(rig, toe, -12, 12),
      6 * u,
      5 * u,
      hair,
    );
  };

  const drawArm = (
    sh: typeof lSh,
    elb: typeof lElb,
    hand: typeof lHand,
    tip: typeof lTip,
  ) => {
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      22 * u,
      20 * u,
      white,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      22 * u,
      21 * u,
      white,
      outline,
      outlineWidth,
    );
    // Red cuff band
    drawOrientedLimb(
      ctx,
      {
        x: elb.x + (hand.x - elb.x) * 0.72,
        y: elb.y + (hand.y - elb.y) * 0.72,
      },
      hand,
      23 * u,
      23 * u,
      gi,
    );
    // Big blocky peach fist
    drawOrientedLimb(
      ctx,
      hand,
      tip,
      30 * u,
      26 * u,
      skin,
      outline,
      outlineWidth,
      undefined,
      4 * u,
      14 * u,
    );
  };

  const drawBodyAndHead = () => {
    // Red ninja gi torso + tunic skirt
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -50, 4),
        offsetPt(rig, neck, 46, 4),
        offsetPt(rig, waist, 64, -36),
        offsetPt(rig, waist, -62, -36),
      ],
      gi,
      outline,
      outlineWidth,
    );
    // Gold sash & collar trim + coin emblem
    drawOrientedLimb(
      ctx,
      offsetPt(rig, waist, -50, 6),
      offsetPt(rig, waist, 56, 6),
      7 * u,
      7 * u,
      gold,
    );
    drawOrientedLimb(
      ctx,
      offsetPt(rig, neck, 6, 4),
      offsetPt(rig, waist, 34, 6),
      9 * u,
      7 * u,
      gold,
    );
    drawEllipse(
      ctx,
      waist.x + dir * 24 * u,
      waist.y + 4 * u,
      14 * u * rig.xScale,
      14 * u,
      gold,
      outline,
      0.8,
    );

    // Peach head + back black hair block hugging jaw
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -62, 118),
        offsetPt(rig, head, -130, 32),
        offsetPt(rig, head, -58, -12),
        offsetPt(rig, head, 4, 24),
      ],
      black,
      outline,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      head.x + dir * 18 * u,
      head.y - 68 * u,
      70 * u * rig.xScale,
      62 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Expressive eye + smirk
    const eyeX = head.x + dir * 58 * u;
    const eyeY = head.y - 72 * u;
    drawEllipse(
      ctx,
      eyeX,
      eyeY,
      14 * u * rig.xScale,
      20 * u,
      white,
      outline,
      0.8,
    );
    drawEllipse(
      ctx,
      eyeX + dir * 4 * u,
      eyeY,
      8 * u * rig.xScale,
      13 * u,
      hair,
    );
    drawOrientedLimb(
      ctx,
      offsetPt(rig, head, 44, 26),
      offsetPt(rig, head, 84, 34),
      4 * u,
      3 * u,
      black,
    );

    // Giant unmistakable spiky cobalt-blue anime hair hugging brow!
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -124, 102),
        offsetPt(rig, head, -90, 144),
        offsetPt(rig, head, -148, 214),
        offsetPt(rig, head, -64, 214),
        offsetPt(rig, headTop, -2, 8),
        offsetPt(rig, head, -4, 218),
        offsetPt(rig, head, 26, 272),
        offsetPt(rig, head, 56, 218),
        offsetPt(rig, head, 122, 266),
        offsetPt(rig, head, 108, 198),
        offsetPt(rig, head, 168, 186),
        offsetPt(rig, head, 104, 130),
        offsetPt(rig, head, 132, 82),
        offsetPt(rig, head, 36, 100),
        offsetPt(rig, head, -46, 94),
      ],
      hair,
      outline,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawArm(lSh, lElb, lHand, lTip);
      drawLeg(13, 14, 15, 16);
    },
    () => {
      drawLeg(17, 18, 19, 20);
      drawBodyAndHead();
      // Gold shoulder strap accent on near shoulder
      drawOrientedLimb(
        ctx,
        offsetPt(rig, neck, -20, 6),
        offsetPt(rig, rSh, -14, -4),
        10 * u,
        10 * u,
        gold,
        outline,
        0.8,
      );
    },
    () => {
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
