import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
import {
  basisPt,
  dotPt,
  drawEllipse,
  drawOrderedSides,
  drawOrientedEllipse,
  jointPt,
  lenPt,
  makeFacingBasis,
  makeJointRig,
  midPt,
  normPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "./jointDraw.js";

const KIRBY_TRUE_HEIGHT = 292;
const KIRBY_HEAD_DIST = 156;

interface KirbyPalette {
  pink: string;
  foot: string;
  cheek: string;
  eyeBlue: string;
  mouth: string;
  dark: string;
  white: string;
  outline: string;
  outlineWidth: number;
}

function drawKirbyAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: KirbyPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  const body = j(0);
  const headTop = j(1);
  const faceFront = j(2);
  const lSh = j(3);
  const lHand = j(4);
  const lTip = j(5);
  const rSh = j(6);
  const rHand = j(7);
  const rTip = j(8);
  const lFoot = j(9);
  const lToe = j(10);
  const rFoot = j(11);
  const rToe = j(12);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const faceBasis = makeFacingBasis(
    body,
    headTop,
    faceFront,
    worldUp,
    worldFwd,
  );
  const headUp = faceBasis.up;
  const headFwd = faceBasis.fwd;

  // JP Kirby scales cleanly (~1.033x) via body -> head_top distance!
  const s = Math.max(0.85, lenPt(subPt(headTop, body)) / (u * KIRBY_HEAD_DIST));

  // Forward throw landing (0xe6): Kirby squashes pancake-flat on the ground with feet peeking up!
  if (actionStateId === 0xe6) {
    const flatBody = { x: body.x, y: oy - 34 * u * s };
    drawOrientedEllipse(
      ctx,
      { x: flatBody.x, y: flatBody.y - 42 * u * s },
      56 * u * s,
      36 * u * s,
      worldFwd,
      pal.foot,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      { x: flatBody.x - headFwd.x * 135 * u * s, y: flatBody.y + 8 * u * s },
      44 * u * s,
      18 * u * s,
      worldFwd,
      pal.pink,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      { x: flatBody.x + headFwd.x * 135 * u * s, y: flatBody.y + 8 * u * s },
      44 * u * s,
      18 * u * s,
      worldFwd,
      pal.pink,
      pal.outline,
      pal.outlineWidth,
    );
    drawOrientedEllipse(
      ctx,
      flatBody,
      152 * u * s,
      38 * u * s,
      worldFwd,
      pal.pink,
      pal.outline,
      pal.outlineWidth,
    );
    return;
  }

  const isInhale =
    actionStateId === 0x10e ||
    actionStateId === 0x110 ||
    actionStateId === 0x117 ||
    actionStateId === 0x119;
  const isMouthful =
    actionStateId === 0x111 ||
    actionStateId === 0x113 ||
    actionStateId === 0x114 ||
    actionStateId === 0x11a ||
    actionStateId === 0x11c ||
    actionStateId === 0x11d;
  const isSpit = actionStateId === 0x112 || actionStateId === 0x11b;

  const drawFoot = (foot: JointPoint, toe: JointPoint) => {
    const vec = subPt(toe, foot);
    const fl = lenPt(vec);
    const fDir = fl > 8 * u ? normPt(vec, headFwd) : headFwd;
    const rx = Math.max(66 * u * s, fl * 0.56 + 24 * u * s);
    const ry = Math.max(
      30 * u * s,
      Math.min(44 * u * s, 30 * u * s + fl * 0.04),
    );
    const center = fl > 8 * u ? midPt(foot, toe) : foot;
    drawOrientedEllipse(
      ctx,
      center,
      rx,
      ry,
      fDir,
      pal.foot,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawArm = (sh: JointPoint, hand: JointPoint, tip: JointPoint) => {
    // Anchor arm root slightly inside Kirby's sphere so arms never look detached
    const root = {
      x: body.x + (sh.x - body.x) * 0.78,
      y: body.y + (sh.y - body.y) * 0.78,
    };
    const armVec = subPt(tip, root);
    const al = lenPt(armVec);
    const aDir = al > 8 * u ? normPt(armVec, headFwd) : headFwd;
    const isPunch = al > 110 * u * s;
    const rx = isPunch
      ? al * 0.56
      : Math.max(30 * u * s, Math.min(46 * u * s, al * 0.52));
    const ry = isPunch ? 24 * u * s : 26 * u * s;
    const center = isPunch ? midPt(root, tip) : midPt(root, midPt(hand, tip));
    drawOrientedEllipse(
      ctx,
      center,
      rx,
      ry,
      aDir,
      pal.pink,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawFace = () => {
    // Only draw face clearly on the forward hemisphere of the sphere
    const lookLen = lenPt(subPt(faceFront, body));
    const frontShift = Math.min(
      82 * u * s,
      Math.max(46 * u * s, lookLen * 0.58),
    );

    const cheekL = basisPt(
      body,
      headFwd,
      headUp,
      frontShift - 36 * u * s,
      -12 * u * s,
    );
    const cheekR = basisPt(
      body,
      headFwd,
      headUp,
      frontShift + 26 * u * s,
      -12 * u * s,
    );
    drawOrientedEllipse(
      ctx,
      cheekL,
      20 * u * s,
      13 * u * s,
      headFwd,
      pal.cheek,
    );
    drawOrientedEllipse(
      ctx,
      cheekR,
      16 * u * s,
      13 * u * s,
      headFwd,
      pal.cheek,
    );

    const drawEye = (along: number, rx: number, ry: number) => {
      const eyeC = basisPt(body, headFwd, headUp, along, 32 * u * s);
      const irisC = basisPt(body, headFwd, headUp, along, 18 * u * s);
      const glintC = basisPt(
        body,
        headFwd,
        headUp,
        along + 2 * u * s,
        44 * u * s,
      );
      drawOrientedEllipse(ctx, eyeC, rx, ry, headFwd, pal.dark);
      drawOrientedEllipse(
        ctx,
        irisC,
        rx * 0.85,
        ry * 0.5,
        headFwd,
        pal.eyeBlue,
      );
      drawOrientedEllipse(
        ctx,
        glintC,
        rx * 0.45,
        ry * 0.34,
        headFwd,
        pal.white,
      );
    };
    drawEye(frontShift - 14 * u * s, 13 * u * s, 30 * u * s);
    drawEye(frontShift + 20 * u * s, 11 * u * s, 27 * u * s);

    // Mouth expression: wide-open oval for inhale, pursed line for mouthful, small "O" for spit, smile otherwise.
    if (isInhale) {
      const mC = basisPt(
        body,
        headFwd,
        headUp,
        frontShift + 26 * u * s,
        -12 * u * s,
      );
      drawOrientedEllipse(
        ctx,
        mC,
        36 * u * s,
        46 * u * s,
        headFwd,
        pal.mouth,
        pal.outline,
        Math.max(0.9, 0.85 * pal.outlineWidth),
      );
    } else if (isMouthful) {
      const m0 = basisPt(
        body,
        headFwd,
        headUp,
        frontShift - 8 * u * s,
        -16 * u * s,
      );
      const m1 = basisPt(
        body,
        headFwd,
        headUp,
        frontShift + 20 * u * s,
        -14 * u * s,
      );
      ctx.beginPath();
      ctx.moveTo(m0.x, m0.y);
      ctx.lineTo(m1.x, m1.y);
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = Math.max(1.2, 6 * u * s);
      ctx.stroke();
    } else if (isSpit) {
      const mC = basisPt(
        body,
        headFwd,
        headUp,
        frontShift + 16 * u * s,
        -12 * u * s,
      );
      drawOrientedEllipse(
        ctx,
        mC,
        15 * u * s,
        20 * u * s,
        headFwd,
        pal.mouth,
        pal.outline,
        0.9,
      );
    } else {
      const mouthC = basisPt(
        body,
        headFwd,
        headUp,
        frontShift + 4 * u * s,
        -14 * u * s,
      );
      const angle = Math.atan2(headFwd.y, headFwd.x);
      ctx.save();
      ctx.translate(mouthC.x, mouthC.y);
      ctx.rotate(angle);
      if (dotPt(headUp, perpPt(headFwd)) > 0) {
        ctx.scale(1, -1);
      }
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.1, 13 * u * s), 0, Math.PI);
      ctx.fillStyle = pal.mouth;
      ctx.fill();
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }
  };

  const leftIsNear = !facingRight;
  const farFoot = leftIsNear ? { f: rFoot, t: rToe } : { f: lFoot, t: lToe };
  const nearFoot = leftIsNear ? { f: lFoot, t: lToe } : { f: rFoot, t: rToe };
  const farArm = leftIsNear
    ? { s: rSh, h: rHand, t: rTip }
    : { s: lSh, h: lHand, t: lTip };
  const nearArm = leftIsNear
    ? { s: lSh, h: lHand, t: lTip }
    : { s: rSh, h: rHand, t: rTip };

  // Keep kicking feet clearly visible behind/around sphere
  drawFoot(farFoot.f, farFoot.t);
  drawArm(farArm.s, farArm.h, farArm.t);
  // Main adorable pink sphere
  const sphereR = 128 * u * s;
  drawEllipse(
    ctx,
    body.x,
    body.y,
    sphereR,
    sphereR * 0.96,
    pal.pink,
    pal.outline,
    pal.outlineWidth,
  );
  drawFace();
  drawFoot(nearFoot.f, nearFoot.t);
  drawArm(nearArm.s, nearArm.h, nearArm.t);
}

export function drawKirbyPolygons(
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
  const basePink = isMountainTheme
    ? "#fbcfe8"
    : isAutumnTheme
      ? "#fde68a"
      : "#f472b6";
  const baseFoot = isMountainTheme
    ? "#c026d3"
    : isAutumnTheme
      ? "#dc2626"
      : "#e11d48";
  const baseCheek = isMountainTheme
    ? "#f43f5e"
    : isAutumnTheme
      ? "#f87171"
      : "#fb7185";
  const baseEye = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#f59e0b"
      : "#3b82f6";
  const baseMouth = isMountainTheme
    ? "#701a75"
    : isAutumnTheme
      ? "#991b1b"
      : "#be123c";
  const baseOutline = isMountainTheme
    ? "rgba(49, 16, 66, 0.75)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let pinkColor = resolveColor(basePink, isOpponent);
  let redFootColor = resolveColor(baseFoot, isOpponent);
  let cheekColor = resolveColor(baseCheek, isOpponent);
  let eyeBlue = resolveColor(baseEye, isOpponent);
  let mouthColor = resolveColor(baseMouth, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    pinkColor = resolveColor(`hsl(${hue}, 85%, 65%)`, isOpponent);
    redFootColor = resolveColor(
      `hsl(${(hue + 45) % 360}, 90%, 55%)`,
      isOpponent,
    );
  } else if (isRoll) {
    pinkColor = resolveColor(basePink, isOpponent, 0.45);
    redFootColor = resolveColor(baseFoot, isOpponent, 0.45);
    cheekColor = resolveColor(baseCheek, isOpponent, 0.45);
    eyeBlue = resolveColor(baseEye, isOpponent, 0.45);
    mouthColor = resolveColor(baseMouth, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    KIRBY_TRUE_HEIGHT,
    0x08,
    idleSkeleton,
    worldUnit,
  );

  if (attackActionStateId !== undefined && idleSkeleton) {
    drawKirbyAttackPose(
      ctx,
      posX,
      y,
      idleSkeleton,
      rig.unit,
      effectiveDir,
      attackActionStateId,
      {
        pink: pinkColor,
        foot: redFootColor,
        cheek: cheekColor,
        eyeBlue,
        mouth: mouthColor,
        dark: resolveColor("#18181b", isOpponent),
        white: resolveColor("#ffffff", isOpponent),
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
  const dir = rig.dir;

  const body = jointPt(rig, 0);
  const headTop = jointPt(rig, 1);
  const rSh = jointPt(rig, 6);
  const rHand = jointPt(rig, 7);
  const rTip = jointPt(rig, 8);
  const lFoot = jointPt(rig, 9);
  const lToe = jointPt(rig, 10);
  const rFoot = jointPt(rig, 11);
  const rToe = jointPt(rig, 12);

  // JP Kirby scales cleanly up (~302u vs 292u)!
  const s = Math.max(0.85, (y - headTop.y) / (u * KIRBY_TRUE_HEIGHT));
  const cy = (headTop.y + (y - 32 * u * s)) / 2;
  const ry = Math.max(1, (y - 32 * u * s - headTop.y) / 2);

  drawOrderedSides(
    rig.facingRight,
    () => {
      // Far foot & stubby arm peeking subtly on the far front/side behind sphere
      drawEllipse(
        ctx,
        (rFoot.x + rToe.x) / 2,
        y - 30 * u * s,
        68 * u * s * xs,
        32 * u * s,
        redFootColor,
        outlineColor,
        outlineWidth,
      );
      drawEllipse(
        ctx,
        body.x + dir * 116 * u * s,
        cy + 12 * u * s,
        26 * u * s * xs,
        30 * u * s,
        pinkColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      // Main pink ball (sits on top of feet, reaches head_top)
      drawEllipse(
        ctx,
        body.x,
        cy,
        130 * u * s * xs,
        ry,
        pinkColor,
        outlineColor,
        outlineWidth,
      );
    },
    () => {
      // Near foot & stubby arm on side/back joint, completely clear of eyes, cheeks & mouth
      drawEllipse(
        ctx,
        (lFoot.x + lToe.x) / 2,
        y - 30 * u * s,
        72 * u * s * xs,
        32 * u * s,
        redFootColor,
        outlineColor,
        outlineWidth,
      );
      drawEllipse(
        ctx,
        rHand.x + dir * 12 * u * s,
        (rSh.y + rTip.y) / 2,
        30 * u * s * xs,
        42 * u * s,
        pinkColor,
        outlineColor,
        outlineWidth,
      );
    },
  );

  // Face: Rosy Cheeks, Two Blue Eyes, Open Smile (always unobstructed on front of sphere)
  drawEllipse(
    ctx,
    body.x + dir * 42 * u * s,
    cy + 20 * u * s,
    22 * u * s * xs,
    14 * u * s,
    cheekColor,
  );
  drawEllipse(
    ctx,
    body.x + dir * 110 * u * s,
    cy + 20 * u * s,
    18 * u * s * xs,
    14 * u * s,
    cheekColor,
  );

  if (rig.absDir > 0.15) {
    const darkColor = resolveColor("#18181b", isOpponent);
    const whiteColor = resolveColor("#ffffff", isOpponent);
    const drawEye = (ex: number, rx: number, ryE: number) => {
      drawEllipse(ctx, ex, cy - 28 * u * s, rx * xs, ryE, darkColor);
      drawEllipse(ctx, ex, cy - 12 * u * s, rx * 0.85 * xs, ryE * 0.5, eyeBlue);
      drawEllipse(
        ctx,
        ex + dir * 2 * u * s,
        cy - 42 * u * s,
        rx * 0.45 * xs,
        ryE * 0.34,
        whiteColor,
      );
    };
    drawEye(body.x + dir * 68 * u * s, 14 * u * s, 32 * u * s);
    drawEye(body.x + dir * 104 * u * s, 12 * u * s, 29 * u * s);

    // Open smile / mouth between eyes
    ctx.beginPath();
    ctx.arc(
      body.x + dir * 88 * u * s,
      cy + 24 * u * s,
      Math.max(0.1, 14 * u * s),
      0,
      Math.PI,
    );
    ctx.fillStyle = mouthColor;
    ctx.fill();
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 0.8;
    ctx.stroke();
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
