import type {
  CharacterSkeleton,
  Outlines,
} from "../../renderer/characters/skeletonPose.js";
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

const FOX_TRUE_HEIGHT = 516;

interface FoxPalette {
  fur: string;
  whiteFur: string;
  jacket: string;
  pants: string;
  boots: string;
  darkEar: string;
  belt: string;
  scouter: string;
  outline: string;
  outlineWidth: number;
}

function drawFoxHeldGun(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  dir: number,
  u: number,
  heldGun: Outlines,
  pal: FoxPalette,
): void {
  if (heldGun.length === 0) return;
  const barrel = heldGun[0];
  const grip = heldGun[1];
  if (grip && grip.length >= 3) {
    drawPoly(
      ctx,
      grip.map((p) => worldPt(ox, oy, dir, u, p.x, p.y)),
      pal.darkEar,
      pal.outline,
      pal.outlineWidth,
    );
  }
  if (barrel && barrel.length >= 4) {
    const pts = barrel.map((p) => worldPt(ox, oy, dir, u, p.x, p.y));
    drawPoly(ctx, pts, pal.pants, pal.outline, pal.outlineWidth);
    // Crisp glowing scouter-colored barrel strip matching Fox's minimalist palette
    const topMid = lerpPt(pts[0]!, pts[3]!, 0.35);
    const frontMid = lerpPt(pts[1]!, pts[2]!, 0.35);
    const stripA = lerpPt(topMid, frontMid, 0.14);
    const stripB = lerpPt(topMid, frontMid, 0.88);
    drawOrientedLimb(
      ctx,
      stripA,
      stripB,
      3.5 * u,
      3.5 * u,
      pal.scouter,
      undefined,
      0,
    );
  }
}

function drawFoxAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: FoxPalette,
  heldGun?: Outlines,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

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
  const tail1 = j(21);
  const tail2 = j(22);
  const tailTip = j(23);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  // Head basis: snout axis along head -> faceFront, ears perpendicular toward headTop.
  // In back air (0xd3), Fox's 3D head peeks toward the camera/shoulder (faceFront behind head),
  // which in 2D profile makes him look like he is facing the opposite direction doing a forward
  // kick. Keep his head and chest oriented toward his actual facing direction so it reads clearly
  // as a back air.
  const headLookVec = subPt(faceFront, head);
  let headFwd: JointPoint;
  let headUp: JointPoint;
  if (actionStateId === 0xd3) {
    headUp = normPt(subPt(headTop, head), worldUp);
    const rawFwd = perpPt(headUp);
    headFwd = dotPt(rawFwd, worldFwd) >= 0 ? rawFwd : mulPt(rawFwd, -1);
  } else {
    headFwd = normPt(headLookVec, worldFwd);
    const rawHeadPerp = perpPt(headFwd);
    headUp =
      dotPt(rawHeadPerp, subPt(headTop, head)) >= 0
        ? rawHeadPerp
        : mulPt(rawHeadPerp, -1);
  }

  // Torso basis: spine axis pelvis -> neck, front facing same side as headFwd.
  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const torsoRight = perpPt(torsoUp);
  const torsoFwdSign = dotPt(headFwd, torsoRight) >= -0.05 ? 1 : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  const drawTail = () => {
    const tAxis1 = boneBasis(tail1, tail2, mulPt(torsoFwd, -1));
    const tAxis2 = boneBasis(tail2, tailTip, tAxis1.dir);
    const totalTailLen = tAxis1.length + tAxis2.length;
    const isSweepingTail = actionStateId === 0xc9;
    const baseW = (isSweepingTail ? 24 : 20) * u;
    const midW = isSweepingTail
      ? Math.max(38 * u, Math.min(54 * u, totalTailLen * 0.14))
      : 32 * u;
    const tipSplit = lerpPt(tail2, tailTip, 0.45);
    const tipW = midW * 0.72;

    const n1 = tAxis1.normal;
    const n2 = tAxis2.normal;
    const alignedN2 = dotPt(n1, n2) >= 0 ? n2 : mulPt(n2, -1);

    drawPoly(
      ctx,
      [
        addPt(tail1, mulPt(n1, -baseW)),
        addPt(tail2, mulPt(alignedN2, -midW)),
        addPt(tipSplit, mulPt(alignedN2, -tipW)),
        addPt(tipSplit, mulPt(alignedN2, tipW)),
        addPt(tail2, mulPt(alignedN2, midW)),
        addPt(tail1, mulPt(n1, baseW)),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        addPt(tipSplit, mulPt(alignedN2, -tipW)),
        tailTip,
        addPt(tipSplit, mulPt(alignedN2, tipW)),
      ],
      pal.whiteFur,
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
      25 * u,
      21 * u,
      pal.pants,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, knee.x, knee.y, 20 * u, 20 * u, pal.pants);

    // Bold purple boot along shin -> foot, flaring cleanly into a blunt boot toe
    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const rawBootDir = footLen > 14 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const bootReach =
      footLen > 14 * u ? Math.min(footLen + 8 * u, 88 * u) : 52 * u;
    const bootToeCenter = addPt(foot, mulPt(rawBootDir, bootReach));
    const bootPerp = perpPt(rawBootDir);
    const shinHalf = 21 * u;
    const toeHalf = 14 * u;
    // Draw boot shaft (knee -> foot)
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      shinHalf,
      19 * u,
      pal.boots,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
    );
    // Draw blunt angular boot foot (heel -> toe)
    const heelCenter = addPt(foot, mulPt(rawBootDir, -18 * u));
    drawPoly(
      ctx,
      [
        addPt(heelCenter, mulPt(bootPerp, -19 * u)),
        addPt(bootToeCenter, mulPt(bootPerp, -toeHalf)),
        addPt(bootToeCenter, mulPt(bootPerp, toeHalf)),
        addPt(heelCenter, mulPt(bootPerp, 19 * u)),
      ],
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
      15 * u,
      13.5 * u,
      pal.jacket,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 13 * u, 13 * u, pal.jacket);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      13.5 * u,
      12 * u,
      pal.jacket,
      pal.outline,
      pal.outlineWidth,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const gloveDir =
      tipLen > 6 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    const gloveCenter =
      tipLen > 6 * u
        ? addPt(hand, mulPt(gloveDir, Math.min(tipLen * 0.45, 16 * u)))
        : hand;
    drawOrientedEllipse(
      ctx,
      gloveCenter,
      Math.max(18 * u, Math.min(26 * u, 13 * u + tipLen * 0.2)),
      17 * u,
      gloveDir,
      pal.whiteFur,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const hipMid = midPt(lHip, rHip);
    const pelvisBot = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-18 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.75),
      ),
    );
    const chestTop = addPt(neck, mulPt(torsoUp, 4 * u));

    // Navy pants pelvis cap
    drawPoly(
      ctx,
      [
        basisPt(pelvis, torsoFwd, torsoUp, -46 * u, 4 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 48 * u, 4 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 46 * u, -6 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -44 * u, -6 * u),
      ],
      pal.pants,
      pal.outline,
      pal.outlineWidth,
    );

    // Purple jacket torso
    drawPoly(
      ctx,
      [
        basisPt(chestTop, torsoFwd, torsoUp, -50 * u, 0),
        basisPt(chestTop, torsoFwd, torsoUp, 52 * u, 0),
        basisPt(pelvis, torsoFwd, torsoUp, 50 * u, 4 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -46 * u, 4 * u),
      ],
      pal.jacket,
      pal.outline,
      pal.outlineWidth,
    );

    // White chest fur patch
    drawPoly(
      ctx,
      [
        basisPt(chestTop, torsoFwd, torsoUp, -8 * u, 0),
        basisPt(chestTop, torsoFwd, torsoUp, 36 * u, 0),
        basisPt(chestTop, torsoFwd, torsoUp, 28 * u, -46 * u),
        basisPt(chestTop, torsoFwd, torsoUp, -4 * u, -46 * u),
      ],
      pal.whiteFur,
    );

    // Belt
    drawPoly(
      ctx,
      [
        basisPt(pelvis, torsoFwd, torsoUp, -46 * u, 14 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 50 * u, 14 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 50 * u, -6 * u),
        basisPt(pelvis, torsoFwd, torsoUp, -46 * u, -6 * u),
      ],
      pal.belt,
    );
  };

  const drawHead = () => {
    const snoutLen = Math.max(108 * u, lenPt(headLookVec));
    const earH = 165 * u;

    // Back ear
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -30 * u, 52 * u),
        basisPt(head, headFwd, headUp, -56 * u, earH),
        basisPt(head, headFwd, headUp, 14 * u, 76 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -38 * u, 110 * u),
        basisPt(head, headFwd, headUp, -56 * u, earH),
        basisPt(head, headFwd, headUp, -10 * u, 114 * u),
      ],
      pal.darkEar,
    );

    // Front ear
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 4 * u, 60 * u),
        basisPt(head, headFwd, headUp, 40 * u, earH + 10 * u),
        basisPt(head, headFwd, headUp, 62 * u, 58 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 24 * u, 120 * u),
        basisPt(head, headFwd, headUp, 40 * u, earH + 10 * u),
        basisPt(head, headFwd, headUp, 50 * u, 112 * u),
      ],
      pal.darkEar,
    );

    // Angular Fox head & snout
    const noseTip = basisPt(head, headFwd, headUp, snoutLen, 0);
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -50 * u, 72 * u),
        basisPt(head, headFwd, headUp, 54 * u, 72 * u),
        noseTip,
        basisPt(head, headFwd, headUp, snoutLen - 52 * u, -26 * u),
        basisPt(head, headFwd, headUp, -50 * u, -10 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );

    // White cheek fur
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 28 * u, -2 * u),
        basisPt(head, headFwd, headUp, snoutLen - 8 * u, -2 * u),
        basisPt(head, headFwd, headUp, snoutLen - 48 * u, -24 * u),
      ],
      pal.whiteFur,
    );

    // Black nose tip
    drawEllipse(
      ctx,
      noseTip.x - headFwd.x * 4 * u,
      noseTip.y - headFwd.y * 4 * u,
      9 * u,
      9 * u,
      pal.darkEar,
    );

    // Cyan scouter visor
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 14 * u, 50 * u),
        basisPt(head, headFwd, headUp, 52 * u, 50 * u),
        basisPt(head, headFwd, headUp, 52 * u, 26 * u),
        basisPt(head, headFwd, headUp, 14 * u, 26 * u),
      ],
      pal.scouter,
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

  // In down tilt, sweep tail clearly in front so it reads at a glance.
  if (actionStateId !== 0xc9) drawTail();
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorso();
  drawHead();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  if (actionStateId === 0xc9) drawTail();
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
  if (heldGun) {
    drawFoxHeldGun(ctx, ox, oy, dir, u, heldGun, pal);
  }
}

export function drawFoxPolygons(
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
  heldGun?: Outlines,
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
  const baseFur = isMountainTheme
    ? "#fbbf24"
    : isAutumnTheme
      ? "#ea580c"
      : "#c8732a";
  const baseWhiteFur = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fffbeb"
      : "#f8fafc";
  const basePurpleJacket = isMountainTheme
    ? "#7c3aed"
    : isAutumnTheme
      ? "#7f1d1d"
      : "#7c3aed";
  const baseNavyPants = isMountainTheme
    ? "#1e1b4b"
    : isAutumnTheme
      ? "#292524"
      : "#1e3a5f";
  const basePurpleBoots = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#dc2626"
      : "#a855f7";
  const baseDarkEar = isMountainTheme
    ? "#1e1b4b"
    : isAutumnTheme
      ? "#1c1917"
      : "#18181b";
  const baseBelt = isMountainTheme
    ? "#4c1d95"
    : isAutumnTheme
      ? "#451a03"
      : "#3b1f6e";
  const baseScouter = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#f59e0b"
      : "#06b6d4";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let furColor = resolveColor(baseFur, isOpponent);
  let whiteFur = resolveColor(baseWhiteFur, isOpponent);
  let purpleJacket = resolveColor(basePurpleJacket, isOpponent);
  let navyPants = resolveColor(baseNavyPants, isOpponent);
  let purpleBoots = resolveColor(basePurpleBoots, isOpponent);
  let darkEar = resolveColor(baseDarkEar, isOpponent);
  let beltColor = resolveColor(baseBelt, isOpponent);
  let scouterColor = resolveColor(baseScouter, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    furColor = resolveColor(`hsl(${hue}, 70%, 50%)`, isOpponent);
    purpleJacket = resolveColor(
      `hsl(${(hue + 120) % 360}, 80%, 45%)`,
      isOpponent,
    );
    navyPants = resolveColor(`hsl(${(hue + 200) % 360}, 75%, 30%)`, isOpponent);
    purpleBoots = resolveColor(
      `hsl(${(hue + 120) % 360}, 80%, 60%)`,
      isOpponent,
    );
  } else if (isRoll) {
    furColor = resolveColor(baseFur, isOpponent, 0.45);
    whiteFur = resolveColor(baseWhiteFur, isOpponent, 0.45);
    purpleJacket = resolveColor(basePurpleJacket, isOpponent, 0.45);
    navyPants = resolveColor(baseNavyPants, isOpponent, 0.45);
    purpleBoots = resolveColor(basePurpleBoots, isOpponent, 0.45);
    darkEar = resolveColor(baseDarkEar, isOpponent, 0.45);
    beltColor = resolveColor(baseBelt, isOpponent, 0.45);
    scouterColor = resolveColor(baseScouter, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    FOX_TRUE_HEIGHT,
    0x01,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawFoxAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        fur: furColor,
        whiteFur,
        jacket: purpleJacket,
        pants: navyPants,
        boots: purpleBoots,
        darkEar,
        belt: beltColor,
        scouter: scouterColor,
        outline: outlineColor,
        outlineWidth,
      },
      heldGun,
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
  const neck = jointPt(rig, 1);
  const head = jointPt(rig, 2);
  const headTop = jointPt(rig, 3);
  const faceFront = jointPt(rig, 4);
  const tail1 = jointPt(rig, 21);
  const tail2 = jointPt(rig, 22);
  const tailTip = jointPt(rig, 23);
  const kneeY = y - 102 * u;

  const drawBoot = (footI: number) => {
    const f = jointPt(rig, footI);
    drawPoly(
      ctx,
      [
        { x: f.x - rig.dir * 24 * u, y: kneeY },
        { x: f.x + rig.dir * 28 * u, y: kneeY },
        { x: f.x + rig.dir * 56 * u, y },
        { x: f.x - rig.dir * 28 * u, y },
      ],
      purpleBoots,
      outlineColor,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Bushy Fox Tail sweeping along tail1 -> tail2 -> tailTip
    const tSplitX = tail2.x + (tailTip.x - tail2.x) * 0.4;
    const tSplitY = tail2.y + (tailTip.y - tail2.y) * 0.4;
    drawPoly(
      ctx,
      [
        offsetPt(rig, tail1, 0, -14),
        offsetPt(rig, tail2, 0, -24),
        { x: tSplitX, y: tSplitY + 18 * u },
        { x: tSplitX, y: tSplitY - 22 * u },
        offsetPt(rig, tail2, 0, 26),
        offsetPt(rig, tail1, 0, 20),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: tSplitX, y: tSplitY + 18 * u },
        tailTip,
        { x: tSplitX, y: tSplitY - 22 * u },
      ],
      whiteFur,
      outlineColor,
      outlineWidth,
    );

    // Back ear
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -34, 72),
        offsetPt(rig, head, -68, 198),
        offsetPt(rig, head, 12, 102),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -44, 138),
        offsetPt(rig, head, -68, 198),
        offsetPt(rig, head, -14, 142),
      ],
      darkEar,
    );

    // Dark navy pants
    drawPoly(
      ctx,
      [
        { x: pelvis.x - rig.dir * 52 * u, y: pelvis.y + 4 * u },
        { x: pelvis.x + rig.dir * 68 * u, y: pelvis.y + 4 * u },
        { x: pelvis.x + rig.dir * 92 * u, y: kneeY },
        { x: pelvis.x - rig.dir * 58 * u, y: kneeY },
      ],
      navyPants,
      outlineColor,
      outlineWidth,
    );

    // Purple jacket torso, white chest patch, belt
    drawPoly(
      ctx,
      [
        { x: neck.x - rig.dir * 62 * u, y: neck.y + 4 * u },
        { x: neck.x + rig.dir * 66 * u, y: neck.y + 4 * u },
        { x: pelvis.x + rig.dir * 68 * u, y: pelvis.y + 4 * u },
        { x: pelvis.x - rig.dir * 54 * u, y: pelvis.y + 4 * u },
      ],
      purpleJacket,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: neck.x - rig.dir * 10 * u, y: neck.y + 4 * u },
        { x: neck.x + rig.dir * 42 * u, y: neck.y + 4 * u },
        { x: neck.x + rig.dir * 34 * u, y: neck.y + 58 * u },
        { x: neck.x - rig.dir * 6 * u, y: neck.y + 58 * u },
      ],
      whiteFur,
    );
    drawPoly(
      ctx,
      [
        { x: pelvis.x - rig.dir * 54 * u, y: pelvis.y - 6 * u },
        { x: pelvis.x + rig.dir * 68 * u, y: pelvis.y - 6 * u },
        { x: pelvis.x + rig.dir * 68 * u, y: pelvis.y + 16 * u },
        { x: pelvis.x - rig.dir * 54 * u, y: pelvis.y + 16 * u },
      ],
      beltColor,
    );

    // Front ear
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -4, 86),
        offsetPt(rig, headTop, 10, 32),
        offsetPt(rig, head, 62, 86),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 32, 140),
        offsetPt(rig, headTop, 10, 32),
        offsetPt(rig, head, 64, 128),
      ],
      darkEar,
    );

    // Angular Fox head & snout, white cheek, black nose, cyan scouter
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -54, 92),
        offsetPt(rig, head, 56, 92),
        faceFront,
        offsetPt(rig, faceFront, -54, -22),
        offsetPt(rig, head, -54, 0),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 36, 4),
        offsetPt(rig, faceFront, -6, 0),
        offsetPt(rig, faceFront, -50, -24),
      ],
      whiteFur,
    );
    drawEllipse(
      ctx,
      faceFront.x - rig.dir * 4 * u,
      faceFront.y,
      10 * u * xs,
      10 * u,
      darkEar,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 16, 68),
        offsetPt(rig, head, 54, 68),
        offsetPt(rig, head, 54, 42),
        offsetPt(rig, head, 16, 42),
      ],
      scouterColor,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => drawBoot(15),
    drawBodyAndHead,
    () => drawBoot(19),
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
