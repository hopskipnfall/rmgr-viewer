import type { CharacterSkeleton } from "../../renderer/characters/skeletonPose.js";
import type { BackgroundTheme, CharacterAnimState } from "../common.js";
import { drawCharacterStateAuras, resolveColor } from "../common.js";
import {
  drawEllipse,
  drawOrderedSides,
  drawPoly,
  jointPt,
  makeJointRig,
  offsetPt,
} from "./jointDraw.js";

const FOX_TRUE_HEIGHT = 516;

export function drawFoxPolygons(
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
    ? "#fbbf24"
    : isAutumnTheme
      ? "#ea580c"
      : "#c8732a";
  const baseWhiteFur = isMountainTheme
    ? "#fdf4ff"
    : isAutumnTheme
      ? "#fffbeb"
      : "#f8fafc";
  const basePurpleJacket = isMountainTheme
    ? "#7c3aed"
    : isAutumnTheme
      ? "#7f1d1d"
      : "#7c3aed";
  const baseNavyPants = isMountainTheme
    ? "#1e1b4b"
    : isAutumnTheme
      ? "#292524"
      : "#1e3a5f";
  const basePurpleBoots = isMountainTheme
    ? "#ec4899"
    : isAutumnTheme
      ? "#dc2626"
      : "#a855f7";
  const baseDarkEar = isMountainTheme
    ? "#1e1b4b"
    : isAutumnTheme
      ? "#1c1917"
      : "#18181b";
  const baseBelt = isMountainTheme
    ? "#4c1d95"
    : isAutumnTheme
      ? "#451a03"
      : "#3b1f6e";
  const baseScouter = isMountainTheme
    ? "#38bdf8"
    : isAutumnTheme
      ? "#f59e0b"
      : "#06b6d4";
  const baseOutline = isMountainTheme
    ? "rgba(15, 23, 42, 0.85)"
    : isAutumnTheme
      ? "rgba(41, 37, 36, 0.85)"
      : "rgba(0, 0, 0, 0.6)";

  let furColor = resolveColor(baseFur, isOpponent);
  let whiteFur = resolveColor(baseWhiteFur, isOpponent);
  let purpleJacket = resolveColor(basePurpleJacket, isOpponent);
  let navyPants = resolveColor(baseNavyPants, isOpponent);
  let purpleBoots = resolveColor(basePurpleBoots, isOpponent);
  let darkEar = resolveColor(baseDarkEar, isOpponent);
  let beltColor = resolveColor(baseBelt, isOpponent);
  let scouterColor = resolveColor(baseScouter, isOpponent);
  const outlineColor = resolveColor(baseOutline, isOpponent);
  const outlineWidth = 1.2;

  if (taunting) {
    const hue = (actionFrameCounter * 10) % 360;
    furColor = resolveColor(`hsl(${hue}, 70%, 50%)`, isOpponent);
    purpleJacket = resolveColor(
      `hsl(${(hue + 120) % 360}, 80%, 45%)`,
      isOpponent,
    );
    navyPants = resolveColor(`hsl(${(hue + 200) % 360}, 75%, 30%)`, isOpponent);
    purpleBoots = resolveColor(
      `hsl(${(hue + 120) % 360}, 80%, 60%)`,
      isOpponent,
    );
  } else if (isRoll) {
    furColor = resolveColor(baseFur, isOpponent, 0.45);
    whiteFur = resolveColor(baseWhiteFur, isOpponent, 0.45);
    purpleJacket = resolveColor(basePurpleJacket, isOpponent, 0.45);
    navyPants = resolveColor(baseNavyPants, isOpponent, 0.45);
    purpleBoots = resolveColor(basePurpleBoots, isOpponent, 0.45);
    darkEar = resolveColor(baseDarkEar, isOpponent, 0.45);
    beltColor = resolveColor(baseBelt, isOpponent, 0.45);
    scouterColor = resolveColor(baseScouter, isOpponent, 0.45);
  }

  const rig = makeJointRig(
    posX,
    y,
    effectiveDir,
    heightPx,
    FOX_TRUE_HEIGHT,
    0x01,
    idleSkeleton,
    worldUnit,
  );
  const u = rig.unit;
  const xs = rig.xScale;

  const pelvis = jointPt(rig, 0);
  const neck = jointPt(rig, 1);
  const head = jointPt(rig, 2);
  const headTop = jointPt(rig, 3);
  const faceFront = jointPt(rig, 4);
  const tail1 = jointPt(rig, 21);
  const tail2 = jointPt(rig, 22);
  const tailTip = jointPt(rig, 23);
  const kneeY = y - 102 * u;

  const drawBoot = (footI: number) => {
    const f = jointPt(rig, footI);
    drawPoly(
      ctx,
      [
        { x: f.x - rig.dir * 24 * u, y: kneeY },
        { x: f.x + rig.dir * 28 * u, y: kneeY },
        { x: f.x + rig.dir * 56 * u, y },
        { x: f.x - rig.dir * 28 * u, y },
      ],
      purpleBoots,
      outlineColor,
      outlineWidth,
    );
  };

  const drawBodyAndHead = () => {
    // Bushy Fox Tail sweeping along tail1 -> tail2 -> tailTip
    const tSplitX = tail2.x + (tailTip.x - tail2.x) * 0.4;
    const tSplitY = tail2.y + (tailTip.y - tail2.y) * 0.4;
    drawPoly(
      ctx,
      [
        offsetPt(rig, tail1, 0, -14),
        offsetPt(rig, tail2, 0, -24),
        { x: tSplitX, y: tSplitY + 18 * u },
        { x: tSplitX, y: tSplitY - 22 * u },
        offsetPt(rig, tail2, 0, 26),
        offsetPt(rig, tail1, 0, 20),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: tSplitX, y: tSplitY + 18 * u },
        tailTip,
        { x: tSplitX, y: tSplitY - 22 * u },
      ],
      whiteFur,
      outlineColor,
      outlineWidth,
    );

    // Back ear
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -34, 72),
        offsetPt(rig, head, -68, 198),
        offsetPt(rig, head, 12, 102),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -44, 138),
        offsetPt(rig, head, -68, 198),
        offsetPt(rig, head, -14, 142),
      ],
      darkEar,
    );

    // Dark navy pants
    drawPoly(
      ctx,
      [
        { x: pelvis.x - rig.dir * 52 * u, y: pelvis.y + 4 * u },
        { x: pelvis.x + rig.dir * 68 * u, y: pelvis.y + 4 * u },
        { x: pelvis.x + rig.dir * 92 * u, y: kneeY },
        { x: pelvis.x - rig.dir * 58 * u, y: kneeY },
      ],
      navyPants,
      outlineColor,
      outlineWidth,
    );

    // Purple jacket torso, white chest patch, belt
    drawPoly(
      ctx,
      [
        { x: neck.x - rig.dir * 62 * u, y: neck.y + 4 * u },
        { x: neck.x + rig.dir * 66 * u, y: neck.y + 4 * u },
        { x: pelvis.x + rig.dir * 68 * u, y: pelvis.y + 4 * u },
        { x: pelvis.x - rig.dir * 54 * u, y: pelvis.y + 4 * u },
      ],
      purpleJacket,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        { x: neck.x - rig.dir * 10 * u, y: neck.y + 4 * u },
        { x: neck.x + rig.dir * 42 * u, y: neck.y + 4 * u },
        { x: neck.x + rig.dir * 34 * u, y: neck.y + 58 * u },
        { x: neck.x - rig.dir * 6 * u, y: neck.y + 58 * u },
      ],
      whiteFur,
    );
    drawPoly(
      ctx,
      [
        { x: pelvis.x - rig.dir * 54 * u, y: pelvis.y - 6 * u },
        { x: pelvis.x + rig.dir * 68 * u, y: pelvis.y - 6 * u },
        { x: pelvis.x + rig.dir * 68 * u, y: pelvis.y + 16 * u },
        { x: pelvis.x - rig.dir * 54 * u, y: pelvis.y + 16 * u },
      ],
      beltColor,
    );

    // Front ear
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -4, 86),
        offsetPt(rig, headTop, 10, 32),
        offsetPt(rig, head, 62, 86),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 32, 140),
        offsetPt(rig, headTop, 10, 32),
        offsetPt(rig, head, 64, 128),
      ],
      darkEar,
    );

    // Angular Fox head & snout, white cheek, black nose, cyan scouter
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, -54, 92),
        offsetPt(rig, head, 56, 92),
        faceFront,
        offsetPt(rig, faceFront, -54, -22),
        offsetPt(rig, head, -54, 0),
      ],
      furColor,
      outlineColor,
      outlineWidth,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 36, 4),
        offsetPt(rig, faceFront, -6, 0),
        offsetPt(rig, faceFront, -50, -24),
      ],
      whiteFur,
    );
    drawEllipse(
      ctx,
      faceFront.x - rig.dir * 4 * u,
      faceFront.y,
      10 * u * xs,
      10 * u,
      darkEar,
    );
    drawPoly(
      ctx,
      [
        offsetPt(rig, head, 16, 68),
        offsetPt(rig, head, 54, 68),
        offsetPt(rig, head, 54, 42),
        offsetPt(rig, head, 16, 42),
      ],
      scouterColor,
      outlineColor,
      outlineWidth,
    );
  };

  drawOrderedSides(
    rig.facingRight,
    () => drawBoot(15),
    drawBodyAndHead,
    () => drawBoot(19),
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
