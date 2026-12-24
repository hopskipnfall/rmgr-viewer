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

const CONKER_TRUE_HEIGHT = 442;

interface ConkerPalette {
  fur: string;
  cream: string;
  hoodie: string;
  glove: string;
  shoeBlue: string;
  shoeYellow: string;
  eyeBlue: string;
  dark: string;
  outline: string;
  outlineWidth: number;
  isOpponent: boolean;
}

function drawConkerAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: ConkerPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const pelvis = j(0);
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
  const tail1 = j(21);
  const tail2 = j(22);
  const tailTip = j(23);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const torsoAxis = boneBasis(pelvis, neck, worldUp);
  const torsoUp = torsoAxis.length > 18 * u ? torsoAxis.dir : worldUp;
  const torsoRight = perpPt(torsoUp);
  const tailVec = subPt(tailTip, tail1);
  const tailProj = dotPt(tailVec, torsoRight);
  const torsoFwdSign =
    Math.abs(tailProj) >= 16 * u
      ? tailProj <= 0
        ? 1
        : -1
      : dotPt(worldFwd, torsoRight) >= 0
        ? 1
        : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  const headVec = subPt(headTop, head);
  const headUp = lenPt(headVec) > 16 * u ? normPt(headVec, torsoUp) : torsoUp;
  const rawHeadRight = perpPt(headUp);
  const headFwd =
    dotPt(rawHeadRight, torsoFwd) >= 0 ? rawHeadRight : mulPt(rawHeadRight, -1);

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
      25 * u,
      22 * u,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, knee.x, knee.y, 21 * u, 21 * u, pal.fur);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      22 * u,
      20 * u,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    const fv = subPt(toe, foot);
    const fl = lenPt(fv);
    const footDir = fl > 10 * u ? normPt(fv, torsoFwd) : torsoFwd;
    const fPerp = perpPt(footDir);
    const heel = addPt(foot, mulPt(footDir, -24 * u));
    const mid = addPt(foot, mulPt(footDir, 18 * u));
    const tip = addPt(
      foot,
      mulPt(footDir, Math.max(54 * u, Math.min(82 * u, fl + 12 * u))),
    );
    drawPoly(
      ctx,
      [
        addPt(heel, mulPt(fPerp, -22 * u)),
        addPt(mid, mulPt(fPerp, -24 * u)),
        addPt(mid, mulPt(fPerp, 24 * u)),
        addPt(heel, mulPt(fPerp, 22 * u)),
      ],
      pal.shoeBlue,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        addPt(mid, mulPt(fPerp, -24 * u)),
        addPt(tip, mulPt(fPerp, -18 * u)),
        addPt(tip, mulPt(fPerp, 20 * u)),
        addPt(mid, mulPt(fPerp, 24 * u)),
      ],
      pal.shoeYellow,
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
      21 * u,
      18 * u,
      pal.hoodie,
      pal.outline,
      pal.outlineWidth,
    );
    drawEllipse(ctx, elb.x, elb.y, 17 * u, 17 * u, pal.hoodie);
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      18 * u,
      17 * u,
      pal.hoodie,
      pal.outline,
      pal.outlineWidth,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const gDir =
      tipLen > 6 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    // Conker's jab/utilt hands balloon comically large in game!
    const isBigHand =
      actionStateId === 0xbe ||
      actionStateId === 0xbf ||
      actionStateId === 0xc7;
    const rx = isBigHand
      ? Math.max(42 * u, Math.min(68 * u, 28 * u + tipLen * 0.42))
      : Math.max(32 * u, Math.min(44 * u, 26 * u + tipLen * 0.25));
    const ry = isBigHand ? rx * 0.88 : 28 * u;
    drawOrientedEllipse(
      ctx,
      addPt(hand, mulPt(gDir, Math.min(tipLen * 0.45, rx * 0.65))),
      rx,
      ry,
      gDir,
      pal.glove,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTail = () => {
    const t12 = boneBasis(tail1, tail2, mulPt(torsoFwd, -1));
    const t2t = boneBasis(tail2, tailTip, t12.dir);
    const n1 = t12.normal;
    const n2 = dotPt(n1, t2t.normal) >= 0 ? t2t.normal : mulPt(t2t.normal, -1);
    const midSplit = addPt(tail2, mulPt(t2t.dir, t2t.length * 0.56));
    drawPoly(
      ctx,
      [
        addPt(tail1, mulPt(n1, -24 * u)),
        addPt(tail2, mulPt(n2, -64 * u)),
        addPt(midSplit, mulPt(n2, -96 * u)),
        tailTip,
        addPt(midSplit, mulPt(n2, 92 * u)),
        addPt(tail2, mulPt(n2, 58 * u)),
        addPt(tail1, mulPt(n1, 24 * u)),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        addPt(midSplit, mulPt(n2, -88 * u)),
        tailTip,
        addPt(midSplit, mulPt(n2, 86 * u)),
      ],
      pal.cream,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const tc = midPt(pelvis, neck);
    const halfH = Math.max(36 * u, torsoAxis.length * 0.5);
    const top = addPt(tc, mulPt(torsoUp, halfH));
    const bot = addPt(tc, mulPt(torsoUp, -halfH));
    drawOrientedEllipse(
      ctx,
      bot,
      46 * u,
      36 * u,
      torsoFwd,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        basisPt(top, torsoFwd, torsoUp, -44 * u, 6 * u),
        basisPt(top, torsoFwd, torsoUp, 46 * u, 6 * u),
        basisPt(bot, torsoFwd, torsoUp, 58 * u, -4 * u),
        basisPt(bot, torsoFwd, torsoUp, -62 * u, -4 * u),
      ],
      pal.hoodie,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawHead = () => {
    // Round orange squirrel head
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 22 * u, 38 * u),
      84 * u,
      74 * u,
      headFwd,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    // Perky ear
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, -20 * u, 108 * u),
      23 * u,
      29 * u,
      headUp,
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
    // Fluffy cream cheek & muzzle
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 26 * u, -8 * u),
      82 * u,
      34 * u,
      headFwd,
      pal.cream,
      pal.outline,
      pal.outlineWidth,
    );
    // Big expressive blue eye + nose
    const ec = basisPt(head, headFwd, headUp, 64 * u, 42 * u);
    drawOrientedEllipse(
      ctx,
      ec,
      22 * u,
      35 * u,
      headUp,
      pal.glove,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(ec, headFwd, headUp, 7 * u, -2 * u),
      12 * u,
      20 * u,
      headUp,
      pal.eyeBlue,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(ec, headFwd, headUp, 10 * u, -2 * u),
      6 * u,
      10 * u,
      headUp,
      pal.dark,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(head, headFwd, headUp, 102 * u, 0),
      9 * u,
      8 * u,
      headFwd,
      pal.dark,
    );
  };

  const drawProp = (hand: JointPoint, tip: JointPoint) => {
    const steel = resolveColor("#475569", pal.isOpponent);
    const silver = resolveColor("#cbd5e1", pal.isOpponent);
    const wood = resolveColor("#92400e", pal.isOpponent);
    const yellow = resolveColor("#facc15", pal.isOpponent);
    const rawVec = subPt(tip, hand);
    const wDir = lenPt(rawVec) > 6 * u ? normPt(rawVec, torsoFwd) : torsoFwd;

    if (
      actionStateId === 0xcc ||
      actionStateId === 0xd2 ||
      actionStateId === 0xd4
    ) {
      // Iconic frying pan (fsmash / fair / uair)
      const pDir =
        actionStateId === 0xcc
          ? worldFwd
          : actionStateId === 0xd2
            ? normPt({ x: worldFwd.x * 0.78, y: 0.62 }, worldFwd)
            : normPt({ x: worldFwd.x * 0.85, y: -0.52 }, worldFwd);
      const handleEnd = addPt(hand, mulPt(pDir, 130 * u));
      const panCenter = addPt(hand, mulPt(pDir, 185 * u));
      drawOrientedLimb(
        ctx,
        hand,
        handleEnd,
        11 * u,
        10 * u,
        steel,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedEllipse(
        ctx,
        panCenter,
        72 * u,
        66 * u,
        pDir,
        steel,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedEllipse(ctx, panCenter, 54 * u, 48 * u, pDir, pal.dark);
    } else if (actionStateId === 0xd0 || actionStateId === 0xdd) {
      // Chainsaw (dsmash / rapid-loop)
      const cDir = normPt({ x: worldFwd.x * 0.96, y: 0.25 }, worldFwd);
      const bodyEnd = addPt(hand, mulPt(cDir, 85 * u));
      const bladeEnd = addPt(hand, mulPt(cDir, 255 * u));
      drawOrientedLimb(
        ctx,
        hand,
        bodyEnd,
        36 * u,
        30 * u,
        yellow,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        bodyEnd,
        bladeEnd,
        18 * u,
        10 * u,
        silver,
        pal.outline,
        pal.outlineWidth,
      );
    } else if (actionStateId === 0xd3) {
      // Katana sword behind (bair)
      const sDir = normPt(
        { x: -worldFwd.x * 0.78, y: 0.62 },
        mulPt(worldFwd, -1),
      );
      const hiltEnd = addPt(hand, mulPt(sDir, 38 * u));
      const bladeEnd = addPt(hand, mulPt(sDir, 260 * u));
      drawOrientedLimb(
        ctx,
        hand,
        hiltEnd,
        9 * u,
        9 * u,
        pal.dark,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        hiltEnd,
        bladeEnd,
        12 * u,
        3 * u,
        silver,
        pal.outline,
        pal.outlineWidth,
      );
    } else if (actionStateId === 0xc0) {
      // Baseball bat (dash)
      const batEnd = addPt(hand, mulPt(wDir, 235 * u));
      drawOrientedLimb(
        ctx,
        hand,
        batEnd,
        8 * u,
        22 * u,
        wood,
        pal.outline,
        pal.outlineWidth,
      );
    } else if (
      actionStateId === 0xf7 ||
      actionStateId === 0xf8 ||
      actionStateId === 0xfa ||
      actionStateId === 0xfb
    ) {
      // Wooden Y-slingshot (ground & air specials)
      const sBase = hand;
      const sFork = basisPt(sBase, worldFwd, worldUp, 12 * u, 42 * u);
      drawOrientedLimb(
        ctx,
        sBase,
        sFork,
        9 * u,
        8 * u,
        wood,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        sFork,
        basisPt(sFork, worldFwd, worldUp, -14 * u, 52 * u),
        7 * u,
        6 * u,
        wood,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        sFork,
        basisPt(sFork, worldFwd, worldUp, 22 * u, 52 * u),
        7 * u,
        6 * u,
        wood,
        pal.outline,
        pal.outlineWidth,
      );
    } else if (actionStateId === 0xcf || actionStateId === 0xd5) {
      // Red/silver gas nozzle / horn (usmash / dair)
      const tankRed = resolveColor("#dc2626", pal.isOpponent);
      const nDir =
        actionStateId === 0xcf
          ? normPt({ x: worldFwd.x * 0.4, y: -0.9 }, worldUp)
          : normPt({ x: worldFwd.x * 0.4, y: 0.9 }, mulPt(worldUp, -1));
      const nozzleEnd = addPt(hand, mulPt(nDir, 125 * u));
      drawOrientedEllipse(
        ctx,
        addPt(hand, mulPt(nDir, 28 * u)),
        26 * u,
        36 * u,
        nDir,
        tankRed,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedLimb(
        ctx,
        hand,
        nozzleEnd,
        14 * u,
        30 * u,
        silver,
        pal.outline,
        pal.outlineWidth,
      );
    }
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

  drawTail();
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorso();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawHead();
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
  drawProp(nearArm.hand, nearArm.tip);
}

/**
 * CONKER (0x38): Cute orange squirrel in bright sky-blue hoodie with white gloves,
 * blue/yellow sneakers, cream cheeks, and huge curved fluffy orange-with-cream-tip tail.
 */
export function drawConkerPolygons(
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

  const baseFur = isMountain ? "#f97316" : isAutumn ? "#ea580c" : "#fa4000";
  const baseCream = isMountain ? "#fef3c7" : isAutumn ? "#fef3c7" : "#ffefad";
  const baseHoodie = isMountain ? "#38bdf8" : isAutumn ? "#0284c7" : "#01c0f7";
  const baseGlove = isMountain ? "#f8fafc" : isAutumn ? "#fffbeb" : "#ffffff";
  const baseShoeBlue = isMountain
    ? "#1e3a8a"
    : isAutumn
      ? "#1e3a8a"
      : "#000cb5";
  const baseShoeYellow = isMountain
    ? "#fde047"
    : isAutumn
      ? "#f59e0b"
      : "#facc15";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.62)";

  let furColor = resolveColor(baseFur, isOpponent);
  let creamColor = resolveColor(baseCream, isOpponent);
  let hoodieColor = resolveColor(baseHoodie, isOpponent);
  let gloveColor = resolveColor(baseGlove, isOpponent);
  let shoeBlue = resolveColor(baseShoeBlue, isOpponent);
  let shoeYellow = resolveColor(baseShoeYellow, isOpponent);
  const eyeBlue = resolveColor("#0284c7", isOpponent);
  const darkColor = resolveColor("#18181b", isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    hoodieColor = resolveColor(`hsl(${hue}, 85%, 52%)`, isOpponent);
    furColor = resolveColor(`hsl(${(hue + 40) % 360}, 90%, 50%)`, isOpponent);
  } else if (isRoll) {
    furColor = resolveColor(baseFur, isOpponent, 0.45);
    creamColor = resolveColor(baseCream, isOpponent, 0.45);
    hoodieColor = resolveColor(baseHoodie, isOpponent, 0.45);
    gloveColor = resolveColor(baseGlove, isOpponent, 0.45);
    shoeBlue = resolveColor(baseShoeBlue, isOpponent, 0.45);
    shoeYellow = resolveColor(baseShoeYellow, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    CONKER_TRUE_HEIGHT,
    0x38,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawConkerAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        fur: furColor,
        cream: creamColor,
        hoodie: hoodieColor,
        glove: gloveColor,
        shoeBlue,
        shoeYellow,
        eyeBlue,
        dark: darkColor,
        outline: outlineColor,
        outlineWidth,
        isOpponent,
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
  const headTop = jointPt(rig, 8);
  const rSh = jointPt(rig, 9);
  const rElb = jointPt(rig, 10);
  const rHand = jointPt(rig, 11);
  const rTip = jointPt(rig, 12);
  const lHip = jointPt(rig, 13);
  const lKnee = jointPt(rig, 14);
  const lFoot = jointPt(rig, 15);
  const lToe = jointPt(rig, 16);
  const rHip = jointPt(rig, 17);
  const rKnee = jointPt(rig, 18);
  const rFoot = jointPt(rig, 19);
  const rToe = jointPt(rig, 20);
  const tail1 = jointPt(rig, 21);
  const tail2 = jointPt(rig, 22);
  const tailTip = jointPt(rig, 23);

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
      26 * u * xs,
      23 * u * xs,
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      22 * u * xs,
      20 * u * xs,
      furColor,
      outlineColor,
      outlineWidth,
    );
    const fBack = foot.x - dir * 32 * u;
    const fMid = (foot.x + toe.x) / 2 - dir * 10 * u;
    const fFront = toe.x + dir * 2 * u;
    drawPoly(
      ctx,
      [
        { x: fBack, y: y - 2 * u },
        { x: fMid, y: y - 2 * u },
        { x: fMid, y: y - 56 * u },
        { x: fBack + dir * 14 * u, y: y - 50 * u },
      ],
      shoeBlue,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: fMid, y: y - 2 * u },
        { x: fFront, y: y - 2 * u },
        { x: fFront - dir * 14 * u, y: y - 56 * u },
        { x: fMid, y: y - 56 * u },
      ],
      shoeYellow,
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
      22 * u * xs,
      19 * u * xs,
      hoodieColor,
      outlineColor,
      outlineWidth,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      19 * u * xs,
      18 * u * xs,
      hoodieColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) / 2,
      (hand.y + tip.y) / 2,
      38 * u * xs,
      34 * u,
      gloveColor,
      outlineColor,
      outlineWidth,
    );
  };

  const drawTail = () => {
    // Smooth fluffy upward-sweeping squirrel tail following 21 -> 22 -> 23
    drawPoly(
      ctx,
      [
        offsetPt(rig, tail1, 20, 26),
        offsetPt(rig, tail2, 68, 68),
        offsetPt(rig, tailTip, 134, -18),
        tailTip,
        offsetPt(rig, tailTip, -8, -144),
        offsetPt(rig, tail2, -46, -68),
        offsetPt(rig, tail1, -12, -24),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    // Clean diagonal cream tail tip matching the tail silhouette
    drawPoly(
      ctx,
      [
        offsetPt(rig, tailTip, 92, -32),
        tailTip,
        offsetPt(rig, tailTip, -6, -138),
        offsetPt(rig, tailTip, 44, -122),
      ],
      creamColor,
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
      drawTail();
      drawEllipse(
        ctx,
        waist.x + dir * 2 * u,
        waist.y + 46 * u,
        48 * u * xs,
        36 * u,
        furColor,
        outlineColor,
        outlineWidth,
      );
      drawPoly(
        ctx,
        [
          offsetPt(rig, neck, -42, -8),
          offsetPt(rig, neck, 44, -8),
          offsetPt(rig, waist, 64, -46),
          offsetPt(rig, waist, -74, -46),
        ],
        hoodieColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      drawLeg(rHip, rKnee, rFoot, rToe);
      drawArm(rSh, rElb, rHand, rTip);
    },
  );

  // Cute round orange squirrel head
  drawEllipse(
    ctx,
    head.x + dir * 28 * u,
    head.y - 78 * u,
    88 * u * xs,
    78 * u,
    furColor,
    outlineColor,
    outlineWidth,
  );
  // Rounded perky squirrel ear reaching head_top
  drawEllipse(
    ctx,
    headTop.x - dir * 18 * u,
    headTop.y + 22 * u,
    24 * u * xs,
    30 * u,
    furColor,
    outlineColor,
    outlineWidth,
    -0.18 * dir,
  );
  // Soft rounded fluffy cream cheek & muzzle
  drawEllipse(
    ctx,
    head.x + dir * 32 * u,
    head.y - 26 * u,
    88 * u * xs,
    36 * u,
    creamColor,
    outlineColor,
    outlineWidth,
    0.16 * dir,
  );
  // Expressive blue cartoon eye + tiny black nose
  if (rig.absDir > 0.15) {
    drawEllipse(
      ctx,
      head.x + dir * 72 * u,
      head.y - 84 * u,
      24 * u * xs,
      38 * u,
      gloveColor,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      head.x + dir * 80 * u,
      head.y - 82 * u,
      13 * u * xs,
      22 * u,
      eyeBlue,
    );
    drawEllipse(
      ctx,
      head.x + dir * 83 * u,
      head.y - 82 * u,
      6 * u * xs,
      11 * u,
      darkColor,
    );
    drawEllipse(
      ctx,
      head.x + dir * 112 * u,
      head.y - 36 * u,
      9 * u * xs,
      8 * u,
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
