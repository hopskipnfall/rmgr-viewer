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

const EBISUMARU_TRUE_HEIGHT = 438;

interface EbisumaruPalette {
  blue: string;
  blueLight: string;
  white: string;
  red: string;
  sole: string;
  skin: string;
  black: string;
  wood: string;
  outline: string;
  outlineWidth: number;
}

const EBISUMARU_WOOD_MALLET = new Set([
  0x4f, 0x50, 0x5d, 0x5f, 0xc3, 0xc9, 0xcc, 0xcf, 0xd0, 0xd4, 0xd5,
]);
const EBISUMARU_RED_MALLET = new Set([
  0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xed, 0xeb, 0xee,
]);

function drawEbisumaruAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: EbisumaruPalette,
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

  const drawMallet = (
    hand: JointPoint,
    tip: JointPoint,
    elb: JointPoint,
    isRed: boolean,
  ) => {
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const fore = boneBasis(elb, hand, tFwd);
    const mDir = tl > 8 * u ? normPt(tv, fore.dir) : fore.dir;
    const mNorm = perpPt(mDir);
    const handleColor = isRed ? pal.white : pal.wood;
    const headColor = isRed ? pal.red : pal.wood;
    const handleEnd = addPt(hand, mulPt(mDir, 148 * u));
    drawOrientedLimb(
      ctx,
      addPt(hand, mulPt(mDir, -24 * u)),
      handleEnd,
      14 * u,
      13 * u,
      handleColor,
      pal.outline,
      pal.outlineWidth,
      mDir,
    );
    const headBot = addPt(handleEnd, mulPt(mNorm, -76 * u));
    const headTopPt = addPt(handleEnd, mulPt(mNorm, 76 * u));
    drawOrientedLimb(
      ctx,
      headBot,
      headTopPt,
      52 * u,
      52 * u,
      headColor,
      pal.outline,
      pal.outlineWidth,
      mNorm,
    );
    if (isRed) {
      drawOrientedEllipse(
        ctx,
        headBot,
        52 * u,
        16 * u,
        mDir,
        pal.white,
        pal.outline,
        0.9,
      );
      drawOrientedEllipse(
        ctx,
        headTopPt,
        52 * u,
        16 * u,
        mDir,
        pal.white,
        pal.outline,
        0.9,
      );
    }
  };

  const drawPaddle = (hand: JointPoint, tip: JointPoint, elb: JointPoint) => {
    const fore = boneBasis(elb, hand, tFwd);
    const tv = subPt(tip, hand);
    const pDir = lenPt(tv) > 8 * u ? normPt(tv, fore.dir) : fore.dir;
    drawOrientedLimb(
      ctx,
      hand,
      addPt(hand, mulPt(pDir, 148 * u)),
      12 * u,
      30 * u,
      pal.wood,
      pal.outline,
      pal.outlineWidth,
      pDir,
    );
  };

  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    void knee;
    drawOrientedLimb(
      ctx,
      hip,
      foot,
      30 * u,
      26 * u,
      pal.blue,
      pal.outline,
      pal.outlineWidth,
    );
    const fVec = subPt(toe, foot);
    const fl = lenPt(fVec);
    const fDir = fl > 10 * u ? normPt(fVec, tFwd) : tFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 10 * u, 52 * u) : 52 * u;
    const heel = addPt(foot, mulPt(fDir, -30 * u));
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
      7 * u,
      6 * u,
      pal.red,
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
      24 * u,
      22 * u,
      pal.blue,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 21 * u, 21 * u, pal.blue);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      22 * u,
      20 * u,
      pal.blueLight,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    if (isRight && EBISUMARU_WOOD_MALLET.has(actionStateId)) {
      drawMallet(hand, tip, elb, false);
    } else if (isRight && EBISUMARU_RED_MALLET.has(actionStateId)) {
      drawMallet(hand, tip, elb, true);
    } else if (actionStateId === 0xdf) {
      drawPaddle(hand, tip, elb);
    }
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
      27 * u,
      23 * u,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
      handDir,
      4 * u,
      10 * u,
    );
  };

  const drawBodyAndHead = () => {
    // Plump round blue ninja belly & kimono
    const bellyC = basisPt(waist, tFwd, tUp, 6 * u, 8 * u);
    drawOrientedEllipse(
      ctx,
      bellyC,
      84 * u,
      82 * u,
      tFwd,
      pal.blue,
      pal.outline,
      pal.outlineWidth,
    );
    // Crisp white belt / sash
    drawOrientedLimb(
      ctx,
      basisPt(waist, tFwd, tUp, -76 * u, 2 * u),
      basisPt(waist, tFwd, tUp, 84 * u, 6 * u),
      11 * u,
      11 * u,
      pal.white,
      pal.black,
      1.6,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(waist, tFwd, tUp, 46 * u, 2 * u),
      16 * u,
      18 * u,
      tFwd,
      pal.white,
      pal.black,
      1.2,
    );
    // Collar mesh peek
    drawPoly(
      ctx,
      [
        basisPt(neck, tFwd, tUp, 10 * u, 4 * u),
        basisPt(neck, tFwd, tUp, 66 * u, -6 * u),
        basisPt(waist, tFwd, tUp, 46 * u, 34 * u),
      ],
      pal.blueLight,
      pal.black,
      1.2,
    );

    // Back black hair peeking under hood
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -92 * u, 84 * u),
        basisPt(head, hFwd, hUp, -66 * u, 8 * u),
        basisPt(head, hFwd, hUp, -8 * u, 42 * u),
      ],
      pal.black,
      pal.outline,
      pal.outlineWidth,
    );
    // Big round peach head
    const headC = basisPt(head, hFwd, hUp, 20 * u, 46 * u);
    drawOrientedEllipse(
      ctx,
      headC,
      76 * u,
      68 * u,
      hFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Royal-blue ninja hood sweeping back to a point
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -114 * u, 76 * u),
        basisPt(head, hFwd, hUp, -68 * u, 144 * u),
        basisPt(head, hFwd, hUp, 4 * u, 162 * u),
        basisPt(head, hFwd, hUp, 68 * u, 82 * u),
        basisPt(head, hFwd, hUp, 90 * u, 40 * u),
        basisPt(head, hFwd, hUp, 24 * u, 56 * u),
        basisPt(head, hFwd, hUp, -32 * u, 62 * u),
      ],
      pal.blue,
      pal.outline,
      pal.outlineWidth,
    );
    // Cute round peach ear
    drawOrientedEllipse(
      ctx,
      basisPt(head, hFwd, hUp, -14 * u, 38 * u),
      15 * u,
      20 * u,
      hFwd,
      pal.skin,
      pal.outline,
      0.9,
    );
    // Big round bulbous peach nose!
    drawOrientedEllipse(
      ctx,
      basisPt(head, hFwd, hUp, 108 * u, 52 * u),
      29 * u,
      27 * u,
      hFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Closed squinty eye by design (curved "^" arc oriented to head basis)
    const eL = basisPt(head, hFwd, hUp, 64 * u, 76 * u);
    const eM = basisPt(head, hFwd, hUp, 76 * u, 96 * u);
    const eR = basisPt(head, hFwd, hUp, 88 * u, 74 * u);
    ctx.beginPath();
    ctx.moveTo(eL.x, eL.y);
    ctx.quadraticCurveTo(eM.x, eM.y, eR.x, eR.y);
    ctx.strokeStyle = pal.black;
    ctx.lineWidth = Math.max(1.8, 5 * u);
    ctx.lineCap = "round";
    ctx.stroke();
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
 * EBISUMARU (0x46) — Stylized minimalist idle aligned to real joints.
 * Plump blue ninja matching Smash Remix idle.png:
 * royal blue ninja hood + plump kimono, white chest sash/belt, big round
 * peach nose, closed squinty eyes by design (per GUIDE.md), and red/white sandals.
 */
export function drawEbisumaruPolygons(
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
    inCombo && !taunting ? x + (actionFrameCounter % 2 === 0 ? 1.5 : -1.5) : x;
  const facingRight = effectiveDir >= 0;
  if (taunting) {
    const wobble =
      Math.sin(actionFrameCounter * 0.5) * 0.16 * (facingRight ? 1 : -1);
    ctx.translate(posX, centerY);
    ctx.rotate(wobble);
    ctx.translate(-posX, -centerY);
  }

  const isMountain = backgroundTheme === "mountain";
  const isAutumn = backgroundTheme === "autumn";

  const baseBlue = isMountain ? "#3b82f6" : isAutumn ? "#1d4ed8" : "#0048f8";
  const baseBlueLight = isMountain
    ? "#93c5fd"
    : isAutumn
      ? "#94a3b8"
      : "#a5b5d6";
  const baseWhite = isMountain ? "#f1f5f9" : isAutumn ? "#fef3c7" : "#ffffff";
  const baseRed = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#c61010";
  const baseSole = isMountain ? "#ea580c" : isAutumn ? "#9a3412" : "#d56100";
  const baseSkin = "#ffd59e";
  const baseBlack = "#181818";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(15, 23, 42, 0.75)";

  const alpha = isRoll ? 0.45 : 1;
  let blue = resolveColor(baseBlue, isOpponent, alpha);
  const blueLight = resolveColor(baseBlueLight, isOpponent, alpha);
  const white = resolveColor(baseWhite, isOpponent, alpha);
  const red = resolveColor(baseRed, isOpponent, alpha);
  const sole = resolveColor(baseSole, isOpponent, alpha);
  const skin = resolveColor(baseSkin, isOpponent, alpha);
  const black = resolveColor(baseBlack, isOpponent, alpha);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 16) % 360;
    blue = resolveColor(`hsl(${hue}, 88%, 50%)`, isOpponent);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    EBISUMARU_TRUE_HEIGHT,
    0x46,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawEbisumaruAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        blue,
        blueLight,
        white,
        red,
        sole,
        skin,
        black,
        wood: resolveColor("#b08659", isOpponent, alpha),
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

  const drawLeg = (hipI: number, footI: number, toeI: number) => {
    const hip = jointPt(rig, hipI);
    const foot = jointPt(rig, footI);
    const toe = jointPt(rig, toeI);
    drawOrientedLimb(
      ctx,
      hip,
      foot,
      30 * u,
      28 * u,
      blue,
      outline,
      outlineWidth,
    );
    // White sandal with red strap & orange sole
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -34, 24),
        offsetPt(rig, foot, 20, 24),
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
      offsetPt(rig, foot, -6, 22),
      offsetPt(rig, toe, -12, 12),
      7 * u,
      6 * u,
      red,
    );
  };

  const drawArm = (
    sh: typeof lSh,
    elb: typeof lElb,
    hand: typeof lHand,
    tip: typeof lTip,
  ) => {
    drawOrientedLimb(ctx, sh, elb, 24 * u, 22 * u, blue, outline, outlineWidth);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      22 * u,
      20 * u,
      blueLight,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      hand,
      tip,
      28 * u,
      24 * u,
      skin,
      outline,
      outlineWidth,
      undefined,
      4 * u,
      12 * u,
    );
  };

  const drawBodyAndHead = () => {
    // Plump round blue ninja belly & kimono
    drawEllipse(
      ctx,
      waist.x + dir * 6 * u,
      waist.y - 10 * u,
      86 * u * rig.xScale,
      84 * u,
      blue,
      outline,
      outlineWidth,
    );
    // Crisp white belt / sash across waist
    drawOrientedLimb(
      ctx,
      offsetPt(rig, waist, -78, -2),
      offsetPt(rig, waist, 88, -6),
      11 * u,
      11 * u,
      white,
      black,
      1.6,
    );
    // White knot accent on sash front
    drawEllipse(
      ctx,
      waist.x + dir * 48 * u,
      waist.y - 2 * u,
      16 * u * rig.xScale,
      18 * u,
      white,
      black,
      1.2,
    );
    // Collar mesh / sash peek at chest
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 10, 4),
        offsetPt(rig, neck, 68, -6),
        offsetPt(rig, waist, 48, 34),
      ],
      blueLight,
      black,
      1.2,
    );

    // Back black hair peeking under hood
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -96, 86),
        offsetPt(rig, head, -68, 8),
        offsetPt(rig, head, -8, 42),
      ],
      black,
      outline,
      outlineWidth,
    );
    // Big round peach head (UP into the hood: canvas -y is up!)
    drawEllipse(
      ctx,
      head.x + dir * 20 * u,
      head.y - 46 * u,
      78 * u * rig.xScale,
      70 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Iconic royal-blue ninja hood sweeping back to a point
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -118, 78),
        offsetPt(rig, head, -70, 146),
        offsetPt(rig, head, 4, 166),
        offsetPt(rig, headTop, -10, 6),
        offsetPt(rig, head, 70, 82),
        offsetPt(rig, head, 92, 40),
        offsetPt(rig, head, 24, 56),
        offsetPt(rig, head, -34, 62),
      ],
      blue,
      outline,
      outlineWidth,
    );
    // Cute round peach ear
    drawEllipse(
      ctx,
      head.x - dir * 14 * u,
      head.y - 38 * u,
      15 * u * rig.xScale,
      20 * u,
      skin,
      outline,
      0.9,
    );
    // Big round bulbous peach nose!
    drawEllipse(
      ctx,
      head.x + dir * 112 * u,
      head.y - 52 * u,
      30 * u * rig.xScale,
      28 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Closed squinty eye by design (small curved "^" arc)
    ctx.beginPath();
    const ex = head.x + dir * 78 * u;
    const ey = head.y - 82 * u;
    ctx.moveTo(ex - dir * 12 * u, ey + 6 * u);
    ctx.quadraticCurveTo(ex, ey - 14 * u, ex + dir * 12 * u, ey + 8 * u);
    ctx.strokeStyle = black;
    ctx.lineWidth = Math.max(1.8, 5 * u);
    ctx.lineCap = "round";
    ctx.stroke();
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawArm(lSh, lElb, lHand, lTip);
      drawLeg(13, 15, 16);
    },
    () => {
      drawLeg(17, 19, 20);
      drawBodyAndHead();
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
