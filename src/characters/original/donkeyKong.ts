import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
import { DK_WINDUP_SPIN_SPEED } from "../specials/dkSpecials.js";
import {
  addPt,
  basisPt,
  boneBasis,
  dotPt,
  drawEllipse,
  drawOrderedSides,
  drawOrientedEllipse,
  drawPoly,
  jointPt,
  lenPt,
  makeFacingBasis,
  makeJointRig,
  midPt,
  mulPt,
  normPt,
  offsetPt,
  subPt,
  worldPt,
  type JointPoint,
} from "./jointDraw.js";

const DK_TRUE_HEIGHT = 747;

// In these moves, DK's hand_tip joints point in the wrong direction relative to the model.
// Per GUIDE.md, ignore hand_tip and orient the fist from elbow -> hand instead.
const BAD_HAND_TIP_STATES = new Set([0x4f, 0xc7, 0xd0]);

interface DkPalette {
  fur: string;
  skin: string;
  tieRed: string;
  tieYellow: string;
  outline: string;
  outlineWidth: number;
}

function rotateAround(
  pt: JointPoint,
  pivot: JointPoint,
  angle: number,
): JointPoint {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const vx = pt.x - pivot.x;
  const vy = pt.y - pivot.y;
  return {
    x: pivot.x + vx * c - vy * s,
    y: pivot.y + vx * s + vy * c,
  };
}

function drawDkAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  actionFrameCounter: number,
  pal: DkPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const pelvis = j(0);
  const chest = j(1);
  const neck = j(2);
  const headTop = j(3);
  const faceFront = j(4);
  const lSh = j(5);
  const lElb = j(6);
  const lHand = j(7);
  const lTip = j(8);
  const rSh = j(9);
  let rElb = j(10);
  let rHand = j(11);
  let rTip = j(12);
  const lHip = j(13);
  const lKnee = j(14);
  const lFoot = j(15);
  const lToe = j(16);
  const rHip = j(17);
  const rKnee = j(18);
  const rFoot = j(19);
  const rToe = j(20);

  // During Giant Punch windup loop (0xe0 ground / 0xe1 air), animate DK's actual
  // right arm rotating in a backward windmill around his right shoulder instead of
  // overlaying a third arm in dkSpecials.ts.
  if (actionStateId === 0xe0 || actionStateId === 0xe1) {
    const spinAngle = -dir * actionFrameCounter * DK_WINDUP_SPIN_SPEED;
    rElb = rotateAround(rElb, rSh, spinAngle);
    rHand = rotateAround(rHand, rSh, spinAngle);
    rTip = rotateAround(rTip, rSh, spinAngle);
  }

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const headBasis = makeFacingBasis(
    neck,
    headTop,
    faceFront,
    worldUp,
    worldFwd,
  );
  const headUp = headBasis.up;
  const headFwd = headBasis.fwd;

  const torsoBasis = makeFacingBasis(
    pelvis,
    neck,
    addPt(neck, mulPt(headFwd, 200 * u)),
    worldUp,
    headFwd,
  );
  const torsoUp = torsoBasis.up;
  const torsoFwd = torsoBasis.fwd;

  const badHandTip = BAD_HAND_TIP_STATES.has(actionStateId);
  const isFrontFacing = actionStateId === 0xcf || actionStateId === 0xd0;

  const drawFoot = (foot: JointPoint, toe: JointPoint) => {
    // Charming legless idle-DK style: just a big chunky brown oval foot (no legs!)
    const footVec = subPt(toe, foot);
    const fl = lenPt(footVec);
    const fDir = fl > 10 * u ? normPt(footVec, torsoFwd) : torsoFwd;
    const rx = Math.max(92 * u, Math.min(126 * u, fl * 0.48 + 46 * u));
    const ry = 42 * u;
    const center = fl > 10 * u ? midPt(foot, toe) : foot;
    drawOrientedEllipse(
      ctx,
      center,
      rx,
      ry,
      fDir,
      pal.fur,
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
    // ONE clean, single-piece simple brown gorilla arm bar (NO multi-box segments,
    // NO elbow/shoulder seam circles, NO separate tan fist ovals!)
    const upper = boneBasis(sh, elb, torsoFwd);
    const fore = boneBasis(elb, hand, upper.dir);

    let fistExt = 34 * u;
    if (actionStateId === 0xe9) {
      // Hand Slap: keep the slapping forearm compact & grounded above the floor line (y = oy)
      fistExt = 18 * u;
    } else if (!badHandTip) {
      const tipLen = lenPt(subPt(tip, hand));
      if (tipLen > 16 * u) {
        fistExt = Math.min(tipLen * 0.65, 72 * u);
      }
    } else if (actionStateId === 0xc7) {
      fistExt = 44 * u;
    } else if (actionStateId === 0xd0) {
      fistExt = 24 * u;
    }

    const rawEndPt = addPt(hand, mulPt(fore.dir, fistExt));
    const endPt =
      actionStateId === 0xe9 && rawEndPt.y > oy - 48 * u
        ? { x: rawEndPt.x, y: oy - 48 * u }
        : rawEndPt;
    const startPt = addPt(sh, mulPt(upper.dir, -16 * u));
    const totalVec = subPt(endPt, startPt);
    const totalLen = lenPt(totalVec);

    const hwSh = 50 * u;
    const hwElb = 46 * u;
    const hwEnd = 52 * u;

    // If upper or forearm is very short (or nearly straight), draw a single clean 4-point bar
    const bendAlign = dotPt(upper.dir, fore.dir);
    if (
      upper.length < 35 * u ||
      fore.length < 35 * u ||
      bendAlign > 0.94 ||
      totalLen < 60 * u
    ) {
      const bar = boneBasis(startPt, endPt, torsoFwd);
      drawPoly(
        ctx,
        [
          addPt(startPt, mulPt(bar.normal, hwSh)),
          addPt(endPt, mulPt(bar.normal, hwEnd)),
          addPt(endPt, mulPt(bar.normal, -hwEnd)),
          addPt(startPt, mulPt(bar.normal, -hwSh)),
        ],
        pal.fur,
        pal.outline,
        pal.outlineWidth,
      );
      return;
    }

    // Seamless single 6-vertex bent polygon (zero internal seam lines!)
    const uNorm = upper.normal;
    const fNorm =
      dotPt(fore.normal, uNorm) >= 0 ? fore.normal : mulPt(fore.normal, -1);
    const avgSum = addPt(uNorm, fNorm);
    const avgLen = lenPt(avgSum);
    // Clamp miter scale so extreme elbow folds never spike
    const eNorm =
      avgLen > 0.35
        ? mulPt(avgSum, Math.min(1.35, 2 / (avgLen * avgLen + 1)) / avgLen)
        : uNorm;
    const miterNorm = normPt(eNorm, uNorm);
    const miterScale = Math.min(
      1.35,
      Math.max(1.0, 1 / Math.max(0.5, dotPt(miterNorm, uNorm))),
    );
    const eHW = hwElb * miterScale;

    drawPoly(
      ctx,
      [
        addPt(startPt, mulPt(uNorm, hwSh)),
        addPt(elb, mulPt(miterNorm, eHW)),
        addPt(endPt, mulPt(fNorm, hwEnd)),
        addPt(endPt, mulPt(fNorm, -hwEnd)),
        addPt(elb, mulPt(miterNorm, -eHW)),
        addPt(startPt, mulPt(uNorm, -hwSh)),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTorso = () => {
    const chestCenter = midPt(pelvis, neck);
    const spineLen = Math.max(120 * u, lenPt(subPt(neck, pelvis)));
    const halfSpan = spineLen * 0.54;

    if (isFrontFacing) {
      // Symmetric chunky barrel torso for usmash / dsmash
      drawOrientedEllipse(
        ctx,
        chestCenter,
        Math.max(130 * u, halfSpan),
        142 * u,
        torsoUp,
        pal.fur,
        pal.outline,
        pal.outlineWidth,
      );
      drawOrientedEllipse(
        ctx,
        addPt(chestCenter, mulPt(torsoUp, 18 * u)),
        88 * u,
        92 * u,
        torsoUp,
        pal.skin,
      );
    } else {
      // Hunched massive gorilla torso aligned to pelvis -> chest -> neck,
      // widening slightly when needed so shoulders always root inside the torso.
      const backBulge = subPt(chest, chestCenter);
      const backDot = dotPt(backBulge, torsoFwd);
      const rearShift = Math.min(-72 * u, backDot - 62 * u);
      const lShFwd = dotPt(subPt(lSh, neck), torsoFwd);
      const rShFwd = dotPt(subPt(rSh, neck), torsoFwd);
      const topBack = Math.max(
        -140 * u,
        Math.min(-56 * u, Math.min(lShFwd, rShFwd) - 24 * u),
      );
      const topFront = Math.min(
        155 * u,
        Math.max(96 * u, Math.max(lShFwd, rShFwd) + 24 * u),
      );
      drawPoly(
        ctx,
        [
          basisPt(pelvis, torsoFwd, torsoUp, -88 * u, -24 * u),
          basisPt(chest, torsoFwd, torsoUp, rearShift, 18 * u),
          basisPt(neck, torsoFwd, torsoUp, topBack, 28 * u),
          basisPt(neck, torsoFwd, torsoUp, topFront, -10 * u),
          basisPt(pelvis, torsoFwd, torsoUp, 118 * u, -20 * u),
        ],
        pal.fur,
        pal.outline,
        pal.outlineWidth,
      );

      // Tan chest oval
      const plateC = basisPt(
        midPt(chest, neck),
        torsoFwd,
        torsoUp,
        56 * u,
        -24 * u,
      );
      drawOrientedEllipse(ctx, plateC, 70 * u, 94 * u, torsoFwd, pal.skin);
    }

    // Bold red DK tie with yellow emblem
    const tieAnchor = isFrontFacing
      ? addPt(neck, mulPt(torsoUp, -64 * u))
      : basisPt(neck, torsoFwd, torsoUp, 56 * u, -62 * u);
    const tieDown = isFrontFacing
      ? mulPt(torsoUp, -1)
      : normPt(
          addPt(mulPt(torsoUp, -0.92), mulPt(torsoFwd, 0.38)),
          mulPt(torsoUp, -1),
        );
    const tieAcross = { x: -tieDown.y, y: tieDown.x };
    drawPoly(
      ctx,
      [
        basisPt(tieAnchor, tieDown, tieAcross, 0, -24 * u),
        basisPt(tieAnchor, tieDown, tieAcross, 0, 24 * u),
        basisPt(tieAnchor, tieDown, tieAcross, 128 * u, 36 * u),
        basisPt(tieAnchor, tieDown, tieAcross, 158 * u, 0),
        basisPt(tieAnchor, tieDown, tieAcross, 128 * u, -36 * u),
      ],
      pal.tieRed,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      basisPt(tieAnchor, tieDown, tieAcross, 86 * u, 0),
      15 * u,
      19 * u,
      tieDown,
      pal.tieYellow,
    );
  };

  const drawHead = () => {
    const crestLen = Math.max(150 * u, lenPt(subPt(headTop, neck)));
    const muzzleDist = Math.max(120 * u, lenPt(subPt(faceFront, neck)) * 0.52);

    // Head with iconic pointed hair crest reaching head_top
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -108 * u, -18 * u),
        basisPt(neck, headFwd, headUp, -68 * u, crestLen * 0.68),
        basisPt(neck, headFwd, headUp, -8 * u, crestLen),
        basisPt(neck, headFwd, headUp, 98 * u, crestLen * 0.56),
        basisPt(neck, headFwd, headUp, 120 * u, -32 * u),
      ],
      pal.fur,
      pal.outline,
      pal.outlineWidth,
    );

    // Tan oval muzzle reaching face_front
    if (isFrontFacing && actionStateId === 0xd0) {
      // Top-down rear view in dsmash: keep crest clean without giant muzzle sticking through back
      return;
    }
    const muzzleCenter = basisPt(
      neck,
      headFwd,
      headUp,
      isFrontFacing ? 20 * u : muzzleDist * 0.72,
      28 * u,
    );
    drawOrientedEllipse(
      ctx,
      muzzleCenter,
      isFrontFacing ? 96 * u : 104 * u,
      68 * u,
      headFwd,
      pal.skin,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const leftIsNear = !facingRight;
  const farFoot = leftIsNear
    ? { foot: rFoot, toe: rToe }
    : { foot: lFoot, toe: lToe };
  const nearFoot = leftIsNear
    ? { foot: lFoot, toe: lToe }
    : { foot: rFoot, toe: rToe };
  const farArm = leftIsNear
    ? { sh: rSh, elb: rElb, hand: rHand, tip: rTip }
    : { sh: lSh, elb: lElb, hand: lHand, tip: lTip };
  const nearArm = leftIsNear
    ? { sh: lSh, elb: lElb, hand: lHand, tip: lTip }
    : { sh: rSh, elb: rElb, hand: rHand, tip: rTip };

  // Unused hip/knee refs kept explicit for skeleton readability
  void lHip;
  void lKnee;
  void rHip;
  void rKnee;

  drawFoot(farFoot.foot, farFoot.toe);
  drawArm(farArm.sh, farArm.elb, farArm.hand, farArm.tip);
  drawTorso();
  drawHead();
  drawFoot(nearFoot.foot, nearFoot.toe);
  drawArm(nearArm.sh, nearArm.elb, nearArm.hand, nearArm.tip);
}

export function drawDonkeyKongPolygons(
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
  const baseFur = isMountainTheme
    ? "#6366f1"
    : isAutumnTheme
      ? "#451a03"
      : "#78350f";
  const baseSkin = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fde68a"
      : "#fed7aa";
  const baseTie = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#dc2626"
      : "#dc2626";
  const baseEmblem = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#facc15"
      : "#facc15";
  const baseOutline = isMountainTheme
    ? "rgba(30, 27, 75, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let furColor = resolveColor(baseFur, isOpponent);
  let skinColor = resolveColor(baseSkin, isOpponent);
  let tieRed = resolveColor(baseTie, isOpponent);
  let tieYellow = resolveColor(baseEmblem, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    furColor = resolveColor(`hsl(${hue}, 80%, 35%)`, isOpponent);
    tieRed = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 55%)`, isOpponent);
  } else if (isRoll) {
    furColor = resolveColor(baseFur, isOpponent, 0.45);
    skinColor = resolveColor(baseSkin, isOpponent, 0.45);
    tieRed = resolveColor(baseTie, isOpponent, 0.45);
    tieYellow = resolveColor(baseEmblem, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    DK_TRUE_HEIGHT,
    0x02,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawDkAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      actionFrameCounter,
      {
        fur: furColor,
        skin: skinColor,
        tieRed,
        tieYellow,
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

  const pelvis = jointPt(rig, 0);
  const back = jointPt(rig, 1);
  const neck = jointPt(rig, 2);
  const headTop = jointPt(rig, 3);
  const faceFront = jointPt(rig, 4);
  const lHand = jointPt(rig, 7);
  const lFoot = jointPt(rig, 15);
  const lToe = jointPt(rig, 16);
  const rFoot = jointPt(rig, 19);
  const rToe = jointPt(rig, 20);

  const drawFoot = (foot: { x: number }, toe: { x: number }, shift: number) => {
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2 + rig.dir * shift * u * xs,
      y - 36 * u,
      95 * u * xs,
      42 * u,
      furColor,
      outlineColor,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Hunched massive gorilla torso leaning from back/pelvis up to neck
    drawPoly(
      ctx,
      [
        offsetPt(rig, pelvis, -88, -60),
        offsetPt(rig, back, -12, 110),
        offsetPt(rig, neck, -26, 20),
        offsetPt(rig, neck, 76, -60),
        offsetPt(rig, pelvis, 140, -100),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    // One chunky simple slanted gorilla arm down toward the knuckles
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -86, -42),
        offsetPt(rig, neck, 16, -78),
        offsetPt(rig, lHand, 36, -98),
        offsetPt(rig, lHand, -62, -98),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );

    // Tan chest plate & red DK tie
    drawEllipse(
      ctx,
      neck.x - rig.dir * 4 * u,
      neck.y + 148 * u,
      74 * u * xs,
      88 * u,
      skinColor,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -22, -98),
        offsetPt(rig, neck, 28, -98),
        offsetPt(rig, neck, 44, -220),
        offsetPt(rig, neck, 8, -248),
        offsetPt(rig, neck, -24, -206),
      ],
      tieRed,
      outlineColor,
      outlineWidth,
    );
    drawEllipse(
      ctx,
      neck.x + rig.dir * 12 * u,
      neck.y + 178 * u,
      16 * u * xs,
      12 * u,
      tieYellow,
    );

    // Head with iconic hair peak reaching head_top
    drawPoly(
      ctx,
      [
        offsetPt(rig, neck, -110, -24),
        offsetPt(rig, neck, -68, 128),
        headTop,
        offsetPt(rig, neck, 108, 110),
        offsetPt(rig, neck, 130, -40),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    // Tan face oval reaching face_front
    drawEllipse(
      ctx,
      (neck.x + faceFront.x) / 2,
      (neck.y + faceFront.y) / 2 + 24 * u,
      108 * u * xs,
      68 * u,
      skinColor,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => drawFoot(lFoot, lToe, 28),
    drawBodyAndHead,
    () => drawFoot(rFoot, rToe, -42),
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
