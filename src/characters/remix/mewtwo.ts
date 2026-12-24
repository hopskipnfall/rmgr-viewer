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

const MEWTWO_TRUE_HEIGHT = 649;

interface MewtwoPalette {
  body: string;
  purple: string;
  eye: string;
  dark: string;
  outline: string;
  outlineWidth: number;
}

function drawMewtwoAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: MewtwoPalette,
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
  const tube1 = j(8);
  const tube2 = j(9);
  const tubeTip = j(10);
  const rSh = j(11);
  const rElb = j(12);
  const rHand = j(13);
  const rTip = j(14);
  const t1 = j(15);
  const t2 = j(16);
  const t3 = j(17);
  const t4 = j(18);
  const t5 = j(19);
  const lHip = j(20);
  const lKnee = j(21);
  const lFoot = j(23);
  const lToe = j(24);
  const rHip = j(25);
  const rKnee = j(26);
  const rFoot = j(28);
  const rToe = j(29);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const torsoAxis = boneBasis(pelvis, neck, worldUp);
  const torsoUp = torsoAxis.length > 30 * u ? torsoAxis.dir : worldUp;
  const torsoRight = perpPt(torsoUp);
  // Mewtwo's tube arches BEHIND the head, so (head - tube1) points roughly forward!
  const headTubeVec = subPt(head, tube1);
  const headAxis = boneBasis(neck, head, torsoUp);
  const headUp = headAxis.length > 18 * u ? headAxis.dir : torsoUp;
  const headRight = perpPt(headUp);
  const tubeProj = dotPt(headTubeVec, headRight);
  const tailProj = dotPt(subPt(t2, t1), torsoRight);
  const torsoFwdSign =
    actionStateId === 0xd3
      ? dotPt(worldFwd, torsoRight) >= 0
        ? 1
        : -1
      : Math.abs(tubeProj) >= 18 * u
        ? tubeProj >= 0
          ? 1
          : -1
        : Math.abs(tailProj) >= 24 * u
          ? tailProj <= 0
            ? 1
            : -1
          : dotPt(worldFwd, torsoRight) >= 0
            ? 1
            : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);
  const headFwd =
    Math.abs(tubeProj) >= 16 * u
      ? mulPt(headRight, tubeProj >= 0 ? 1 : -1)
      : mulPt(headRight, dotPt(torsoFwd, headRight) >= 0 ? 1 : -1);

  const drawRibbon = (
    pts: readonly JointPoint[],
    hws: readonly number[],
    fill: string,
  ) => {
    const sideA: JointPoint[] = [];
    const sideB: JointPoint[] = [];
    let prevN: JointPoint | null = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)]!;
      const b = pts[Math.min(pts.length - 1, i + 1)]!;
      let n = boneBasis(a, b, mulPt(torsoFwd, -1)).normal;
      if (prevN && dotPt(n, prevN) < 0) n = mulPt(n, -1);
      prevN = n;
      const hw = hws[i]! * u;
      sideA.push(addPt(pts[i]!, mulPt(n, hw)));
      sideB.push(addPt(pts[i]!, mulPt(n, -hw)));
    }
    drawPoly(
      ctx,
      [...sideA, ...sideB.reverse()],
      fill,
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
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      50 * u,
      34 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
      mulPt(torsoUp, -1),
    );
    drawEllipse(ctx, knee.x, knee.y, 32 * u, 32 * u, pal.body);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      25 * u,
      18 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    const fv = subPt(toe, foot);
    const fl = lenPt(fv);
    const footDir = fl > 12 * u ? normPt(fv, torsoFwd) : torsoFwd;
    const fPerp = perpPt(footDir);
    const heel = addPt(foot, mulPt(footDir, -20 * u));
    const tip = addPt(
      foot,
      mulPt(footDir, Math.max(46 * u, Math.min(82 * u, fl + 12 * u))),
    );
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -16 * u)),
        addPt(tip, mulPt(fPerp, -10 * u)),
        addPt(tip, mulPt(fPerp, 12 * u)),
        addPt(heel, mulPt(fPerp, 18 * u)),
      ],
      pal.body,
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
      20 * u,
      14 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 13 * u, 13 * u, pal.body);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      14 * u,
      16 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const hDir =
      tl > 6 * u ? normPt(tv, boneBasis(elb, hand, torsoFwd).dir) : torsoFwd;
    drawOrientedEllipse(
      ctx,
      addPt(hand, mulPt(hDir, Math.min(tl * 0.45, 22 * u))),
      Math.max(24 * u, Math.min(40 * u, 20 * u + tl * 0.25)),
      26 * u,
      hDir,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTail = () => {
    const isTailWhip =
      actionStateId === 0xc1 ||
      actionStateId === 0xc3 ||
      actionStateId === 0xc5 ||
      actionStateId === 0xc7 ||
      actionStateId === 0xc9 ||
      actionStateId === 0xd3 ||
      actionStateId === 0xd4;
    drawRibbon(
      [t1, t2, t3, t4, t5],
      isTailWhip ? [58, 52, 42, 30, 24] : [54, 46, 34, 24, 20],
      pal.purple,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(t1, torsoFwd, torsoUp, 18 * u, 4 * u),
      68 * u,
      54 * u,
      torsoFwd,
      pal.purple,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const chestMid = midPt(waist, neck);
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -66 * u, -8 * u),
        basisPt(neck, torsoFwd, torsoUp, 64 * u, -8 * u),
        basisPt(chestMid, torsoFwd, torsoUp, 44 * u, -24 * u),
        basisPt(chestMid, torsoFwd, torsoUp, -50 * u, -24 * u),
      ],
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    // Sleek lower pelvis cap connecting into purple tail base
    drawOrientedEllipse(
      ctx,
      pelvis,
      54 * u,
      46 * u,
      torsoUp,
      pal.purple,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    // Smooth curved neck tube behind skull
    drawRibbon(
      [basisPt(head, headFwd, headUp, -18 * u, 16 * u), tube1, tube2, tubeTip],
      [18, 17, 15, 13],
      pal.body,
    );
    // Neck column
    drawOrientedLimb(
      ctx,
      neck,
      head,
      22 * u,
      22 * u,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    // Twin rounded blunt cat ears
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -50 * u, 46 * u),
        basisPt(head, headFwd, headUp, -24 * u, 126 * u),
        basisPt(head, headFwd, headUp, 24 * u, 58 * u),
      ],
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -2 * u, 42 * u),
        basisPt(head, headFwd, headUp, 24 * u, 124 * u),
        basisPt(head, headFwd, headUp, 60 * u, 46 * u),
      ],
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    // Sleek feline Mewtwo head
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 22 * u, 14 * u),
      84 * u,
      78 * u,
      headFwd,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
    // Sharp glowing purple eye
    const ec = basisPt(head, headFwd, headUp, 64 * u, 18 * u);
    drawOrientedEllipse(
      ctx,
      ec,
      18 * u,
      26 * u,
      headUp,
      pal.eye,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(ec, headFwd, headUp, 7 * u, -2 * u),
      8 * u,
      13 * u,
      headUp,
      pal.dark,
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

  const tailInFront =
    actionStateId === 0xc9 ||
    actionStateId === 0xc1 ||
    actionStateId === 0xc3 ||
    actionStateId === 0xc5 ||
    actionStateId === 0xd4;
  if (!tailInFront) drawTail();
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorso();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawHead();
  if (tailInFront) drawTail();
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

/**
 * MEWTWO (0x39): Sleek pale-lilac psychic silhouette with round cat ears,
 * curved neck tube (`tube` joints 8..10), bold purple lower belly/tail (15..19),
 * three-bulb hands, and sleek digitigrade legs.
 */
export function drawMewtwoPolygons(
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

  const baseBody = isMountain ? "#e2e8f0" : isAutumn ? "#fef3c7" : "#f3ecf5";
  const basePurple = isMountain ? "#7c3aed" : isAutumn ? "#9d174d" : "#9c598e";
  const baseEye = isMountain ? "#38bdf8" : isAutumn ? "#dc2626" : "#a855f7";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(59, 7, 100, 0.55)";

  let bodyColor = resolveColor(baseBody, isOpponent);
  let purpleColor = resolveColor(basePurple, isOpponent);
  let eyeColor = resolveColor(baseEye, isOpponent);
  const darkColor = resolveColor("#18181b", isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    purpleColor = resolveColor(`hsl(${hue}, 70%, 50%)`, isOpponent);
    eyeColor = resolveColor(`hsl(${(hue + 120) % 360}, 90%, 60%)`, isOpponent);
  } else if (isRoll) {
    bodyColor = resolveColor(baseBody, isOpponent, 0.45);
    purpleColor = resolveColor(basePurple, isOpponent, 0.45);
    eyeColor = resolveColor(baseEye, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    MEWTWO_TRUE_HEIGHT,
    0x39,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawMewtwoAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        body: bodyColor,
        purple: purpleColor,
        eye: eyeColor,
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
  const tube1 = jointPt(rig, 8);
  const tube2 = jointPt(rig, 9);
  const tubeTip = jointPt(rig, 10);
  const rSh = jointPt(rig, 11);
  const rElb = jointPt(rig, 12);
  const rHand = jointPt(rig, 13);
  const rTip = jointPt(rig, 14);
  const t1 = jointPt(rig, 15);
  const t2 = jointPt(rig, 16);
  const t3 = jointPt(rig, 17);
  const t4 = jointPt(rig, 18);
  const t5 = jointPt(rig, 19);
  const lHip = jointPt(rig, 20);
  const lKnee = jointPt(rig, 21);
  const lFoot = jointPt(rig, 23);
  const lToe = jointPt(rig, 24);
  const rHip = jointPt(rig, 25);
  const rKnee = jointPt(rig, 26);
  const rFoot = jointPt(rig, 28);
  const rToe = jointPt(rig, 29);

  const drawRibbon = (
    pts: readonly JointPoint[],
    hws: readonly number[],
    fill: string,
  ) => {
    const sideA: JointPoint[] = [];
    const sideB: JointPoint[] = [];
    let prevN: JointPoint | null = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)]!;
      const b = pts[Math.min(pts.length - 1, i + 1)]!;
      let n = boneBasis(a, b).normal;
      if (prevN && dotPt(n, prevN) < 0) n = mulPt(n, -1);
      prevN = n;
      const hw = hws[i]! * u;
      sideA.push(addPt(pts[i]!, mulPt(n, hw)));
      sideB.push(addPt(pts[i]!, mulPt(n, -hw)));
    }
    drawPoly(
      ctx,
      [...sideA, ...sideB.reverse()],
      fill,
      outlineColor,
      outlineWidth,
    );
  };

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
      54 * u * xs,
      36 * u * xs,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      26 * u * xs,
      19 * u * xs,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: foot.x - dir * 18 * u, y: y - 1 * u },
        { x: toe.x + dir * 16 * u, y: y - 1 * u },
        { x: foot.x + dir * 24 * u, y: foot.y - 14 * u },
        { x: foot.x - dir * 16 * u, y: foot.y - 8 * u },
      ],
      bodyColor,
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
      20 * u * xs,
      13 * u * xs,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      13 * u * xs,
      17 * u * xs,
      bodyColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) / 2,
      (hand.y + tip.y) / 2,
      28 * u * xs,
      38 * u,
      bodyColor,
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
      // Smoothly tapered sweeping purple tail following 15..19
      drawRibbon([t1, t2, t3, t4, t5], [56, 48, 34, 24, 20], purpleColor);
      drawEllipse(
        ctx,
        t1.x + dir * 24 * u,
        t1.y - 6 * u,
        74 * u * xs,
        58 * u,
        purpleColor,
        outlineColor,
        outlineWidth,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -76, -32),
          offsetPt(rig, neck, 72, -32),
          offsetPt(rig, waist, 44, -22),
          offsetPt(rig, waist, -54, -22),
        ],
        bodyColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      drawLeg(rHip, rKnee, rFoot, rToe);
      drawArm(rSh, rElb, rHand, rTip);
    },
  );

  // Uniform smooth curved neck tube arching from skull -> tube1 -> tube2 -> tube_tip
  drawRibbon(
    [offsetPt(rig, head, -16, 20), tube1, tube2, tubeTip],
    [18, 17, 15, 13],
    bodyColor,
  );

  // Sleek neck column
  drawOrientedLimb(
    ctx,
    neck,
    offsetPt(rig, head, 0, -10),
    24 * u * xs,
    24 * u * xs,
    bodyColor,
    outlineColor,
    outlineWidth,
  );

  // Twin rounded blunt cat ears reaching true height
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -52, 136),
      offsetPt(rig, head, -22, 214),
      offsetPt(rig, head, 26, 146),
    ],
    bodyColor,
    outlineColor,
    outlineWidth,
  );
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -2, 128),
      offsetPt(rig, head, 24, 210),
      offsetPt(rig, head, 64, 128),
    ],
    bodyColor,
    outlineColor,
    outlineWidth,
  );

  // Sleek feline Mewtwo head
  drawEllipse(
    ctx,
    head.x + dir * 24 * u,
    head.y - 68 * u,
    92 * u * xs,
    98 * u,
    bodyColor,
    outlineColor,
    outlineWidth,
    -0.28 * dir,
  );

  // Sharp glowing purple eye
  if (rig.absDir > 0.15) {
    drawEllipse(
      ctx,
      head.x + dir * 74 * u,
      head.y - 62 * u,
      20 * u * xs,
      28 * u,
      eyeColor,
      outlineColor,
      outlineWidth,
      -0.2 * dir,
    );
    drawEllipse(
      ctx,
      head.x + dir * 82 * u,
      head.y - 60 * u,
      8 * u * xs,
      14 * u,
      darkColor,
    );
  }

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
