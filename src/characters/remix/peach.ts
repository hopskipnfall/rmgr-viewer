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

const PEACH_TRUE_HEIGHT = 586;

interface PeachPalette {
  dress: string;
  hem: string;
  hair: string;
  skin: string;
  glove: string;
  shoe: string;
  blue: string;
  crown: string;
  eye: string;
  weaponDark: string;
  parasolTop: string;
  parasolStick: string;
  outline: string;
  outlineWidth: number;
}

function drawPeachAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: PeachPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Joint indices (peach 0x49, len=25)
  const waist = j(1);
  const lSh = j(2);
  const lElb = j(3);
  const lHand = j(4);
  const lTip = j(5);
  const neck = j(6);
  const head = j(7);
  const hair1 = j(8);
  const hairTip = j(9);
  const rSh = j(10);
  const rElb = j(11);
  const rHand = j(12);
  const rTip = j(13);
  const lHip = j(14);
  const lKnee = j(15);
  const lFoot = j(16);
  const lToe = j(17);
  const rHip = j(18);
  const rKnee = j(19);
  const rFoot = j(20);
  const rToe = j(21);
  const dress1 = j(22);
  const dress2 = j(23);
  const dressTip = j(24);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const torsoUp = normPt(subPt(neck, waist), worldUp);
  const torsoRight = perpPt(torsoUp);
  const torsoFwdSign = dotPt(worldFwd, torsoRight) >= -0.05 ? 1 : -1;
  const torsoFwd = mulPt(torsoRight, torsoFwdSign);

  const headUp = normPt(subPt(head, neck), torsoUp);
  const headRight = perpPt(headUp);
  const headFwd =
    dotPt(torsoFwd, headRight) >= 0 ? headRight : mulPt(headRight, -1);

  const drawLegAndShoe = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    // Full hip -> knee -> foot leg tucked behind the ballgown so knees and shoes never float
    drawOrientedLimb(
      ctx,
      hip,
      knee,
      14 * u,
      11 * u,
      pal.skin,
      pal.outline,
      0.8,
      mulPt(torsoUp, -1),
    );
    drawEllipse(ctx, knee.x, knee.y, 10 * u, 10 * u, pal.skin);
    drawOrientedLimb(
      ctx,
      knee,
      foot,
      11 * u,
      9 * u,
      pal.skin,
      pal.outline,
      0.8,
      mulPt(torsoUp, -1),
    );
    const fv = subPt(toe, foot);
    const fl = lenPt(fv);
    const sd = fl > 10 * u ? normPt(fv, torsoFwd) : torsoFwd;
    const center = fl > 10 * u ? addPt(foot, mulPt(sd, fl * 0.45)) : foot;
    drawOrientedEllipse(
      ctx,
      center,
      Math.max(22 * u, Math.min(48 * u, 16 * u + fl * 0.35)),
      11 * u,
      sd,
      pal.shoe,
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
    // Puffy pink shoulder sleeve
    drawEllipse(
      ctx,
      sh.x,
      sh.y,
      24 * u,
      26 * u,
      pal.dress,
      pal.outline,
      pal.outlineWidth,
    );
    // White opera glove arm
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      13 * u,
      12 * u,
      pal.glove,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      -6 * u,
      4 * u,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      13 * u,
      15 * u,
      pal.glove,
      pal.outline,
      pal.outlineWidth,
      torsoFwd,
      4 * u,
      8 * u,
    );
    const tipVec = subPt(tip, hand);
    const tipLen = lenPt(tipVec);
    const gloveDir =
      tipLen > 6 * u
        ? normPt(tipVec, boneBasis(elb, hand, torsoFwd).dir)
        : torsoFwd;
    drawOrientedEllipse(
      ctx,
      tipLen > 6 * u ? lerpPt(hand, tip, 0.45) : hand,
      Math.max(18 * u, Math.min(30 * u, 14 * u + tipLen * 0.2)),
      18 * u,
      gloveDir,
      pal.glove,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawDressAndBodice = () => {
    // Legs + shoes under/extending from dress
    drawLegAndShoe(lHip, lKnee, lFoot, lToe);
    drawLegAndShoe(rHip, rKnee, rFoot, rToe);

    // Flared two-tone pink ballgown following dress1 (22) -> dress2 (23) -> dress_tip (24)
    const skirtTarget =
      lenPt(subPt(dressTip, dress1)) > 20 * u ? dressTip : dress2;
    const skirtDown = normPt(subPt(skirtTarget, dress1), mulPt(torsoUp, -1));
    const skirtLen = Math.max(
      165 * u,
      Math.min(265 * u, lenPt(subPt(skirtTarget, dress1))),
    );
    const skirtBottom = addPt(dress1, mulPt(skirtDown, skirtLen));
    const skirtMid = lerpPt(dress1, skirtBottom, 0.58);
    const skirtHip = lerpPt(dress1, skirtBottom, 0.28);
    const skirtPerp = perpPt(skirtDown);

    drawPoly(
      ctx,
      [
        addPt(dress1, mulPt(skirtPerp, -34 * u)),
        addPt(dress1, mulPt(skirtPerp, 34 * u)),
        addPt(skirtHip, mulPt(skirtPerp, 84 * u)),
        addPt(skirtBottom, mulPt(skirtPerp, 128 * u)),
        addPt(skirtBottom, mulPt(skirtPerp, -128 * u)),
        addPt(skirtHip, mulPt(skirtPerp, -84 * u)),
      ],
      pal.dress,
      pal.outline,
      pal.outlineWidth,
    );
    drawPoly(
      ctx,
      [
        addPt(skirtMid, mulPt(skirtPerp, -104 * u)),
        addPt(skirtMid, mulPt(skirtPerp, 104 * u)),
        addPt(skirtBottom, mulPt(skirtPerp, 128 * u)),
        addPt(skirtBottom, mulPt(skirtPerp, -128 * u)),
      ],
      pal.hem,
      pal.outline,
      pal.outlineWidth,
    );

    // Fitted pink bodice
    drawPoly(
      ctx,
      [
        basisPt(neck, torsoFwd, torsoUp, -34 * u, 0),
        basisPt(neck, torsoFwd, torsoUp, 32 * u, 0),
        basisPt(dress1, torsoFwd, torsoUp, 28 * u, 0),
        basisPt(dress1, torsoFwd, torsoUp, -32 * u, 0),
      ],
      pal.dress,
      pal.outline,
      pal.outlineWidth,
    );
    // Darker rose waistband
    drawPoly(
      ctx,
      [
        basisPt(dress1, torsoFwd, torsoUp, -34 * u, 12 * u),
        basisPt(dress1, torsoFwd, torsoUp, 30 * u, 12 * u),
        basisPt(dress1, torsoFwd, torsoUp, 32 * u, -6 * u),
        basisPt(dress1, torsoFwd, torsoUp, -36 * u, -6 * u),
      ],
      pal.hem,
    );
    // Blue oval brooch
    const brooch = basisPt(
      lerpPt(neck, dress1, 0.35),
      torsoFwd,
      torsoUp,
      28 * u,
      0,
    );
    drawOrientedEllipse(
      ctx,
      brooch,
      10 * u,
      14 * u,
      torsoFwd,
      pal.blue,
      pal.crown,
      1.0,
    );
  };

  const drawHeadAndHair = () => {
    // Flowing golden-blonde hair following head -> hair1 -> hair_tip
    const hDir = normPt(
      subPt(hairTip, head),
      addPt(mulPt(headFwd, -0.8), mulPt(headUp, -0.5)),
    );
    const hLen = Math.max(
      95 * u,
      Math.min(200 * u, lenPt(subPt(hairTip, head))),
    );
    const hEnd = addPt(head, mulPt(hDir, hLen));
    const hPerp = perpPt(hDir);

    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -14 * u, 74 * u),
        basisPt(head, headFwd, headUp, 44 * u, 78 * u),
        basisPt(head, headFwd, headUp, 56 * u, 40 * u),
        addPt(midPt(head, hEnd), mulPt(hPerp, 48 * u)),
        hEnd,
        addPt(midPt(head, hEnd), mulPt(hPerp, -44 * u)),
        basisPt(head, headFwd, headUp, -48 * u, 36 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );

    // Peach head oval
    const headCenter = basisPt(head, headFwd, headUp, 12 * u, 18 * u);
    drawOrientedEllipse(
      ctx,
      headCenter,
      40 * u,
      48 * u,
      headFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );

    // Hair bangs over forehead
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -20 * u, 68 * u),
        basisPt(head, headFwd, headUp, 56 * u, 72 * u),
        basisPt(head, headFwd, headUp, 66 * u, 42 * u),
        basisPt(head, headFwd, headUp, 14 * u, 48 * u),
        basisPt(head, headFwd, headUp, -18 * u, 28 * u),
      ],
      pal.hair,
      pal.outline,
      pal.outlineWidth,
    );

    // Little gold crown with blue jewel
    drawPoly(
      ctx,
      [
        basisPt(head, headFwd, headUp, -32 * u, 70 * u),
        basisPt(head, headFwd, headUp, -34 * u, 106 * u),
        basisPt(head, headFwd, headUp, -12 * u, 92 * u),
        basisPt(head, headFwd, headUp, 4 * u, 126 * u),
        basisPt(head, headFwd, headUp, 20 * u, 94 * u),
        basisPt(head, headFwd, headUp, 38 * u, 108 * u),
        basisPt(head, headFwd, headUp, 32 * u, 72 * u),
      ],
      pal.crown,
      pal.outline,
      pal.outlineWidth,
    );
    const jewel = basisPt(head, headFwd, headUp, 4 * u, 90 * u);
    drawEllipse(ctx, jewel.x, jewel.y, 7 * u, 7 * u, pal.blue);

    // Blue earring & eye
    const earPt = basisPt(head, headFwd, headUp, 8 * u, 6 * u);
    drawEllipse(
      ctx,
      earPt.x,
      earPt.y,
      9 * u,
      12 * u,
      pal.blue,
      pal.outline,
      0.8,
    );
    const eyePt = basisPt(head, headFwd, headUp, 36 * u, 22 * u);
    drawOrientedEllipse(ctx, eyePt, 7 * u, 12 * u, headFwd, pal.eye);

    // Keep hair1 referenced subtly to prevent unused warning
    void hair1;
  };

  const drawWeaponsAndParasol = () => {
    const nearHand = facingRight ? rHand : lHand;
    const nearElb = facingRight ? rElb : lElb;
    const nearTip = facingRight ? rTip : lTip;
    const armDir = boneBasis(nearElb, nearHand, torsoFwd).dir;

    // F-Smash Frying Pan (0xca, 0xcb, 0xcc)
    if (
      actionStateId === 0xca ||
      actionStateId === 0xcb ||
      actionStateId === 0xcc
    ) {
      const panUp = armDir;
      const panEnd = addPt(nearHand, mulPt(panUp, 128 * u));
      drawOrientedLimb(
        ctx,
        nearHand,
        panEnd,
        11 * u,
        11 * u,
        pal.weaponDark,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedEllipse(
        ctx,
        addPt(nearHand, mulPt(panUp, 152 * u)),
        48 * u,
        42 * u,
        panUp,
        pal.weaponDark,
        pal.outline,
        pal.outlineWidth,
      );
      return;
    }

    // F-Smash Mid-Down Golf Club (0xcd, 0xce)
    if (actionStateId === 0xcd || actionStateId === 0xce) {
      const clubDir = boneBasis(nearHand, nearTip, torsoFwd).dir;
      const clubEnd = addPt(nearHand, mulPt(clubDir, 230 * u));
      const clubPerp = perpPt(clubDir);
      drawOrientedLimb(
        ctx,
        nearHand,
        clubEnd,
        7 * u,
        6 * u,
        pal.weaponDark,
        pal.outline,
        pal.outlineWidth,
      );
      drawPoly(
        ctx,
        [
          addPt(clubEnd, mulPt(clubPerp, -6 * u)),
          addPt(clubEnd, mulPt(clubPerp, 40 * u)),
          addPt(
            addPt(clubEnd, mulPt(clubDir, 26 * u)),
            mulPt(clubPerp, 36 * u),
          ),
          addPt(
            addPt(clubEnd, mulPt(clubDir, 26 * u)),
            mulPt(clubPerp, -6 * u),
          ),
        ],
        pal.weaponDark,
        pal.outline,
        pal.outlineWidth,
      );
      return;
    }

    // Closed parasol rising (0xe3, 0xe4)
    if (actionStateId === 0xe3 || actionStateId === 0xe4) {
      const base = basisPt(neck, torsoFwd, torsoUp, -46 * u, -20 * u);
      const top = basisPt(base, torsoFwd, torsoUp, -20 * u, 165 * u);
      drawOrientedLimb(
        ctx,
        base,
        top,
        28 * u,
        12 * u,
        pal.parasolTop,
        pal.outline,
        pal.outlineWidth,
      );
      return;
    }

    // Open parasol floating (0xe5, 0xe6)
    if (actionStateId === 0xe5 || actionStateId === 0xe6) {
      const shaftBot = addPt(nearHand, mulPt(worldUp, -32 * u));
      const shaftTop = addPt(nearHand, mulPt(worldUp, 280 * u));
      drawOrientedLimb(
        ctx,
        shaftBot,
        shaftTop,
        7 * u,
        6 * u,
        pal.parasolStick,
        pal.outline,
        pal.outlineWidth,
      );
      // Canopy dome + gold ferrule tip
      const cY = shaftTop.y + 52 * u;
      drawPoly(
        ctx,
        [
          { x: shaftTop.x - 165 * u, y: cY + 28 * u },
          { x: shaftTop.x - 125 * u, y: cY - 54 * u },
          { x: shaftTop.x - 45 * u, y: cY - 88 * u },
          { x: shaftTop.x + 45 * u, y: cY - 88 * u },
          { x: shaftTop.x + 125 * u, y: cY - 54 * u },
          { x: shaftTop.x + 165 * u, y: cY + 28 * u },
          { x: shaftTop.x + 85 * u, y: cY + 14 * u },
          { x: shaftTop.x, y: cY + 28 * u },
          { x: shaftTop.x - 85 * u, y: cY + 14 * u },
        ],
        pal.parasolTop,
        pal.outline,
        pal.outlineWidth,
      );
      drawEllipse(
        ctx,
        shaftTop.x,
        cY - 94 * u,
        9 * u,
        11 * u,
        pal.crown,
        pal.outline,
        0.9,
      );
      // Pink ruffled trim line along bottom edge
      drawOrientedLimb(
        ctx,
        { x: shaftTop.x - 165 * u, y: cY + 28 * u },
        { x: shaftTop.x + 165 * u, y: cY + 28 * u },
        5 * u,
        5 * u,
        pal.dress,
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

  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawDressAndBodice();
  drawHeadAndHair();
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
  drawWeaponsAndParasol();
}

export function drawPeachPolygons(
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

  // Colors from peach/palette.json & idle.png
  const baseDress = isMountain ? "#fae8ff" : isAutumn ? "#fbcfe8" : "#f8aab8";
  const baseHem = isMountain ? "#e879f9" : isAutumn ? "#f43f5e" : "#e75a8c";
  const baseHair = isMountain ? "#fef08a" : isAutumn ? "#facc15" : "#ffd923";
  const baseSkin = isMountain ? "#fce7f3" : isAutumn ? "#fed7aa" : "#f8d8a8";
  const baseGlove = isMountain ? "#f8fafc" : isAutumn ? "#fffbeb" : "#f0f0f0";
  const baseShoe = isMountain ? "#f43f5e" : isAutumn ? "#dc2626" : "#ff002f";
  const baseBlue = isMountain ? "#38bdf8" : isAutumn ? "#2563eb" : "#1d4ed8";
  const baseCrown = isMountain ? "#facc15" : isAutumn ? "#f59e0b" : "#eab308";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.65)";

  let dress = resolveColor(baseDress, isOpponent);
  let hem = resolveColor(baseHem, isOpponent);
  let hair = resolveColor(baseHair, isOpponent);
  let skin = resolveColor(baseSkin, isOpponent);
  let glove = resolveColor(baseGlove, isOpponent);
  let shoe = resolveColor(baseShoe, isOpponent);
  let blue = resolveColor(baseBlue, isOpponent);
  let crown = resolveColor(baseCrown, isOpponent);
  const outline = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 12) % 360;
    dress = resolveColor(`hsl(${hue}, 85%, 78%)`, isOpponent);
    hem = resolveColor(`hsl(${(hue + 20) % 360}, 85%, 60%)`, isOpponent);
  } else if (isRoll) {
    dress = resolveColor(baseDress, isOpponent, 0.45);
    hem = resolveColor(baseHem, isOpponent, 0.45);
    hair = resolveColor(baseHair, isOpponent, 0.45);
    skin = resolveColor(baseSkin, isOpponent, 0.45);
    glove = resolveColor(baseGlove, isOpponent, 0.45);
    shoe = resolveColor(baseShoe, isOpponent, 0.45);
    blue = resolveColor(baseBlue, isOpponent, 0.45);
    crown = resolveColor(baseCrown, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    PEACH_TRUE_HEIGHT,
    0x49,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawPeachAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        dress,
        hem,
        hair,
        skin,
        glove,
        shoe,
        blue,
        crown,
        eye: resolveColor("#4338ca", isOpponent, isRoll ? 0.45 : 1),
        weaponDark: resolveColor("#334155", isOpponent, isRoll ? 0.45 : 1),
        parasolTop: resolveColor("#f5d0fe", isOpponent, isRoll ? 0.45 : 1),
        parasolStick: resolveColor("#b45309", isOpponent, isRoll ? 0.45 : 1),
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

  // Joint indices (peach 0x49, len=25)
  // 0 pelvis, 1 waist, 6 neck, 7 head, 8 hair1, 9 hair_tip
  // 22 dress1, 23 dress2, 24 dress_tip
  // left (-1): 2 sh, 3 elb, 4 hand, 5 tip; 14 hip, 15 knee, 16 foot, 17 toe
  // right (+1): 10 sh, 11 elb, 12 hand, 13 tip; 18 hip, 19 knee, 20 foot, 21 toe
  const neck = jointPt(rig, 6);
  const head = jointPt(rig, 7);
  const hair1 = jointPt(rig, 8);
  const hairTip = jointPt(rig, 9);
  const dress1 = jointPt(rig, 22);
  const dress2 = jointPt(rig, 23);

  const drawArm = (shI: number, elbI: number, handI: number, tipI: number) => {
    const sh = jointPt(rig, shI);
    const elb = jointPt(rig, elbI);
    const hand = jointPt(rig, handI);
    const tip = jointPt(rig, tipI);
    // Cute puffy pink sleeve
    drawEllipse(
      ctx,
      sh.x,
      sh.y + 8 * u,
      26 * u * xs,
      28 * u,
      dress,
      outline,
      outlineWidth,
    );
    // Long white opera glove
    drawOrientedLimb(
      ctx,
      sh,
      elb,
      14 * u * xs,
      13 * u * xs,
      glove,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      -10 * u,
      4 * u,
    );
    drawOrientedLimb(
      ctx,
      elb,
      hand,
      14 * u * xs,
      18 * u * xs,
      glove,
      outline,
      outlineWidth,
      { x: 0, y: 1 },
      4 * u,
      16 * u,
    );
    drawEllipse(
      ctx,
      (hand.x + tip.x) / 2 - rig.dir * 4 * u * xs,
      (hand.y + tip.y) / 2 + 2 * u,
      20 * u * xs,
      22 * u,
      glove,
      outline,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Tiny red shoe tips peeking under gown
    drawEllipse(
      ctx,
      dress2.x + rig.dir * 20 * u * xs,
      y - 6 * u,
      24 * u * xs,
      9 * u,
      shoe,
      outline,
      0.9,
    );
    drawEllipse(
      ctx,
      dress2.x - rig.dir * 48 * u * xs,
      y - 6 * u,
      20 * u * xs,
      8 * u,
      shoe,
      outline,
      0.9,
    );

    // Broad flared two-tone pink ballgown following dress1 (22) -> dress2 (23)
    drawPoly(
      ctx,
      [
        offsetPt(rig, dress1, -34 * xs, 4),
        offsetPt(rig, dress1, 20 * xs, 4),
        offsetPt(rig, dress1, 78 * xs, -66),
        offsetPt(rig, dress2, 118 * xs, 14),
        offsetPt(rig, dress2, -160 * xs, 6),
        offsetPt(rig, dress1, -98 * xs, -64),
      ],
      dress,
      outline,
      outlineWidth,
    );
    // Rich rose-pink lower skirt hem band
    drawPoly(
      ctx,
      [
        offsetPt(rig, dress1, -124 * xs, -138),
        offsetPt(rig, dress1, 96 * xs, -138),
        offsetPt(rig, dress2, 118 * xs, 14),
        offsetPt(rig, dress2, -160 * xs, 6),
      ],
      hem,
      outline,
      outlineWidth,
    );

    // Fitted pink bodice + darker waist band
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -38 * xs, 0),
        offsetPt(rig, neck, 34 * xs, 0),
        offsetPt(rig, dress1, 26 * xs, 0),
        offsetPt(rig, dress1, -32 * xs, 0),
      ],
      dress,
      outline,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, dress1, -34 * xs, 14),
        offsetPt(rig, dress1, 24 * xs, 14),
        offsetPt(rig, dress1, 28 * xs, -6),
        offsetPt(rig, dress1, -36 * xs, -6),
      ],
      hem,
    );
    // Blue oval brooch on chest
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        neck.x + rig.dir * 38 * u * xs,
        neck.y + 46 * u,
        11 * u * xs,
        15 * u,
        blue,
        crown,
        1.1,
      );
    }

    // Peach head oval
    drawEllipse(
      ctx,
      head.x + rig.dir * 18 * u * xs,
      head.y - 34 * u,
      44 * u * xs,
      54 * u,
      skin,
      outline,
      outlineWidth,
    );

    // Flowing golden-blonde hair sweeping down to hair_tip
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -16 * xs, 98),
        offsetPt(rig, head, 62 * xs, 108),
        offsetPt(rig, head, 84 * xs, 64),
        offsetPt(rig, head, 26 * xs, 64),
        offsetPt(rig, head, 4 * xs, 26),
        offsetPt(rig, hair1, -26 * xs, -84),
        offsetPt(rig, hairTip, -14 * xs, -6),
        offsetPt(rig, hair1, -110 * xs, -56),
        offsetPt(rig, head, -76 * xs, 60),
      ],
      hair,
      outline,
      outlineWidth,
    );

    // Little gold crown centered cleanly atop blonde hair with blue jewel
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -38 * xs, 98),
        offsetPt(rig, head, -42 * xs, 138),
        offsetPt(rig, head, -16 * xs, 120),
        offsetPt(rig, head, 6 * xs, 162),
        offsetPt(rig, head, 24 * xs, 124),
        offsetPt(rig, head, 44 * xs, 142),
        offsetPt(rig, head, 36 * xs, 102),
      ],
      crown,
      outline,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      head.x + rig.dir * 4 * u * xs,
      head.y - 122 * u,
      8 * u * xs,
      8 * u,
      blue,
    );

    // Blue round earring & eye
    if (rig.absDir > 0.15) {
      drawEllipse(
        ctx,
        head.x + rig.dir * 12 * u * xs,
        head.y - 10 * u,
        10 * u * xs,
        14 * u,
        blue,
        outline,
        0.8,
      );
      drawEllipse(
        ctx,
        head.x + rig.dir * 48 * u * xs,
        head.y - 36 * u,
        8 * u * xs,
        14 * u,
        resolveColor("#4338ca", isOpponent),
      );
    }
  };

  drawOrderedSides(
    rig.facingRight,
    () => {},
    drawBodyAndHead,
    () => drawArm(10, 11, 12, 13),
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
