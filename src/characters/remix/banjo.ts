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

const BANJO_TRUE_HEIGHT = 520;

const KAZOOIE_OUT_STATES = new Set([
  0x4f, // getup-facedown
  0x5f, // ledge-slow
  0xc1, // ftilt-up
  0xc3, // ftilt
  0xc5, // ftilt-down
  0xc7, // utilt
  0xc9, // dtilt
  0xcc, // fsmash
  0xcf, // usmash
  0xd0, // dsmash
  0xd1, // nair
  0xd2, // fair
  0xd4, // uair
  0xe2, // egg-fired-forward
  0xe5, // egg-fired-forward
  0xe7, // beak-buster
  0xe8, // beak-buster-landing
  0xe9, // down-special-on-the-ground
  0xeb, // beak-buster-diving
  0xf0, // up-special-attack
]);

interface BanjoPalette {
  fur: string;
  skin: string;
  shorts: string;
  pack: string;
  belt: string;
  kazRed: string;
  kazOrange: string;
  kazBeak: string;
  eyeWhite: string;
  eyeIris: string;
  outline: string;
  outlineWidth: number;
}

function drawBanjoAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: BanjoPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Joint indices (banjo 0x44, len=22)
  const pelvis = j(0);
  const lSh = j(1);
  const lElb = j(2);
  const lHand = j(3);
  const lTip = j(4);
  const neck = j(5);
  const head = j(6);
  const faceFront = j(7);
  const rSh = j(8);
  const rElb = j(9);
  const rHand = j(10);
  const rTip = j(11);
  const back1 = j(12);
  const backTip = j(13);
  const lHip = j(14);
  const lKnee = j(15);
  const lFoot = j(16);
  const lToe = j(17);
  const rHip = j(18);
  const rKnee = j(19);
  const rFoot = j(20);
  const rToe = j(21);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const torsoUp = normPt(subPt(neck, pelvis), worldUp);
  const torsoRight = perpPt(torsoUp);
  const torsoFwdSign = dotPt(worldFwd, torsoRight) >= -0.05 ? 1 : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  // Head basis along head -> face_front (snout)
  const snoutVec = subPt(faceFront, head);
  const snoutLen = lenPt(snoutVec);
  const headFwd = snoutLen > 12 * u ? normPt(snoutVec, torsoFwd) : torsoFwd;
  const rawHeadPerp = perpPt(headFwd);
  const headUp =
    dotPt(rawHeadPerp, torsoUp) >= 0 ? rawHeadPerp : mulPt(rawHeadPerp, -1);

  const drawKazooie = () => {
    if (!KAZOOIE_OUT_STATES.has(actionStateId)) return;

    // Ignore degenerate zero-length back_tip joint when it sits on top of back1 (per GUIDE.md)
    const rawVec = subPt(backTip, back1);
    const rawLen = lenPt(rawVec);
    let kazStart = back1;
    let kazEnd = backTip;
    let kazDir: JointPoint;

    if (rawLen > 24 * u) {
      kazDir = normPt(rawVec, headFwd);
    } else {
      // Fallback for moves where back_tip collapses onto back1: peek above/forward from backpack
      kazDir = normPt(addPt(mulPt(headFwd, 0.8), mulPt(torsoUp, 0.6)), headFwd);
      kazStart = basisPt(back1, torsoFwd, torsoUp, 0, 26 * u);
      kazEnd = addPt(kazStart, mulPt(kazDir, 165 * u));
    }
    const kazLen = Math.max(
      115 * u,
      Math.min(310 * u, lenPt(subPt(kazEnd, kazStart))),
    );
    const tipPt = addPt(kazStart, mulPt(kazDir, kazLen));
    const rawPerp = perpPt(kazDir);
    const kazUp = dotPt(rawPerp, worldUp) >= 0 ? rawPerp : mulPt(rawPerp, -1);

    // Flared orange-red wings behind Kazooie's neck
    const wingBase = lerpPt(kazStart, tipPt, 0.25);
    drawPoly(
      ctx,
      [
        wingBase,
        basisPt(wingBase, kazDir, kazUp, -24 * u, 54 * u),
        basisPt(wingBase, kazDir, kazUp, 56 * u, 28 * u),
      ],
      pal.kazOrange,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        wingBase,
        basisPt(wingBase, kazDir, kazUp, -18 * u, -42 * u),
        basisPt(wingBase, kazDir, kazUp, 52 * u, -20 * u),
      ],
      pal.kazRed,
      pal.outline,
      pal.outlineWidth,
    );

    // Red feathered neck / body segment
    const headBase = lerpPt(kazStart, tipPt, 0.62);
    drawOrientedLimb(
      ctx,
      kazStart,
      headBase,
      20 * u,
      16 * u,
      pal.kazRed,
      pal.outline,
      pal.outlineWidth,
    );
    // Head + crest
    drawOrientedEllipse(
      ctx,
      headBase,
      26 * u,
      20 * u,
      kazDir,
      pal.kazRed,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(headBase, kazDir, kazUp, -14 * u, 14 * u),
        basisPt(headBase, kazDir, kazUp, -32 * u, 42 * u),
        basisPt(headBase, kazDir, kazUp, 8 * u, 20 * u),
      ],
      pal.kazRed,
      pal.outline,
      0.9,
    );
    // Sharp yellow Kazooie beak pointing to tipPt
    drawPoly(
      ctx,
      [
        basisPt(headBase, kazDir, kazUp, 12 * u, 13 * u),
        tipPt,
        basisPt(headBase, kazDir, kazUp, 12 * u, -10 * u),
      ],
      pal.kazBeak,
      pal.outline,
      pal.outlineWidth,
    );
    // Bright white eye
    drawEllipse(
      ctx,
      basisPt(headBase, kazDir, kazUp, 8 * u, 6 * u).x,
      basisPt(headBase, kazDir, kazUp, 8 * u, 6 * u).y,
      6 * u,
      6 * u,
      pal.eyeWhite,
    );
  };

  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const thigh = boneBasis(hip, knee, mulPt(torsoUp, -1));
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      40 * u,
      38 * u,
      pal.shorts,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      16 * u,
      8 * u,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      30 * u,
      26 * u,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
      thigh.dir,
      4 * u,
      10 * u,
    );
    // Big blocky peachy bear foot
    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const footDir = footLen > 12 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const reach =
      footLen > 12 * u ? Math.min(footLen + 14 * u, 108 * u) : 76 * u;
    const footPerp = perpPt(footDir);
    const heel = addPt(foot, mulPt(footDir, -28 * u));
    const toeEnd = addPt(foot, mulPt(footDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(footPerp, -22 * u)),
        addPt(toeEnd, mulPt(footPerp, -16 * u)),
        addPt(toeEnd, mulPt(footPerp, 16 * u)),
        addPt(heel, mulPt(footPerp, 22 * u)),
      ],
      pal.skin,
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
      29 * u,
      27 * u,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      12 * u,
      8 * u,
    );
    drawEllipse(ctx, elb.x, elb.y, 24 * u, 24 * u, pal.fur);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      27 * u,
      25 * u,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      6 * u,
      6 * u,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const fistDir =
      tipLen > 6 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    const fistCenter =
      tipLen > 6 * u
        ? addPt(hand, mulPt(fistDir, Math.min(tipLen * 0.45, 28 * u)))
        : hand;
    drawOrientedEllipse(
      ctx,
      fistCenter,
      Math.max(36 * u, Math.min(54 * u, 24 * u + tipLen * 0.28)),
      Math.max(32 * u, Math.min(44 * u, 22 * u + tipLen * 0.2)),
      fistDir,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorsoAndPack = () => {
    const hipMid = midPt(lHip, rHip);
    const pelvisBot = addPt(
      pelvis,
      mulPt(
        torsoUp,
        Math.min(-24 * u, dotPt(subPt(hipMid, pelvis), torsoUp) * 0.8),
      ),
    );
    // Blue boxy backpack anchored behind torso around back1
    const packCenter = basisPt(pelvis, torsoFwd, torsoUp, -70 * u, 42 * u);
    drawPoly(
      ctx,
      [
        basisPt(packCenter, torsoFwd, torsoUp, -46 * u, 60 * u),
        basisPt(packCenter, torsoFwd, torsoUp, 44 * u, 62 * u),
        basisPt(packCenter, torsoFwd, torsoUp, 42 * u, -62 * u),
        basisPt(packCenter, torsoFwd, torsoUp, -48 * u, -58 * u),
      ],
      pal.pack,
      pal.outline,
      pal.outlineWidth,
    );

    // Bear torso
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -54 * u, 8 * u),
        basisPt(neck, torsoFwd, torsoUp, 44 * u, 4 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 62 * u, 16 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -48 * u, 16 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    // Peachy belly patch
    drawOrientedEllipse(
      ctx,
      basisPt(lerpPt(pelvisBot, neck, 0.45), torsoFwd, torsoUp, 36 * u, 0),
      28 * u,
      54 * u,
      torsoFwd,
      pal.skin,
    );
    // Blue backpack strap across shoulder
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -30 * u, 16 * u),
        basisPt(neck, torsoFwd, torsoUp, 12 * u, 14 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 56 * u, 28 * u),
        basisPt(pelvis, torsoFwd, torsoUp, 38 * u, 12 * u),
      ],
      pal.pack,
      pal.outline,
      0.9,
    );

    // Yellow shorts + black belt
    drawPoly(
      ctx,
      [
        basisPt(pelvisBot, torsoFwd, torsoUp, -52 * u, 26 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 62 * u, 26 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 68 * u, -54 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -56 * u, -54 * u),
      ],
      pal.shorts,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(pelvisBot, torsoFwd, torsoUp, -52 * u, 28 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 62 * u, 28 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, 62 * u, 10 * u),
        basisPt(pelvisBot, torsoFwd, torsoUp, -52 * u, 10 * u),
      ],
      pal.belt,
    );
  };

  const drawHead = () => {
    const effSnout = Math.max(118 * u, Math.min(200 * u, snoutLen));
    // Bear head with forward hair bang
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -58 * u, -10 * u),
        basisPt(head, headFwd, headUp, -10 * u, 104 * u),
        basisPt(head, headFwd, headUp, 58 * u, 112 * u),
        basisPt(head, headFwd, headUp, 114 * u, 78 * u),
        basisPt(head, headFwd, headUp, 74 * u, 76 * u),
        basisPt(head, headFwd, headUp, 52 * u, -12 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    // Small rounded bear ear
    const earPos = basisPt(head, headFwd, headUp, 24 * u, 82 * u);
    drawOrientedEllipse(
      ctx,
      earPos,
      14 * u,
      18 * u,
      headUp,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    // Chunky Banjo snout
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 40 * u, 44 * u),
        basisPt(head, headFwd, headUp, effSnout - 28 * u, 18 * u),
        basisPt(head, headFwd, headUp, effSnout, -6 * u),
        basisPt(head, headFwd, headUp, effSnout - 36 * u, -52 * u),
        basisPt(head, headFwd, headUp, 50 * u, -46 * u),
      ],
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
    // Black chunky nose
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, effSnout - 46 * u, 12 * u),
        basisPt(head, headFwd, headUp, effSnout - 18 * u, 28 * u),
        basisPt(head, headFwd, headUp, effSnout + 2 * u, 2 * u),
        basisPt(head, headFwd, headUp, effSnout - 28 * u, -24 * u),
      ],
      pal.belt,
    );
    // Bright white bear eye + blue iris
    const eyePt = basisPt(head, headFwd, headUp, 62 * u, 64 * u);
    drawOrientedEllipse(
      ctx,
      eyePt,
      14 * u,
      22 * u,
      headFwd,
      pal.eyeWhite,
      pal.outline,
      0.9,
    );
    const irisPt = basisPt(head, headFwd, headUp, 66 * u, 62 * u);
    drawOrientedEllipse(ctx, irisPt, 7 * u, 12 * u, headFwd, pal.eyeIris);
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

  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorsoAndPack();
  drawKazooie();
  drawHead();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

export function drawBanjoPolygons(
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

  // Colors from banjo/palette.json & idle.png (Kazooie is tucked away when standing!)
  const baseFur = isMountain ? "#78350f" : isAutumn ? "#7c2d12" : "#944218";
  const baseSkin = isMountain ? "#fde68a" : isAutumn ? "#fdba74" : "#f0a078";
  const baseShorts = isMountain ? "#facc15" : isAutumn ? "#eab308" : "#ffd600";
  const basePack = isMountain ? "#2563eb" : isAutumn ? "#1d4ed8" : "#008cff";
  const baseBelt = isMountain ? "#1e293b" : isAutumn ? "#292524" : "#212121";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let fur = resolveColor(baseFur, isOpponent);
  let skin = resolveColor(baseSkin, isOpponent);
  let shorts = resolveColor(baseShorts, isOpponent);
  let pack = resolveColor(basePack, isOpponent);
  let belt = resolveColor(baseBelt, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 12) % 360;
    shorts = resolveColor(`hsl(${hue}, 90%, 55%)`, isOpponent);
    pack = resolveColor(`hsl(${(hue + 180) % 360}, 90%, 52%)`, isOpponent);
  } else if (isRoll) {
    fur = resolveColor(baseFur, isOpponent, 0.45);
    skin = resolveColor(baseSkin, isOpponent, 0.45);
    shorts = resolveColor(baseShorts, isOpponent, 0.45);
    pack = resolveColor(basePack, isOpponent, 0.45);
    belt = resolveColor(baseBelt, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    BANJO_TRUE_HEIGHT,
    0x44,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawBanjoAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        fur,
        skin,
        shorts,
        pack,
        belt,
        kazRed: resolveColor("#dc2626", isOpponent, isRoll ? 0.45 : 1),
        kazOrange: resolveColor("#f97316", isOpponent, isRoll ? 0.45 : 1),
        kazBeak: resolveColor("#facc15", isOpponent, isRoll ? 0.45 : 1),
        eyeWhite: resolveColor("#f8fafc", isOpponent, isRoll ? 0.45 : 1),
        eyeIris: resolveColor("#1d4ed8", isOpponent, isRoll ? 0.45 : 1),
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
  const xs = rig.xScale;

  // Joint indices (banjo 0x44, len=22)
  // 0 pelvis, 5 neck, 6 head, 7 face_front, 12 back1, 13 back_tip
  // left (-1): 1 sh, 2 elb, 3 hand, 4 tip; 14 hip, 15 knee, 16 foot, 17 toe
  // right (+1): 8 sh, 9 elb, 10 hand, 11 tip; 18 hip, 19 knee, 20 foot, 21 toe
  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 5);
  const head = jointPt(rig, 6);
  const faceFront = jointPt(rig, 7);
  const back1 = jointPt(rig, 12);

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
    // Yellow shorts leg cuff
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      44 * u * xs,
      48 * u * xs,
      shorts,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      24 * u,
      10 * u,
    );
    // Thick brown bear shin
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      34 * u * xs,
      30 * u * xs,
      fur,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      4 * u,
      14 * u,
    );
    // Big blocky peachy bear foot
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -66 * xs, 40),
        offsetPt(rig, foot, 20 * xs, 34),
        offsetPt(rig, toe, 16 * xs, 40),
        offsetPt(rig, toe, 22 * xs, 0),
        offsetPt(rig, foot, -70 * xs, -28),
      ],
      skin,
      outline,
      outlineWidth,
    );
  };

  const drawArm = (shI: number, elbI: number, handI: number, tipI: number) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    const tip = jointPt(rig, tipI);
    // Thick brown bear arm (single clean connected limb sh -> elb -> hand)
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      32 * u * xs,
      30 * u * xs,
      fur,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      12 * u,
      8 * u,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      30 * u * xs,
      29 * u * xs,
      fur,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      6 * u,
      6 * u,
    );
    // Big chunky peachy bear fist
    drawEllipse(
      ctx,
      (hand.x + tip.x) / 2,
      (hand.y + tip.y) / 2,
      44 * u * xs,
      36 * u,
      skin,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Blue boxy backpack anchored to back1 joint
    drawPoly(
      ctx,
      [
        offsetPt(rig, back1, -48 * xs, 64),
        offsetPt(rig, back1, 56 * xs, 68),
        offsetPt(rig, back1, 46 * xs, -68),
        offsetPt(rig, back1, -56 * xs, -64),
      ],
      pack,
      outline,
      outlineWidth,
    );

    // Bear torso
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -58 * xs, 12),
        offsetPt(rig, neck, 44 * xs, 4),
        offsetPt(rig, pelvis, 64 * xs, -72),
        offsetPt(rig, pelvis, -48 * xs, -72),
      ],
      fur,
      outline,
      outlineWidth,
    );
    // Warm peachy belly patch
    drawEllipse(
      ctx,
      pelvis.x + rig.dir * 38 * u * xs,
      pelvis.y - 12 * u,
      32 * u * xs,
      64 * u,
      skin,
    );
    // Blue backpack strap across shoulder
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -34 * xs, 28),
        offsetPt(rig, neck, 10 * xs, 26),
        offsetPt(rig, pelvis, 58 * xs, 34),
        offsetPt(rig, pelvis, 40 * xs, 18),
      ],
      pack,
      outline,
      0.9,
    );

    // Bright yellow shorts + black belt band
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -52 * xs, -56),
        offsetPt(rig, pelvis, 62 * xs, -56),
        offsetPt(rig, pelvis, 72 * xs, -138),
        offsetPt(rig, pelvis, -56 * xs, -142),
      ],
      shorts,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -52 * xs, -54),
        offsetPt(rig, pelvis, 62 * xs, -54),
        offsetPt(rig, pelvis, 62 * xs, -74),
        offsetPt(rig, pelvis, -52 * xs, -74),
      ],
      belt,
    );

    // Bear head with hair bang pointing forward
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -62 * xs, -12),
        offsetPt(rig, head, -10 * xs, 108),
        offsetPt(rig, head, 62 * xs, 118),
        offsetPt(rig, head, 122 * xs, 82),
        offsetPt(rig, head, 78 * xs, 80),
        offsetPt(rig, head, 56 * xs, -14),
      ],
      fur,
      outline,
      outlineWidth,
    );
    // Cute small rounded bear ear
    drawEllipse(
      ctx,
      head.x + rig.dir * 26 * u * xs,
      head.y - 84 * u,
      14 * u * xs,
      18 * u,
      fur,
      outline,
      outlineWidth,
    );

    // Iconic big chunky Banjo snout reaching face_front
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 44 * xs, 48),
        offsetPt(rig, faceFront, -54 * xs, 0),
        offsetPt(rig, faceFront, -26 * xs, 28),
        offsetPt(rig, faceFront, -4 * xs, -6),
        offsetPt(rig, faceFront, -40 * xs, -62),
        offsetPt(rig, head, 122 * xs, -64),
        offsetPt(rig, head, 92 * xs, -26),
        offsetPt(rig, head, 54 * xs, -48),
      ],
      skin,
      outline,
      outlineWidth,
    );
    // Bold black chunky nose at snout tip
    drawPoly(
      ctx,
      [
        offsetPt(rig, faceFront, -58 * xs, 12),
        offsetPt(rig, faceFront, -24 * xs, 34),
        offsetPt(rig, faceFront, 0, 2),
        offsetPt(rig, faceFront, -36 * xs, -30),
      ],
      belt,
    );
    // Bright white bear eye
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        head.x + rig.dir * 66 * u * xs,
        head.y - 68 * u,
        14 * u * xs,
        24 * u,
        resolveColor("#f8fafc", isOpponent),
        outline,
        0.9,
      );
      drawEllipse(
        ctx,
        head.x + rig.dir * 71 * u * xs,
        head.y - 66 * u,
        7 * u * xs,
        13 * u,
        resolveColor("#1d4ed8", isOpponent),
      );
    }
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(14, 15, 16, 17);
      drawArm(1, 2, 3, 4);
    },
    drawBodyAndHead,
    () => {
      drawLeg(18, 19, 20, 21);
      drawArm(8, 9, 10, 11);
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
