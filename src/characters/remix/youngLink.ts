import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "./common.js";
import { drawCharacterStateAuras, resolveColor } from "./common.js";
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
} from "../original/jointDraw.js";

const YOUNG_LINK_TRUE_HEIGHT = 447;

interface YoungLinkPalette {
  tunic: string;
  skin: string;
  hair: string;
  brown: string;
  gold: string;
  steel: string;
  scabbard: string;
  outline: string;
  outlineWidth: number;
}

function drawYoungLinkAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: YoungLinkPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // 0 pelvis | 1 chest | 2 neck | 3 head | 4 head_top | 5 face_front
  // 6..9 L arm | 10..13 R arm | 14..17 L leg | 18..21 R leg
  // 22..23 cap | 24..25 sword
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
      : addPt(headTop, { x: -dir * 100 * u, y: 50 * u });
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
    addPt(neck, mulPt(headFwd, 150 * u)),
    worldUp,
    headFwd,
  );
  const torsoUp = torsoBasis.up;
  const torsoFwd = torsoBasis.fwd;

  const drawSword = () => {
    if (!hasSword) return;
    // Skip tiny hilt stub behind gripping hand on ledge hang (0x54, 0x55)
    if (actionStateId === 0x54 || actionStateId === 0x55) return;
    const blade = boneBasis(swordBase, swordTip, headFwd);
    if (blade.length < 30 * u) return;
    const bDir = blade.dir;
    const bNorm = blade.normal;

    // Hilt & pommel behind sword_base
    const gripEnd = addPt(swordBase, mulPt(bDir, -48 * u));
    drawOrientedLimb(
      ctx,
      gripEnd,
      swordBase,
      11.5 * u,
      11.5 * u,
      pal.brown,
      pal.outline,
      pal.outlineWidth,
      bDir,
    );
    drawEllipse(
      ctx,
      gripEnd.x,
      gripEnd.y,
      14 * u,
      14 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
    );

    // Bold Kokiri sword silver blade with crisp point
    const shoulderPt = addPt(swordBase, mulPt(bDir, blade.length * 0.78));
    drawPoly(
      ctx,
      [
        addPt(swordBase, mulPt(bNorm, -24 * u)),
        addPt(shoulderPt, mulPt(bNorm, -19 * u)),
        swordTip,
        addPt(shoulderPt, mulPt(bNorm, 19 * u)),
        addPt(swordBase, mulPt(bNorm, 24 * u)),
      ],
      pal.steel,
      pal.outline,
      pal.outlineWidth,
    );
    // Crisp fuller highlight
    ctx.beginPath();
    ctx.moveTo(swordBase.x + bDir.x * 18 * u, swordBase.y + bDir.y * 18 * u);
    ctx.lineTo(shoulderPt.x - bDir.x * 6 * u, shoulderPt.y - bDir.y * 6 * u);
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = Math.max(1.2, 6.5 * u);
    ctx.stroke();

    // Gold Kokiri crossguard
    drawOrientedLimb(
      ctx,
      addPt(swordBase, mulPt(bNorm, -44 * u)),
      addPt(swordBase, mulPt(bNorm, 44 * u)),
      14 * u,
      14 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      bNorm,
    );
  };

  const drawShield = (elb: JointPoint, hand: JointPoint) => {
    const arm = boneBasis(elb, hand, mulPt(torsoUp, -1));
    const center = lerpPt(elb, hand, 0.75);
    const sDir = normPt(
      addPt(mulPt(torsoUp, 0.68), mulPt(arm.dir, 0.32)),
      torsoUp,
    );
    const sPerp = perpPt(sDir);
    const outerPts = [
      basisPt(center, sDir, sPerp, 68 * u, -48 * u),
      basisPt(center, sDir, sPerp, 84 * u, 0),
      basisPt(center, sDir, sPerp, 68 * u, 48 * u),
      basisPt(center, sDir, sPerp, -12 * u, 46 * u),
      basisPt(center, sDir, sPerp, -66 * u, 0),
      basisPt(center, sDir, sPerp, -12 * u, -46 * u),
    ];
    drawPoly(ctx, outerPts, pal.brown, pal.outline, pal.outlineWidth);
    const innerPts = [
      basisPt(center, sDir, sPerp, 56 * u, -34 * u),
      basisPt(center, sDir, sPerp, 68 * u, 0),
      basisPt(center, sDir, sPerp, 56 * u, 34 * u),
      basisPt(center, sDir, sPerp, -10 * u, 32 * u),
      basisPt(center, sDir, sPerp, -50 * u, 0),
      basisPt(center, sDir, sPerp, -10 * u, -32 * u),
    ];
    drawPoly(ctx, innerPts, pal.steel, pal.outline, 0.9);
    // Gold emblem bar
    drawOrientedEllipse(
      ctx,
      center,
      14 * u,
      12 * u,
      sDir,
      pal.gold,
      pal.outline,
      0.9,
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
      24 * u,
      18 * u,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      6 * u,
      2 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 18 * u, 18 * u, pal.skin);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      22 * u,
      18 * u,
      pal.brown,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
    );
    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 10 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 8 * u, 48 * u) : 48 * u;
    const heel = addPt(foot, mulPt(fDir, -18 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -17 * u)),
        addPt(tip, mulPt(fPerp, -12 * u)),
        addPt(tip, mulPt(fPerp, 12 * u)),
        addPt(heel, mulPt(fPerp, 17 * u)),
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
    withSword: boolean,
    withShield: boolean,
  ) => {
    const upper = boneBasis(sh, elb, torsoFwd);
    const fore = boneBasis(elb, hand, upper.dir);
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      19 * u,
      15 * u,
      pal.tunic,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 15 * u, 15 * u, pal.skin);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      15 * u,
      13 * u,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    const tipVec = subPt(tip, hand);
    const tl = lenPt(tipVec);
    const hDir = tl > 6 * u ? normPt(tipVec, fore.dir) : fore.dir;
    const hCenter =
      tl > 6 * u ? addPt(hand, mulPt(hDir, Math.min(tl * 0.4, 14 * u))) : hand;
    drawOrientedEllipse(
      ctx,
      hCenter,
      17 * u,
      15 * u,
      hDir,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    if (withSword) drawSword();
    if (withShield) drawShield(elb, hand);
  };

  const drawTorso = () => {
    // Blue scabbard angled across back
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -52 * u, 12 * u),
        basisPt(neck, torsoFwd, torsoUp, -18 * u, 18 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -4 * u, -18 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -38 * u, -24 * u),
      ],
      pal.scabbard,
      pal.outline,
      pal.outlineWidth,
    );
    // Green tunic & flared skirt
    const skirtBase = addPt(pelvis, mulPt(torsoUp, -64 * u));
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -42 * u, 4 * u),
        basisPt(neck, torsoFwd, torsoUp, 40 * u, -2 * u),
        basisPt(skirtBase, torsoFwd, torsoUp, 56 * u, 0),
        basisPt(skirtBase, torsoFwd, torsoUp, -52 * u, 0),
      ],
      pal.tunic,
      pal.outline,
      pal.outlineWidth,
    );
    // Brown belt
    drawPoly(
      ctx,
      [
        basisPt(chest, torsoFwd, torsoUp, -40 * u, 10 * u),
        basisPt(chest, torsoFwd, torsoUp, 42 * u, 10 * u),
        basisPt(chest, torsoFwd, torsoUp, 42 * u, -10 * u),
        basisPt(chest, torsoFwd, torsoUp, -40 * u, -10 * u),
      ],
      pal.brown,
    );
  };

  const drawHead = () => {
    // Floppy green cap sweeping to cap_tip
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -36 * u, 30 * u),
        capTip,
        capBase,
        basisPt(head, headFwd, headUp, 58 * u, 46 * u),
      ],
      pal.tunic,
      pal.outline,
      pal.outlineWidth,
    );
    // Round head
    const headC = basisPt(head, headFwd, headUp, 14 * u, 24 * u);
    drawOrientedEllipse(ctx, headC, 50 * u, 44 * u, headFwd, pal.skin);
    // Pointed elf ear
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -18 * u, 20 * u),
        basisPt(head, headFwd, headUp, -66 * u, 36 * u),
        basisPt(head, headFwd, headUp, -20 * u, 4 * u),
      ],
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Iconic blonde hair bangs
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -22 * u, 50 * u),
        basisPt(head, headFwd, headUp, 68 * u, 48 * u),
        basisPt(head, headFwd, headUp, 60 * u, 14 * u),
        basisPt(head, headFwd, headUp, 12 * u, 30 * u),
      ],
      pal.hair,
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

export function drawYoungLinkPolygons(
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

  const baseTunic = isMountain ? "#22c55e" : isAutumn ? "#15803d" : "#188418";
  const baseSkin = isMountain ? "#fde68a" : isAutumn ? "#fed7aa" : "#f5d787";
  const baseHair = isMountain ? "#facc15" : isAutumn ? "#f59e0b" : "#f2a918";
  const baseBrown = isMountain ? "#5c3010" : isAutumn ? "#4a2208" : "#4f2506";
  const baseGold = isMountain ? "#fde047" : isAutumn ? "#fbbf24" : "#f5c418";
  const baseSteel = isMountain ? "#cbd5e1" : isAutumn ? "#d6d3d1" : "#b8bec4";
  const baseScabbard = isMountain
    ? "#38bdf8"
    : isAutumn
      ? "#1d4ed8"
      : "#1546d6";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let tunic = resolveColor(baseTunic, isOpponent);
  let skin = resolveColor(baseSkin, isOpponent);
  let hair = resolveColor(baseHair, isOpponent);
  let brown = resolveColor(baseBrown, isOpponent);
  let gold = resolveColor(baseGold, isOpponent);
  let steel = resolveColor(baseSteel, isOpponent);
  let scabbard = resolveColor(baseScabbard, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    tunic = resolveColor(`hsl(${hue}, 78%, 42%)`, isOpponent);
    hair = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 58%)`, isOpponent);
    scabbard = resolveColor(`hsl(${(hue + 180) % 360}, 80%, 50%)`, isOpponent);
  } else if (isRoll) {
    tunic = resolveColor(baseTunic, isOpponent, 0.45);
    skin = resolveColor(baseSkin, isOpponent, 0.45);
    hair = resolveColor(baseHair, isOpponent, 0.45);
    brown = resolveColor(baseBrown, isOpponent, 0.45);
    gold = resolveColor(baseGold, isOpponent, 0.45);
    steel = resolveColor(baseSteel, isOpponent, 0.45);
    scabbard = resolveColor(baseScabbard, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    YOUNG_LINK_TRUE_HEIGHT,
    0x1f,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawYoungLinkAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        tunic,
        skin,
        hair,
        brown,
        gold,
        steel,
        scabbard,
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

  // 0 pelvis | 1 chest | 2 neck | 3 head | 4 head_top | 5 face_front
  // 6..9 L arm | 10..13 R arm | 14..17 L leg | 18..21 R leg
  // 22..23 cap | 24..25 sword
  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 2);
  const head = jointPt(rig, 3);
  const headTop = jointPt(rig, 4);
  const faceFront = jointPt(rig, 5);
  const rHand = jointPt(rig, 12);
  const capTip = jointPt(rig, 23);
  const swordBase = jointPt(rig, 24);
  const swordTip = jointPt(rig, 25);

  const drawSword = () => {
    // Kokiri sword aligned to joints 24..25
    drawOrientedLimb(
      ctx,
      swordBase,
      swordTip,
      11 * u,
      2 * u,
      steel,
      outline,
      outlineWidth,
    );
    // Small hilt/pommel extending slightly back + gold guard
    drawOrientedLimb(
      ctx,
      offsetPt(rig, swordBase, -56, -16),
      swordBase,
      7 * u,
      11 * u,
      gold,
      outline,
      outlineWidth,
    );
  };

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
      28 * u,
      20 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Short brown boot cuff
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      24 * u,
      18 * u,
      brown,
      outline,
      outlineWidth,
    );
    // Boot foot flat on ground
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -24, 16),
        offsetPt(rig, foot, 18, 16),
        { x: toe.x + rig.dir * 8 * u, y },
        { x: foot.x - rig.dir * 28 * u, y },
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
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      22 * u,
      16 * u,
      tunic,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      16 * u,
      13 * u,
      skin,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      hand,
      tip,
      14 * u,
      12 * u,
      skin,
      outline,
      outlineWidth,
    );
  };

  const drawShield = () => {
    // Large Hylian/Deku shield held upright in front of r_hand
    drawPoly(
      ctx,
      [
        offsetPt(rig, rHand, 8, 92),
        offsetPt(rig, rHand, 36, 118),
        offsetPt(rig, rHand, 52, 48),
        offsetPt(rig, rHand, 44, -92),
        offsetPt(rig, rHand, 16, -68),
        offsetPt(rig, rHand, 4, 12),
      ],
      brown,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, rHand, 36, 102),
        offsetPt(rig, rHand, 68, 42),
        offsetPt(rig, rHand, 54, -76),
        offsetPt(rig, rHand, 40, -64),
      ],
      steel,
      outline,
      outlineWidth,
    );
    // Gold strap clasp
    drawPoly(
      ctx,
      [
        offsetPt(rig, rHand, 10, 14),
        offsetPt(rig, rHand, 36, 14),
        offsetPt(rig, rHand, 36, -12),
        offsetPt(rig, rHand, 10, -12),
      ],
      gold,
      outline,
      1,
    );
  };

  const drawBodyAndHead = () => {
    // Blue scabbard angled across back
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -54, 12),
        offsetPt(rig, neck, -18, 20),
        offsetPt(rig, pelvis, -2, -18),
        offsetPt(rig, pelvis, -36, -26),
      ],
      scabbard,
      outline,
      outlineWidth,
    );

    // Green tunic torso + flared skirt hem
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -42, 4),
        offsetPt(rig, neck, 40, -2),
        offsetPt(rig, pelvis, 54, -72),
        offsetPt(rig, pelvis, -50, -68),
      ],
      tunic,
      outline,
      outlineWidth,
    );
    // Belt strap
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -38, 12),
        offsetPt(rig, pelvis, 38, 12),
        offsetPt(rig, pelvis, 38, -8),
        offsetPt(rig, pelvis, -38, -8),
      ],
      brown,
    );

    // Head + pointy ear
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -34, 42),
        offsetPt(rig, head, 48, 36),
        offsetPt(rig, faceFront, -12, -26),
        offsetPt(rig, head, 48, -28),
        offsetPt(rig, head, -16, -20),
      ],
      skin,
      outline,
      outlineWidth,
    );
    // Iconic spiky blonde hair tuft tucked smoothly under the cap brim
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -22, 30),
        offsetPt(rig, head, 44, 48),
        offsetPt(rig, faceFront, 14, 14),
        offsetPt(rig, head, 58, -4),
        offsetPt(rig, head, 24, 22),
      ],
      hair,
      outline,
      outlineWidth,
    );
    // Green floppy cap sweeping smoothly from forehead back to cap_tip
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -44, 26),
        offsetPt(rig, capTip, -12, -46),
        offsetPt(rig, capTip, -4, 18),
        offsetPt(rig, headTop, 0, 18),
        offsetPt(rig, head, 62, 48),
        offsetPt(rig, head, 42, 38),
      ],
      tunic,
      outline,
      outlineWidth,
    );
  };

  drawSword();
  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(14, 15, 16, 17);
      drawArm(6, 7, 8, 9);
    },
    drawBodyAndHead,
    () => {
      drawLeg(18, 19, 20, 21);
      drawArm(10, 11, 12, 13);
      drawShield();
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
