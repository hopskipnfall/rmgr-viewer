import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
import {
  addPt,
  basisPt,
  boneBasis,
  dotPt,
  drawEllipse,
  drawOrientedEllipse,
  drawPoly,
  lenPt,
  midPt,
  mulPt,
  normPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "./jointDraw.js";
import { applyPikachuUtiltTailTransform } from "./pikachuUtiltAnimation.js";

const PIKACHU_TRUE_HEIGHT = 383;

interface PikachuPalette {
  body: string;
  earTip: string;
  cheek: string;
  stripe: string;
  tailBase: string;
  dark: string;
  white: string;
  outline: string;
  outlineWidth: number;
}

function drawPikachuAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  actionStateId: number,
  pal: PikachuPalette,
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
  const lHip = j(11);
  const lKnee = j(12);
  const lFoot = j(13);
  const lToe = j(14);
  const rHip = j(15);
  const rKnee = j(16);
  const rFoot = j(17);
  const rToe = j(18);
  const tail1 = j(19);
  const tailTip = j(20);
  const ear1Base = j(21);
  const ear1Tip = j(22);
  const ear2Base = j(23);
  const ear2Tip = j(24);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  // Unified body axis from pelvis -> headTop (matches idle Pikachu's single pear/blob silhouette!)
  const bodyAxis = boneBasis(pelvis, headTop, worldUp);
  const bodyUp =
    bodyAxis.length > 40 * u
      ? bodyAxis.dir
      : normPt(subPt(neck, pelvis), worldUp);
  const bodyRight = perpPt(bodyUp);

  // Guaranteed consistent forward side across all 19 poses:
  // when faceFront projection is strong (>= 35u), trust faceFront;
  // when degenerate (ftilt-up/mid/down, dsmash, utilt, dair), trust -tail1 (tail is always on the back!).
  const ffProj = dotPt(subPt(faceFront, neck), bodyRight);
  const t1Proj = dotPt(subPt(tail1, pelvis), bodyRight);
  const bodyFwdSign =
    Math.abs(ffProj) >= 35 * u ? (ffProj >= 0 ? 1 : -1) : t1Proj <= 0 ? 1 : -1;
  const bodyFwd = mulPt(bodyRight, bodyFwdSign);

  // Unified body frame origin & vertical span (idle height ~391u: base -106u below pelvis, crown +50u above headTop)
  const basePt = addPt(pelvis, mulPt(bodyUp, -92 * u));
  const crownPt = addPt(headTop, mulPt(bodyUp, 44 * u));
  const bodySpan = Math.max(330 * u, lenPt(subPt(crownPt, basePt)));
  const bPt = (across: number, fracUp: number): JointPoint =>
    basisPt(basePt, bodyFwd, bodyUp, across * u, fracUp * bodySpan);

  const drawEar = (
    base: JointPoint,
    tip: JointPoint,
    rootBias: number,
    seamlessBase = false,
  ) => {
    // Anchor ear firmly inside the upper crown of the unified body so it never floats!
    const rootPt = bPt(rootBias, 0.9);
    const rawVec = subPt(tip, base);
    const rawLen = lenPt(rawVec);
    const fallbackDir = normPt(
      addPt(mulPt(bodyUp, 0.88), mulPt(bodyFwd, rootBias > 0 ? 0.45 : -0.45)),
      bodyUp,
    );
    const eDir = rawLen > 12 * u ? normPt(rawVec, fallbackDir) : fallbackDir;
    const eNorm = perpPt(eDir);
    const earLen = Math.max(138 * u, Math.min(182 * u, rawLen + 56 * u));
    const splitPt = addPt(rootPt, mulPt(eDir, earLen * 0.58));
    const tipPt = addPt(rootPt, mulPt(eDir, earLen));

    const rL = addPt(rootPt, mulPt(eNorm, -25 * u));
    const rR = addPt(rootPt, mulPt(eNorm, 25 * u));
    const sR = addPt(splitPt, mulPt(eNorm, 18 * u));
    const sL = addPt(splitPt, mulPt(eNorm, -18 * u));

    // Chunky yellow ear base matching idle Pikachu (~50u base, ~36u mid)
    if (seamlessBase) {
      // Fill seamlessly over the crown without stroking the bottom base edge across Pikachu's forehead
      drawPoly(ctx, [rL, rR, sR, sL], pal.body);
      ctx.beginPath();
      ctx.moveTo(rL.x, rL.y);
      ctx.lineTo(sL.x, sL.y);
      ctx.moveTo(rR.x, rR.y);
      ctx.lineTo(sR.x, sR.y);
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = pal.outlineWidth;
      ctx.stroke();
    } else {
      drawPoly(ctx, [rL, rR, sR, sL], pal.body, pal.outline, pal.outlineWidth);
    }
    // Crisp black ear tip
    drawPoly(ctx, [sL, sR, tipPt], pal.earTip, pal.outline, pal.outlineWidth);
  };

  const drawTail = () => {
    // Root the brown base seamlessly inside Pikachu's lower back/rump
    const rumpAnchor = bPt(-72, 0.28);
    const rawVec = subPt(tailTip, tail1);
    const tDir =
      lenPt(rawVec) > 15 * u
        ? normPt(
            rawVec,
            normPt(
              addPt(mulPt(bodyFwd, -0.7), mulPt(bodyUp, 0.7)),
              mulPt(bodyFwd, -1),
            ),
          )
        : normPt(
            addPt(mulPt(bodyFwd, -0.7), mulPt(bodyUp, 0.7)),
            mulPt(bodyFwd, -1),
          );
    const L = Math.max(270 * u, lenPt(subPt(tailTip, rumpAnchor)));
    const rawN = perpPt(tDir);
    const side = dotPt(rawN, bodyUp) >= 0 ? rawN : mulPt(rawN, -1);
    const W = Math.max(116 * u, Math.min(168 * u, L * 0.42));
    const p = (along: number, across: number) =>
      basisPt(rumpAnchor, tDir, side, along * L, across * W);

    // Chunky brown tail base firmly tucked inside rump
    drawPoly(
      ctx,
      [p(-0.14, -0.17), p(0.22, -0.22), p(0.26, 0.14), p(-0.14, 0.17)],
      pal.tailBase,
      pal.outline,
      pal.outlineWidth,
    );

    // Bold, chunky iconic lightning bolt (wide stepped zigzag matching idle Pikachu!)
    drawPoly(
      ctx,
      [
        p(0.18, -0.2),
        p(0.42, 0.24),
        p(0.38, -0.3),
        p(0.66, 0.16),
        p(0.68, -0.44),
        p(1.02, 0.08),
        p(0.84, 0.62),
        p(0.54, 0.28),
        p(0.48, 0.52),
        p(0.2, 0.12),
      ],
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
  };

  // Chunky tapered hind leg ONLY when kicking/lunging (NO stick-figure legs or joint dots!)
  const drawLeg = (
    hip: JointPoint,
    knee: JointPoint,
    foot: JointPoint,
    toe: JointPoint,
  ) => {
    const hipDist = lenPt(subPt(foot, hip));
    if (hipDist <= 132 * u) {
      // Tucked pose: just a tiny adorable stubby yellow foot peeking at the base (idle spirit!)
      const fVec = subPt(toe, foot);
      const fDir = lenPt(fVec) > 8 * u ? normPt(fVec, bodyFwd) : bodyFwd;
      drawOrientedEllipse(
        ctx,
        addPt(foot, mulPt(fDir, 10 * u)),
        32 * u,
        20 * u,
        fDir,
        pal.body,
        pal.outline,
        pal.outlineWidth,
      );
      return;
    }

    // Extended kick/lunge: smooth single-piece tapered yellow hind leg flowing out of the rump!
    const rootPt = midPt(basePt, hip);
    const thigh = boneBasis(
      rootPt,
      knee,
      normPt(subPt(foot, rootPt), mulPt(bodyUp, -1)),
    );
    const shin = boneBasis(knee, foot, thigh.dir);
    const tN = thigh.normal;
    const sN =
      dotPt(shin.normal, tN) >= 0 ? shin.normal : mulPt(shin.normal, -1);
    const kN = normPt(addPt(tN, sN), tN);
    const fVec = subPt(toe, foot);
    const fLen = lenPt(fVec);
    const tipPt =
      fLen > 12 * u
        ? addPt(foot, mulPt(normPt(fVec, shin.dir), Math.min(fLen, 72 * u)))
        : addPt(foot, mulPt(shin.dir, 28 * u));

    drawPoly(
      ctx,
      [
        addPt(rootPt, mulPt(tN, 42 * u)),
        addPt(knee, mulPt(kN, 30 * u)),
        addPt(foot, mulPt(sN, 22 * u)),
        addPt(tipPt, mulPt(sN, 12 * u)),
        addPt(tipPt, mulPt(sN, -12 * u)),
        addPt(foot, mulPt(sN, -22 * u)),
        addPt(knee, mulPt(kN, -30 * u)),
        addPt(rootPt, mulPt(tN, -42 * u)),
      ],
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
  };

  const drawBodyAndFace = () => {
    // ONE unified, adorable, chubby yellow Pikachu body (exact idle spirit — NO neck seam!)
    // Matches idle width (~265–280u across!) and iconic rounded snout/chin/back curve.
    drawPoly(
      ctx,
      [
        bPt(-76, 0.02),
        bPt(-122, 0.25),
        bPt(-118, 0.56),
        bPt(-82, 0.8),
        bPt(-34, 0.94),
        bPt(22, 0.99),
        bPt(96, 0.86),
        bPt(146, 0.62),
        bPt(122, 0.47),
        bPt(138, 0.29),
        bPt(86, 0.02),
      ],
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );

    // Two bold brown back stripes hugging the back edge of the unified body (matching idle!)
    const drawStripe = (fracLow: number, fracHigh: number) => {
      drawPoly(
        ctx,
        [
          bPt(-116, fracHigh),
          bPt(-42, fracHigh - 0.03),
          bPt(-46, fracLow - 0.03),
          bPt(-120, fracLow),
        ],
        pal.stripe,
      );
    };
    drawStripe(0.35, 0.44);
    drawStripe(0.55, 0.64);

    // Big crisp bright red cheek circle (r ~ 32u, matching idle's iconic cheek!)
    const cheekC = bPt(84, 0.53);
    drawEllipse(
      ctx,
      cheekC.x,
      cheekC.y,
      32 * u,
      32 * u,
      pal.cheek,
      pal.outline,
      0.9,
    );

    // Bold dark eye oval + bright white sparkle glint (matching idle size!)
    const eyeC = bPt(76, 0.72);
    drawOrientedEllipse(ctx, eyeC, 20 * u, 24 * u, bodyFwd, pal.dark);
    const glintC = bPt(83, 0.76);
    drawEllipse(ctx, glintC.x, glintC.y, 7.5 * u, 7.5 * u, pal.white);

    // Tiny cute dark nose triangle
    drawPoly(ctx, [bPt(140, 0.61), bPt(130, 0.635), bPt(130, 0.585)], pal.dark);

    // Simple joyful smile
    const m0 = bPt(110, 0.53);
    const mc = bPt(122, 0.49);
    const m1 = bPt(132, 0.53);
    ctx.beginPath();
    ctx.moveTo(m0.x, m0.y);
    ctx.quadraticCurveTo(mc.x, mc.y, m1.x, m1.y);
    ctx.strokeStyle = pal.stripe;
    ctx.lineWidth = Math.max(1.0, 4.5 * u);
    ctx.stroke();
  };

  void chest;
  void worldFwd;

  const leftIsNear = !facingRight;
  const farLeg = leftIsNear
    ? { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe }
    : { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe };
  const nearLeg = leftIsNear
    ? { hip: lHip, knee: lKnee, foot: lFoot, toe: lToe }
    : { hip: rHip, knee: rKnee, foot: rFoot, toe: rToe };

  // Clean layered order matching idle Pikachu (tail & back ear behind, unified body, seamless front ear on top!)
  drawTail();
  drawEar(ear1Base, ear1Tip, -32);
  drawLeg(farLeg.hip, farLeg.knee, farLeg.foot, farLeg.toe);
  drawLeg(nearLeg.hip, nearLeg.knee, nearLeg.foot, nearLeg.toe);
  drawBodyAndFace();
  drawEar(ear2Base, ear2Tip, 56, true);

  // Ledge hang (0x54, 0x55): show a stubby rounded yellow paw visibly gripping the stage corner.
  if (actionStateId === 0x54 || actionStateId === 0x55) {
    const rSh = j(8);
    const rHand = j(9);
    const pawAnchor = midPt(rSh, rHand);
    const pawDir = normPt(subPt(rHand, rSh), bodyFwd);
    drawOrientedEllipse(
      ctx,
      pawAnchor,
      36 * u,
      26 * u,
      pawDir,
      pal.body,
      pal.outline,
      pal.outlineWidth,
    );
  }
}

export function drawPikachuPolygons(
  ctx: CanvasRenderingContext2D,
  backgroundTheme: BackgroundTheme,
  x: number,
  y: number,
  _topY: number,
  centerY: number,
  halfWidth: number,
  heightPx: number,
  effectiveDir: number,
  playerColor: string,
  state: CharacterAnimState,
  attackSkeleton?: CharacterSkeleton | null,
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
  const baseBody = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#fbbf24"
      : "#facc15";
  const baseEarTip = isMountainTheme
    ? "#1e1b4b"
    : isAutumnTheme
      ? "#1c1917"
      : "#1e1e24";
  const baseCheek = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#dc2626"
      : "#ef4444";
  const baseStripe = isMountainTheme
    ? "#6b21a8"
    : isAutumnTheme
      ? "#991b1b"
      : "#854d0e";
  const baseTailBase = isMountainTheme
    ? "#6b21a8"
    : isAutumnTheme
      ? "#991b1b"
      : "#854d0e";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let bodyColor = resolveColor(baseBody, isOpponent);
  let earTipColor = resolveColor(baseEarTip, isOpponent);
  let cheekColor = resolveColor(baseCheek, isOpponent);
  let stripeColor = resolveColor(baseStripe, isOpponent);
  let tailBaseColor = resolveColor(baseTailBase, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    bodyColor = resolveColor(`hsl(${hue}, 85%, 55%)`, isOpponent);
    cheekColor = resolveColor(`hsl(${(hue + 60) % 360}, 90%, 55%)`, isOpponent);
  } else if (isRoll) {
    bodyColor = resolveColor(baseBody, isOpponent, 0.45);
    earTipColor = resolveColor(baseEarTip, isOpponent, 0.45);
    cheekColor = resolveColor(baseCheek, isOpponent, 0.45);
    stripeColor = resolveColor(baseStripe, isOpponent, 0.45);
    tailBaseColor = resolveColor(baseTailBase, isOpponent, 0.45);
  }

  const dir = effectiveDir;
  const w = halfWidth;
  const h = heightPx;

  if (attackActionStateId !== undefined && attackSkeleton) {
    const u = worldUnit ?? heightPx / PIKACHU_TRUE_HEIGHT;
    drawPikachuAttackPose(
      ctx,
      posX,
      y,
      attackSkeleton,
      u,
      dir,
      attackActionStateId,
      {
        body: bodyColor,
        earTip: earTipColor,
        cheek: cheekColor,
        stripe: stripeColor,
        tailBase: tailBaseColor,
        dark: resolveColor("#18181b", isOpponent),
        white: resolveColor("#ffffff", isOpponent),
        outline: outlineColor,
        outlineWidth,
      },
    );
    drawCharacterStateAuras(ctx, posX, y, w, h, dir, state);
    ctx.restore();
    return;
  }

  const isUtiltAnimating = Boolean(
    state.animationEnabled &&
    state.isUtilt &&
    state.actionFrameCounter >= 0 &&
    state.actionFrameCounter < 27,
  );

  if (isUtiltAnimating) {
    ctx.save();
    const rootX = posX - 0.475 * dir * w;
    const rootY = y - 0.28 * h;
    applyPikachuUtiltTailTransform(
      ctx,
      rootX,
      rootY,
      dir,
      w,
      h,
      state.actionFrameCounter,
    );
  }

  // Tail Base (Brown)
  ctx.beginPath();
  ctx.moveTo(posX - 0.45 * dir * w, y - 0.32 * h);
  ctx.lineTo(posX - 0.68 * dir * w, y - 0.44 * h);
  ctx.lineTo(posX - 0.72 * dir * w, y - 0.36 * h);
  ctx.lineTo(posX - 0.5 * dir * w, y - 0.24 * h);
  ctx.closePath();
  ctx.fillStyle = tailBaseColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // Tail Mid & Tip (Yellow Lightning Bolt)
  ctx.beginPath();
  ctx.moveTo(posX - 0.68 * dir * w, y - 0.44 * h);
  ctx.lineTo(posX - 0.52 * dir * w, y - 0.64 * h);
  ctx.lineTo(posX - 0.76 * dir * w, y - 0.62 * h);
  ctx.lineTo(posX - 0.62 * dir * w, y - 0.85 * h);
  ctx.lineTo(posX - 0.95 * dir * w, y - 1.12 * h);
  ctx.lineTo(posX - 1.28 * dir * w, y - 0.88 * h);
  ctx.lineTo(posX - 0.92 * dir * w, y - 0.75 * h);
  ctx.lineTo(posX - 0.72 * dir * w, y - 0.36 * h);
  ctx.closePath();
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  if (isUtiltAnimating) {
    ctx.restore();
  }

  // Back Ear
  ctx.beginPath();
  ctx.moveTo(posX - 0.18 * dir * w, y - 0.94 * h);
  ctx.lineTo(posX - 0.02 * dir * w, y - 0.98 * h);
  ctx.lineTo(posX - 0.2 * dir * w, y - 1.2 * h);
  ctx.lineTo(posX - 0.3 * dir * w, y - 1.18 * h);
  ctx.closePath();
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // Back Ear Black Tip
  ctx.beginPath();
  ctx.moveTo(posX - 0.3 * dir * w, y - 1.18 * h);
  ctx.lineTo(posX - 0.2 * dir * w, y - 1.2 * h);
  ctx.lineTo(posX - 0.4 * dir * w, y - 1.4 * h);
  ctx.closePath();
  ctx.fillStyle = earTipColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // Main Body & Head
  ctx.beginPath();
  ctx.moveTo(posX - 0.4 * dir * w, y);
  ctx.lineTo(posX - 0.66 * dir * w, y - 0.28 * h);
  ctx.lineTo(posX - 0.62 * dir * w, y - 0.62 * h);
  ctx.lineTo(posX - 0.42 * dir * w, y - 0.84 * h);
  ctx.lineTo(posX - 0.2 * dir * w, y - 0.96 * h);
  ctx.lineTo(posX + 0.12 * dir * w, y - 1.02 * h);
  ctx.lineTo(posX + 0.58 * dir * w, y - 0.86 * h);
  ctx.lineTo(posX + 0.86 * dir * w, y - 0.6 * h);
  ctx.lineTo(posX + 0.66 * dir * w, y - 0.46 * h);
  ctx.lineTo(posX + 0.78 * dir * w, y - 0.3 * h);
  ctx.lineTo(posX + 0.46 * dir * w, y);
  ctx.closePath();
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // Back Stripes
  ctx.beginPath();
  ctx.moveTo(posX - 0.6 * dir * w, y - 0.7 * h);
  ctx.lineTo(posX - 0.22 * dir * w, y - 0.66 * h);
  ctx.lineTo(posX - 0.24 * dir * w, y - 0.58 * h);
  ctx.lineTo(posX - 0.62 * dir * w, y - 0.62 * h);
  ctx.closePath();
  ctx.fillStyle = stripeColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(posX - 0.65 * dir * w, y - 0.48 * h);
  ctx.lineTo(posX - 0.2 * dir * w, y - 0.44 * h);
  ctx.lineTo(posX - 0.22 * dir * w, y - 0.36 * h);
  ctx.lineTo(posX - 0.66 * dir * w, y - 0.4 * h);
  ctx.closePath();
  ctx.fillStyle = stripeColor;
  ctx.fill();

  // Front Ear
  ctx.beginPath();
  ctx.moveTo(posX + 0.14 * dir * w, y - 1.0 * h);
  ctx.lineTo(posX + 0.36 * dir * w, y - 0.9 * h);
  ctx.lineTo(posX + 0.64 * dir * w, y - 1.18 * h);
  ctx.lineTo(posX + 0.48 * dir * w, y - 1.22 * h);
  ctx.closePath();
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // Front Ear Black Tip
  ctx.beginPath();
  ctx.moveTo(posX + 0.48 * dir * w, y - 1.22 * h);
  ctx.lineTo(posX + 0.64 * dir * w, y - 1.18 * h);
  ctx.lineTo(posX + 0.88 * dir * w, y - 1.44 * h);
  ctx.closePath();
  ctx.fillStyle = earTipColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = outlineWidth;
  ctx.stroke();

  // Red Cheek
  ctx.beginPath();
  ctx.ellipse(
    posX + 0.46 * dir * w,
    y - 0.54 * h,
    Math.max(0.1, Math.abs(0.18 * w)),
    Math.max(0.1, 0.18 * w),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = cheekColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Eye, Nose, Smile
  if (Math.abs(dir) > 0.15) {
    ctx.beginPath();
    ctx.ellipse(
      posX + 0.44 * dir * w,
      y - 0.74 * h,
      Math.max(0.1, Math.abs(0.11 * w)),
      Math.max(0.1, 0.13 * w),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = resolveColor("#18181b", isOpponent);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(
      posX + (0.44 + 0.04 * dir) * w,
      y - 0.77 * h,
      Math.max(0.1, Math.abs(0.04 * w)),
      Math.max(0.1, 0.04 * w),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = resolveColor("#ffffff", isOpponent);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(posX + 0.82 * dir * w, y - 0.62 * h);
    ctx.lineTo(posX + 0.78 * dir * w, y - 0.6 * h);
    ctx.lineTo(posX + 0.78 * dir * w, y - 0.64 * h);
    ctx.closePath();
    ctx.fillStyle = resolveColor("#18181b", isOpponent);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(posX + 0.64 * dir * w, y - 0.54 * h);
    ctx.quadraticCurveTo(
      posX + 0.7 * dir * w,
      y - 0.5 * h,
      posX + 0.74 * dir * w,
      y - 0.54 * h,
    );
    ctx.strokeStyle = stripeColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawCharacterStateAuras(ctx, posX, y, w, h, dir, state);
  ctx.restore();
}

/**
 * 2. CAPTAIN FALCON: Helmet with gold crest and white visor, flowing yellow scarf, athletic racing suit, boots.
 */
