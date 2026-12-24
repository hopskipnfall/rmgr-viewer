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

const LANKY_TRUE_HEIGHT = 594;

interface LankyPalette {
  orange: string;
  yellow: string;
  blue: string;
  white: string;
  red: string;
  brown: string;
  pupil: string;
  outline: string;
  outlineWidth: number;
}

function drawLankyAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: LankyPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Joint indices (lanky 0x4c, len=21)
  const pelvis = j(0);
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

  const hipMid = midPt(lHip, rHip);
  const torsoUp = normPt(
    subPt(neck, waist),
    normPt(subPt(neck, hipMid), worldUp),
  );
  const torsoRight = perpPt(torsoUp);
  const torsoFwdSign = dotPt(worldFwd, torsoRight) >= -0.05 ? 1 : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);
  void pelvis;

  // Head basis along head -> face_front (snout)
  const snoutVec = subPt(faceFront, head);
  const snoutLen = lenPt(snoutVec);
  const headFwd = snoutLen > 12 * u ? normPt(snoutVec, torsoFwd) : torsoFwd;
  const rawHeadPerp = perpPt(headFwd);
  const headUp =
    dotPt(rawHeadPerp, torsoUp) >= 0 ? rawHeadPerp : mulPt(rawHeadPerp, -1);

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
      34 * u,
      30 * u,
      pal.blue,
      pal.outline,
      pal.outlineWidth,
      mulPt(torsoUp, -1),
      10 * u,
      10 * u,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      24 * u,
      20 * u,
      pal.orange,
      pal.outline,
      pal.outlineWidth,
      mulPt(torsoUp, -1),
      4 * u,
      6 * u,
    );
    // Long flat goofy yellow foot
    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const footDir = footLen > 12 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const reach =
      footLen > 12 * u ? Math.min(footLen + 14 * u, 130 * u) : 82 * u;
    const footPerp = perpPt(footDir);
    const heel = addPt(foot, mulPt(footDir, -26 * u));
    const toeEnd = addPt(foot, mulPt(footDir, reach));
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(footPerp, -18 * u)),
        addPt(toeEnd, mulPt(footPerp, -12 * u)),
        addPt(toeEnd, mulPt(footPerp, 12 * u)),
        addPt(heel, mulPt(footPerp, 18 * u)),
      ],
      pal.yellow,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawLongArm = (
    sh: JointPoint,
    elb: JointPoint,
    hand: JointPoint,
    tip: JointPoint,
    isNear: boolean,
  ) => {
    const thick = isNear ? 28 * u : 23 * u;
    // Crazy-long stretchy orange arm following exact joint positions!
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      thick,
      thick,
      pal.orange,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      10 * u,
      8 * u,
    );
    // White tee sleeve cap near shoulder
    const capLen = Math.min(lenPt(subPt(elb, sh)) * 0.35, 68 * u);
    if (capLen > 12 * u) {
      const shDir = boneBasis(sh, elb, torsoFwd).dir;
      drawOrientedLimb(
        ctx,
        sh,
        addPt(sh, mulPt(shDir, capLen)),
        thick + 5 * u,
        thick + 6 * u,
        pal.white,
        pal.outline,
        pal.outlineWidth,
        shDir,
        10 * u,
        0,
      );
    }
    drawEllipse(ctx, elb.x, elb.y, thick, thick, pal.orange);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      thick,
      23 * u,
      pal.orange,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      6 * u,
      6 * u,
    );
    // Long goofy yellow hand following hand -> tip!
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const handDir =
      tipLen > 8 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    const handRx = Math.max(26 * u, Math.min(110 * u, 16 * u + tipLen * 0.52));
    const handCenter = tipLen > 8 * u ? lerpPt(hand, tip, 0.45) : hand;
    drawOrientedEllipse(
      ctx,
      handCenter,
      handRx,
      24 * u,
      handDir,
      pal.yellow,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const chestMid = lerpPt(waist, neck, 0.55);
    const hipDrop = Math.max(
      46 * u,
      Math.min(
        115 * u,
        dotPt(subPt(hipMid, waist), mulPt(torsoUp, -1)) + 28 * u,
      ),
    );
    const overallsBot = addPt(waist, mulPt(torsoUp, -hipDrop));

    // Orange chest barrel
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -48 * u, 0),
        basisPt(neck, torsoFwd, torsoUp, 56 * u, 4 * u),
        basisPt(waist, torsoFwd, torsoUp, 74 * u, 0),
        basisPt(waist, torsoFwd, torsoUp, -74 * u, 0),
      ],
      pal.orange,
      pal.outline,
      pal.outlineWidth,
    );
    // White shirt chest band
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -48 * u, 0),
        basisPt(neck, torsoFwd, torsoUp, 56 * u, 4 * u),
        basisPt(chestMid, torsoFwd, torsoUp, 66 * u, 0),
        basisPt(chestMid, torsoFwd, torsoUp, -58 * u, 0),
      ],
      pal.white,
      pal.outline,
      pal.outlineWidth,
    );
    // Blue overalls barrel hugging waist -> hipMid cleanly in all orientations (incl. handstands!)
    drawPoly(
      ctx,
      [
        basisPt(waist, torsoFwd, torsoUp, -74 * u, 16 * u),
        basisPt(waist, torsoFwd, torsoUp, 76 * u, 12 * u),
        basisPt(overallsBot, torsoFwd, torsoUp, 64 * u, 0),
        basisPt(overallsBot, torsoFwd, torsoUp, -64 * u, 0),
      ],
      pal.blue,
      pal.outline,
      pal.outlineWidth,
    );
    // Overall strap + yellow button
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, 30 * u, 4 * u),
        basisPt(neck, torsoFwd, torsoUp, 54 * u, -6 * u),
        basisPt(waist, torsoFwd, torsoUp, 38 * u, 12 * u),
        basisPt(waist, torsoFwd, torsoUp, 12 * u, 12 * u),
      ],
      pal.blue,
      pal.outline,
      0.9,
    );
    const btnPos = basisPt(waist, torsoFwd, torsoUp, 24 * u, -2 * u);
    drawEllipse(
      ctx,
      btnPos.x,
      btnPos.y,
      16 * u,
      16 * u,
      pal.yellow,
      pal.outline,
      0.9,
    );
  };

  const drawHead = () => {
    const effSnout = Math.max(106 * u, Math.min(185 * u, snoutLen));
    // Orange head with spiky tuft
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -32 * u, 36 * u),
        basisPt(head, headFwd, headUp, 0, 118 * u),
        basisPt(head, headFwd, headUp, 14 * u, 98 * u),
        basisPt(head, headFwd, headUp, 68 * u, 166 * u),
        basisPt(head, headFwd, headUp, 42 * u, 102 * u),
        basisPt(head, headFwd, headUp, 102 * u, 82 * u),
        basisPt(head, headFwd, headUp, 100 * u, -12 * u),
        basisPt(head, headFwd, headUp, -12 * u, -20 * u),
      ],
      pal.orange,
      pal.outline,
      pal.outlineWidth,
    );
    // Round pale-yellow ear
    const earPos = basisPt(head, headFwd, headUp, 2 * u, 46 * u);
    drawOrientedEllipse(
      ctx,
      earPos,
      18 * u,
      24 * u,
      headUp,
      pal.yellow,
      pal.outline,
      pal.outlineWidth,
    );
    // Big goofy yellow snout
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, 62 * u, 34 * u),
        basisPt(head, headFwd, headUp, effSnout - 12 * u, 38 * u),
        basisPt(head, headFwd, headUp, effSnout + 8 * u, -10 * u),
        basisPt(head, headFwd, headUp, effSnout - 28 * u, -50 * u),
        basisPt(head, headFwd, headUp, 62 * u, -14 * u),
      ],
      pal.yellow,
      pal.outline,
      pal.outlineWidth,
    );
    // Iconic tiny red clown nose
    const nosePos = basisPt(head, headFwd, headUp, effSnout - 8 * u, 36 * u);
    drawOrientedEllipse(
      ctx,
      nosePos,
      15 * u,
      12 * u,
      headFwd,
      pal.red,
      pal.outline,
      0.8,
    );
    // Brown brow ridge + white eye + pupil
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 78 * u, 68 * u),
      18 * u,
      24 * u,
      headFwd,
      pal.brown,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 86 * u, 62 * u),
      12 * u,
      18 * u,
      headFwd,
      pal.white,
      pal.outline,
      0.8,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 92 * u, 60 * u),
      5 * u,
      9 * u,
      headFwd,
      pal.pupil,
    );
  };

  const drawBlowpipe = () => {
    // Grape Shooter blowpipe (0xdf, 0xe0)
    if (actionStateId !== 0xdf && actionStateId !== 0xe0) return;
    const mouth = basisPt(head, headFwd, headUp, 118 * u, -8 * u);
    const pipeEnd = addPt(mouth, mulPt(headFwd, 270 * u));
    drawOrientedLimb(
      ctx,
      mouth,
      pipeEnd,
      13 * u,
      12 * u,
      pal.brown,
      pal.outline,
      pal.outlineWidth,
    );
    // Bamboo rings
    for (const t of [0.35, 0.7, 0.96]) {
      const rp = lerpPt(mouth, pipeEnd, t);
      const perp = perpPt(headFwd);
      drawOrientedLimb(
        ctx,
        addPt(rp, mulPt(perp, -14 * u)),
        addPt(rp, mulPt(perp, 14 * u)),
        4 * u,
        4 * u,
        pal.yellow,
      );
    }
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
  drawLongArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip, false);
  drawTorso();
  drawHead();
  drawBlowpipe();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawLongArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip, true);
}

export function drawLankyKongPolygons(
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

  // Colors from lanky/palette.json & idle.png
  const baseOrange = isMountain ? "#ea580c" : isAutumn ? "#c2410c" : "#ef4a00";
  const baseYellow = isMountain ? "#fde047" : isAutumn ? "#fcd34d" : "#ffd65a";
  const baseBlue = isMountain ? "#2563eb" : isAutumn ? "#1d4ed8" : "#0058f8";
  const baseWhite = isMountain ? "#f8fafc" : isAutumn ? "#fefce8" : "#ffffff";
  const baseRed = isMountain ? "#e11d48" : isAutumn ? "#dc2626" : "#dc2626";
  const baseBrown = isMountain ? "#451a03" : isAutumn ? "#292524" : "#522908";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let orange = resolveColor(baseOrange, isOpponent);
  let yellow = resolveColor(baseYellow, isOpponent);
  let blue = resolveColor(baseBlue, isOpponent);
  let white = resolveColor(baseWhite, isOpponent);
  let red = resolveColor(baseRed, isOpponent);
  let brown = resolveColor(baseBrown, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 12) % 360;
    blue = resolveColor(`hsl(${hue}, 88%, 50%)`, isOpponent);
    red = resolveColor(`hsl(${(hue + 160) % 360}, 90%, 50%)`, isOpponent);
  } else if (isRoll) {
    orange = resolveColor(baseOrange, isOpponent, 0.45);
    yellow = resolveColor(baseYellow, isOpponent, 0.45);
    blue = resolveColor(baseBlue, isOpponent, 0.45);
    white = resolveColor(baseWhite, isOpponent, 0.45);
    red = resolveColor(baseRed, isOpponent, 0.45);
    brown = resolveColor(baseBrown, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    LANKY_TRUE_HEIGHT,
    0x4c,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawLankyAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        orange,
        yellow,
        blue,
        white,
        red,
        brown,
        pupil: resolveColor("#0f172a", isOpponent, isRoll ? 0.45 : 1),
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

  // Joint indices (lanky 0x4c, len=21)
  // 0 pelvis, 1 waist, 6 neck, 7 head, 8 face_front
  // left (-1): 2 sh, 3 elb, 4 hand, 5 tip; 13 hip, 14 knee, 15 foot, 16 toe
  // right (+1): 9 sh, 10 elb, 11 hand, 12 tip; 17 hip, 18 knee, 19 foot, 20 toe
  const waist = jointPt(rig, 1);
  const neck = jointPt(rig, 6);
  const head = jointPt(rig, 7);
  const faceFront = jointPt(rig, 8);

  const drawLeg = (kneeI: number, footI: number, toeI: number) => {
    const knee = jointPt(rig, kneeI);
    const foot = jointPt(rig, footI);
    const toe = jointPt(rig, toeI);
    // Short stubby orange ankle
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      26 * u * xs,
      22 * u * xs,
      orange,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      6 * u,
      8 * u,
    );
    // Long flat goofy yellow foot
    drawPoly(
      ctx,
      [
        offsetPt(rig, foot, -28 * xs, 40),
        offsetPt(rig, foot, 18 * xs, 34),
        offsetPt(rig, toe, -6 * xs, 32),
        offsetPt(rig, toe, 12 * xs, 0),
        offsetPt(rig, foot, -34 * xs, -12),
      ],
      yellow,
      outline,
      outlineWidth,
    );
  };

  const drawLongArm = (
    shI: number,
    elbI: number,
    handI: number,
    isNear: boolean,
  ) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    const thick = isNear ? 34 : 26;
    // Signature goofy long orange arm sweeping WAY back behind head!
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      thick * u * xs,
      (thick + 4) * u * xs,
      orange,
      outline,
      outlineWidth,
      { x: -1, y: 0 },
      12 * u,
      10 * u,
    );
    // White tee sleeve cap near shoulder
    if (isNear) {
      const capEnd = {
        x: sh.x + (elb.x - sh.x) * 0.34,
        y: sh.y + (elb.y - sh.y) * 0.34,
      };
      drawOrientedLimb(
        ctx,
        sh,
        capEnd,
        36 * u * xs,
        38 * u * xs,
        white,
        outline,
        outlineWidth,
        { x: -1, y: 0 },
        14 * u,
        0,
      );
    }
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      (thick + 2) * u * xs,
      26 * u * xs,
      orange,
      outline,
      outlineWidth,
      { x: 1, y: 0 },
      8 * u,
      10 * u,
    );
    // Smooth rounded elbow bend (no sharp polygon corner)
    drawEllipse(
      ctx,
      elb.x,
      elb.y,
      (thick + 3) * u * xs,
      (thick + 3) * u,
      orange,
    );
    // Yellow hand resting behind head
    drawEllipse(
      ctx,
      hand.x + rig.dir * 8 * u * xs,
      hand.y + 8 * u,
      28 * u * xs,
      36 * u,
      yellow,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Barrel orange orangutan chest
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -22 * xs, -8),
        offsetPt(rig, neck, 68 * xs, 4),
        offsetPt(rig, waist, 96 * xs, -24),
        offsetPt(rig, waist, -110 * xs, -18),
      ],
      orange,
      outline,
      outlineWidth,
    );
    // White shirt upper chest peek
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -26 * xs, -4),
        offsetPt(rig, neck, 68 * xs, 4),
        offsetPt(rig, neck, 82 * xs, -58),
        offsetPt(rig, neck, -38 * xs, -68),
      ],
      white,
      outline,
      outlineWidth,
    );
    // Bright blue overalls lower barrel + front strap + yellow button
    drawPoly(
      ctx,
      [
        offsetPt(rig, waist, -108 * xs, 20),
        offsetPt(rig, waist, 102 * xs, -24),
        offsetPt(rig, waist, 94 * xs, -184),
        offsetPt(rig, waist, -86 * xs, -186),
        offsetPt(rig, waist, -152 * xs, -74),
      ],
      blue,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, 46 * xs, 4),
        offsetPt(rig, neck, 72 * xs, -10),
        offsetPt(rig, waist, 46 * xs, 0),
        offsetPt(rig, waist, 14 * xs, 0),
      ],
      blue,
      outline,
      0.9,
    );
    drawEllipse(
      ctx,
      waist.x + rig.dir * 20 * u * xs,
      waist.y + 38 * u,
      20 * u * xs,
      22 * u,
      yellow,
      outline,
      0.9,
    );

    // Goofy orange head with spiky hair tuft reaching y≈590
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -26 * xs, 48),
        offsetPt(rig, head, 6 * xs, 134),
        offsetPt(rig, head, 18 * xs, 114),
        offsetPt(rig, head, 78 * xs, 186),
        offsetPt(rig, head, 48 * xs, 118),
        offsetPt(rig, head, 114 * xs, 98),
        offsetPt(rig, head, 114 * xs, -10),
        offsetPt(rig, head, -6 * xs, -22),
      ],
      orange,
      outline,
      outlineWidth,
    );
    // Round pale-yellow ear
    drawEllipse(
      ctx,
      head.x + rig.dir * 6 * u * xs,
      head.y - 54 * u,
      20 * u * xs,
      26 * u,
      yellow,
      outline,
      outlineWidth,
    );

    // Big goofy yellow orangutan snout reaching face_front
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 72 * xs, 42),
        offsetPt(rig, faceFront, -36 * xs, 64),
        offsetPt(rig, faceFront, 12 * xs, -14),
        offsetPt(rig, faceFront, -44 * xs, -56),
        offsetPt(rig, head, 118 * xs, -68),
        offsetPt(rig, head, 72 * xs, -12),
      ],
      yellow,
      outline,
      outlineWidth,
    );
    // Tiny iconic bright red clown nose sitting solidly on snout bridge!
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 120 * xs, 40),
        offsetPt(rig, head, 140 * xs, 58),
        offsetPt(rig, head, 152 * xs, 34),
        offsetPt(rig, head, 120 * xs, 32),
      ],
      red,
      outline,
      0.8,
    );

    // Brown brow ridge + white eye + dark pupil
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        head.x + rig.dir * 86 * u * xs,
        head.y - 78 * u,
        20 * u * xs,
        28 * u,
        brown,
      );
      drawEllipse(
        ctx,
        head.x + rig.dir * 94 * u * xs,
        head.y - 72 * u,
        13 * u * xs,
        20 * u,
        white,
        outline,
        0.8,
      );
      drawEllipse(
        ctx,
        head.x + rig.dir * 100 * u * xs,
        head.y - 70 * u,
        6 * u * xs,
        10 * u,
        resolveColor("#0f172a", isOpponent),
      );
    }
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      drawLeg(14, 15, 16);
      drawLongArm(2, 3, 4, false);
    },
    drawBodyAndHead,
    () => {
      drawLeg(18, 19, 20);
      drawLongArm(9, 10, 11, true);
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
