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

const WOLF_TRUE_HEIGHT = 538;

interface WolfPalette {
  fur: string;
  light: string;
  vest: string;
  pants: string;
  boots: string;
  scarf: string;
  eyeRed: string;
  dark: string;
  outline: string;
  outlineWidth: number;
}

function drawWolfAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: WolfPalette,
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
  const rTip = j(12);
  const lHip = j(13);
  const lKnee = j(14);
  const lFoot = j(15);
  const lToe = j(16);
  const rHip = j(17);
  const rKnee = j(18);
  const rFoot = j(19);
  const rToe = j(20);
  const tail1 = j(21);
  const tail2 = j(22);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const hips = midPt(lHip, rHip);
  const torsoAxis = boneBasis(hips, neck, worldUp);
  const torsoUp = torsoAxis.length > 24 * u ? torsoAxis.dir : worldUp;
  const torsoRight = perpPt(torsoUp);
  const tailVec = subPt(tail2, tail1);
  const headVec = subPt(headTop, head);
  const tailProj = dotPt(tailVec, torsoRight);
  const headFwdProj = dotPt(worldFwd, torsoRight);
  const torsoFwdSign =
    actionStateId === 0xd3
      ? headFwdProj >= 0
        ? 1
        : -1
      : Math.abs(tailProj) >= 14 * u
        ? tailProj <= 0
          ? 1
          : -1
        : headFwdProj >= 0
          ? 1
          : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  // Wolf has no face_front joint; derive head axis from head -> headTop.
  const rawHeadUp =
    lenPt(headVec) > 20 * u ? normPt(headVec, torsoUp) : torsoUp;
  const rawHeadRight = perpPt(rawHeadUp);
  const headFwd =
    dotPt(rawHeadRight, actionStateId === 0xd3 ? worldFwd : torsoFwd) >= 0
      ? rawHeadRight
      : mulPt(rawHeadRight, -1);
  const headUp = rawHeadUp;

  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      36 * u,
      30 * u,
      pal.pants,
      pal.outline,
      pal.outlineWidth,
      mulPt(torsoUp, -1),
    );
    drawEllipse(ctx, knee.x, knee.y, 26 * u, 26 * u, pal.pants);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      26 * u,
      16 * u,
      pal.boots,
      pal.outline,
      pal.outlineWidth,
    );
    const fv = subPt(toe, foot);
    const fl = lenPt(fv);
    const footDir = fl > 12 * u ? normPt(fv, torsoFwd) : torsoFwd;
    const bootReach = fl > 12 * u ? Math.min(fl + 24 * u, 96 * u) : 56 * u;
    const heel = addPt(foot, mulPt(footDir, -24 * u));
    const tip = addPt(foot, mulPt(footDir, bootReach));
    const fn = perpPt(footDir);
    drawPoly(
      ctx,
      [addPt(heel, mulPt(fn, -16 * u)), tip, addPt(heel, mulPt(fn, 18 * u))],
      pal.boots,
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
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      23 * u,
      19 * u,
      pal.vest,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 18 * u, 18 * u, pal.vest);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      18 * u,
      15 * u,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const clawDir =
      tipLen > 8 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    drawOrientedEllipse(
      ctx,
      addPt(hand, mulPt(clawDir, Math.min(tipLen * 0.45, 18 * u))),
      Math.max(24 * u, Math.min(38 * u, 18 * u + tipLen * 0.2)),
      22 * u,
      clawDir,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTail = () => {
    // tail_tip sits near base of tail: extend stylized bushy wolf tail smoothly from tail1->tail2!
    const rawT = subPt(tail2, tail1);
    const tDir =
      lenPt(rawT) > 8 * u
        ? normPt(rawT, mulPt(torsoFwd, -1))
        : mulPt(torsoFwd, -1);
    const tN = perpPt(tDir);
    const tLen = 248 * u;
    const mid = addPt(tail1, mulPt(tDir, tLen * 0.54));
    const end = addPt(tail1, mulPt(tDir, tLen));
    const tipStart = addPt(tail1, mulPt(tDir, tLen * 0.66));

    drawPoly(
      ctx,
      [
        addPt(tail1, mulPt(tN, -20 * u)),
        addPt(mid, mulPt(tN, -48 * u)),
        end,
        addPt(mid, mulPt(tN, 44 * u)),
        addPt(tail1, mulPt(tN, 22 * u)),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        addPt(tipStart, mulPt(tN, -38 * u)),
        end,
        addPt(tipStart, mulPt(tN, 34 * u)),
      ],
      pal.light,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const tc = midPt(midPt(hips, waist), neck);
    const halfH = Math.min(72 * u, Math.max(44 * u, torsoAxis.length * 0.48));
    const top = addPt(tc, mulPt(torsoUp, halfH));
    const bot = addPt(tc, mulPt(torsoUp, -halfH));
    // Navy pants pelvis cap
    drawPoly(
      ctx,
      [
        basisPt(bot, torsoFwd, torsoUp, -60 * u, 28 * u),
        basisPt(bot, torsoFwd, torsoUp, 62 * u, 28 * u),
        basisPt(bot, torsoFwd, torsoUp, 56 * u, -24 * u),
        basisPt(bot, torsoFwd, torsoUp, -54 * u, -24 * u),
      ],
      pal.pants,
      pal.outline,
      pal.outlineWidth,
    );
    // Rust Star Wolf vest torso
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -72 * u, 8 * u),
        basisPt(top, torsoFwd, torsoUp, 70 * u, 8 * u),
        basisPt(bot, torsoFwd, torsoUp, 66 * u, 20 * u),
        basisPt(bot, torsoFwd, torsoUp, -64 * u, 20 * u),
      ],
      pal.vest,
      pal.outline,
      pal.outlineWidth,
    );
    // Dark center stripe
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -12 * u, 6 * u),
        basisPt(top, torsoFwd, torsoUp, 28 * u, 6 * u),
        basisPt(bot, torsoFwd, torsoUp, 26 * u, 22 * u),
        basisPt(bot, torsoFwd, torsoUp, -10 * u, 22 * u),
      ],
      pal.pants,
    );
    // Red scarf collar
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -56 * u, 16 * u),
        basisPt(top, torsoFwd, torsoUp, 52 * u, 12 * u),
        basisPt(top, torsoFwd, torsoUp, 10 * u, -30 * u),
      ],
      pal.scarf,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    const earH = Math.max(145 * u, lenPt(headVec) * 0.96);
    // Spiky back fur tuft
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -22 * u, 96 * u),
        basisPt(head, headFwd, headUp, -106 * u, 84 * u),
        basisPt(head, headFwd, headUp, -68 * u, 48 * u),
        basisPt(head, headFwd, headUp, -102 * u, 14 * u),
        basisPt(head, headFwd, headUp, -24 * u, -10 * u),
      ],
      pal.light,
      pal.outline,
      pal.outlineWidth,
    );
    // Angular wolf head & sharp snout
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -52 * u, 70 * u),
        basisPt(head, headFwd, headUp, 44 * u, 102 * u),
        basisPt(head, headFwd, headUp, 134 * u, -6 * u),
        basisPt(head, headFwd, headUp, 114 * u, -32 * u),
        basisPt(head, headFwd, headUp, -40 * u, -24 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 32 * u, 18 * u),
        basisPt(head, headFwd, headUp, 134 * u, -6 * u),
        basisPt(head, headFwd, headUp, 114 * u, -32 * u),
        basisPt(head, headFwd, headUp, 24 * u, -24 * u),
      ],
      pal.light,
    );
    // Nose tip
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 126 * u, -12 * u),
      10 * u,
      8 * u,
      headFwd,
      pal.dark,
    );
    // Black eyepatch + strap + glowing crimson eye
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -18 * u, 50 * u),
        basisPt(head, headFwd, headUp, 78 * u, 42 * u),
        basisPt(head, headFwd, headUp, 74 * u, 32 * u),
        basisPt(head, headFwd, headUp, -22 * u, 38 * u),
      ],
      pal.dark,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 56 * u, 28 * u),
      19 * u,
      16 * u,
      headFwd,
      pal.dark,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 58 * u, 28 * u),
      9 * u,
      10 * u,
      headFwd,
      pal.eyeRed,
    );
    // Tall sharp grey wolf ear
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -30 * u, 46 * u),
        basisPt(head, headFwd, headUp, 0, earH),
        basisPt(head, headFwd, headUp, 50 * u, 60 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -10 * u, 60 * u),
        basisPt(head, headFwd, headUp, -4 * u, earH - 22 * u),
        basisPt(head, headFwd, headUp, 28 * u, 66 * u),
      ],
      pal.light,
    );
  };

  const drawBlaster = (hand: JointPoint, tip: JointPoint) => {
    const gunDir = normPt(
      {
        x: Math.abs(subPt(tip, hand).x) > 8 * u ? worldFwd.x : worldFwd.x,
        y: 0,
      },
      worldFwd,
    );
    const gunUp = worldUp;
    const grip = basisPt(hand, gunDir, gunUp, 12 * u, -6 * u);
    // Handle
    drawPoly(
      ctx,
      [
        basisPt(grip, gunDir, gunUp, -14 * u, 4 * u),
        basisPt(grip, gunDir, gunUp, 14 * u, 4 * u),
        basisPt(grip, gunDir, gunUp, 6 * u, -44 * u),
        basisPt(grip, gunDir, gunUp, -20 * u, -42 * u),
      ],
      pal.dark,
      pal.outline,
      pal.outlineWidth,
    );
    // Main gun body
    drawPoly(
      ctx,
      [
        basisPt(grip, gunDir, gunUp, -24 * u, 40 * u),
        basisPt(grip, gunDir, gunUp, 118 * u, 40 * u),
        basisPt(grip, gunDir, gunUp, 118 * u, 2 * u),
        basisPt(grip, gunDir, gunUp, -24 * u, 2 * u),
      ],
      pal.pants,
      pal.outline,
      pal.outlineWidth,
    );
    // Neon green Star Wolf blaster strip
    const green = resolveColor("#22c55e", false);
    drawOrientedLimb(
      ctx,
      basisPt(grip, gunDir, gunUp, 8 * u, 24 * u),
      basisPt(grip, gunDir, gunUp, 108 * u, 24 * u),
      5 * u,
      5 * u,
      green,
      undefined,
      0,
    );
    // Curved silver bayonet blade underneath muzzle
    drawPoly(
      ctx,
      [
        basisPt(grip, gunDir, gunUp, 68 * u, 2 * u),
        basisPt(grip, gunDir, gunUp, 122 * u, 2 * u),
        basisPt(grip, gunDir, gunUp, 134 * u, -34 * u),
        basisPt(grip, gunDir, gunUp, 98 * u, -14 * u),
      ],
      pal.light,
      pal.outline,
      pal.outlineWidth,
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

  drawTail();
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorso();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawHead();
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
  if (actionStateId === 0xe1 || actionStateId === 0xe2) {
    drawBlaster(nearArm.hand, nearArm.tip);
  }
}

/**
 * WOLF (0x37): Grey spiky wolf rival with tall ears, sharp snout, eyepatch +
 * glowing red eye, dark Star Wolf vest with red scarf accent, and bushy grey tail.
 * NOTE: `tail_tip` sits near the tail base, so extend the stylized tail cleanly backward.
 */
export function drawWolfPolygons(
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

  const baseFur = isMountain ? "#94a3b8" : isAutumn ? "#78716c" : "#6c6b6b";
  const baseLight = isMountain ? "#f1f5f9" : isAutumn ? "#f5f5f4" : "#d4d4d8";
  const baseVest = isMountain ? "#312e81" : isAutumn ? "#7c2d12" : "#8d3800";
  const basePants = isMountain ? "#0f172a" : isAutumn ? "#1c1917" : "#282830";
  const baseBoots = isMountain ? "#475569" : isAutumn ? "#44403c" : "#505052";
  const baseScarf = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#b91c1c";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(28, 25, 23, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let furColor = resolveColor(baseFur, isOpponent);
  let lightColor = resolveColor(baseLight, isOpponent);
  let vestColor = resolveColor(baseVest, isOpponent);
  let pantsColor = resolveColor(basePants, isOpponent);
  let bootsColor = resolveColor(baseBoots, isOpponent);
  let scarfColor = resolveColor(baseScarf, isOpponent);
  const eyeRed = resolveColor("#ef4444", isOpponent);
  const darkColor = resolveColor("#0f172a", isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    vestColor = resolveColor(`hsl(${hue}, 70%, 40%)`, isOpponent);
    scarfColor = resolveColor(
      `hsl(${(hue + 140) % 360}, 85%, 50%)`,
      isOpponent,
    );
  } else if (isRoll) {
    furColor = resolveColor(baseFur, isOpponent, 0.45);
    lightColor = resolveColor(baseLight, isOpponent, 0.45);
    vestColor = resolveColor(baseVest, isOpponent, 0.45);
    pantsColor = resolveColor(basePants, isOpponent, 0.45);
    bootsColor = resolveColor(baseBoots, isOpponent, 0.45);
    scarfColor = resolveColor(baseScarf, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    WOLF_TRUE_HEIGHT,
    0x37,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawWolfAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        fur: furColor,
        light: lightColor,
        vest: vestColor,
        pants: pantsColor,
        boots: bootsColor,
        scarf: scarfColor,
        eyeRed,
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
  const neck = jointPt(rig, 6);
  const head = jointPt(rig, 7);
  const headTop = jointPt(rig, 8);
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
  const tail1 = jointPt(rig, 21);

  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      38 * u * xs,
      34 * u * xs,
      pantsColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      26 * u * xs,
      15 * u * xs,
      bootsColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: foot.x - dir * 32 * u, y: y - 2 * u },
        { x: toe.x + dir * 20 * u, y: y - 2 * u },
        { x: foot.x + dir * 10 * u, y: foot.y - 10 * u },
      ],
      bootsColor,
      outlineColor,
      outlineWidth,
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
      24 * u * xs,
      19 * u * xs,
      vestColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      18 * u * xs,
      15 * u * xs,
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) / 2,
      (hand.y + tip.y) / 2,
      29 * u * xs,
      26 * u,
      furColor,
      outlineColor,
      outlineWidth,
    );
  };

  const drawTail = () => {
    // Extended bushy grey wolf tail with clean pale tip wedge (tail_tip sits near base!)
    const tailEnd = offsetPt(rig, tail1, -258, -14);
    drawPoly(
      ctx,
      [
        offsetPt(rig, tail1, -18, 12),
        offsetPt(rig, tail1, -144, 34),
        tailEnd,
        offsetPt(rig, tail1, -140, -56),
        offsetPt(rig, tail1, -16, -24),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, tail1, -172, 22),
        tailEnd,
        offsetPt(rig, tail1, -168, -36),
      ],
      lightColor,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawArm(lSh, lElb, lHand, lTip);
      drawLeg(lHip, lKnee, lFoot, lToe);
    },
    () => {
      drawTail();
      drawPoly(
        ctx,
        [
          offsetPt(rig, waist, -68, -18),
          offsetPt(rig, waist, 72, -18),
          offsetPt(rig, waist, 64, -76),
          offsetPt(rig, waist, -56, -76),
        ],
        pantsColor,
        outlineColor,
        outlineWidth,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -82, -10),
          offsetPt(rig, neck, 78, -10),
          offsetPt(rig, waist, 74, -10),
          offsetPt(rig, waist, -68, -10),
        ],
        vestColor,
        outlineColor,
        outlineWidth,
      );
      // Dark center vest stripe + red scarf collar
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -14, -10),
          offsetPt(rig, neck, 32, -10),
          offsetPt(rig, waist, 30, -10),
          offsetPt(rig, waist, -10, -10),
        ],
        pantsColor,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -62, 12),
          offsetPt(rig, neck, 56, 8),
          offsetPt(rig, neck, 10, -34),
        ],
        scarfColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      drawLeg(rHip, rKnee, rFoot, rToe);
      drawArm(rSh, rElb, rHand, rTip);
    },
  );

  // Spiky back fur tuft
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -20, 118),
      offsetPt(rig, head, -108, 104),
      offsetPt(rig, head, -70, 70),
      offsetPt(rig, head, -106, 36),
      offsetPt(rig, head, -28, 10),
    ],
    lightColor,
    outlineColor,
    outlineWidth,
  );
  // Angular wolf head & sharp snout (turned slightly forward per idle.png)
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -52, 86),
      offsetPt(rig, head, 44, 124),
      offsetPt(rig, head, 136, 4),
      offsetPt(rig, head, 116, -24),
      offsetPt(rig, head, -42, -16),
    ],
    furColor,
    outlineColor,
    outlineWidth,
  );
  // Light muzzle cheek & black nose tip
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, 32, 34),
      offsetPt(rig, head, 136, 4),
      offsetPt(rig, head, 116, -24),
      offsetPt(rig, head, 24, -18),
    ],
    lightColor,
  );
  if (rig.absDir > 0.15) {
    drawEllipse(
      ctx,
      head.x + dir * 128 * u,
      head.y - 2 * u,
      10 * u * xs,
      8 * u,
      darkColor,
    );
    // Bold Star Wolf black eyepatch + crisp strap + glowing crimson eye
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -18, 66),
        offsetPt(rig, head, 78, 58),
        offsetPt(rig, head, 74, 48),
        offsetPt(rig, head, -22, 54),
      ],
      darkColor,
    );
    drawEllipse(
      ctx,
      head.x + dir * 56 * u,
      head.y - 44 * u,
      19 * u * xs,
      16 * u,
      darkColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      head.x + dir * 58 * u,
      head.y - 44 * u,
      9 * u * xs,
      10 * u,
      eyeRed,
    );
  }

  // Tall sharp grey wolf ear reaching head_top
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -32, 56),
      offsetPt(rig, headTop, 0, 8),
      offsetPt(rig, head, 52, 74),
    ],
    furColor,
    outlineColor,
    outlineWidth,
  );
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -10, 74),
      offsetPt(rig, headTop, -4, -16),
      offsetPt(rig, head, 30, 80),
    ],
    lightColor,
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
