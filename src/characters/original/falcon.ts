import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
import {
  drawEllipse,
  drawOrderedSides,
  drawPoly,
  jointPt,
  makeJointRig,
  offsetPt,
  type JointPoint,
} from "./jointDraw.js";

const FALCON_TRUE_HEIGHT = 593;

interface FalconPalette {
  suit: string;
  gold: string;
  white: string;
  skin: string;
  helmet: string;
  scarf: string;
  outline: string;
  outlineWidth: number;
}

function subPt(a: JointPoint, b: JointPoint): JointPoint {
  return { x: a.x - b.x, y: a.y - b.y };
}
function addPt(a: JointPoint, b: JointPoint): JointPoint {
  return { x: a.x + b.x, y: a.y + b.y };
}
function mulPt(v: JointPoint, s: number): JointPoint {
  return { x: v.x * s, y: v.y * s };
}
function dotPt(a: JointPoint, b: JointPoint): number {
  return a.x * b.x + a.y * b.y;
}
function lenPt(v: JointPoint): number {
  return Math.hypot(v.x, v.y);
}
function normPt(v: JointPoint, fallback: JointPoint): JointPoint {
  const l = Math.hypot(v.x, v.y);
  return l > 1e-4 ? { x: v.x / l, y: v.y / l } : fallback;
}
function perpPt(v: JointPoint): JointPoint {
  return { x: -v.y, y: v.x };
}
function basisPt(
  origin: JointPoint,
  fwd: JointPoint,
  up: JointPoint,
  along: number,
  across: number,
): JointPoint {
  return {
    x: origin.x + fwd.x * along + up.x * across,
    y: origin.y + fwd.y * along + up.y * across,
  };
}

/**
 * Draws any of Captain Falcon's 26 attack poses directly from skeleton joints
 * using local 2D bases so horizontal, inverted, split, and backward-facing moves
 * stay bold, connected, and readable while preserving the minimalist Falcon style.
 */
function drawFalconAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: FalconPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return { x: ox + dir * jt.x * u, y: oy - jt.y * u };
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

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const torsoRight = perpPt(torsoUp);
  const rawHeadLook = subPt(faceFront, head);
  const torsoFwdSign =
    actionStateId === 0xd3
      ? facingRight
        ? 1
        : -1
      : dotPt(rawHeadLook, torsoRight) >= -0.05 * lenPt(rawHeadLook)
        ? 1
        : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  const headUp = normPt(subPt(headTop, head), torsoUp);
  const headFwdRaw = subPt(
    rawHeadLook,
    mulPt(headUp, dotPt(rawHeadLook, headUp)),
  );
  const headFwd =
    lenPt(headFwdRaw) > 6 * u ? normPt(headFwdRaw, torsoFwd) : torsoFwd;

  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const thighDir = normPt(subPt(knee, hip), mulPt(torsoUp, -1));
    const thighN = perpPt(thighDir);

    const shinVec = subPt(foot, knee);
    const shinDir = normPt(shinVec, thighDir);
    const shinN = perpPt(shinDir);

    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const footDir =
      footLen > 12 * u
        ? normPt(
            subPt(footVec, mulPt(shinDir, dotPt(footVec, shinDir) * 0.45)),
            torsoFwd,
          )
        : torsoFwd;
    const footN = dotPt(footDir, shinN) >= 0 ? shinN : mulPt(shinN, -1);

    drawPoly(
      ctx,
      [
        addPt(hip, mulPt(thighN, -28 * u)),
        addPt(hip, mulPt(thighN, 28 * u)),
        addPt(knee, mulPt(thighN, 25 * u)),
        addPt(knee, mulPt(thighN, -25 * u)),
      ],
      pal.suit,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, knee.x, knee.y, 24 * u, 24 * u, pal.suit);

    const cuffLen = Math.min(34 * u, Math.max(22 * u, lenPt(shinVec) * 0.2));
    const cuffStart = addPt(knee, mulPt(shinDir, -4 * u));
    const cuffEnd = addPt(knee, mulPt(shinDir, cuffLen));

    const bootTopHW = 25 * u;
    const bootHeel = addPt(
      addPt(foot, mulPt(footN, -24 * u)),
      mulPt(shinDir, 5 * u),
    );
    const toeReach = Math.max(54 * u, Math.min(82 * u, footLen + 14 * u));
    const bootToe = addPt(
      addPt(foot, mulPt(footN, toeReach)),
      mulPt(shinDir, 5 * u),
    );
    const soleToe =
      footLen > 18 * u ? addPt(toe, mulPt(shinDir, 5 * u)) : bootToe;

    const toeSpread = Math.abs(dotPt(subPt(soleToe, bootHeel), shinN));
    if (toeSpread < 44 * u) {
      const fDir = dotPt(footDir, shinN) >= 0 ? shinN : mulPt(shinN, -1);
      const heel = addPt(
        addPt(foot, mulPt(fDir, -24 * u)),
        mulPt(shinDir, 5 * u),
      );
      const tip = addPt(
        addPt(foot, mulPt(fDir, 46 * u)),
        mulPt(shinDir, 5 * u),
      );
      drawPoly(
        ctx,
        [
          addPt(cuffEnd, mulPt(fDir, -bootTopHW)),
          addPt(cuffEnd, mulPt(fDir, bootTopHW)),
          tip,
          heel,
        ],
        pal.white,
        pal.outline,
        pal.outlineWidth,
      );
    } else {
      const bootPts =
        dotPt(footDir, shinN) >= 0
          ? [
              addPt(cuffEnd, mulPt(shinN, -bootTopHW)),
              addPt(cuffEnd, mulPt(shinN, bootTopHW)),
              soleToe,
              bootHeel,
            ]
          : [
              addPt(cuffEnd, mulPt(shinN, bootTopHW)),
              addPt(cuffEnd, mulPt(shinN, -bootTopHW)),
              soleToe,
              bootHeel,
            ];
      drawPoly(ctx, bootPts, pal.white, pal.outline, pal.outlineWidth);
    }

    const cuffHW = 29 * u;
    drawPoly(
      ctx,
      [
        addPt(cuffStart, mulPt(shinN, -cuffHW)),
        addPt(cuffStart, mulPt(shinN, cuffHW)),
        addPt(cuffEnd, mulPt(shinN, cuffHW * 0.94)),
        addPt(cuffEnd, mulPt(shinN, -cuffHW * 0.94)),
      ],
      pal.gold,
      pal.outline,
      0.9,
    );
  };

  const drawArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
  ) => {
    const uDir = normPt(subPt(elb, sh), torsoFwd);
    const uN = perpPt(uDir);
    const fDir = normPt(subPt(hand, elb), uDir);
    const fN = perpPt(fDir);

    drawPoly(
      ctx,
      [
        addPt(sh, mulPt(uN, -17 * u)),
        addPt(sh, mulPt(uN, 17 * u)),
        addPt(elb, mulPt(uN, 15.5 * u)),
        addPt(elb, mulPt(uN, -15.5 * u)),
      ],
      pal.suit,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 15.5 * u, 15.5 * u, pal.suit);

    drawPoly(
      ctx,
      [
        addPt(elb, mulPt(fN, -15.5 * u)),
        addPt(elb, mulPt(fN, 15.5 * u)),
        addPt(hand, mulPt(fN, 14 * u)),
        addPt(hand, mulPt(fN, -14 * u)),
      ],
      pal.suit,
      pal.outline,
      pal.outlineWidth,
    );

    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const gloveDir = tipLen > 6 * u ? normPt(tipVec, fDir) : fDir;
    const gloveCenter =
      tipLen > 6 * u
        ? addPt(hand, mulPt(gloveDir, Math.min(tipLen * 0.5, 22 * u)))
        : hand;
    const rx =
      actionStateId === 0xd3 && tipLen > 50 * u
        ? 34 * u
        : Math.max(25 * u, Math.min(34 * u, 16 * u + tipLen * 0.25));
    const ry = actionStateId === 0xd3 && tipLen > 50 * u ? 28 * u : 23 * u;
    const angle = Math.atan2(gloveDir.y, gloveDir.x);
    drawEllipse(
      ctx,
      gloveCenter.x,
      gloveCenter.y,
      rx,
      ry,
      pal.white,
      pal.outline,
      pal.outlineWidth,
      angle,
    );
  };

  const drawScarf = () => {
    let sBack = normPt(
      addPt(mulPt(torsoFwd, -0.94), mulPt(torsoUp, 0.34)),
      mulPt(worldFwd, -1),
    );
    let sUp = normPt(perpPt(sBack), torsoUp);
    if (dotPt(sUp, torsoUp) < 0) sUp = mulPt(sUp, -1);

    if (actionStateId === 0xc0) {
      sBack = mulPt(worldFwd, -1);
      sUp = worldUp;
    } else if (actionStateId === 0xd4) {
      sBack = normPt(
        addPt(mulPt(worldFwd, -0.82), { x: 0, y: 0.57 }),
        mulPt(worldFwd, -1),
      );
      sUp = worldUp;
    } else if (actionStateId === 0x50) {
      sBack = normPt(
        addPt(mulPt(worldFwd, -0.9), { x: 0, y: -0.44 }),
        mulPt(worldFwd, -1),
      );
      sUp = worldUp;
    } else if (actionStateId === 0xd5) {
      sBack = normPt(addPt(mulPt(worldFwd, -0.7), { x: 0, y: -0.7 }), worldUp);
      sUp = perpPt(sBack);
      if (dotPt(sUp, torsoUp) < 0) sUp = mulPt(sUp, -1);
    } else if (actionStateId === 0xd3) {
      sBack = normPt(
        addPt(mulPt(worldFwd, 0.72), mulPt(worldUp, 0.69)),
        worldFwd,
      );
      sUp = worldUp;
    } else if (actionStateId === 0xc7) {
      sBack = normPt(
        addPt(mulPt(worldFwd, -0.95), { x: 0, y: 0.3 }),
        mulPt(worldFwd, -1),
      );
      sUp = worldUp;
    }

    const anchor = basisPt(neck, sBack, sUp, 8 * u, 2 * u);
    drawPoly(
      ctx,
      [
        basisPt(anchor, sBack, sUp, 0, -10 * u),
        basisPt(anchor, sBack, sUp, 78 * u, 4 * u),
        basisPt(anchor, sBack, sUp, 152 * u, -24 * u),
        basisPt(anchor, sBack, sUp, 124 * u, 2 * u),
        basisPt(anchor, sBack, sUp, 166 * u, 24 * u),
        basisPt(anchor, sBack, sUp, 68 * u, 28 * u),
        basisPt(anchor, sBack, sUp, -4 * u, 16 * u),
      ],
      pal.scarf,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const hipMid = { x: (lHip.x + rHip.x) / 2, y: (lHip.y + rHip.y) / 2 };
    const pelvisBottom = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-18 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.85),
      ),
    );
    const chestTop = addPt(neck, mulPt(torsoUp, -6 * u));

    const waistHW = 50 * u;
    const chestHW = 56 * u;
    drawPoly(
      ctx,
      [
        basisPt(pelvisBottom, torsoFwd, torsoUp, -waistHW, 0),
        basisPt(chestTop, torsoFwd, torsoUp, -chestHW, 0),
        basisPt(chestTop, torsoFwd, torsoUp, chestHW, 0),
        basisPt(pelvisBottom, torsoFwd, torsoUp, waistHW, 0),
      ],
      pal.suit,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(pelvisBottom, torsoFwd, torsoUp, -(waistHW + 2 * u), 22 * u),
        basisPt(pelvisBottom, torsoFwd, torsoUp, waistHW + 2 * u, 22 * u),
        basisPt(pelvisBottom, torsoFwd, torsoUp, waistHW, -4 * u),
        basisPt(pelvisBottom, torsoFwd, torsoUp, -waistHW, -4 * u),
      ],
      pal.gold,
    );
    drawPoly(
      ctx,
      [
        basisPt(chestTop, torsoFwd, torsoUp, -20 * u, 0),
        basisPt(chestTop, torsoFwd, torsoUp, 2 * u, 0),
        basisPt(pelvisBottom, torsoFwd, torsoUp, 32 * u, 22 * u),
        basisPt(pelvisBottom, torsoFwd, torsoUp, 12 * u, 22 * u),
      ],
      pal.white,
    );
  };

  const drawPauldronAt = (shoulder: JointPoint) => {
    drawPoly(
      ctx,
      [
        basisPt(shoulder, torsoFwd, torsoUp, -30 * u, 22 * u),
        basisPt(shoulder, torsoFwd, torsoUp, 36 * u, 16 * u),
        basisPt(shoulder, torsoFwd, torsoUp, 28 * u, -18 * u),
        basisPt(shoulder, torsoFwd, torsoUp, -24 * u, -16 * u),
      ],
      pal.gold,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    const hTopDist = Math.max(66 * u, dotPt(subPt(headTop, head), headUp));
    const hFaceDist = Math.max(52 * u, dotPt(subPt(faceFront, head), headFwd));

    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -46 * u, -4 * u),
        basisPt(head, headFwd, headUp, -36 * u, hTopDist * 0.68),
        basisPt(head, headFwd, headUp, 0, hTopDist),
        basisPt(head, headFwd, headUp, hFaceDist, hTopDist * 0.24),
        basisPt(head, headFwd, headUp, 16 * u, -18 * u),
      ],
      pal.helmet,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -4 * u, 0),
        basisPt(head, headFwd, headUp, 40 * u, 2 * u),
        basisPt(head, headFwd, headUp, 34 * u, -24 * u),
        basisPt(head, headFwd, headUp, -2 * u, -22 * u),
      ],
      pal.skin,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 10 * u, hTopDist * 0.42),
        basisPt(head, headFwd, headUp, hFaceDist, hTopDist * 0.22),
        basisPt(head, headFwd, headUp, 44 * u, 6 * u),
        basisPt(head, headFwd, headUp, 14 * u, 10 * u),
      ],
      pal.white,
      pal.outline,
      0.8,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 44 * u, hTopDist * 0.64),
        basisPt(head, headFwd, headUp, -14 * u, hTopDist * 0.98),
        basisPt(head, headFwd, headUp, -22 * u, hTopDist * 0.62),
        basisPt(head, headFwd, headUp, 12 * u, hTopDist * 0.56),
      ],
      pal.gold,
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

  drawScarf();
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorso();
  drawHead();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawPauldronAt(nearArm.sh);
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

export function drawFalconPolygons(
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
  const baseSuit = isMountainTheme
    ? "#4338ca"
    : isAutumnTheme
      ? "#4a044e"
      : "#1e293b";
  const baseGold = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#f59e0b"
      : "#fbbf24";
  const baseWhite = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fffbeb"
      : "#f8fafc";
  const baseSkin = isMountainTheme
    ? "#fce7f3"
    : isAutumnTheme
      ? "#fed7aa"
      : "#fed7aa";
  const baseHelmet = isMountainTheme
    ? "#312e81"
    : isAutumnTheme
      ? "#991b1b"
      : "#1e3a8a";
  const baseScarf = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#f97316"
      : "#fbbf24";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let suitColor = resolveColor(baseSuit, isOpponent);
  let goldColor = resolveColor(baseGold, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let helmetColor = resolveColor(baseHelmet, isOpponent);
  let scarfColor = resolveColor(baseScarf, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    suitColor = resolveColor(`hsl(${hue}, 80%, 45%)`, isOpponent);
    goldColor = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 55%)`, isOpponent);
    helmetColor = resolveColor(
      `hsl(${(hue + 20) % 360}, 85%, 40%)`,
      isOpponent,
    );
    scarfColor = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 55%)`, isOpponent);
  } else if (isRoll) {
    suitColor = resolveColor(baseSuit, isOpponent, 0.45);
    goldColor = resolveColor(baseGold, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
    skinColor = resolveColor(baseSkin, isOpponent, 0.45);
    helmetColor = resolveColor(baseHelmet, isOpponent, 0.45);
    scarfColor = resolveColor(baseScarf, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    FALCON_TRUE_HEIGHT,
    0x07,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawFalconAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        suit: suitColor,
        gold: goldColor,
        white: whiteColor,
        skin: skinColor,
        helmet: helmetColor,
        scarf: scarfColor,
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
  const head = jointPt(rig, 2);
  const headTop = jointPt(rig, 3);
  const faceFront = jointPt(rig, 4);
  const lHand = jointPt(rig, 7);
  const lTip = jointPt(rig, 8);
  const rHand = jointPt(rig, 11);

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
    drawPoly(
      ctx,
      [
        offsetPt(rig, hip, -26, 0),
        offsetPt(rig, hip, 28, 0),
        offsetPt(rig, knee, 30, 0),
        offsetPt(rig, knee, -26, 0),
      ],
      suitColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -28, 0),
        offsetPt(rig, knee, 30, 0),
        offsetPt(rig, knee, 26, -34),
        offsetPt(rig, knee, -24, -34),
      ],
      goldColor,
    );
    const toeOffset = Math.min(
      Math.max(0, (toe.x - foot.x) * (dir >= 0 ? 1 : -1)) + 8 * u,
      76 * u,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, knee, -24, -34),
        offsetPt(rig, knee, 26, -34),
        { x: foot.x + dir * (toeOffset / u) * u, y },
        { x: foot.x - dir * 30 * u, y },
      ],
      whiteColor,
      outlineColor,
      outlineWidth,
    );
  };

  // Flowing yellow scarf behind neck
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -18, -6),
      offsetPt(rig, neck, -92, 6),
      offsetPt(rig, neck, -168, -28),
      offsetPt(rig, neck, -138, -4),
      offsetPt(rig, neck, -178, 22),
      offsetPt(rig, neck, -80, 30),
      offsetPt(rig, neck, -8, 18),
    ],
    scarfColor,
    outlineColor,
    outlineWidth,
  );

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(13, 14, 15, 16);
    },
    () => {
      // Torso, gold belt, white diagonal sash
      drawPoly(
        ctx,
        [
          offsetPt(rig, pelvis, -54, -84),
          offsetPt(rig, neck, -58, -10),
          offsetPt(rig, neck, 56, -10),
          offsetPt(rig, pelvis, 50, -84),
        ],
        suitColor,
        outlineColor,
        outlineWidth,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, pelvis, -56, -64),
          offsetPt(rig, pelvis, 52, -64),
          offsetPt(rig, pelvis, 50, -88),
          offsetPt(rig, pelvis, -54, -88),
        ],
        goldColor,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -18, -8),
          offsetPt(rig, neck, 4, -8),
          offsetPt(rig, pelvis, 34, -64),
          offsetPt(rig, pelvis, 14, -64),
        ],
        whiteColor,
      );
      // Gold shoulder pauldron
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -4, 4),
          offsetPt(rig, neck, 72, -6),
          offsetPt(rig, neck, 58, -44),
          offsetPt(rig, neck, 4, -36),
        ],
        goldColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      drawLeg(17, 18, 19, 20);
    },
  );

  // Stylized arms & white gloves reaching hands
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, 34, -20),
      offsetPt(rig, lHand, 16, 10),
      offsetPt(rig, lTip, 10, 0),
      offsetPt(rig, lHand, -16, -24),
    ],
    suitColor,
    outlineColor,
    outlineWidth,
  );
  drawEllipse(
    ctx,
    (lHand.x + lTip.x) / 2,
    (lHand.y + lTip.y) / 2,
    24 * u * xs,
    24 * u,
    whiteColor,
    outlineColor,
    outlineWidth,
  );
  drawEllipse(
    ctx,
    rHand.x,
    rHand.y,
    24 * u * xs,
    24 * u,
    whiteColor,
    outlineColor,
    outlineWidth,
  );

  // Helmet, skin jaw, white visor, gold crest
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -44, -2),
      offsetPt(rig, head, -34, 52),
      headTop,
      faceFront,
      offsetPt(rig, head, 16, -16),
    ],
    helmetColor,
    outlineColor,
    outlineWidth,
  );
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, -4, -4),
      offsetPt(rig, head, 38, -2),
      offsetPt(rig, head, 32, -26),
      offsetPt(rig, head, -2, -24),
    ],
    skinColor,
  );
  if (rig.absDir > 0.15) {
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 10, 32),
        offsetPt(rig, faceFront, 0, -2),
        offsetPt(rig, head, 44, 6),
        offsetPt(rig, head, 14, 8),
      ],
      whiteColor,
      outlineColor,
      0.8,
    );
  }
  drawPoly(
    ctx,
    [
      offsetPt(rig, head, 44, 50),
      offsetPt(rig, headTop, -18, -4),
      offsetPt(rig, head, -18, 48),
      offsetPt(rig, head, 12, 42),
    ],
    goldColor,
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
