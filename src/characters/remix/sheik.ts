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

const SHEIK_TRUE_HEIGHT = 576;

interface SheikPalette {
  suit: string;
  suitDeep: string;
  wrap: string;
  hair: string;
  eye: string;
  skin: string;
  outline: string;
  outlineWidth: number;
}

function drawSheikAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: SheikPalette,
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
  const faceFront = j(8);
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

  const look = subPt(faceFront, head);
  const lookDir = lenPt(look) > 8 * u ? normPt(look, worldFwd) : worldFwd;

  const hips = midPt(lHip, rHip);
  const torsoBasis = makeFacingBasis(
    hips,
    neck,
    addPt(neck, mulPt(lookDir, 140 * u)),
    worldUp,
    lookDir,
  );
  const tUp = torsoBasis.up;
  const tFwd = torsoBasis.fwd;

  // Orient head directly from head->face_front, keeping up consistent with torsoUp
  const hFwd = lenPt(look) > 8 * u ? lookDir : tFwd;
  let hUp = perpPt(hFwd);
  if (dotPt(hUp, tUp) < 0) hUp = mulPt(hUp, -1);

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
      hip,
      knee,
      22 * u,
      16 * u,
      pal.suit,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      8 * u,
      4 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 16 * u, 16 * u, pal.suit);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      19 * u,
      14 * u,
      pal.suitDeep,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
      6 * u,
      4 * u,
    );
    // Sleek ninja boot
    const fVec = subPt(toe, foot);
    const fl = lenPt(fVec);
    const fDir = fl > 10 * u ? normPt(fVec, tFwd) : tFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 10 * u, 46 * u) : 46 * u;
    const heel = addPt(foot, mulPt(fDir, -18 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -16 * u)),
        addPt(tip, mulPt(fPerp, -11 * u)),
        addPt(tip, mulPt(fPerp, 11 * u)),
        addPt(heel, mulPt(fPerp, 16 * u)),
      ],
      pal.suit,
      pal.outline,
      pal.outlineWidth,
    );
  };

  // NOTE: On vanish-reappearing (0xe5), game model has a detached forearm piece;
  // drawing a continuous limb from elb -> hand omits the detached gap cleanly.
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
      14 * u,
      12 * u,
      pal.suitDeep,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 12 * u, 12 * u, pal.suitDeep);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      14 * u,
      13 * u,
      pal.wrap,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const handDir = tl > 6 * u ? normPt(tv, fore.dir) : fore.dir;
    const handC =
      tl > 6 * u
        ? addPt(hand, mulPt(handDir, Math.min(tl * 0.45, 16 * u)))
        : hand;
    drawOrientedEllipse(
      ctx,
      handC,
      18 * u,
      14 * u,
      handDir,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const hipBase = addPt(hips, mulPt(tUp, -26 * u));
    // Dark navy pelvis/shorts base
    drawPoly(
      ctx,
      [
        basisPt(waist, tFwd, tUp, -38 * u, 0),
        basisPt(waist, tFwd, tUp, 44 * u, 0),
        basisPt(hipBase, tFwd, tUp, 52 * u, 0),
        basisPt(hipBase, tFwd, tUp, -36 * u, 0),
      ],
      pal.suitDeep,
      pal.outline,
      pal.outlineWidth,
    );
    // Crisp white ninja chest armor wrapping slim torso
    const chestTop = addPt(neck, mulPt(tUp, -6 * u));
    const chestBot = addPt(waist, mulPt(tUp, -26 * u));
    drawPoly(
      ctx,
      [
        basisPt(chestTop, tFwd, tUp, -44 * u, 0),
        basisPt(chestTop, tFwd, tUp, 44 * u, 0),
        basisPt(chestBot, tFwd, tUp, 48 * u, 0),
        basisPt(chestBot, tFwd, tUp, -36 * u, 0),
      ],
      pal.wrap,
      pal.outline,
      pal.outlineWidth,
    );
    // Bold crimson Sheikah eye emblem + tear drop on chest
    const chestC = basisPt(midPt(chestTop, chestBot), tFwd, tUp, 10 * u, 2 * u);
    drawOrientedEllipse(
      ctx,
      chestC,
      25 * u,
      14 * u,
      tFwd,
      pal.wrap,
      pal.eye,
      2.0,
    );
    drawOrientedEllipse(ctx, chestC, 8 * u, 8 * u, tFwd, pal.eye);
    drawOrientedLimb(
      ctx,
      addPt(chestC, mulPt(tUp, -12 * u)),
      addPt(chestC, mulPt(tUp, -38 * u)),
      4.5 * u,
      8.5 * u,
      pal.eye,
      undefined,
      0,
      mulPt(tUp, -1),
    );
  };

  const drawHead = () => {
    // High white ninja scarf hiding lower face (sleek wrap)
    drawPoly(
      ctx,
      [
        basisPt(neck, tFwd, tUp, -32 * u, 26 * u),
        basisPt(neck, tFwd, tUp, 44 * u, 18 * u),
        basisPt(neck, tFwd, tUp, 40 * u, -20 * u),
        basisPt(neck, tFwd, tUp, -26 * u, -18 * u),
      ],
      pal.wrap,
      pal.outline,
      pal.outlineWidth,
    );
    // Shadowed face peeking above scarf
    const headC = basisPt(head, hFwd, hUp, 12 * u, 2 * u);
    drawOrientedEllipse(ctx, headC, 34 * u, 28 * u, hFwd, pal.skin);
    // Short blonde braid/ponytail behind head
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -24 * u, 8 * u),
        basisPt(head, hFwd, hUp, -64 * u, -22 * u),
        basisPt(head, hFwd, hUp, -18 * u, -14 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    // Golden blonde bangs sweeping forward (covering most of face per GUIDE.md)
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -28 * u, 24 * u),
        basisPt(head, hFwd, hUp, 52 * u, 18 * u),
        basisPt(head, hFwd, hUp, 42 * u, -20 * u),
        basisPt(head, hFwd, hUp, 12 * u, -2 * u),
        basisPt(head, hFwd, hUp, -18 * u, -10 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );
    // Sleek rounded white wrapped turban / headband crown
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -34 * u, 18 * u),
        basisPt(head, hFwd, hUp, -28 * u, 48 * u),
        basisPt(head, hFwd, hUp, -6 * u, 58 * u),
        basisPt(head, hFwd, hUp, 26 * u, 54 * u),
        basisPt(head, hFwd, hUp, 44 * u, 36 * u),
        basisPt(head, hFwd, hUp, 46 * u, 18 * u),
      ],
      pal.wrap,
      pal.outline,
      pal.outlineWidth,
    );
  };

  void actionStateId;
  const leftIsNear = !facingRight;
  if (!leftIsNear) {
    drawLeg(lHip, lKnee, lFoot, lToe);
    drawArm(lSh, lElb, lHand, lTip);
    drawTorso();
    drawHead();
    drawLeg(rHip, rKnee, rFoot, rToe);
    drawArm(rSh, rElb, rHand, rTip);
  } else {
    drawLeg(rHip, rKnee, rFoot, rToe);
    drawArm(rSh, rElb, rHand, rTip);
    drawTorso();
    drawHead();
    drawLeg(lHip, lKnee, lFoot, lToe);
    drawArm(lSh, lElb, lHand, lTip);
  }
}

/**
 * SHEIK (0x3E) — Stylized minimalist idle aligned to real joints.
 * Turned ninja stance matching Smash Remix idle.png:
 * deep navy bodysuit, off-white bandaged chest piece with bold crimson Sheikah
 * eye emblem, high white collar/scarf, blonde bangs, white head wrap, and
 * white forearm wraps.
 */
export function drawSheikPolygons(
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

  const baseSuit = isMountain ? "#3b82f6" : isAutumn ? "#334155" : "#2918a8";
  const baseSuitDeep = isMountain
    ? "#1e1b4b"
    : isAutumn
      ? "#1e293b"
      : "#1a126e";
  const baseWrap = isMountain ? "#e2e8f0" : isAutumn ? "#fef3c7" : "#efefef";
  const baseHair = isMountain ? "#fde047" : isAutumn ? "#f59e0b" : "#ffde00";
  const baseEye = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#a81822";
  const baseSkin = "#c59d4a";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(15, 23, 42, 0.78)";

  const alpha = isRoll ? 0.45 : 1;
  let suit = resolveColor(baseSuit, isOpponent, alpha);
  const suitDeep = resolveColor(baseSuitDeep, isOpponent, alpha);
  let wrap = resolveColor(baseWrap, isOpponent, alpha);
  const hair = resolveColor(baseHair, isOpponent, alpha);
  let eye = resolveColor(baseEye, isOpponent, alpha);
  const skin = resolveColor(baseSkin, isOpponent, alpha);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    eye = resolveColor(`hsl(${hue}, 95%, 55%)`, isOpponent);
    suit = resolveColor(`hsl(${(hue + 220) % 360}, 70%, 35%)`, isOpponent);
    wrap = resolveColor(baseWrap, isOpponent);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    SHEIK_TRUE_HEIGHT,
    0x3e,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawSheikAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        suit,
        suitDeep,
        wrap,
        hair,
        eye,
        skin,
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
  const faceFront = jointPt(rig, 8);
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
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      22 * u,
      16 * u,
      suit,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      19 * u,
      14 * u,
      suitDeep,
      outline,
      outlineWidth,
      undefined,
      6 * u,
      4 * u,
    );
    // Sleek ninja boot
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -20, 14),
        offsetPt(rig, foot, 18, 12),
        { x: toe.x + dir * 10 * u, y: Math.min(y, toe.y + 4 * u) },
        { x: foot.x - dir * 24 * u, y: Math.min(y, toe.y + 4 * u) },
      ],
      suit,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (
    sh: typeof lSh,
    elb: typeof lElb,
    hand: typeof lHand,
    tip: typeof lTip,
    showWrap: boolean,
  ) => {
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      14 * u,
      12 * u,
      suitDeep,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      14 * u,
      13 * u,
      showWrap ? wrap : suitDeep,
      outline,
      outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      { x: (hand.x + tip.x) / 2, y: (hand.y + tip.y) / 2 },
      18 * u * rig.xScale,
      14 * u,
      boneBasis(hand, tip).dir,
      skin,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Pelvis dark navy shorts base
    drawPoly(
      ctx,
      [
        offsetPt(rig, waist, -36, -6),
        offsetPt(rig, waist, 44, -6),
        offsetPt(rig, waist, 64, -76),
        offsetPt(rig, waist, -32, -88),
      ],
      suitDeep,
      outline,
      outlineWidth,
    );
    // White cloth chest armor over slim torso
    drawPoly(
      ctx,
      [
        offsetPt(rig, lSh, 4, 8),
        offsetPt(rig, rSh, -4, 8),
        offsetPt(rig, waist, -34, -44),
        offsetPt(rig, waist, 56, -24),
      ],
      wrap,
      outline,
      outlineWidth,
    );
    // Bold crimson Sheikah eye emblem + tear drop on chest
    const chestCx = (lSh.x + rSh.x) / 2 + dir * 10 * u;
    const chestCy = (lSh.y + waist.y) / 2 + 12 * u;
    drawEllipse(
      ctx,
      chestCx,
      chestCy,
      26 * u * rig.xScale,
      14 * u,
      wrap,
      eye,
      2.2,
    );
    drawEllipse(ctx, chestCx, chestCy, 8 * u * rig.xScale, 8 * u, eye);
    drawOrientedLimb(
      ctx,
      { x: chestCx, y: chestCy + 14 * u },
      { x: chestCx + dir * 2 * u, y: chestCy + 42 * u },
      5 * u,
      9 * u,
      eye,
    );

    // High white ninja scarf hiding lower face
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -36, 30),
        offsetPt(rig, neck, 50, 22),
        offsetPt(rig, neck, 46, -28),
        offsetPt(rig, neck, -28, -24),
      ],
      wrap,
      outline,
      outlineWidth,
    );

    // Subtle shadowed face peeking above scarf
    drawEllipse(
      ctx,
      head.x + dir * 16 * u,
      head.y - 6 * u,
      36 * u * rig.xScale,
      30 * u,
      skin,
    );
    // Short blonde ponytail / braid peeking behind scarf
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -26, 12),
        offsetPt(rig, head, -58, -16),
        offsetPt(rig, head, -16, -12),
      ],
      hair,
      outline,
      outlineWidth,
    );
    // Golden blonde bangs sweeping forward
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -32, 24),
        offsetPt(rig, faceFront, 6, 18),
        offsetPt(rig, faceFront, -8, -28),
        offsetPt(rig, head, 18, -4),
        offsetPt(rig, head, -18, -14),
      ],
      hair,
      outline,
      outlineWidth,
    );
    // White wrapped turban / headband crown snugly sitting on bangs
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -32, 20),
        offsetPt(rig, head, -20, 74),
        offsetPt(rig, head, 36, 70),
        offsetPt(rig, head, 48, 20),
      ],
      wrap,
      outline,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(13, 14, 15, 16);
      drawArm(lSh, lElb, lHand, lTip, false);
    },
    drawBodyAndHead,
    () => {
      drawLeg(17, 18, 19, 20);
      drawArm(rSh, rElb, rHand, rTip, true);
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
