import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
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
  makeJointRig,
  midPt,
  mulPt,
  normPt,
  offsetPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "./jointDraw.js";

const YOSHI_TRUE_HEIGHT = 557;

interface YoshiPalette {
  green: string;
  white: string;
  orangeBoot: string;
  redShell: string;
  dark: string;
  outline: string;
  outlineWidth: number;
  superArmor: boolean;
}

function drawYoshiAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: YoshiPalette,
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
  const lHip = j(13);
  const lKnee = j(14);
  const lFoot = j(15);
  const lToe = j(16);
  const rHip = j(17);
  const rKnee = j(18);
  const rFoot = j(19);
  const rToe = j(20);
  const tail1 = j(21);
  const tailTip = j(23);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  // Head look vector from neck -> faceFront
  const rawHeadLook = subPt(faceFront, neck);
  const rawHeadLen = lenPt(rawHeadLook);

  // Body axis: pelvis -> neck (stabilized when torso foreshortens like uair/nair/dtilt)
  const bodyAxis = boneBasis(pelvis, neck, worldUp);
  const bodyUp =
    bodyAxis.length > 90 * u
      ? bodyAxis.dir
      : normPt(subPt(chest, pelvis), worldUp);
  const bodyRight = perpPt(bodyUp);

  // Choose body forward side reliably: prefer faceFront projection when strong,
  // otherwise use the opposite side of tail1 (guarantees belly faces forward on usmash/dair/getup-facedown).
  const ffProj = dotPt(rawHeadLook, bodyRight);
  const t1Proj = dotPt(subPt(tail1, pelvis), bodyRight);
  const bodyFwdSign =
    Math.abs(ffProj) >= 40 * u ? (ffProj >= 0 ? 1 : -1) : t1Proj <= 0 ? 1 : -1;
  const bodyFwd = mulPt(bodyRight, bodyFwdSign);

  // Head axis: snout along neck -> faceFront, eye crest toward headTop.
  const headFwd = rawHeadLen > 24 * u ? normPt(rawHeadLook, bodyFwd) : bodyFwd;
  const rawHeadPerp = perpPt(headFwd);
  const htVec = subPt(headTop, neck);
  const htPerp = dotPt(rawHeadPerp, htVec);
  const headUp =
    Math.abs(htPerp) >= 24 * u
      ? htPerp >= 0
        ? rawHeadPerp
        : mulPt(rawHeadPerp, -1)
      : dotPt(rawHeadPerp, bodyUp) >= 0
        ? rawHeadPerp
        : mulPt(rawHeadPerp, -1);

  // Unified torso anchor — never collapses even when pelvis->neck foreshortens (uair/nair/dtilt)
  const torsoLen = Math.max(134 * u, bodyAxis.length * 0.68);
  const torsoHalfW = 108 * u; // ~216u total width, matching idle Yoshi's plump body!
  const torsoCenter = addPt(midPt(pelvis, neck), mulPt(bodyFwd, 12 * u));

  // Single-piece chunky tapered dino leg flowing straight into a rounded orange boot
  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const hipToFoot = subPt(foot, hip);
    const hipFootDist = lenPt(hipToFoot);
    const hipRoot = midPt(torsoCenter, hip);
    const isExtended = hipFootDist > 168 * u;

    if (isExtended) {
      // Smooth continuous 6-vertex tapered dino leg (NO internal knee seam or skinny sticks!)
      const thigh = boneBasis(
        hipRoot,
        knee,
        normPt(hipToFoot, mulPt(bodyUp, -1)),
      );
      const shin = boneBasis(knee, foot, thigh.dir);
      const tNorm = thigh.normal;
      const sNorm =
        dotPt(shin.normal, tNorm) >= 0 ? shin.normal : mulPt(shin.normal, -1);
      // Average normal at knee with capped miter length so sharp bends never spike
      const avgN = normPt(addPt(tNorm, sNorm), tNorm);
      const hwHip = 46 * u;
      const hwKnee = 36 * u;
      const hwAnkle = 28 * u;

      drawPoly(
        ctx,
        [
          addPt(hipRoot, mulPt(tNorm, hwHip)),
          addPt(knee, mulPt(avgN, hwKnee)),
          addPt(foot, mulPt(sNorm, hwAnkle)),
          addPt(foot, mulPt(sNorm, -hwAnkle)),
          addPt(knee, mulPt(avgN, -hwKnee)),
          addPt(hipRoot, mulPt(tNorm, -hwHip)),
        ],
        pal.green,
        pal.outline,
        pal.outlineWidth,
      );
    } else if (hipFootDist > 42 * u) {
      // Short tucked chunky thigh connecting torso to boot seamlessly
      const legAxis = boneBasis(hipRoot, foot, mulPt(bodyUp, -1));
      drawPoly(
        ctx,
        [
          addPt(hipRoot, mulPt(legAxis.normal, 42 * u)),
          addPt(foot, mulPt(legAxis.normal, 28 * u)),
          addPt(foot, mulPt(legAxis.normal, -28 * u)),
          addPt(hipRoot, mulPt(legAxis.normal, -42 * u)),
        ],
        pal.green,
        pal.outline,
        pal.outlineWidth,
      );
    }

    // Bold, chunky rounded orange boot matching idle Yoshi (~74x44u), never a flat pancake!
    const footVec = subPt(toe, foot);
    const footLen = lenPt(footVec);
    const bootDir = footLen > 12 * u ? normPt(footVec, bodyFwd) : bodyFwd;
    const bootRx = Math.max(72 * u, Math.min(124 * u, 50 * u + footLen * 0.25));
    const bootRy = Math.max(44 * u, Math.min(62 * u, bootRx * 0.54));
    const bootOffset =
      footLen > 12 * u ? Math.min(footLen * 0.42, bootRx * 0.62) : 14 * u;
    const bootCenter = addPt(foot, mulPt(bootDir, bootOffset));
    drawOrientedEllipse(
      ctx,
      bootCenter,
      bootRx,
      bootRy,
      bootDir,
      pal.orangeBoot,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawTailAndShell = () => {
    const tailAnchor = midPt(torsoCenter, pelvis);
    const rawTail = subPt(tailTip, tailAnchor);
    const tailLen = Math.max(135 * u, lenPt(rawTail));
    const tailDir =
      lenPt(rawTail) > 10 * u
        ? normPt(rawTail, mulPt(bodyFwd, -1))
        : mulPt(bodyFwd, -1);
    const tailN = perpPt(tailDir);
    const baseHW = 62 * u; // Chunky idle-matching dino tail base (~124u wide!)
    const tipHW = 14 * u; // Slightly rounded plush dino tail tip (reads nicely on uair/dtilt!)
    const actualTip = addPt(tailAnchor, mulPt(tailDir, tailLen));

    drawPoly(
      ctx,
      [
        addPt(tailAnchor, mulPt(tailN, -baseHW)),
        addPt(actualTip, mulPt(tailN, -tipHW)),
        addPt(actualTip, mulPt(tailDir, tipHW * 0.7)),
        addPt(actualTip, mulPt(tailN, tipHW)),
        addPt(tailAnchor, mulPt(tailN, baseHW)),
      ],
      pal.green,
      pal.outline,
      pal.outlineWidth,
    );

    // Bold red oval shell/saddle anchored snugly against the back of the torso
    const shellBack = addPt(torsoCenter, mulPt(bodyFwd, -torsoHalfW * 0.78));
    const shellCenter = addPt(shellBack, mulPt(bodyUp, -10 * u));
    drawOrientedEllipse(
      ctx,
      shellCenter,
      64 * u,
      46 * u,
      bodyUp,
      pal.redShell,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Plump, rounded green dino torso matching idle Yoshi's width & warmth
    drawOrientedEllipse(
      ctx,
      torsoCenter,
      torsoLen,
      torsoHalfW,
      bodyUp,
      pal.green,
      pal.outline,
      pal.outlineWidth,
    );

    // Big bright white belly patch tucked cleanly inside the front rim of the torso
    const bellyCenter = basisPt(torsoCenter, bodyFwd, bodyUp, 38 * u, 8 * u);
    drawOrientedEllipse(
      ctx,
      bellyCenter,
      torsoLen * 0.74,
      62 * u,
      bodyUp,
      pal.white,
      pal.superArmor ? pal.outline : undefined,
      pal.outlineWidth,
    );

    // Big joyful rounded green snout matching idle (128x92u), scaling up boldly for headbutt attacks!
    const isHeadbutt =
      (actionStateId >= 0xca && actionStateId <= 0xcf) ||
      actionStateId === 0x5f ||
      actionStateId === 0xd2;
    const topLen = lenPt(htVec);
    const headScale = isHeadbutt
      ? Math.max(1.06, Math.min(1.32, Math.max(rawHeadLen, topLen) / (255 * u)))
      : 1.0;

    // Bold red spine triangle behind the neck/eye (scales gently with giant headbutts!)
    const sScale = Math.min(1.24, headScale);
    drawPoly(
      ctx,
      [
        basisPt(neck, headFwd, headUp, -18 * u * sScale, 76 * u * sScale),
        basisPt(neck, headFwd, headUp, -104 * u * sScale, 58 * u * sScale),
        basisPt(neck, headFwd, headUp, -38 * u * sScale, 6 * u * sScale),
      ],
      pal.redShell,
      pal.superArmor ? pal.outline : undefined,
      pal.outlineWidth,
    );

    const isHolding = actionStateId === 0xa7 || actionStateId === 0xa8;
    const snoutRx = (isHolding ? 150 : 128) * u * headScale;
    const snoutRy = (isHolding ? 104 : 92) * u * headScale;
    const snoutCenter = addPt(
      neck,
      addPt(
        mulPt(headFwd, 114 * u * headScale),
        mulPt(headUp, 14 * u * headScale),
      ),
    );
    drawOrientedEllipse(
      ctx,
      snoutCenter,
      snoutRx,
      snoutRy,
      headFwd,
      pal.green,
      pal.outline,
      pal.outlineWidth,
    );

    // Nostril dot near tip of snout
    if (pal.superArmor) ctx.shadowBlur = 0;
    const nostril = addPt(
      snoutCenter,
      addPt(mulPt(headFwd, snoutRx * 0.56), mulPt(headUp, 18 * u * headScale)),
    );
    drawOrientedEllipse(
      ctx,
      nostril,
      10 * u * headScale,
      13 * u * headScale,
      headFwd,
      pal.dark,
    );
    if (pal.superArmor) ctx.shadowBlur = 5;

    // Tall crisp oval eye white + dark pupil sitting happily on top of the snout bridge
    const eyeScale = Math.min(1.22, headScale);
    const eyeCenter = addPt(
      neck,
      addPt(
        mulPt(headFwd, 24 * u * headScale),
        mulPt(headUp, 84 * u * headScale),
      ),
    );
    drawOrientedEllipse(
      ctx,
      eyeCenter,
      46 * u * eyeScale,
      62 * u * eyeScale,
      headFwd,
      pal.white,
      pal.outline,
      pal.outlineWidth,
    );
    if (pal.superArmor) ctx.shadowBlur = 0;
    const pupilCenter = addPt(eyeCenter, mulPt(headFwd, 15 * u * eyeScale));
    drawOrientedEllipse(
      ctx,
      pupilCenter,
      17 * u * eyeScale,
      27 * u * eyeScale,
      headFwd,
      pal.dark,
    );
    if (pal.superArmor) ctx.shadowBlur = 5;
  };

  const leftIsNear = !facingRight;
  const farLeg = leftIsNear
    ? { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe }
    : { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe };
  const nearLeg = leftIsNear
    ? { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe }
    : { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe };

  // Clean idle-matching depth order (NO skinny stick arms!)
  // Exception: on ledge hang (0x54, 0x55), draw Yoshi's chunky reaching arm gripping the corner.
  if (actionStateId === 0x54 || actionStateId === 0x55) {
    const lSh = j(5);
    const lElb = j(6);
    const lHand = j(7);
    const lTip = j(8);
    const seg1 = boneBasis(lSh, lHand, worldFwd);
    const seg2 = boneBasis(lHand, lTip, seg1.dir);
    const handN = seg2.normal;
    drawPoly(
      ctx,
      [
        addPt(lSh, mulPt(seg1.normal, -30 * u)),
        addPt(lElb, mulPt(seg1.normal, -26 * u)),
        addPt(lHand, mulPt(seg1.normal, -22 * u)),
        addPt(lTip, mulPt(handN, -20 * u)),
        addPt(lTip, mulPt(handN, 22 * u)),
        addPt(lHand, mulPt(seg1.normal, 26 * u)),
        addPt(lElb, mulPt(seg1.normal, 28 * u)),
        addPt(lSh, mulPt(seg1.normal, 32 * u)),
      ],
      pal.green,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      lHand,
      26 * u,
      22 * u,
      seg2.dir,
      pal.green,
      pal.outline,
      pal.outlineWidth,
    );
  }
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawTailAndShell();
  drawBodyAndHead();
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
}

export function drawYoshiPolygons(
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
  const baseGreen = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#facc15"
      : "#22c55e";
  const baseWhite = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fffbeb"
      : "#f8fafc";
  const baseOrangeBoot = isMountainTheme
    ? "#c084fc"
    : isAutumnTheme
      ? "#dc2626"
      : "#f97316";
  const baseRedShell = isMountainTheme
    ? "#f43f5e"
    : isAutumnTheme
      ? "#991b1b"
      : "#ef4444";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let greenColor = resolveColor(baseGreen, isOpponent);
  let whiteColor = resolveColor(baseWhite, isOpponent);
  let orangeBoot = resolveColor(baseOrangeBoot, isOpponent);
  let redShell = resolveColor(baseRedShell, isOpponent);
  let outlineColor = resolveColor(baseOutline, isOpponent);
  let outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    greenColor = resolveColor(`hsl(${hue}, 85%, 50%)`, isOpponent);
    orangeBoot = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 55%)`, isOpponent);
  } else if (state.isSuperArmor) {
    // Silver / metallic chrome armor body with gleaming gold outline
    greenColor = resolveColor("#94a3b8", isOpponent);
    whiteColor = resolveColor("#f1f5f9", isOpponent);
    orangeBoot = resolveColor("#475569", isOpponent);
    redShell = resolveColor("#f59e0b", isOpponent);
    outlineColor = resolveColor("#fbbf24", isOpponent);
    outlineWidth = 2.0;
  } else if (isRoll) {
    greenColor = resolveColor(baseGreen, isOpponent, 0.45);
    whiteColor = resolveColor(baseWhite, isOpponent, 0.45);
    orangeBoot = resolveColor(baseOrangeBoot, isOpponent, 0.45);
    redShell = resolveColor(baseRedShell, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    YOSHI_TRUE_HEIGHT,
    0x06,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    const darkColor = resolveColor("#18181b", isOpponent);
    if (state.isSuperArmor) {
      ctx.shadowColor = resolveColor("rgba(245, 158, 11, 0.65)", isOpponent);
      ctx.shadowBlur = 5;
    }
    drawYoshiAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        green: greenColor,
        white: whiteColor,
        orangeBoot,
        redShell,
        dark: darkColor,
        outline: outlineColor,
        outlineWidth,
        superArmor: Boolean(state.isSuperArmor),
      },
    );
    if (state.isSuperArmor) {
      ctx.shadowBlur = 0;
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
    return;
  }

  const u = rig.unit;
  const xs = rig.xScale;
  const dir = rig.dir;

  const pelvis = jointPt(rig, 0);
  const chest = jointPt(rig, 1);
  const neck = jointPt(rig, 2);
  const headTop = jointPt(rig, 3);
  const faceFront = jointPt(rig, 4);
  const lFoot = jointPt(rig, 15);
  const lToe = jointPt(rig, 16);
  const rFoot = jointPt(rig, 19);
  const rToe = jointPt(rig, 20);
  const tail1 = jointPt(rig, 21);
  const tailTip = jointPt(rig, 23);

  const darkColor = resolveColor("#18181b", isOpponent);

  if (state.isSuperArmor) {
    ctx.shadowColor = resolveColor("rgba(245, 158, 11, 0.65)", isOpponent);
    ctx.shadowBlur = 5;
  }

  const drawBoot = (
    foot: { x: number; y: number },
    toe: { x: number; y: number },
    dx: number,
    rx: number,
  ) => {
    drawEllipse(
      ctx,
      (foot.x + toe.x) / 2 + dir * dx * u,
      y - 36 * u,
      rx * u * xs,
      40 * u,
      orangeBoot,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => {
      // Far tail & shell behind torso when facing right; still behind center either way
      drawBoot(lFoot, lToe, 28, 72);
    },
    () => {
      // Simple triangle tail reaching tail_tip
      drawPoly(
        ctx,
        [
          offsetPt(rig, pelvis, -20, -24),
          tailTip,
          offsetPt(rig, tail1, 20, 26),
        ],
        greenColor,
        outlineColor,
        outlineWidth,
      );
      // Red oval shell/saddle
      drawEllipse(
        ctx,
        tail1.x + dir * 28 * u,
        tail1.y - 6 * u,
        60 * u * xs,
        42 * u,
        redShell,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      drawBoot(rFoot, rToe, -22, 68);
    },
  );

  // Simple green body + white belly leaning along pelvis -> neck, meeting the boots
  drawPoly(
    ctx,
    [
      offsetPt(rig, pelvis, -46, -124),
      offsetPt(rig, tail1, 24, 24),
      offsetPt(rig, neck, 10, -10),
      offsetPt(rig, chest, 128, -42),
      offsetPt(rig, pelvis, 78, -132),
    ],
    greenColor,
    outlineColor,
    outlineWidth,
  );
  drawPoly(
    ctx,
    [
      offsetPt(rig, pelvis, 20, -122),
      offsetPt(rig, neck, 10, -10),
      offsetPt(rig, chest, 122, -46),
      offsetPt(rig, pelvis, 74, -128),
    ],
    whiteColor,
    state.isSuperArmor ? outlineColor : undefined,
    outlineWidth,
  );

  // Big rounded green snout reaching face_front
  drawEllipse(
    ctx,
    (neck.x + faceFront.x) / 2 + dir * 12 * u,
    (neck.y + faceFront.y) / 2 - 22 * u,
    126 * u * xs,
    88 * u,
    greenColor,
    outlineColor,
    outlineWidth,
  );

  // Nostril dot
  if (rig.absDir > 0.15) {
    if (state.isSuperArmor) ctx.shadowBlur = 0;
    drawEllipse(
      ctx,
      faceFront.x - dir * 52 * u,
      faceFront.y - 26 * u,
      9 * u * xs,
      12 * u,
      darkColor,
    );
    if (state.isSuperArmor) ctx.shadowBlur = 5;
  }

  // Cute oval eye white & pupil on top of snout bridge reaching head_top
  const eyeCx = headTop.x - dir * 10 * u;
  const eyeCy = headTop.y + 62 * u;
  drawEllipse(
    ctx,
    eyeCx,
    eyeCy,
    44 * u * xs,
    62 * u,
    whiteColor,
    outlineColor,
    outlineWidth,
  );
  if (rig.absDir > 0.15) {
    if (state.isSuperArmor) ctx.shadowBlur = 0;
    drawEllipse(
      ctx,
      eyeCx + dir * 14 * u,
      eyeCy,
      16 * u * xs,
      26 * u,
      darkColor,
    );
    if (state.isSuperArmor) ctx.shadowBlur = 5;
  }

  // Red spine along neck
  drawPoly(
    ctx,
    [
      offsetPt(rig, neck, -20, 74),
      offsetPt(rig, neck, -86, 56),
      offsetPt(rig, neck, -32, 18),
    ],
    redShell,
    state.isSuperArmor ? outlineColor : undefined,
    outlineWidth,
  );

  if (state.isSuperArmor) {
    ctx.shadowBlur = 0;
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
