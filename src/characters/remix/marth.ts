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

const MARTH_TRUE_HEIGHT = 601;

interface MarthPalette {
  tunic: string;
  darkBlue: string;
  cape: string;
  capeLining: string;
  boot: string;
  gold: string;
  silver: string;
  skin: string;
  outline: string;
  outlineWidth: number;
}

function drawMarthAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: MarthPalette,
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
  const swordBase = j(12);
  const swordTip = j(13);
  const cape1 = j(14);
  const cape2 = j(15);
  const cape3 = j(16);
  const capeTip = j(17);
  const rPauldron = j(18);
  const rPauldronTip = j(19);
  const lPauldron = j(20);
  const lPauldronTip = j(21);
  const lHip = j(22);
  const lKnee = j(23);
  const lFoot = j(24);
  const lToe = j(25);
  const rHip = j(26);
  const rKnee = j(27);
  const rFoot = j(28);
  const rToe = j(29);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  // Infer forward facing from feet/toes or cape trail when clear, else fall back to worldFwd
  const hips = midPt(lHip, rHip);
  const footFwdVec = addPt(subPt(lToe, lFoot), subPt(rToe, rFoot));
  const capeTrailVec = subPt(capeTip, cape1);
  const torsoUp = normPt(subPt(neck, hips), worldUp);
  const torsoRight = perpPt(torsoUp);
  let fwdHint = worldFwd;
  if (actionStateId === 0xd3 || actionStateId === 0x4f) {
    fwdHint = mulPt(worldFwd, -1);
  } else if (
    lenPt(footFwdVec) > 25 * u &&
    Math.abs(dotPt(footFwdVec, torsoRight)) > 15 * u
  ) {
    fwdHint =
      dotPt(footFwdVec, torsoRight) >= 0 ? torsoRight : mulPt(torsoRight, -1);
  } else if (lenPt(capeTrailVec) > 40 * u) {
    fwdHint =
      dotPt(capeTrailVec, torsoRight) <= 0 ? torsoRight : mulPt(torsoRight, -1);
  }
  const torsoBasis = makeFacingBasis(
    hips,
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
    addPt(head, mulPt(tFwd, 140 * u)),
    tUp,
    tFwd,
  );
  const hUp = headBasis.up;
  const hFwd = headBasis.fwd;

  const drawCape = () => {
    const chain = [cape1, cape2, cape3, capeTip];
    const widths = [16 * u, 28 * u, 42 * u, 54 * u];
    const normals: JointPoint[] = [];
    for (let i = 0; i < chain.length; i++) {
      const a = chain[Math.max(0, i - 1)]!;
      const b = chain[Math.min(chain.length - 1, i + 1)]!;
      const d = boneBasis(a, b, mulPt(tUp, -1)).dir;
      let n = perpPt(d);
      if (i > 0 && dotPt(n, normals[i - 1]!) < 0) n = mulPt(n, -1);
      normals.push(n);
    }
    const cLen =
      lenPt(subPt(cape2, cape1)) +
      lenPt(subPt(cape3, cape2)) +
      lenPt(subPt(capeTip, cape3));
    if (cLen < 20 * u) return;

    // Crimson lining peeking along the bottom/underside edge, tapering smoothly from neck
    const liningLeft: JointPoint[] = [];
    const liningRight: JointPoint[] = [];
    const outerLeft: JointPoint[] = [];
    const outerRight: JointPoint[] = [];
    const backSign = dotPt(normals[0]!, tFwd) >= 0 ? 1 : -1;
    for (let i = 0; i < chain.length; i++) {
      const p = chain[i]!;
      const n = mulPt(normals[i]!, backSign);
      const w = widths[i]!;
      const shift = i === 0 ? 2 * u : (5 + i * 6) * u;
      liningLeft.push(addPt(p, mulPt(n, -w * 0.55 + shift)));
      liningRight.push(addPt(p, mulPt(n, w * 0.78 + shift)));
      outerLeft.push(addPt(p, mulPt(n, -w * 0.85)));
      outerRight.push(addPt(p, mulPt(n, w * 0.62)));
    }
    drawPoly(
      ctx,
      [...liningLeft, ...liningRight.reverse()],
      pal.capeLining,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [...outerLeft, ...outerRight.reverse()],
      pal.cape,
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
    const thigh = boneBasis(hip, knee, mulPt(tUp, -1));
    const shin = boneBasis(knee, foot, thigh.dir);
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      22 * u,
      20 * u,
      pal.darkBlue,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      8 * u,
      4 * u,
    );
    drawEllipse(ctx, knee.x, knee.y, 19 * u, 19 * u, pal.darkBlue);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      25 * u,
      23 * u,
      pal.boot,
      pal.outline,
      pal.outlineWidth,
      shin.dir,
      6 * u,
      6 * u,
    );
    // Silver boot cuff band oriented perpendicular to shin
    drawOrientedLimb(
      ctx,
      addPt(knee, mulPt(shin.dir, -8 * u)),
      addPt(knee, mulPt(shin.dir, 18 * u)),
      26.5 * u,
      26.5 * u,
      pal.silver,
      pal.outline,
      0.9,
      shin.dir,
    );
    // Boot foot
    const fVec = subPt(toe, foot);
    const fl = lenPt(fVec);
    const fDir = fl > 10 * u ? normPt(fVec, tFwd) : tFwd;
    const fPerp = perpPt(fDir);
    const reach = fl > 10 * u ? Math.max(fl + 10 * u, 50 * u) : 50 * u;
    const heel = addPt(foot, mulPt(fDir, -20 * u));
    const tip = addPt(foot, mulPt(fDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -20 * u)),
        addPt(tip, mulPt(fPerp, -13 * u)),
        addPt(tip, mulPt(fPerp, 13 * u)),
        addPt(heel, mulPt(fPerp, 20 * u)),
      ],
      pal.boot,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawSword = () => {
    const blade = boneBasis(swordBase, swordTip, tFwd);
    if (blade.length < 30 * u) return;
    const bDir = blade.dir;
    const bN = blade.normal;

    // Hilt handle & pommel
    const gripEnd = addPt(swordBase, mulPt(bDir, -56 * u));
    drawOrientedLimb(
      ctx,
      gripEnd,
      swordBase,
      11 * u,
      11 * u,
      pal.capeLining,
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

    // Bold Falchion silver blade with tapered point & fuller line
    const shoulder = addPt(swordBase, mulPt(bDir, blade.length * 0.8));
    drawPoly(
      ctx,
      [
        addPt(swordBase, mulPt(bN, -26 * u)),
        addPt(shoulder, mulPt(bN, -21 * u)),
        swordTip,
        addPt(shoulder, mulPt(bN, 21 * u)),
        addPt(swordBase, mulPt(bN, 26 * u)),
      ],
      pal.silver,
      pal.outline,
      pal.outlineWidth,
    );
    ctx.beginPath();
    ctx.moveTo(swordBase.x + bDir.x * 20 * u, swordBase.y + bDir.y * 20 * u);
    ctx.lineTo(shoulder.x - bDir.x * 6 * u, shoulder.y - bDir.y * 6 * u);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1.2, 7 * u);
    ctx.stroke();

    // Bold gold crossguard wings
    drawOrientedLimb(
      ctx,
      addPt(swordBase, mulPt(bN, -50 * u)),
      addPt(swordBase, mulPt(bN, 50 * u)),
      16 * u,
      16 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      bN,
    );
  };

  const drawArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
    withSword: boolean,
  ) => {
    const upper = boneBasis(sh, elb, tFwd);
    const fore = boneBasis(elb, hand, upper.dir);
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      16 * u,
      14 * u,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
      upper.dir,
    );
    drawEllipse(ctx, elb.x, elb.y, 14 * u, 14 * u, pal.skin);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      16 * u,
      15 * u,
      pal.darkBlue,
      pal.outline,
      pal.outlineWidth,
      fore.dir,
    );
    const tv = subPt(tip, hand);
    const tl = lenPt(tv);
    const handDir = tl > 6 * u ? normPt(tv, fore.dir) : fore.dir;
    const handC =
      tl > 6 * u
        ? addPt(hand, mulPt(handDir, Math.min(tl * 0.4, 14 * u)))
        : hand;
    drawOrientedEllipse(
      ctx,
      handC,
      18 * u,
      16 * u,
      handDir,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    if (withSword) drawSword();
  };

  const drawPauldron = (p: JointPoint, tip: JointPoint) => {
    const b = boneBasis(p, tip, tFwd);
    const ext = Math.max(b.length, 32 * u);
    const end = addPt(p, mulPt(b.dir, ext));
    drawOrientedLimb(
      ctx,
      p,
      end,
      20 * u,
      15 * u,
      pal.gold,
      pal.outline,
      pal.outlineWidth,
      b.dir,
      8 * u,
      8 * u,
    );
  };

  const drawTorso = () => {
    const skirtBase = addPt(hips, mulPt(tUp, -56 * u));
    // Upper tunic
    drawPoly(
      ctx,
      [
        basisPt(neck, tFwd, tUp, -52 * u, 0),
        basisPt(neck, tFwd, tUp, 52 * u, 0),
        basisPt(waist, tFwd, tUp, 44 * u, 0),
        basisPt(waist, tFwd, tUp, -42 * u, 0),
      ],
      pal.tunic,
      pal.outline,
      pal.outlineWidth,
    );
    // Flared skirt
    drawPoly(
      ctx,
      [
        basisPt(waist, tFwd, tUp, -44 * u, 0),
        basisPt(waist, tFwd, tUp, 46 * u, 0),
        basisPt(skirtBase, tFwd, tUp, 62 * u, 0),
        basisPt(skirtBase, tFwd, tUp, -56 * u, 0),
      ],
      pal.tunic,
      pal.outline,
      pal.outlineWidth,
    );
    // Gold belt
    drawPoly(
      ctx,
      [
        basisPt(waist, tFwd, tUp, -46 * u, 11 * u),
        basisPt(waist, tFwd, tUp, 48 * u, 11 * u),
        basisPt(waist, tFwd, tUp, 48 * u, -11 * u),
        basisPt(waist, tFwd, tUp, -46 * u, -11 * u),
      ],
      pal.gold,
    );
  };

  const drawHead = () => {
    const hLen = Math.max(82 * u, lenPt(subPt(headTop, head)));
    const headC = midPt(head, addPt(head, mulPt(hUp, hLen * 0.52)));
    drawOrientedEllipse(
      ctx,
      headC,
      50 * u,
      46 * u,
      hUp,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Sleek spiky dark-blue hair shell
    drawPoly(
      ctx,
      [
        basisPt(head, hFwd, hUp, -40 * u, 10 * u),
        basisPt(head, hFwd, hUp, -64 * u, hLen * 0.65),
        basisPt(head, hFwd, hUp, -52 * u, hLen * 1.0),
        basisPt(head, hFwd, hUp, -16 * u, hLen * 1.18),
        basisPt(head, hFwd, hUp, 22 * u, hLen * 1.12),
        basisPt(head, hFwd, hUp, 46 * u, hLen * 0.72),
        basisPt(head, hFwd, hUp, 42 * u, hLen * 0.4),
        basisPt(head, hFwd, hUp, 12 * u, hLen * 0.56),
        basisPt(head, hFwd, hUp, -14 * u, hLen * 0.14),
      ],
      pal.darkBlue,
      pal.outline,
      pal.outlineWidth,
    );
    // Subtle gold tiara band
    drawOrientedLimb(
      ctx,
      basisPt(head, hFwd, hUp, -24 * u, hLen * 0.7),
      basisPt(head, hFwd, hUp, 38 * u, hLen * 0.72),
      5 * u,
      5 * u,
      pal.gold,
    );
  };

  const leftIsNear = !facingRight;
  drawCape();
  if (!leftIsNear) {
    drawArm(lSh, lElb, lHand, lTip, false);
    drawLeg(lHip, lKnee, lFoot, lToe);
    drawPauldron(lPauldron, lPauldronTip);
    drawLeg(rHip, rKnee, rFoot, rToe);
    drawTorso();
    drawHead();
    drawPauldron(rPauldron, rPauldronTip);
    drawArm(rSh, rElb, rHand, rHand, true);
  } else {
    drawArm(rSh, rElb, rHand, rHand, true);
    drawLeg(rHip, rKnee, rFoot, rToe);
    drawPauldron(rPauldron, rPauldronTip);
    drawLeg(lHip, lKnee, lFoot, lToe);
    drawTorso();
    drawHead();
    drawPauldron(lPauldron, lPauldronTip);
    drawArm(lSh, lElb, lHand, lTip, false);
  }
}

/**
 * MARTH (0x3A) — Stylized minimalist idle aligned to real joints.
 * Turned three-quarter back stance matching Smash Remix idle.png:
 * royal blue tunic, flowing blue cape with crimson lining, gold pauldrons,
 * dark blue hair + gold tiara hint, and silver Falchion held low-forward.
 */
export function drawMarthPolygons(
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

  const baseTunic = isMountain ? "#3b82f6" : isAutumn ? "#334155" : "#4a73ce";
  const baseDarkBlue = isMountain
    ? "#1e3a8a"
    : isAutumn
      ? "#1e293b"
      : "#29316b";
  const baseCape = isMountain ? "#312e81" : isAutumn ? "#3f1d2e" : "#2931a5";
  const baseCapeLining = isMountain
    ? "#e11d48"
    : isAutumn
      ? "#b91c1c"
      : "#c60000";
  const baseBoot = isMountain ? "#2563eb" : isAutumn ? "#475569" : "#424abd";
  const baseGold = isMountain ? "#fde047" : isAutumn ? "#f59e0b" : "#efce00";
  const baseSilver = isMountain ? "#e2e8f0" : isAutumn ? "#d6d3d1" : "#b5bdc6";
  const baseSkin = "#ffddae";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(15, 23, 42, 0.72)";

  const alpha = isRoll ? 0.45 : 1;
  let tunic = resolveColor(baseTunic, isOpponent, alpha);
  const darkBlue = resolveColor(baseDarkBlue, isOpponent, alpha);
  let cape = resolveColor(baseCape, isOpponent, alpha);
  const capeLining = resolveColor(baseCapeLining, isOpponent, alpha);
  const boot = resolveColor(baseBoot, isOpponent, alpha);
  const gold = resolveColor(baseGold, isOpponent, alpha);
  const silver = resolveColor(baseSilver, isOpponent, alpha);
  const skin = resolveColor(baseSkin, isOpponent, alpha);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    cape = resolveColor(`hsl(${hue}, 85%, 45%)`, isOpponent);
    tunic = resolveColor(`hsl(${(hue + 210) % 360}, 75%, 52%)`, isOpponent);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    MARTH_TRUE_HEIGHT,
    0x3a,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawMarthAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        tunic,
        darkBlue,
        cape,
        capeLining,
        boot,
        gold,
        silver,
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
  const headTop = jointPt(rig, 8);
  const rSh = jointPt(rig, 9);
  const rElb = jointPt(rig, 10);
  const rHand = jointPt(rig, 11);
  const swordBase = jointPt(rig, 12);
  const swordTip = jointPt(rig, 13);
  const cape1 = jointPt(rig, 14);
  const cape2 = jointPt(rig, 15);
  const cape3 = jointPt(rig, 16);
  const capeTip = jointPt(rig, 17);
  const rPauldron = jointPt(rig, 18);
  const rPauldronTip = jointPt(rig, 19);
  const lPauldron = jointPt(rig, 20);
  const lPauldronTip = jointPt(rig, 21);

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
      20 * u,
      darkBlue,
      outline,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      26 * u,
      25 * u,
      boot,
      outline,
      outlineWidth,
      undefined,
      10 * u,
      6 * u,
    );
    // Silver boot cuff band
    drawOrientedLimb(
      ctx,
      offsetPt(rig, knee, 0, 12),
      offsetPt(rig, knee, 0, -18),
      27 * u,
      27 * u,
      silver,
      outline,
      0.9,
    );
    // Boot foot
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -24, 14),
        offsetPt(rig, foot, 24, 18),
        { x: toe.x + dir * 10 * u, y: Math.min(y, toe.y + 4 * u) },
        { x: foot.x - dir * 24 * u, y: Math.min(y, foot.y + 12 * u) },
      ],
      boot,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (
    sh: typeof lSh,
    elb: typeof lElb,
    hand: typeof lHand,
    tip: typeof lTip,
    withSword: boolean,
  ) => {
    drawOrientedLimb(ctx, sh, elb, 16 * u, 14 * u, skin, outline, outlineWidth);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      16 * u,
      15 * u,
      darkBlue,
      outline,
      outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      { x: (hand.x + tip.x) / 2, y: (hand.y + tip.y) / 2 },
      18 * u * rig.xScale,
      16 * u,
      boneBasis(elb, hand).dir,
      skin,
      outline,
      outlineWidth,
    );
    if (withSword) {
      const blade = boneBasis(swordBase, swordTip);
      const bDir = blade.dir;
      const bN = blade.normal;
      // Hilt handle
      drawOrientedLimb(
        ctx,
        addPt(swordBase, mulPt(bDir, -46 * u)),
        swordBase,
        8 * u,
        8 * u,
        capeLining,
        outline,
        outlineWidth,
      );
      // Tapered silver Falchion blade
      const shoulder = addPt(swordBase, mulPt(bDir, blade.length * 0.84));
      drawPoly(
        ctx,
        [
          addPt(swordBase, mulPt(bN, -16 * u)),
          addPt(shoulder, mulPt(bN, -13 * u)),
          swordTip,
          addPt(shoulder, mulPt(bN, 13 * u)),
          addPt(swordBase, mulPt(bN, 16 * u)),
        ],
        silver,
        outline,
        outlineWidth,
      );
      // Bold gold crossguard
      drawOrientedLimb(
        ctx,
        addPt(swordBase, mulPt(bN, -36 * u)),
        addPt(swordBase, mulPt(bN, 36 * u)),
        12 * u,
        10 * u,
        gold,
        outline,
        outlineWidth,
      );
    }
  };

  const drawPauldron = (p: typeof rPauldron, tip: typeof rPauldronTip) => {
    drawPoly(
      ctx,
      [
        offsetPt(rig, p, -16 * Math.sign(tip.x - p.x) * dir, 14),
        offsetPt(rig, tip, 10 * Math.sign(tip.x - p.x) * dir, 12),
        offsetPt(rig, tip, 16 * Math.sign(tip.x - p.x) * dir, -10),
        offsetPt(rig, p, -8 * Math.sign(tip.x - p.x) * dir, -14),
      ],
      gold,
      outline,
      outlineWidth,
    );
  };

  const drawBackAndHead = () => {
    // Royal blue tunic + flared skirt
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -54, -4),
        offsetPt(rig, neck, 56, -4),
        offsetPt(rig, waist, 46, -12),
        offsetPt(rig, waist, -42, -12),
      ],
      tunic,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, waist, -44, -10),
        offsetPt(rig, waist, 46, -10),
        offsetPt(rig, waist, 64, -92),
        offsetPt(rig, waist, -58, -92),
      ],
      tunic,
      outline,
      outlineWidth,
    );
    // Gold belt
    drawPoly(
      ctx,
      [
        offsetPt(rig, waist, -46, 8),
        offsetPt(rig, waist, 48, 8),
        offsetPt(rig, waist, 48, -14),
        offsetPt(rig, waist, -46, -14),
      ],
      gold,
    );

    // Crimson cape lining peeking underneath the hem (slimmer)
    drawPoly(
      ctx,
      [
        offsetPt(rig, cape1, -18, 0),
        offsetPt(rig, cape1, 20, -4),
        offsetPt(rig, cape3, 36, 0),
        offsetPt(rig, capeTip, 56, -12),
        offsetPt(rig, capeTip, -32, -14),
        offsetPt(rig, cape3, -18, 0),
      ],
      capeLining,
      outline,
      outlineWidth,
    );
    // Flowing blue outer cape trailing down the back (slimmer so blue tunic/legs show cleanly)
    drawPoly(
      ctx,
      [
        offsetPt(rig, cape1, -36, 8),
        offsetPt(rig, cape1, 24, 4),
        offsetPt(rig, cape2, 24, 0),
        offsetPt(rig, cape3, 28, 0),
        offsetPt(rig, capeTip, 48, -6),
        offsetPt(rig, capeTip, -16, -6),
        offsetPt(rig, cape2, -8, 0),
      ],
      cape,
      outline,
      outlineWidth,
    );

    drawPauldron(lPauldron, lPauldronTip);
    drawPauldron(rPauldron, rPauldronTip);

    // Head (turned away slightly, showing side cheek & jaw)
    drawEllipse(
      ctx,
      (head.x + headTop.x) / 2,
      head.y - 42 * u,
      48 * u * rig.xScale,
      54 * u,
      skin,
      outline,
      outlineWidth,
    );
    // Iconic sleek spiky dark-blue hair shell
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -42, 6),
        offsetPt(rig, head, -62, 54),
        offsetPt(rig, headTop, -58, -6),
        offsetPt(rig, headTop, -24, 16),
        offsetPt(rig, headTop, 16, 12),
        offsetPt(rig, headTop, 36, -24),
        offsetPt(rig, head, 38, 28),
        offsetPt(rig, head, 20, 48),
        offsetPt(rig, head, -16, 4),
      ],
      darkBlue,
      outline,
      outlineWidth,
    );
    // Subtle gold tiara glint on brow
    drawOrientedLimb(
      ctx,
      offsetPt(rig, head, 14, 58),
      offsetPt(rig, headTop, 20, -28),
      4 * u,
      4 * u,
      gold,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawArm(lSh, lElb, lHand, lTip, false);
      drawLeg(22, 23, 24, 25);
    },
    () => {
      drawLeg(26, 27, 28, 29);
      drawBackAndHead();
    },
    () => {
      drawArm(rSh, rElb, rHand, rHand, true);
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
