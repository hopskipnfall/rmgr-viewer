import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "./common.js";
import { drawCharacterStateAuras, resolveColor } from "./common.js";
import {
  addPt,
  boneBasis,
  dotPt,
  drawEllipse,
  drawOrientedEllipse,
  drawPoly,
  jointPt,
  makeJointRig,
  mulPt,
  normPt,
  offsetPt,
  perpPt,
  subPt,
  worldPt,
  type JointPoint,
} from "../original/jointDraw.js";

const SANDBAG_TRUE_HEIGHT = 745;

interface SandbagPalette {
  sack: string;
  shade: string;
  seam: string;
  eye: string;
  outline: string;
  outlineWidth: number;
}

function drawSandbagAttackPose(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  skeleton: CharacterSkeleton,
  u: number,
  dir: number,
  pal: SandbagPalette,
): void {
  const facingRight = dir >= 0;
  const j = (i: number): JointPoint => {
    const jt = skeleton[i]!;
    return worldPt(ox, oy, dir, u, jt.x, jt.y);
  };

  // Joints: 0=middle, 1=upper, 2=top, 3=lower, 4=bottom
  const mid = j(0);
  const upper = j(1);
  const top = j(2);
  const lower = j(3);
  const bottom = j(4);

  const worldUp: JointPoint = { x: 0, y: -1 };
  const worldFwd: JointPoint = { x: facingRight ? 1 : -1, y: 0 };

  const topAxis = boneBasis(upper, top, worldUp);
  const botAxis = boneBasis(lower, bottom, mulPt(worldUp, -1));
  const sackTop = addPt(top, mulPt(topAxis.dir, 175 * u));
  const sackBot = addPt(bottom, mulPt(botAxis.dir, 24 * u));

  const spine = [sackBot, bottom, lower, mid, upper, top, sackTop];
  const halfWidths = [152, 166, 172, 176, 174, 170, 162];

  const leftPts: JointPoint[] = [];
  const rightPts: JointPoint[] = [];
  let prevN: JointPoint | null = null;
  for (let i = 0; i < spine.length; i++) {
    const a = spine[Math.max(0, i - 1)]!;
    const b = spine[Math.min(spine.length - 1, i + 1)]!;
    let n = boneBasis(a, b, worldFwd).normal;
    if (prevN && dotPt(n, prevN) < 0) n = mulPt(n, -1);
    prevN = n;
    const hw = halfWidths[i]! * u;
    leftPts.push(addPt(spine[i]!, mulPt(n, -hw)));
    rightPts.push(addPt(spine[i]!, mulPt(n, hw)));
  }

  // Subtle shaded bottom cap oriented with bottom bone
  const bN = perpPt(botAxis.dir);
  drawOrientedEllipse(
    ctx,
    sackBot,
    152 * u,
    46 * u,
    bN,
    pal.shade,
    pal.outline,
    pal.outlineWidth,
  );

  // Smooth bent white punching sack following all 5 spine joints.
  // Detect sharp hairpin folds (utilt / dtilt) and render rounded capsules so inner corners never spike!
  let hasSharpBend = false;
  for (let i = 1; i < spine.length - 1; i++) {
    const d1 = boneBasis(spine[i - 1]!, spine[i]!, worldUp).dir;
    const d2 = boneBasis(spine[i]!, spine[i + 1]!, worldUp).dir;
    if (dotPt(d1, d2) < 0.35) {
      hasSharpBend = true;
      break;
    }
  }
  if (hasSharpBend) {
    // Draw outlined silhouette backing pass first, then seamless white fill pass inside
    const segs: Array<[JointPoint, JointPoint, number]> = [
      [sackBot, lower, 166],
      [lower, mid, 174],
      [mid, upper, 174],
      [upper, sackTop, 166],
    ];
    for (const [a, b, hw] of segs) {
      const ax = boneBasis(a, b, worldUp);
      const r = hw * u;
      drawEllipse(ctx, a.x, a.y, r, r, pal.sack, pal.outline, pal.outlineWidth);
      drawEllipse(ctx, b.x, b.y, r, r, pal.sack, pal.outline, pal.outlineWidth);
      drawPoly(
        ctx,
        [
          addPt(a, mulPt(ax.normal, -r)),
          addPt(a, mulPt(ax.normal, r)),
          addPt(b, mulPt(ax.normal, r)),
          addPt(b, mulPt(ax.normal, -r)),
        ],
        pal.sack,
        pal.outline,
        pal.outlineWidth,
      );
    }
    for (const [a, b, hw] of segs) {
      const ax = boneBasis(a, b, worldUp);
      const r = Math.max(1, hw * u - pal.outlineWidth * 0.6);
      drawEllipse(ctx, a.x, a.y, r, r, pal.sack);
      drawEllipse(ctx, b.x, b.y, r, r, pal.sack);
      drawPoly(
        ctx,
        [
          addPt(a, mulPt(ax.normal, -r)),
          addPt(a, mulPt(ax.normal, r)),
          addPt(b, mulPt(ax.normal, r)),
          addPt(b, mulPt(ax.normal, -r)),
        ],
        pal.sack,
      );
    }
  } else {
    drawPoly(
      ctx,
      [...leftPts, ...rightPts.slice().reverse()],
      pal.sack,
      pal.outline,
      pal.outlineWidth,
    );
  }

  // Top & bottom flat stitched seam bands + front strap tab
  const topA = leftPts[leftPts.length - 1]!;
  const topB = rightPts[rightPts.length - 1]!;
  const topDir = normPt(subPt(topB, topA), worldFwd);
  const topIn = (t: number, depth: number): JointPoint => {
    const p = {
      x: topA.x + (topB.x - topA.x) * t,
      y: topA.y + (topB.y - topA.y) * t,
    };
    return addPt(p, mulPt(topAxis.dir, -depth * u));
  };
  drawPoly(
    ctx,
    [topIn(0.03, 18), topIn(0.97, 18), topIn(0.97, 30), topIn(0.03, 30)],
    pal.seam,
  );
  drawPoly(
    ctx,
    [topIn(0.62, 2), topIn(0.76, 2), topIn(0.75, 86), topIn(0.61, 86)],
    pal.sack,
    pal.outline,
    pal.outlineWidth,
  );

  const botA = leftPts[1]!;
  const botB = rightPts[1]!;
  const botIn = (t: number, depth: number): JointPoint => {
    const p = {
      x: botA.x + (botB.x - botA.x) * t,
      y: botA.y + (botB.y - botA.y) * t,
    };
    return addPt(p, mulPt(botAxis.dir, -depth * u));
  };
  drawPoly(
    ctx,
    [botIn(0.03, 16), botIn(0.97, 16), botIn(0.97, 26), botIn(0.03, 26)],
    pal.seam,
  );

  // Minimalist bead eyes oriented along upper->top face
  const eyeFwd = dotPt(topDir, worldFwd) >= 0 ? topDir : mulPt(topDir, -1);
  const eye1 = addPt(
    top,
    addPt(mulPt(eyeFwd, 84 * u), mulPt(topAxis.dir, -12 * u)),
  );
  const eye2 = addPt(
    top,
    addPt(mulPt(eyeFwd, 134 * u), mulPt(topAxis.dir, -12 * u)),
  );
  drawOrientedEllipse(ctx, eye1, 14 * u, 17 * u, eyeFwd, pal.eye);
  drawOrientedEllipse(ctx, eye2, 14 * u, 17 * u, eyeFwd, pal.eye);
}

/**
 * SANDBAG (0x3C): Minimalist tall white punching sack following the 5 bottom-to-top
 * spine joints, with subtle base shadow, top tabs, clean seam line, and cute minimal eyes.
 */
export function drawSandbagPolygons(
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
    inCombo && !taunting ? x + (actionFrameCounter % 2 === 0 ? 1.5 : -1.5) : x;
  const facingRight = effectiveDir >= 0;
  if (taunting) {
    const spinAngle = actionFrameCounter * 0.125 * (facingRight ? 1 : -1);
    ctx.translate(posX, centerY);
    ctx.rotate(spinAngle);
    ctx.translate(-posX, -centerY);
  }

  const isMountain = backgroundTheme === "mountain";
  const isAutumn = backgroundTheme === "autumn";

  const baseSack = isMountain ? "#e2e8f0" : isAutumn ? "#fef3c7" : "#f8fafc";
  const baseShade = isMountain ? "#cbd5e1" : isAutumn ? "#e7d8b1" : "#d4d4d8";
  const baseSeam = isMountain ? "#64748b" : isAutumn ? "#a8a29e" : "#94a3b8";
  const baseOutline = isMountain
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumn
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let sackColor = resolveColor(baseSack, isOpponent);
  let shadeColor = resolveColor(baseShade, isOpponent);
  let seamColor = resolveColor(baseSeam, isOpponent);
  const eyeColor = resolveColor("#0f172a", isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 12) % 360;
    sackColor = resolveColor(`hsl(${hue}, 70%, 88%)`, isOpponent);
    shadeColor = resolveColor(`hsl(${hue}, 60%, 72%)`, isOpponent);
  } else if (isRoll) {
    sackColor = resolveColor(baseSack, isOpponent, 0.45);
    shadeColor = resolveColor(baseShade, isOpponent, 0.45);
    seamColor = resolveColor(baseSeam, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    SANDBAG_TRUE_HEIGHT,
    0x3c,
    idleSkeleton,
    worldUnit,
  );
  if (attackActionStateId !== undefined && idleSkeleton) {
    drawSandbagAttackPose(ctx, posX, y, idleSkeleton, rig.unit, effectiveDir, {
      sack: sackColor,
      shade: shadeColor,
      seam: seamColor,
      eye: eyeColor,
      outline: outlineColor,
      outlineWidth,
    });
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

  const mid = jointPt(rig, 0);
  const upper = jointPt(rig, 1);
  const top = jointPt(rig, 2);
  const lower = jointPt(rig, 3);
  const bottom = jointPt(rig, 4);

  const sackTop = offsetPt(rig, top, 24, 198);
  const spine = [bottom, lower, mid, upper, sackTop];
  const halfWidths = [166, 174, 178, 174, 168];

  const leftPts: JointPoint[] = [];
  const rightPts: JointPoint[] = [];
  let prevN: JointPoint | null = null;
  for (let i = 0; i < spine.length; i++) {
    const a = spine[Math.max(0, i - 1)]!;
    const b = spine[Math.min(spine.length - 1, i + 1)]!;
    let n = boneBasis(a, b).normal;
    if (prevN && dotPt(n, prevN) < 0) n = mulPt(n, -1);
    prevN = n;
    const hw = halfWidths[i]! * u * xs;
    leftPts.push(addPt(spine[i]!, mulPt(n, -hw)));
    rightPts.push(addPt(spine[i]!, mulPt(n, hw)));
  }

  // Subtle tapered base weight shadow underneath bottom edge
  drawPoly(
    ctx,
    [
      { x: bottom.x - dir * 162 * u * xs, y: bottom.y - 2 * u },
      { x: bottom.x + dir * 162 * u * xs, y: bottom.y - 2 * u },
      { x: bottom.x, y: y + 18 * u },
    ],
    shadeColor,
    outlineColor,
    outlineWidth,
  );

  // Clean tall minimalist white sack body
  drawPoly(
    ctx,
    [...leftPts, ...rightPts.reverse()],
    sackColor,
    outlineColor,
    outlineWidth,
  );

  // Subtle top flat stitched seam band & strap tabs flush with top edge
  const topA = leftPts[leftPts.length - 1]!;
  const topB = rightPts[0]!; // reversed above, so index 0 is rightPts[last]
  const topIn = (t: number, dy: number): JointPoint => ({
    x: topA.x + (topB.x - topA.x) * t,
    y: topA.y + (topB.y - topA.y) * t + dy * u,
  });
  drawPoly(
    ctx,
    [topIn(0.03, 18), topIn(0.97, 18), topIn(0.97, 30), topIn(0.03, 30)],
    seamColor,
  );
  // Subtle top strap tab (front) + small back tab
  drawPoly(
    ctx,
    [topIn(0.62, 2), topIn(0.75, 2), topIn(0.74, 88), topIn(0.61, 88)],
    sackColor,
    outlineColor,
    outlineWidth,
  );
  // Bottom seam stripe flush inside bottom edge
  const botA = leftPts[0]!;
  const botB = rightPts[rightPts.length - 1]!;
  const botIn = (t: number, dy: number): JointPoint => ({
    x: botA.x + (botB.x - botA.x) * t,
    y: botA.y + (botB.y - botA.y) * t - dy * u,
  });
  drawPoly(
    ctx,
    [botIn(0.03, 16), botIn(0.97, 16), botIn(0.97, 26), botIn(0.03, 26)],
    seamColor,
  );

  // Charming minimalist bead eyes centered on the upper front face
  if (rig.absDir > 0.15) {
    drawEllipse(
      ctx,
      top.x + dir * 116 * u,
      top.y + 18 * u,
      14 * u * xs,
      17 * u,
      eyeColor,
    );
    drawEllipse(
      ctx,
      top.x + dir * 172 * u,
      top.y + 20 * u,
      14 * u * xs,
      17 * u,
      eyeColor,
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
