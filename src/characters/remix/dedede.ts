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

const DEDEDE_TRUE_HEIGHT = 828;

interface DededePalette {
  robe: string;
  trim: string;
  blue: string;
  yellow: string;
  wood: string;
  starRed: string;
  darkInk: string;
  outline: string;
  outlineWidth: number;
}

function starPoints(
  center: JointPoint,
  outerR: number,
  innerR: number,
  points = 5,
  angleOffset = -Math.PI / 2,
): JointPoint[] {
  const pts: JointPoint[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = angleOffset + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push({ x: center.x + Math.cos(a) * r, y: center.y + Math.sin(a) * r });
  }
  return pts;
}

function drawDededeAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: DededePalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const pelvis = j(0);
  const lSh = j(1);
  const lElb = j(2);
  const lHand = j(3);
  const lTip = j(4);
  const head = j(5);
  const faceFront = j(6);
  const rSh = j(7);
  const rElb = j(8);
  const rHand = j(9);
  const hammerGrip = j(10);
  const hammerHead = j(11);
  const lHip = j(12);
  const lKnee = j(13);
  const lFoot = j(14);
  const lToe = j(15);
  const rHip = j(16);
  const rKnee = j(17);
  const rFoot = j(18);
  const rToe = j(19);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const look = subPt(faceFront, head);
  const lookDir = lenPt(look) > 12 * u ? normPt(look, worldFwd) : worldFwd;

  const torsoBasis = makeFacingBasis(
    pelvis,
    head,
    addPt(head, mulPt(lookDir, 180 * u)),
    worldUp,
    lookDir,
  );
  const tUp = torsoBasis.up;
  const tFwd = torsoBasis.fwd;

  const hFwd = lenPt(look) > 12 * u ? lookDir : tFwd;
  let hUp = perpPt(hFwd);
  if (dotPt(hUp, tUp) < 0) hUp = mulPt(hUp, -1);

  const isInhaleOpen =
    actionStateId === 0xe8 ||
    actionStateId === 0xea ||
    actionStateId === 0xf1 ||
    actionStateId === 0xf2 ||
    actionStateId === 0xed ||
    actionStateId === 0xf5;

  const drawHammer = () => {
    const handle = boneBasis(hammerGrip, hammerHead, tFwd);
    if (handle.length < 30 * u) return;
    const hDir = handle.dir;
    const barrelUp = mulPt(
      handle.normal,
      dotPt(handle.normal, worldUp) >= 0 ? 1 : -1,
    );

    const butt = addPt(hammerGrip, mulPt(hDir, -195 * u));
    const tip = addPt(hammerHead, mulPt(hDir, 32 * u));
    drawOrientedLimb(
      ctx,
      butt,
      tip,
      24 * u,
      20 * u,
      pal.wood,
      pal.outline,
      pal.outlineWidth,
      hDir,
    );

    const barrelCenter = lerpPt(hammerGrip, hammerHead, 0.72);
    const bBot = addPt(barrelCenter, mulPt(barrelUp, -148 * u));
    const bTop = addPt(barrelCenter, mulPt(barrelUp, 168 * u));
    drawOrientedLimb(
      ctx,
      bBot,
      bTop,
      130 * u,
      130 * u,
      pal.wood,
      pal.outline,
      pal.outlineWidth,
      barrelUp,
    );
    drawOrientedEllipse(
      ctx,
      bBot,
      130 * u,
      42 * u,
      hDir,
      pal.trim,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      bTop,
      130 * u,
      58 * u,
      hDir,
      pal.trim,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(ctx, bTop, 104 * u, 44 * u, hDir, pal.starRed);
    drawPoly(
      ctx,
      starPoints(bTop, 54 * u, 23 * u, 5, Math.atan2(barrelUp.y, barrelUp.x)),
      pal.yellow,
    );
  };

  const drawThigh = (hip: JointPoint, knee: JointPoint, foot: JointPoint) => {
    const legLen = lenPt(subPt(foot, hip));
    if (legLen > 80 * u) {
      drawOrientedLimb(
        ctx,
        hip,
        knee,
        36 * u,
        32 * u,
        pal.yellow,
        pal.outline,
        pal.outlineWidth,
        mulPt(tUp, -1),
      );
      drawEllipse(ctx, knee.x, knee.y, 30 * u, 30 * u, pal.yellow);
    }
  };

  const drawFoot = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const legLen = lenPt(subPt(foot, hip));
    if (legLen > 80 * u) {
      drawOrientedLimb(
        ctx,
        knee,
        foot,
        34 * u,
        28 * u,
        pal.yellow,
        pal.outline,
        pal.outlineWidth,
        mulPt(tUp, -1),
      );
    }
    const fVec = subPt(toe, foot);
    const fl = lenPt(fVec);
    const fDir = fl > 16 * u ? normPt(fVec, tFwd) : tFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 16 * u ? Math.max(fl + 20 * u, 88 * u) : 88 * u;
    const heel = addPt(foot, mulPt(fDir, -48 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -34 * u)),
        addPt(tip, mulPt(fPerp, -22 * u)),
        addPt(tip, mulPt(fPerp, 22 * u)),
        addPt(heel, mulPt(fPerp, 34 * u)),
      ],
      pal.yellow,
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
    // Wide scarlet sleeve
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      50 * u,
      46 * u,
      pal.robe,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
      10 * u,
      6 * u,
    );
    drawEllipse(ctx, elb.x, elb.y, 44 * u, 44 * u, pal.robe);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      46 * u,
      48 * u,
      pal.robe,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    // Fluffy white wrist cuff
    drawOrientedLimb(
      ctx,
      addPt(hand, mulPt(fore.dir, -22 * u)),
      addPt(hand, mulPt(fore.dir, 6 * u)),
      52 * u,
      52 * u,
      pal.trim,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    // Round blue penguin hand
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const handC =
      tl > 10 * u
        ? addPt(hand, mulPt(normPt(tv, fore.dir), Math.min(tl * 0.35, 22 * u)))
        : hand;
    drawEllipse(
      ctx,
      handC.x,
      handC.y,
      38 * u,
      38 * u,
      pal.blue,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Plump blue penguin belly
    const bellyC = basisPt(pelvis, tFwd, tUp, 40 * u, -24 * u);
    drawOrientedEllipse(
      ctx,
      bellyC,
      158 * u,
      142 * u,
      tFwd,
      pal.blue,
      pal.outline,
      pal.outlineWidth,
    );
    // Red & yellow belly sash
    drawPoly(
      ctx,
      [
        basisPt(pelvis, tFwd, tUp, 72 * u, 92 * u),
        basisPt(pelvis, tFwd, tUp, 178 * u, 50 * u),
        basisPt(pelvis, tFwd, tUp, 170 * u, -42 * u),
        basisPt(pelvis, tFwd, tUp, 64 * u, -10 * u),
      ],
      pal.robe,
    );
    drawPoly(
      ctx,
      [
        basisPt(pelvis, tFwd, tUp, 92 * u, 60 * u),
        basisPt(pelvis, tFwd, tUp, 156 * u, 38 * u),
        basisPt(pelvis, tFwd, tUp, 122 * u, -18 * u),
      ],
      pal.yellow,
    );

    // Massive scarlet royal coat sweeping back
    drawPoly(
      ctx,
      [
        basisPt(pelvis, tFwd, tUp, -138 * u, 138 * u),
        basisPt(pelvis, tFwd, tUp, 18 * u, 196 * u),
        basisPt(pelvis, tFwd, tUp, 120 * u, 126 * u),
        basisPt(pelvis, tFwd, tUp, 98 * u, -158 * u),
        basisPt(pelvis, tFwd, tUp, -228 * u, -158 * u),
        basisPt(pelvis, tFwd, tUp, -206 * u, -8 * u),
      ],
      pal.robe,
      pal.outline,
      pal.outlineWidth,
    );
    // Fluffy white fur trim along front edge & bottom hem
    drawPoly(
      ctx,
      [
        basisPt(pelvis, tFwd, tUp, 78 * u, 136 * u),
        basisPt(pelvis, tFwd, tUp, 130 * u, 122 * u),
        basisPt(pelvis, tFwd, tUp, 110 * u, -166 * u),
        basisPt(pelvis, tFwd, tUp, -248 * u, -168 * u),
        basisPt(pelvis, tFwd, tUp, -240 * u, -118 * u),
        basisPt(pelvis, tFwd, tUp, 68 * u, -120 * u),
      ],
      pal.trim,
      pal.outline,
      pal.outlineWidth,
    );

    // Round blue penguin head
    const headC = basisPt(head, hFwd, hUp, 20 * u, -6 * u);
    drawOrientedEllipse(
      ctx,
      headC,
      114 * u,
      102 * u,
      hFwd,
      pal.blue,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold red dome cap with yellow peaked crown band
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -92 * u, 40 * u),
        basisPt(head, hFwd, hUp, -60 * u, 140 * u),
        basisPt(head, hFwd, hUp, 40 * u, 156 * u),
        basisPt(head, hFwd, hUp, 124 * u, 98 * u),
        basisPt(head, hFwd, hUp, 102 * u, 24 * u),
      ],
      pal.robe,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -104 * u, 34 * u),
        basisPt(head, hFwd, hUp, -82 * u, 88 * u),
        basisPt(head, hFwd, hUp, 60 * u, 112 * u),
        basisPt(head, hFwd, hUp, 120 * u, 162 * u),
        basisPt(head, hFwd, hUp, 146 * u, 70 * u),
        basisPt(head, hFwd, hUp, 88 * u, 40 * u),
      ],
      pal.yellow,
      pal.outline,
      pal.outlineWidth,
    );
    // Expressive eye
    const eyeC = basisPt(head, hFwd, hUp, 90 * u, -8 * u);
    drawOrientedEllipse(
      ctx,
      eyeC,
      22 * u,
      29 * u,
      hFwd,
      pal.trim,
      pal.outline,
      0.9,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(eyeC, hFwd, hUp, 8 * u, 0),
      10 * u,
      17 * u,
      hFwd,
      pal.darkInk,
    );

    // Bold yellow triangular beak (wide open during inhale/spit!)
    if (isInhaleOpen) {
      drawPoly(
        ctx,
        [
          basisPt(head, hFwd, hUp, 78 * u, -8 * u),
          basisPt(head, hFwd, hUp, 198 * u, -18 * u),
          basisPt(head, hFwd, hUp, 118 * u, -52 * u),
          basisPt(head, hFwd, hUp, 194 * u, -106 * u),
          basisPt(head, hFwd, hUp, 94 * u, -112 * u),
          basisPt(head, hFwd, hUp, 66 * u, -52 * u),
        ],
        pal.yellow,
        pal.outline,
        pal.outlineWidth,
      );
      drawPoly(
        ctx,
        [
          basisPt(head, hFwd, hUp, 108 * u, -48 * u),
          basisPt(head, hFwd, hUp, 186 * u, -24 * u),
          basisPt(head, hFwd, hUp, 182 * u, -96 * u),
        ],
        pal.darkInk,
      );
    } else {
      drawPoly(
        ctx,
        [
          basisPt(head, hFwd, hUp, 82 * u, -8 * u),
          basisPt(head, hFwd, hUp, 186 * u, -48 * u),
          basisPt(head, hFwd, hUp, 100 * u, -84 * u),
          basisPt(head, hFwd, hUp, 68 * u, -48 * u),
        ],
        pal.yellow,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        basisPt(head, hFwd, hUp, 96 * u, -46 * u),
        basisPt(head, hFwd, hUp, 180 * u, -52 * u),
        4 * u,
        3 * u,
        pal.darkInk,
      );
    }
  };

  const leftIsNear = !facingRight;
  drawHammer();
  drawThigh(lHip, lKnee, lFoot);
  drawThigh(rHip, rKnee, rFoot);
  if (!leftIsNear) {
    drawFoot(lHip, lKnee, lFoot, lToe);
    drawArm(lSh, lElb, lHand, lTip);
    drawBodyAndHead();
    drawFoot(rHip, rKnee, rFoot, rToe);
    drawArm(rSh, rElb, rHand, rHand);
  } else {
    drawFoot(rHip, rKnee, rFoot, rToe);
    drawArm(rSh, rElb, rHand, rHand);
    drawBodyAndHead();
    drawFoot(lHip, lKnee, lFoot, lToe);
    drawArm(lSh, lElb, lHand, lTip);
  }
}

/**
 * KING DEDEDE (0x40) — Stylized minimalist idle aligned to real joints.
 * Massive regal penguin matching Smash Remix idle.png:
 * scarlet red coat with fluffy white fur trim, yellow/red star belly sash,
 * bright blue body/head, yellow triangular beak & webbed feet, red cap with
 * peaked yellow crown band, and giant wooden mallet with red/yellow star cap.
 */
export function drawDededePolygons(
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
  if (taunting) {
    const bellyBounce =
      Math.abs(Math.sin(actionFrameCounter * 0.3)) * 0.06 * heightPx;
    ctx.translate(0, -bellyBounce);
  }
  void centerY;

  const isMountain = backgroundTheme === "mountain";
  const isAutumn = backgroundTheme === "autumn";

  const baseRobe = isMountain ? "#be123c" : isAutumn ? "#991b1b" : "#f01800";
  const baseTrim = isMountain ? "#f1f5f9" : isAutumn ? "#fef3c7" : "#ffffff";
  const baseBlue = isMountain ? "#0284c7" : isAutumn ? "#0369a1" : "#08a0f8";
  const baseYellow = isMountain ? "#fde047" : isAutumn ? "#f59e0b" : "#ffff33";
  const baseWood = isMountain ? "#92400e" : isAutumn ? "#78350f" : "#bd945a";
  const baseStarRed = isMountain ? "#fb7185" : isAutumn ? "#dc2626" : "#ff635a";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(15, 23, 42, 0.72)";

  const alpha = isRoll ? 0.45 : 1;
  let robe = resolveColor(baseRobe, isOpponent, alpha);
  const trim = resolveColor(baseTrim, isOpponent, alpha);
  let blue = resolveColor(baseBlue, isOpponent, alpha);
  let yellow = resolveColor(baseYellow, isOpponent, alpha);
  const wood = resolveColor(baseWood, isOpponent, alpha);
  const starRed = resolveColor(baseStarRed, isOpponent, alpha);
  const darkInk = resolveColor("#0f172a", isOpponent, alpha);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 15) % 360;
    robe = resolveColor(`hsl(${hue}, 85%, 48%)`, isOpponent);
    yellow = resolveColor(`hsl(${(hue + 55) % 360}, 95%, 55%)`, isOpponent);
    blue = resolveColor(`hsl(${(hue + 190) % 360}, 85%, 50%)`, isOpponent);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    DEDEDE_TRUE_HEIGHT,
    0x40,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawDededeAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        robe,
        trim,
        blue,
        yellow,
        wood,
        starRed,
        darkInk,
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
  const lHand = jointPt(rig, 3);
  const head = jointPt(rig, 5);
  const faceFront = jointPt(rig, 6);
  const rSh = jointPt(rig, 7);
  const rElb = jointPt(rig, 8);
  const rHand = jointPt(rig, 9);
  const hammerGrip = jointPt(rig, 10);
  const hammerHead = jointPt(rig, 11);

  const drawHammer = () => {
    const handle = boneBasis(hammerGrip, hammerHead);
    const hDir = handle.dir;
    const barrelUp = mulPt(handle.normal, dir >= 0 ? 1 : -1);

    // Handle extending forward-down past grip and up-left past barrel
    const butt = addPt(hammerGrip, mulPt(hDir, -195 * u));
    const tip = addPt(hammerHead, mulPt(hDir, 32 * u));
    drawOrientedLimb(
      ctx,
      butt,
      tip,
      24 * u,
      20 * u,
      wood,
      outline,
      outlineWidth,
    );

    // Giant cylindrical barrel head perpendicular to handle
    const barrelCenter = lerpPt(hammerGrip, hammerHead, 0.72);
    const bBot = addPt(barrelCenter, mulPt(barrelUp, -152 * u));
    const bTop = addPt(barrelCenter, mulPt(barrelUp, 175 * u));
    drawOrientedLimb(
      ctx,
      bBot,
      bTop,
      134 * u,
      134 * u,
      wood,
      outline,
      outlineWidth,
    );
    // White bottom rim
    drawOrientedEllipse(
      ctx,
      bBot,
      134 * u,
      42 * u,
      hDir,
      trim,
      outline,
      outlineWidth,
    );
    // White top rim + bright red face + bold yellow star!
    drawOrientedEllipse(
      ctx,
      bTop,
      134 * u,
      60 * u,
      hDir,
      trim,
      outline,
      outlineWidth,
    );
    drawOrientedEllipse(ctx, bTop, 108 * u, 46 * u, hDir, starRed);
    drawPoly(ctx, starPoints(bTop, 56 * u, 24 * u), yellow);
  };

  const drawFoot = (footI: number, toeI: number) => {
    const foot = jointPt(rig, footI);
    const toe = jointPt(rig, toeI);
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -44, 28),
        offsetPt(rig, foot, 36, 40),
        { x: toe.x + dir * 24 * u, y: Math.min(y, toe.y + 4 * u) },
        { x: foot.x - dir * 56 * u, y: Math.min(y, toe.y + 4 * u) },
      ],
      yellow,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Plump lower blue penguin belly
    drawEllipse(
      ctx,
      pelvis.x + dir * 48 * u,
      pelvis.y + 38 * u,
      166 * u * rig.xScale,
      146 * u,
      blue,
      outline,
      outlineWidth,
    );
    // Red & yellow belly sash peek
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, 78, 128),
        offsetPt(rig, pelvis, 186, 86),
        offsetPt(rig, pelvis, 178, -8),
        offsetPt(rig, pelvis, 72, 24),
      ],
      robe,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, 98, 96),
        offsetPt(rig, pelvis, 162, 74),
        offsetPt(rig, pelvis, 128, 16),
      ],
      yellow,
    );

    // Massive scarlet red royal coat sweeping back
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -142, 166),
        offsetPt(rig, pelvis, 18, 224),
        offsetPt(rig, pelvis, 124, 152),
        offsetPt(rig, pelvis, 102, -138),
        offsetPt(rig, pelvis, -236, -138),
        offsetPt(rig, pelvis, -214, 18),
      ],
      robe,
      outline,
      outlineWidth,
    );
    // Fluffy white fur trim along front vertical edge & hem
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, 82, 162),
        offsetPt(rig, pelvis, 134, 148),
        offsetPt(rig, pelvis, 114, -146),
        offsetPt(rig, pelvis, -258, -148),
        offsetPt(rig, pelvis, -250, -96),
        offsetPt(rig, pelvis, 72, -98),
      ],
      trim,
      outline,
      outlineWidth,
    );

    // Round blue penguin head
    drawEllipse(
      ctx,
      head.x + dir * 24 * u,
      head.y + 8 * u,
      118 * u * rig.xScale,
      106 * u,
      blue,
      outline,
      outlineWidth,
    );
    // Bold red dome cap with yellow peaked crown band (matching idle.png)
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -94, 42),
        offsetPt(rig, head, -62, 146),
        offsetPt(rig, head, 42, 162),
        offsetPt(rig, head, 128, 102),
        offsetPt(rig, head, 106, 26),
      ],
      robe,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -106, 36),
        offsetPt(rig, head, -84, 92),
        offsetPt(rig, head, 62, 116),
        offsetPt(rig, head, 124, 168),
        offsetPt(rig, head, 152, 74),
        offsetPt(rig, head, 92, 42),
      ],
      yellow,
      outline,
      outlineWidth,
    );
    // Expressive penguin eye
    const eyeX = head.x + dir * 94 * u;
    const eyeY = head.y + 10 * u;
    drawEllipse(
      ctx,
      eyeX,
      eyeY,
      22 * u * rig.xScale,
      30 * u,
      trim,
      outline,
      0.9,
    );
    drawEllipse(
      ctx,
      eyeX + dir * 8 * u,
      eyeY,
      10 * u * rig.xScale,
      18 * u,
      darkInk,
    );
    // Bold yellow triangular beak pointing to faceFront
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 84, -8),
        faceFront,
        offsetPt(rig, head, 104, -86),
        offsetPt(rig, head, 70, -48),
      ],
      yellow,
      outline,
      outlineWidth,
    );
    // Mouth line across beak
    drawOrientedLimb(
      ctx,
      offsetPt(rig, head, 98, -48),
      offsetPt(rig, faceFront, -4, -10),
      4 * u,
      3 * u,
      darkInk,
    );
  };

  const drawNearArm = () => {
    // Blue hand gripping hammer handle
    drawEllipse(
      ctx,
      rHand.x + dir * 8 * u,
      rHand.y + 8 * u,
      40 * u * rig.xScale,
      40 * u,
      blue,
      outline,
      outlineWidth,
    );
    // Wide flared scarlet sleeve angling cleanly up toward hand
    drawPoly(
      ctx,
      [
        offsetPt(rig, rSh, -38, 36),
        offsetPt(rig, rElb, -52, 12),
        offsetPt(rig, rElb, -6, -86),
        offsetPt(rig, rHand, -30, -96),
        offsetPt(rig, rHand, -2, 34),
      ],
      robe,
      outline,
      outlineWidth,
    );
    // Fluffy white cuff wrapping around the wrist opening
    drawOrientedLimb(
      ctx,
      offsetPt(rig, rHand, -24, 26),
      offsetPt(rig, rHand, -16, -90),
      20 * u,
      20 * u,
      trim,
      outline,
      outlineWidth,
    );
  };

  drawHammer();
  drawOrderedSides(
    rig.facingRight,
    () => {
      drawFoot(14, 15);
      drawEllipse(
        ctx,
        lHand.x,
        lHand.y,
        30 * u * rig.xScale,
        30 * u,
        blue,
        outline,
        outlineWidth,
      );
    },
    drawBodyAndHead,
    () => {
      drawFoot(18, 19);
      drawNearArm();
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
