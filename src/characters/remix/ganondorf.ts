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

const GANONDORF_TRUE_HEIGHT = 690;

interface GanondorfPalette {
  armor: string;
  brown: string;
  cloth: string;
  hair: string;
  skin: string;
  gold: string;
  tridentGlow: string;
  outline: string;
  outlineWidth: number;
}

function drawGanondorfAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: GanondorfPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // 0 pelvis | 1 neck | 2 head, 3 head_top, 4 face_front
  // 5..8 L arm | 9..12 R arm | 13..16 L leg | 17..20 R leg
  const pelvis = j(0);
  const neck = j(1);
  const head = j(2);
  const headTop = j(3);
  const faceFront = j(4);
  const lSh = j(5);
  const lElb = j(6);
  const lHand = j(7);
  const lTip = j(8);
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
    addPt(neck, mulPt(headFwd, 180 * u)),
    worldUp,
    headFwd,
  );
  const torsoUp = torsoBasis.up;
  const torsoFwd = torsoBasis.fwd;

  const drawTrident = () => {
    // Trident appears in Ganondorf's smashes (fsmash 0xcc, usmash 0xcf, dsmash 0xd0)
    if (
      actionStateId !== 0xcc &&
      actionStateId !== 0xcf &&
      actionStateId !== 0xd0
    ) {
      return;
    }
    let grip: JointPoint;
    let tDir: JointPoint;
    if (actionStateId === 0xcc) {
      // Forward smash: thrust horizontally forward from hands
      grip = midPt(lHand, rHand);
      tDir = normPt({ x: worldFwd.x, y: -0.04 }, worldFwd);
    } else if (actionStateId === 0xcf) {
      // Up smash: thrust straight up above both raised hands
      grip = midPt(lHand, rHand);
      tDir = worldUp;
    } else {
      // Down smash: thrust diagonally down-back along lHand -> rHand
      grip = rHand;
      tDir = normPt(subPt(rHand, lHand), {
        x: -worldFwd.x * 0.85,
        y: 0.52,
      });
    }
    const tNorm = perpPt(tDir);
    const tailEnd = addPt(grip, mulPt(tDir, -180 * u));
    const headBase = addPt(grip, mulPt(tDir, 240 * u));
    const tipEnd = addPt(grip, mulPt(tDir, 410 * u));

    // Golden shaft
    drawOrientedLimb(
      ctx,
      tailEnd,
      headBase,
      11 * u,
      11 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      tDir,
    );
    // Pommel cap
    drawEllipse(
      ctx,
      tailEnd.x,
      tailEnd.y,
      18 * u,
      18 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
    );
    // Crossbar & ornate side prongs
    drawPoly(
      ctx,
      [
        addPt(headBase, mulPt(tNorm, -52 * u)),
        addPt(headBase, mulPt(tDir, 105 * u)),
        addPt(headBase, mulPt(tNorm, 52 * u)),
        addPt(headBase, mulPt(tDir, -24 * u)),
      ],
      pal.gold,
      pal.outline,
      pal.outlineWidth,
    );
    // Left & right curved trident prongs
    for (const side of [-1, 1]) {
      drawPoly(
        ctx,
        [
          addPt(headBase, mulPt(tNorm, side * 34 * u)),
          addPt(
            addPt(headBase, mulPt(tDir, 76 * u)),
            mulPt(tNorm, side * 66 * u),
          ),
          addPt(
            addPt(headBase, mulPt(tDir, 132 * u)),
            mulPt(tNorm, side * 44 * u),
          ),
          addPt(
            addPt(headBase, mulPt(tDir, 56 * u)),
            mulPt(tNorm, side * 20 * u),
          ),
        ],
        pal.gold,
        pal.outline,
        pal.outlineWidth,
      );
    }
    // Glowing cyan central trident spearhead
    drawPoly(
      ctx,
      [
        addPt(headBase, mulPt(tNorm, -16 * u)),
        addPt(addPt(headBase, mulPt(tDir, 95 * u)), mulPt(tNorm, -26 * u)),
        tipEnd,
        addPt(addPt(headBase, mulPt(tDir, 95 * u)), mulPt(tNorm, 26 * u)),
        addPt(headBase, mulPt(tNorm, 16 * u)),
      ],
      pal.tridentGlow,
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
    const thigh = boneBasis(hip, knee, mulPt(torsoUp, -1));
    const shin = boneBasis(knee, foot, thigh.dir);
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      46 * u,
      36 * u,
      pal.brown,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      10 * u,
      4 * u,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      34 * u,
      26 * u,
      pal.cloth,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
    );
    drawEllipse(
      ctx,
      knee.x,
      knee.y,
      30 * u,
      26 * u,
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
    // Heavy brown Gerudo boot
    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 12 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 12 * u ? Math.min(fl + 14 * u, 130 * u) : 76 * u;
    const heel = addPt(foot, mulPt(fDir, -34 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -26 * u)),
        addPt(tip, mulPt(fPerp, -16 * u)),
        addPt(tip, mulPt(fPerp, 16 * u)),
        addPt(heel, mulPt(fPerp, 26 * u)),
      ],
      pal.brown,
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
      36 * u,
      27 * u,
      pal.armor,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      27 * u,
      23 * u,
      pal.cloth,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 24 * u, 24 * u, pal.cloth);
    const tipVec = subPt(tip, hand);
    const tl = lenPt(tipVec);
    const fDir = tl > 8 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const fCenter =
      tl > 8 * u ? addPt(hand, mulPt(fDir, Math.min(tl * 0.45, 24 * u))) : hand;
    drawOrientedEllipse(
      ctx,
      fCenter,
      Math.max(28 * u, Math.min(46 * u, 18 * u + tl * 0.3)),
      26 * u,
      fDir,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const hipMid = midPt(lHip, rHip);
    const bot = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-34 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.85),
      ),
    );
    // Sweeping Gerudo cape behind torso
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -24 * u, 6 * u),
        basisPt(neck, torsoFwd, torsoUp, -124 * u, -24 * u),
        basisPt(bot, torsoFwd, torsoUp, -142 * u, -46 * u),
        basisPt(bot, torsoFwd, torsoUp, -52 * u, 24 * u),
      ],
      pal.cloth,
      pal.outline,
      pal.outlineWidth,
    );
    // Broad brown torso + hip block
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -58 * u, 12 * u),
        basisPt(neck, torsoFwd, torsoUp, 52 * u, 4 * u),
        basisPt(bot, torsoFwd, torsoUp, 44 * u, -10 * u),
        basisPt(bot, torsoFwd, torsoUp, -64 * u, -8 * u),
      ],
      pal.brown,
      pal.outline,
      pal.outlineWidth,
    );
    // Dark chest collar / gold armor trim
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -62 * u, 16 * u),
        basisPt(neck, torsoFwd, torsoUp, 54 * u, 6 * u),
        basisPt(neck, torsoFwd, torsoUp, 38 * u, -46 * u),
        basisPt(neck, torsoFwd, torsoUp, -56 * u, -42 * u),
      ],
      pal.armor,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -44 * u, -28 * u),
        basisPt(neck, torsoFwd, torsoUp, 42 * u, -22 * u),
        basisPt(neck, torsoFwd, torsoUp, 36 * u, -36 * u),
        basisPt(neck, torsoFwd, torsoUp, -42 * u, -42 * u),
      ],
      pal.gold,
    );
  };

  const drawHead = () => {
    const noseReach = Math.max(
      76 * u,
      Math.min(108 * u, lenPt(subPt(faceFront, head)) + 16 * u),
    );
    // Olive Gerudo head & sharp nose
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -46 * u, 72 * u),
        basisPt(head, headFwd, headUp, 48 * u, 66 * u),
        basisPt(head, headFwd, headUp, noseReach, 12 * u),
        basisPt(head, headFwd, headUp, noseReach + 4 * u, -20 * u),
        basisPt(head, headFwd, headUp, 44 * u, -36 * u),
        basisPt(head, headFwd, headUp, -30 * u, -18 * u),
      ],
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Fiery spiky red mane sweeping over head_top
    const topH = Math.max(82 * u, dotPt(subPt(headTop, head), headUp));
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -36 * u, -12 * u),
        basisPt(head, headFwd, headUp, -84 * u, 24 * u),
        basisPt(head, headFwd, headUp, -68 * u, 72 * u),
        basisPt(head, headFwd, headUp, -62 * u, topH + 14 * u),
        basisPt(head, headFwd, headUp, -6 * u, topH + 38 * u),
        basisPt(head, headFwd, headUp, 48 * u, topH - 2 * u),
        basisPt(head, headFwd, headUp, 70 * u, 44 * u),
        basisPt(head, headFwd, headUp, 12 * u, 50 * u),
        basisPt(head, headFwd, headUp, -18 * u, 14 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    // Gold forehead jewel
    const jewelC = basisPt(head, headFwd, headUp, 54 * u, 52 * u);
    drawOrientedEllipse(
      ctx,
      jewelC,
      12 * u,
      11 * u,
      headFwd,
      pal.gold,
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
  drawTrident();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

export function drawGanondorfPolygons(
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

  const baseArmor = isMountain ? "#1e293b" : isAutumn ? "#292524" : "#1a1a1d";
  const baseBrown = isMountain ? "#4c3525" : isAutumn ? "#573218" : "#4a301d";
  const baseCloth = isMountain ? "#e2e8f0" : isAutumn ? "#e7e5e4" : "#d8d0b8";
  const baseHair = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#d81b12";
  const baseSkin = isMountain ? "#656d4a" : isAutumn ? "#6b6540" : "#5e623f";
  const baseGold = isMountain ? "#fde047" : isAutumn ? "#f59e0b" : "#d4be2a";
  const baseTridentGlow = isMountain
    ? "#7dd3fc"
    : isAutumn
      ? "#38bdf8"
      : "#7ce8ff";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.7)";

  let armor = resolveColor(baseArmor, isOpponent);
  let brown = resolveColor(baseBrown, isOpponent);
  let cloth = resolveColor(baseCloth, isOpponent);
  let hair = resolveColor(baseHair, isOpponent);
  let skin = resolveColor(baseSkin, isOpponent);
  let gold = resolveColor(baseGold, isOpponent);
  let tridentGlow = resolveColor(baseTridentGlow, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    hair = resolveColor(`hsl(${hue}, 85%, 48%)`, isOpponent);
    gold = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 58%)`, isOpponent);
    armor = resolveColor(`hsl(${(hue + 200) % 360}, 40%, 18%)`, isOpponent);
  } else if (isRoll) {
    armor = resolveColor(baseArmor, isOpponent, 0.45);
    brown = resolveColor(baseBrown, isOpponent, 0.45);
    cloth = resolveColor(baseCloth, isOpponent, 0.45);
    hair = resolveColor(baseHair, isOpponent, 0.45);
    skin = resolveColor(baseSkin, isOpponent, 0.45);
    gold = resolveColor(baseGold, isOpponent, 0.45);
    tridentGlow = resolveColor(baseTridentGlow, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    GANONDORF_TRUE_HEIGHT,
    0x1e,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawGanondorfAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        armor,
        brown,
        cloth,
        hair,
        skin,
        gold,
        tridentGlow,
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

  // 0 pelvis | 1 neck | 2 head, 3 head_top, 4 face_front
  // 5..8 L arm | 9..12 R arm | 13..16 L leg | 17..20 R leg
  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const head = jointPt(rig, 2);
  const headTop = jointPt(rig, 3);
  const faceFront = jointPt(rig, 4);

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
    // Broad brown trousers thigh
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      52 * u,
      42 * u,
      brown,
      outline,
      outlineWidth,
    );
    // Pale Gerudo greave shin
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      38 * u,
      30 * u,
      cloth,
      outline,
      outlineWidth,
    );
    // Dark armored kneepad
    drawEllipse(
      ctx,
      knee.x,
      knee.y,
      34 * u * xs,
      28 * u,
      armor,
      outline,
      outlineWidth,
    );
    // Heavy brown Gerudo boot
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -38, 28),
        offsetPt(rig, foot, 26, 26),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x - rig.dir * 52 * u, y },
      ],
      brown,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (shI: number, elbI: number, handI: number, tipI: number) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    const tip = jointPt(rig, tipI);
    // Heavy dark armored pauldron + upper arm
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      40 * u,
      30 * u,
      armor,
      outline,
      outlineWidth,
    );
    // Pale bracer forearm
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      30 * u,
      26 * u,
      cloth,
      outline,
      outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 26 * u * xs, 26 * u, cloth);
    // Olive armored fist
    drawOrientedLimb(
      ctx,
      hand,
      tip,
      30 * u,
      26 * u,
      skin,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Sweeping Gerudo cape/tunic flap at back with light trim so silhouette reads on dark bg
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -22, 6),
        offsetPt(rig, neck, -122, -26),
        offsetPt(rig, pelvis, -142, -108),
        offsetPt(rig, pelvis, -54, -22),
      ],
      cloth,
      outline,
      outlineWidth,
    );
    // Broad brown torso + hip block
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -58, 12),
        offsetPt(rig, neck, 52, 4),
        offsetPt(rig, pelvis, 42, -96),
        offsetPt(rig, pelvis, -64, -92),
      ],
      brown,
      outline,
      outlineWidth,
    );
    // Dark chest collar / gold armor trim
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -62, 16),
        offsetPt(rig, neck, 54, 6),
        offsetPt(rig, neck, 38, -46),
        offsetPt(rig, neck, -56, -42),
      ],
      armor,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -44, -28),
        offsetPt(rig, neck, 42, -22),
        offsetPt(rig, neck, 36, -36),
        offsetPt(rig, neck, -42, -42),
      ],
      gold,
    );

    // Olive Gerudo head & sharp nose
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -46, 72),
        offsetPt(rig, head, 48, 66),
        offsetPt(rig, faceFront, 18, 6),
        offsetPt(rig, faceFront, 22, -26),
        offsetPt(rig, head, 44, -36),
        offsetPt(rig, head, -30, -18),
      ],
      skin,
      outline,
      outlineWidth,
    );

    // Fiery spiky red mane sweeping over head_top
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -36, -12),
        offsetPt(rig, head, -84, 24),
        offsetPt(rig, head, -68, 72),
        offsetPt(rig, headTop, -84, 4),
        offsetPt(rig, headTop, -24, 34),
        offsetPt(rig, headTop, 32, -8),
        offsetPt(rig, head, 70, 44),
        offsetPt(rig, head, 12, 50),
        offsetPt(rig, head, -18, 14),
      ],
      hair,
      outline,
      outlineWidth,
    );
    // Gold forehead jewel
    drawEllipse(
      ctx,
      head.x + rig.dir * 54 * u,
      head.y - 52 * u,
      12 * u * xs,
      11 * u,
      gold,
      outline,
      1,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(13, 14, 15, 16);
      drawArm(5, 6, 7, 8);
    },
    drawBodyAndHead,
    () => {
      drawLeg(17, 18, 19, 20);
      drawArm(9, 10, 11, 12);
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
