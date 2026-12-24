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

const DRAGON_KING_TRUE_HEIGHT = 644;

interface DragonKingPalette {
  red: string;
  gold: string;
  dark: string;
  outline: string;
  outlineWidth: number;
}

function drawDragonKingAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: DragonKingPalette,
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
  const rSh = j(8);
  const rElb = j(9);
  const rHand = j(10);
  const rTip = j(11);
  // In Dragon King's skeleton, 0:pelvis stays near the root offset in many attacks
  // while 1:waist moves with the body; 13/18 are upper-thigh roots, 14/19 are real
  // knees, 15/20 are ankles/feet, and 16/21 are toes.
  const lThigh = j(13);
  const lKnee = j(14);
  const lFoot = j(15);
  const lToe = j(16);
  const rThigh = j(18);
  const rKnee = j(19);
  const rFoot = j(20);
  const rToe = j(21);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const torsoBase = { x: (j(12).x + j(17).x) / 2, y: (j(12).y + j(17).y) / 2 };
  const torsoUp = normPt(subPt(neck, torsoBase), worldUp);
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
    torsoBase,
    neck,
    addPt(neck, mulPt(fwdHint, 160 * u)),
    worldUp,
    fwdHint,
  );
  const tUp = torsoBasis.up;
  const tFwd = torsoBasis.fwd;

  const hUp = normPt(subPt(head, neck), tUp);
  let hFwd = perpPt(hUp);
  if (dotPt(hFwd, tFwd) < 0) hFwd = mulPt(hFwd, -1);

  const drawLeg = (
    thigh: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const thighB = boneBasis(thigh, knee, mulPt(tUp, -1));
    const shinB = boneBasis(knee, foot, thighB.dir);
    drawOrientedLimb(
      ctx,
      thigh,
      knee,
      36 * u,
      28 * u,
      pal.red,
      pal.outline,
      pal.outlineWidth,
      thighB.dir,
      14 * u,
      4 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 26 * u, 26 * u, pal.red);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      30 * u,
      17 * u,
      pal.red,
      pal.outline,
      pal.outlineWidth,
      shinB.dir,
      8 * u,
      4 * u,
    );
    const fVec = subPt(toe, foot);
    const fl = lenPt(fVec);
    const fDir = fl > 10 * u ? normPt(fVec, tFwd) : tFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 14 * u, 54 * u) : 54 * u;
    const heel = addPt(foot, mulPt(fDir, -24 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -18 * u)),
        addPt(tip, mulPt(fPerp, -11 * u)),
        addPt(tip, mulPt(fPerp, 11 * u)),
        addPt(heel, mulPt(fPerp, 18 * u)),
      ],
      pal.dark,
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
    const upper = boneBasis(sh, elb, tFwd);
    const fore = boneBasis(elb, hand, upper.dir);
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      30 * u,
      19 * u,
      pal.red,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
      14 * u,
      4 * u,
    );
    drawEllipse(ctx, elb.x, elb.y, 19 * u, 19 * u, pal.gold);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      21 * u,
      18 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const handDir = tl > 6 * u ? normPt(tv, fore.dir) : fore.dir;
    const fistEnd =
      tl > 6 * u
        ? addPt(hand, mulPt(handDir, Math.min(tl, 38 * u)))
        : addPt(hand, mulPt(fore.dir, 22 * u));
    drawOrientedLimb(
      ctx,
      hand,
      fistEnd,
      29 * u,
      25 * u,
      pal.dark,
      pal.outline,
      pal.outlineWidth,
      handDir,
      6 * u,
      10 * u,
    );
  };

  const drawBodyAndHead = () => {
    const hipBase = addPt(torsoBase, mulPt(tUp, -40 * u));
    // Blocky crimson pelvis anchored to waist & hip joints (NOT root-locked pelvis[0])
    drawPoly(
      ctx,
      [
        basisPt(waist, tFwd, tUp, -46 * u, -8 * u),
        basisPt(waist, tFwd, tUp, 46 * u, -8 * u),
        basisPt(hipBase, tFwd, tUp, 44 * u, 0),
        basisPt(hipBase, tFwd, tUp, -48 * u, 0),
      ],
      pal.red,
      pal.outline,
      pal.outlineWidth,
    );
    // Broad heroic tapered crimson torso
    drawPoly(
      ctx,
      [
        basisPt(neck, tFwd, tUp, -80 * u, 2 * u),
        basisPt(neck, tFwd, tUp, 70 * u, -6 * u),
        basisPt(waist, tFwd, tUp, 48 * u, -6 * u),
        basisPt(waist, tFwd, tUp, -48 * u, -6 * u),
      ],
      pal.red,
      pal.outline,
      pal.outlineWidth,
    );
    // Amber-gold neck
    drawOrientedLimb(
      ctx,
      neck,
      head,
      18 * u,
      16 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      hUp,
    );
    // Faceted amber-gold geometric head (NO face by design!)
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -22 * u, 10 * u),
        basisPt(head, hFwd, hUp, -18 * u, 58 * u),
        basisPt(head, hFwd, hUp, 12 * u, 74 * u),
        basisPt(head, hFwd, hUp, 36 * u, 56 * u),
        basisPt(head, hFwd, hUp, 34 * u, 16 * u),
        basisPt(head, hFwd, hUp, 14 * u, -8 * u),
      ],
      pal.gold,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const leftIsNear = !facingRight;
  if (!leftIsNear) {
    drawLeg(lThigh, lKnee, lFoot, lToe);
    drawArm(lSh, lElb, lHand, lTip);
    drawBodyAndHead();
    drawLeg(rThigh, rKnee, rFoot, rToe);
    drawArm(rSh, rElb, rHand, rTip);
  } else {
    drawLeg(rThigh, rKnee, rFoot, rToe);
    drawArm(rSh, rElb, rHand, rTip);
    drawBodyAndHead();
    drawLeg(lThigh, lKnee, lFoot, lToe);
    drawArm(lSh, lElb, lHand, lTip);
  }
}

/**
 * DRAGON KING (0x47) — Stylized minimalist idle aligned to real joints.
 * Iconic prototype fighter mannequin matching Smash Remix idle.png:
 * super clean crimson-red blocky torso/thighs/shins/upper arms, bold
 * amber-gold neck, forearms, and faceless geometric head, dark charcoal
 * chunky fists and shoes.
 */
export function drawDragonKingPolygons(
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
  if (taunting) {
    const pulse = (Math.sin(actionFrameCounter * 0.3) + 1) * 0.05;
    ctx.translate(posX, centerY);
    ctx.scale(1 + pulse, 1 + pulse);
    ctx.translate(-posX, -centerY);
  }

  const isMountain = backgroundTheme === "mountain";
  const isAutumn = backgroundTheme === "autumn";

  const baseRed = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#ff0000";
  const baseGold = isMountain ? "#fbbf24" : isAutumn ? "#f59e0b" : "#fb9903";
  const baseDark = isMountain ? "#1e293b" : isAutumn ? "#292524" : "#242424";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(15, 23, 42, 0.72)";

  const alpha = isRoll ? 0.45 : 1;
  let red = resolveColor(baseRed, isOpponent, alpha);
  let gold = resolveColor(baseGold, isOpponent, alpha);
  const dark = resolveColor(baseDark, isOpponent, alpha);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 15) % 360;
    red = resolveColor(`hsl(${hue}, 90%, 50%)`, isOpponent);
    gold = resolveColor(`hsl(${(hue + 45) % 360}, 95%, 52%)`, isOpponent);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    DRAGON_KING_TRUE_HEIGHT,
    0x47,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawDragonKingAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        red,
        gold,
        dark,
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

  const pelvis = jointPt(rig, 0);
  const waist = jointPt(rig, 1);
  const lSh = jointPt(rig, 2);
  const lElb = jointPt(rig, 3);
  const lHand = jointPt(rig, 4);
  const lTip = jointPt(rig, 5);
  const neck = jointPt(rig, 6);
  const head = jointPt(rig, 7);
  const rSh = jointPt(rig, 8);
  const rElb = jointPt(rig, 9);
  const rHand = jointPt(rig, 10);
  const rTip = jointPt(rig, 11);

  // Note: Dragon King joint indices 13/18 are upper-thigh roots, 14/19 are knees.
  const drawLeg = (
    thighI: number,
    kneeI: number,
    footI: number,
    toeI: number,
  ) => {
    const thigh = jointPt(rig, thighI);
    const knee = jointPt(rig, kneeI);
    const foot = jointPt(rig, footI);
    const toe = jointPt(rig, toeI);
    // Bold angular crimson thigh
    drawOrientedLimb(
      ctx,
      thigh,
      knee,
      36 * u,
      28 * u,
      red,
      outline,
      outlineWidth,
      undefined,
      14 * u,
      4 * u,
    );
    // Bold angular crimson shin
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      30 * u,
      16 * u,
      red,
      outline,
      outlineWidth,
      undefined,
      8 * u,
      6 * u,
    );
    // Chunky dark charcoal shoe
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -24, 18),
        offsetPt(rig, foot, 20, 14),
        { x: toe.x + dir * 12 * u, y: Math.min(y, toe.y + 4 * u) },
        { x: foot.x - dir * 32 * u, y: Math.min(y, toe.y + 2 * u) },
      ],
      dark,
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
    // Crimson shoulder / upper arm
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      30 * u,
      18 * u,
      red,
      outline,
      outlineWidth,
      undefined,
      16 * u,
      4 * u,
    );
    // Amber-gold forearm
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      21 * u,
      18 * u,
      gold,
      outline,
      outlineWidth,
    );
    // Chunky dark charcoal boxy fist
    drawOrientedLimb(
      ctx,
      hand,
      tip,
      30 * u,
      26 * u,
      dark,
      outline,
      outlineWidth,
      undefined,
      6 * u,
      10 * u,
    );
  };

  const drawBodyAndHead = () => {
    // Blocky crimson pelvis
    drawPoly(
      ctx,
      [
        offsetPt(rig, waist, -46, -24),
        offsetPt(rig, waist, 46, -24),
        offsetPt(rig, pelvis, 44, -68),
        offsetPt(rig, pelvis, -52, -62),
      ],
      red,
      outline,
      outlineWidth,
    );
    // Broad heroic tapered crimson torso
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -84, 2),
        offsetPt(rig, neck, 72, -10),
        offsetPt(rig, waist, 48, -18),
        offsetPt(rig, waist, -48, -18),
      ],
      red,
      outline,
      outlineWidth,
    );
    // Amber-gold neck
    drawOrientedLimb(
      ctx,
      offsetPt(rig, neck, 0, -4),
      offsetPt(rig, head, 4, -8),
      18 * u,
      16 * u,
      gold,
      outline,
      outlineWidth,
    );
    // Iconic faceted amber-gold geometric head (NO face by design!)
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -22, 10),
        offsetPt(rig, head, -18, 58),
        offsetPt(rig, head, 12, 74),
        offsetPt(rig, head, 36, 56),
        offsetPt(rig, head, 34, 16),
        offsetPt(rig, head, 14, -8),
      ],
      gold,
      outline,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(13, 14, 15, 16);
      drawArm(lSh, lElb, lHand, lTip);
    },
    drawBodyAndHead,
    () => {
      drawLeg(18, 19, 20, 21);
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
