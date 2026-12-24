import type { AttackInfo } from "../common/index.js";
import {
  hexToRgba,
  isSamusCharacter,
  isLinkCharacter,
  isYoshiCharacter,
  isLucasCharacter,
} from "../common/index.js";

export interface AttackPoseBounds {
  /** Center of the fighter's active pose in screen coordinates. */
  readonly centerX: number;
  readonly centerY: number;
  /** Half-extent covering the fighter's active pose body in screen pixels. */
  readonly bodyRadius: number;
  /** Screen position of the forward-most limb tip of the active pose. */
  readonly frontTipX: number;
  readonly frontTipY: number;
  /** Screen position of the forward-most upper-body joint (for grab hands). */
  readonly grabTipX: number;
  readonly grabTipY: number;
  /** Max radial reach (in screen px) from standing (x, centerY) in each direction. */
  readonly reachForward: number;
  readonly reachBack: number;
  readonly reachUp: number;
  readonly reachDown: number;
  /** Max horizontal extent (in screen px) forward and backward from x. */
  readonly maxFrontX: number;
  readonly maxBackX: number;
}

export function drawAttackArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  halfWidth: number,
  heightPx: number,
  facingRight: boolean,
  color: string,
  attack: AttackInfo,
  joystick?: { x: number; y: number } | null,
  canAngle?: boolean,
  actionFrameCounter?: number,
  characterId?: number,
  poseBounds?: AttackPoseBounds | null,
): void {
  const frame = actionFrameCounter !== undefined ? actionFrameCounter : 7;
  const baseRadius = Math.max(halfWidth, heightPx * 0.5);

  if (attack.type === "aerial" && attack.direction === "neutral") {
    // Nair: 360-degree rotating 4-vane aerodynamic cyclone / turbine vortex with concentric trailing echo ripple
    // Outward expansion in frames 0-6 (7 frames of travel), then sustained at peak reach with energized shimmer
    //
    // When an active skeleton/art pose is present, center on the pose body and size to wrap it
    // cleanly (handling fighters whose nair pose rises above standing centerY like Pikachu, or
    // whose standing width is narrow relative to height like Ness).
    const nairX = poseBounds ? poseBounds.centerX : x;
    const nairY = poseBounds ? poseBounds.centerY : centerY;
    const nairBaseRadius = Math.max(
      poseBounds ? poseBounds.bodyRadius : 0,
      halfWidth,
      heightPx * 0.42,
    );
    const isEndlag = frame >= 9;
    const activeAlpha = isEndlag
      ? Math.max(0.4, 1.0 - (frame - 8) * 0.045)
      : 1.0;
    const progress = Math.min(1.0, (frame + 1) / 7);
    const easeOut = 1 - Math.pow(1 - progress, 3);
    const startRadius = nairBaseRadius * 0.85;
    const peakRadius = nairBaseRadius * 1.35;
    const currentRadius = startRadius + (peakRadius - startRadius) * easeOut;
    const pulse =
      frame >= 7 ? Math.sin((frame - 7) * 0.45) * (nairBaseRadius * 0.035) : 0;
    const radius = currentRadius + pulse;

    // Concentric trailing ripple ring (expanding behind the main wave)
    const echoRadius = Math.max(nairBaseRadius * 0.7, radius * 0.82);
    ctx.beginPath();
    ctx.arc(nairX, nairY, echoRadius, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(color, 0.45 * activeAlpha);
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Primary aerodynamic ring in port color with energetic glow
    ctx.save();
    ctx.beginPath();
    ctx.arc(nairX, nairY, radius, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(color, 0.95 * activeAlpha);
    ctx.lineWidth = 4.2;
    ctx.shadowColor = color;
    ctx.shadowBlur = isEndlag ? 4 : 10;
    ctx.stroke();
    ctx.restore();

    // 3. Four rotating aerodynamic cyclone vanes / turbine blades (unmistakable spinning vortex, distinct from shields)
    const spinAngle = frame * 0.22;
    for (let i = 0; i < 4; i++) {
      const vaneAngle = spinAngle + (i * Math.PI) / 2;
      const innerX = nairX + Math.cos(vaneAngle - 0.32) * echoRadius;
      const innerY = nairY + Math.sin(vaneAngle - 0.32) * echoRadius;
      const outerX =
        nairX + Math.cos(vaneAngle) * (radius + (isEndlag ? 0 : 2));
      const outerY =
        nairY + Math.sin(vaneAngle) * (radius + (isEndlag ? 0 : 2));
      const ctrlX =
        nairX + Math.cos(vaneAngle - 0.12) * ((echoRadius + radius) / 2);
      const ctrlY =
        nairY + Math.sin(vaneAngle - 0.12) * ((echoRadius + radius) / 2);

      ctx.beginPath();
      ctx.moveTo(innerX, innerY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, outerX, outerY);
      ctx.strokeStyle = hexToRgba(color, 0.75 * activeAlpha);
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.stroke();

      if (!isEndlag) {
        // White-hot tip along each rotating vane
        ctx.beginPath();
        ctx.moveTo(ctrlX, ctrlY);
        ctx.lineTo(outerX, outerY);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Tangential kinetic spark streak at perimeter tip
        const sparkAngle = vaneAngle + 0.08;
        const sx = nairX + Math.cos(sparkAngle) * (radius + 1.5);
        const sy = nairY + Math.sin(sparkAngle) * (radius + 1.5);
        const ex = nairX + Math.cos(sparkAngle + 0.05) * (radius + 2.5);
        const ey = nairY + Math.sin(sparkAngle + 0.05) * (radius + 2.5);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    // 4. White-hot outer rim core (dissolves during endlag)
    if (!isEndlag) {
      ctx.beginPath();
      ctx.arc(nairX, nairY, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
    return;
  }

  if (attack.type === "getup-attack") {
    // Missed-Tech Ground Get-Up Attack:
    // Low sweeping twin scythes along the stage floor hitting front and back,
    // with surface friction streaks, expanding energy ripples, and energetic sparks.
    ctx.save();
    const dir = facingRight ? 1 : -1;
    const floorY = centerY + heightPx * 0.48; // Stage floor contact
    const sweepRadius = Math.max(halfWidth * 1.5, heightPx * 0.7);
    const frontSweepRadius = Math.max(
      sweepRadius,
      poseBounds ? (poseBounds.reachForward * 1.06) / 1.2 : 0,
    );
    const backSweepRadius = Math.max(
      sweepRadius,
      poseBounds ? (poseBounds.reachBack * 1.06) / 1.1 : 0,
    );
    const maxSweepRadius = Math.max(frontSweepRadius, backSweepRadius);

    // Front sweep: active through front strike window (frames 0..26)
    // Back sweep: active through rear strike window (frames 4..32)
    const frontActive = frame >= 0 && frame <= 26;
    const backActive = frame >= 4 && frame <= 32;

    // 1. Ground contact shockwave ring (flat horizontal ellipse on stage floor)
    const ringProgress = Math.min(1.0, (frame + 1) / 14);
    const ringAlpha = Math.max(0, 1 - ringProgress);
    if (ringAlpha > 0.05) {
      ctx.beginPath();
      ctx.ellipse(
        x,
        floorY,
        maxSweepRadius * (0.6 + 0.8 * ringProgress),
        Math.max(3, heightPx * 0.12 * (0.6 + 0.8 * ringProgress)),
        0,
        0,
        Math.PI * 2,
      );
      ctx.strokeStyle = hexToRgba(color, 0.4 * ringAlpha);
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    // 2. Front low-sweeping blade crescent (hits front first in N64)
    if (frontActive) {
      const frontProgress = Math.min(1.0, (frame + 1) / 7);
      const frontEase = 1 - Math.pow(1 - frontProgress, 3);
      const rFront = frontSweepRadius * (0.7 + 0.5 * frontEase);
      const frontSpan = (70 * Math.PI) / 180;
      const fCenter = facingRight
        ? (30 * Math.PI) / 180
        : (150 * Math.PI) / 180;
      const fStart = fCenter - frontSpan / 2;
      const fEnd = fCenter + frontSpan / 2;
      const rFrontEcho = Math.max(
        frontSweepRadius * 0.65,
        rFront - Math.min(rFront * 0.18, sweepRadius * 0.28),
      );

      // Trailing speed echo
      ctx.beginPath();
      ctx.arc(x, centerY + heightPx * 0.15, rFrontEcho, fStart, fEnd);
      ctx.strokeStyle = hexToRgba(color, 0.4);
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.stroke();

      // Outer energetic cutting blade
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, centerY + heightPx * 0.15, rFront, fStart, fEnd);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.2;
      ctx.lineCap = "round";
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();

      // White-hot core
      ctx.beginPath();
      ctx.arc(x, centerY + heightPx * 0.15, rFront, fStart + 0.08, fEnd - 0.08);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.stroke();

      // Floor friction streak in front
      const streakLen = rFront * 0.6;
      ctx.beginPath();
      ctx.moveTo(x + dir * (halfWidth * 0.5), floorY);
      ctx.lineTo(x + dir * (halfWidth * 0.5 + streakLen), floorY);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // 3. Back low-sweeping blade crescent (sweeps behind on frames 4..19)
    if (backActive) {
      const backProgress = Math.min(1.0, (frame - 3) / 7);
      const backEase = 1 - Math.pow(1 - backProgress, 3);
      const rBack = backSweepRadius * (0.65 + 0.45 * backEase);
      const backSpan = (65 * Math.PI) / 180;
      const bCenter = facingRight
        ? (150 * Math.PI) / 180
        : (30 * Math.PI) / 180;
      const bStart = bCenter - backSpan / 2;
      const bEnd = bCenter + backSpan / 2;
      const rBackEcho = Math.max(
        backSweepRadius * 0.65,
        rBack - Math.min(rBack * 0.18, sweepRadius * 0.28),
      );

      // Trailing speed echo
      ctx.beginPath();
      ctx.arc(x, centerY + heightPx * 0.15, rBackEcho, bStart, bEnd);
      ctx.strokeStyle = hexToRgba(color, 0.4);
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      ctx.stroke();

      // Outer energetic cutting blade
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, centerY + heightPx * 0.15, rBack, bStart, bEnd);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.0;
      ctx.lineCap = "round";
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();

      // White-hot core
      ctx.beginPath();
      ctx.arc(x, centerY + heightPx * 0.15, rBack, bStart + 0.08, bEnd - 0.08);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      ctx.stroke();

      // Floor friction streak behind
      const streakLen = rBack * 0.55;
      ctx.beginPath();
      ctx.moveTo(x - dir * (halfWidth * 0.4), floorY);
      ctx.lineTo(x - dir * (halfWidth * 0.4 + streakLen), floorY);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // 4. Upward friction sparks from floor during active sweep frames
    if (frame >= 2 && frame <= 14) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      const sparkDir = frame < 8 ? dir : -dir;
      const sparkOriginX = x + sparkDir * (halfWidth * 0.9);
      for (let i = 0; i < 3; i++) {
        const sx = sparkOriginX + sparkDir * (i * 5);
        const sy = floorY;
        const sparkAngle =
          (sparkDir > 0 ? -1 : 1) * (0.35 + i * 0.25) - Math.PI / 2;
        const len = 6 + i * 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(
          sx + Math.cos(sparkAngle) * len,
          sy + Math.sin(sparkAngle) * len,
        );
        ctx.stroke();
      }
    }

    ctx.restore();
    return;
  }

  if (attack.type === "ledge-attack") {
    // Ledge Attack:
    // Vaulting upward-and-forward slash cutting from the ledge lip onto the stage platform.
    // Quick (<100%): agile, razor-sharp rising crescent with forward kinetic trails.
    // Slow (>=100%): heavier dual-layer concussive crescent with windup pulse.
    ctx.save();
    const isSlow = attack.subType === "slow";
    const ledgePoseReach = poseBounds
      ? Math.max(poseBounds.reachForward, poseBounds.reachUp) * 1.06
      : 0;
    const sweepRadius = Math.max(
      halfWidth * 1.6,
      heightPx * 0.8,
      ledgePoseReach / 1.25,
    );

    // Timing & animation progress
    const startupFrames = isSlow ? 4 : 2;
    const activeFrames = isSlow ? 12 : 8;
    const surgeProgress = Math.min(
      1.0,
      Math.max(0, frame - startupFrames + 1) / (activeFrames - startupFrames),
    );
    const surgeEase = 1 - Math.pow(1 - surgeProgress, 3);

    // Rising cutting blade arc:
    // Sweeping from below/at ledge lip upwards and into stage
    const arcRadius = sweepRadius * (0.8 + 0.45 * surgeEase);
    const centerAngle = facingRight ? -Math.PI * 0.2 : -Math.PI * 0.8;
    const span = ((isSlow ? 100 : 85) * Math.PI) / 180;
    const startAngle = centerAngle - span / 2;
    const endAngle = centerAngle + span / 2;

    if (isSlow) {
      // Heavy dual-layer wedge fill
      const innerRadius = arcRadius * 0.68;
      ctx.beginPath();
      ctx.arc(x, centerY, arcRadius, startAngle, endAngle);
      ctx.arc(x, centerY, innerRadius, endAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(color, 0.25);
      ctx.fill();

      // Heavy outer impact blade
      ctx.beginPath();
      ctx.arc(x, centerY, arcRadius, startAngle, endAngle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 5.2;
      ctx.lineCap = "round";
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.stroke();

      // White-hot core
      ctx.beginPath();
      ctx.arc(x, centerY, arcRadius, startAngle + 0.1, endAngle - 0.1);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.stroke();

      // Concussive impact burst sparks at crest of blade on active frames
      if (frame >= 4 && frame <= 14) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
        ctx.lineWidth = 2.0;
        ctx.lineCap = "round";
        const sparkAngle = centerAngle;
        const sx1 = x + Math.cos(sparkAngle) * arcRadius;
        const sy1 = centerY + Math.sin(sparkAngle) * arcRadius;
        const sx2 = x + Math.cos(sparkAngle) * (arcRadius + 14);
        const sy2 = centerY + Math.sin(sparkAngle) * (arcRadius + 14);
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();
      }
    } else {
      // Quick agile slash:
      // Trailing speed echo
      ctx.beginPath();
      ctx.arc(x, centerY, arcRadius * 0.82, startAngle + 0.06, endAngle - 0.06);
      ctx.strokeStyle = hexToRgba(color, 0.45);
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.stroke();

      // Outer glowing blade
      ctx.beginPath();
      ctx.arc(x, centerY, arcRadius, startAngle, endAngle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.2;
      ctx.lineCap = "round";
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.stroke();

      // White-hot inner core
      ctx.beginPath();
      ctx.arc(x, centerY, arcRadius, startAngle + 0.08, endAngle - 0.08);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  let centerAngle: number;
  if (attack.direction === "up") {
    centerAngle = -Math.PI / 2;
  } else if (attack.direction === "down") {
    centerAngle = Math.PI / 2;
  } else if (attack.direction === "back") {
    centerAngle = facingRight ? Math.PI : 0;
  } else {
    // forward
    centerAngle = facingRight ? 0 : Math.PI;
  }

  if (attack.type === "jab") {
    // Jab: small punching boxing glove appearing right in front of the character
    ctx.save();
    const dir = facingRight ? 1 : -1;
    const noseX = x + dir * halfWidth;
    const gloveW = Math.max(8, Math.max(halfWidth, heightPx * 0.35) * 0.52);
    const gloveH = Math.max(8, heightPx * 0.24);
    // When a posed skeleton lunges forward past standing halfWidth (e.g. Fox jab1),
    // place the boxing glove ahead of the outstretched strike tip instead of over the face.
    // Offset by 0.62 * gloveW so the wrist cuff sits cleanly at the fist/weapon tip.
    const usePoseTip =
      poseBounds !== null &&
      poseBounds !== undefined &&
      dir * (poseBounds.frontTipX - x) > halfWidth;
    const gloveX = usePoseTip
      ? poseBounds.frontTipX + dir * Math.max(3, gloveW * 0.62)
      : noseX + dir * Math.max(3, halfWidth * 0.18);
    const gloveY = usePoseTip
      ? poseBounds.frontTipY
      : centerY - heightPx * 0.05;

    // 1. Motion thrust speed lines behind the glove
    ctx.beginPath();
    ctx.moveTo(gloveX - dir * (gloveW * 0.5), gloveY - gloveH * 0.35);
    ctx.lineTo(gloveX - dir * (gloveW * 0.95), gloveY - gloveH * 0.35);
    ctx.moveTo(gloveX - dir * (gloveW * 0.5), gloveY + gloveH * 0.35);
    ctx.lineTo(gloveX - dir * (gloveW * 0.95), gloveY + gloveH * 0.35);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.stroke();

    // 2. White wrist cuff band
    ctx.beginPath();
    ctx.ellipse(
      gloveX - dir * (gloveW * 0.42),
      gloveY,
      Math.max(0.1, gloveW * 0.22),
      Math.max(0.1, gloveH * 0.42),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "rgba(240, 245, 255, 0.95)";
    ctx.fill();
    ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 3. Main boxing glove fist / mitten body
    ctx.beginPath();
    ctx.ellipse(
      gloveX + dir * (gloveW * 0.12),
      gloveY,
      Math.max(0.1, gloveW * 0.52),
      Math.max(0.1, gloveH * 0.48),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 4. Thumb folded on upper-front
    ctx.beginPath();
    ctx.ellipse(
      gloveX + dir * (gloveW * 0.18),
      gloveY - gloveH * 0.32,
      Math.max(0.1, gloveW * 0.28),
      Math.max(0.1, gloveH * 0.22),
      dir * 0.35,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();

    // 5. Knuckle shine highlight
    ctx.beginPath();
    ctx.arc(
      gloveX + dir * (gloveW * 0.35),
      gloveY - gloveH * 0.15,
      Math.max(0.1, gloveH * 0.18),
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
    ctx.fill();

    ctx.restore();
    return;
  }

  if (attack.type === "grab") {
    if (characterId !== undefined && isSamusCharacter(characterId)) {
      drawSamusGrappleBeam(
        ctx,
        x,
        centerY,
        halfWidth,
        heightPx,
        facingRight,
        color,
        actionFrameCounter,
      );
      return;
    }
    if (characterId !== undefined && isLinkCharacter(characterId)) {
      drawLinkHookshot(
        ctx,
        x,
        centerY,
        halfWidth,
        heightPx,
        facingRight,
        color,
        actionFrameCounter,
      );
      return;
    }
    if (characterId !== undefined && isYoshiCharacter(characterId)) {
      drawYoshiTongueGrab(
        ctx,
        x,
        centerY,
        halfWidth,
        heightPx,
        facingRight,
        color,
        actionFrameCounter,
      );
      return;
    }
    if (characterId !== undefined && isLucasCharacter(characterId)) {
      drawLucasRopeSnakeGrab(
        ctx,
        x,
        centerY,
        halfWidth,
        heightPx,
        facingRight,
        color,
        actionFrameCounter,
        poseBounds,
      );
      return;
    }

    // Comically large Mickey Mouse-style cartoon gloved grabbing hand
    const dir = facingRight ? 1 : -1;
    const noseX = x + dir * halfWidth;
    const handScale = Math.max(16, heightPx * 0.36);
    const defaultHandX = noseX + dir * (halfWidth * 0.45);
    const poseHandX = poseBounds
      ? poseBounds.grabTipX + dir * (handScale * 0.45)
      : defaultHandX;
    // Place the grab glove ahead of the reaching hand whenever the active pose
    // reaches past the default grab position (e.g. Jigglypuff, Kirby, DK, Mario, Ness).
    const usePoseGrab =
      poseBounds !== null &&
      poseBounds !== undefined &&
      dir * (poseHandX - x) > dir * (defaultHandX - x);
    const handCenterX = usePoseGrab ? poseHandX : defaultHandX;
    const handCenterY = usePoseGrab
      ? poseBounds.grabTipY
      : centerY - heightPx * 0.02;

    ctx.save();
    ctx.translate(handCenterX, handCenterY);
    if (dir < 0) {
      ctx.scale(-1, 1);
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;

    // 1. Puffy rolled glove wrist cuff
    ctx.beginPath();
    ctx.ellipse(
      -handScale * 0.55,
      0,
      handScale * 0.2,
      handScale * 0.42,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "rgba(15, 23, 42, 0.95)";
    ctx.lineWidth = 2.4;
    ctx.fill();
    ctx.stroke();

    // 2. Main rounded glove palm body
    ctx.beginPath();
    ctx.ellipse(
      -handScale * 0.15,
      0,
      handScale * 0.4,
      handScale * 0.4,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.stroke();

    // 3. 3 Signature dark stitch dart lines on back of glove (classic Mickey glove darts)
    ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
    ctx.lineWidth = 2.0;
    for (let i = -1; i <= 1; i++) {
      const dartY = i * (handScale * 0.15);
      ctx.beginPath();
      ctx.moveTo(-handScale * 0.32, dartY);
      ctx.lineTo(-handScale * 0.08, dartY);
      ctx.stroke();
    }

    // 4. Plump, rounded cartoon fingers reaching forward in a dynamic grab posture
    const fingers = [
      {
        startX: -handScale * 0.05,
        startY: -handScale * 0.35,
        midX: handScale * 0.4,
        midY: -handScale * 0.45,
        tipX: handScale * 0.72,
        tipY: -handScale * 0.28,
        r: handScale * 0.18,
      }, // Index
      {
        startX: handScale * 0.05,
        startY: -handScale * 0.12,
        midX: handScale * 0.52,
        midY: -handScale * 0.18,
        tipX: handScale * 0.8,
        tipY: -handScale * 0.05,
        r: handScale * 0.19,
      }, // Middle
      {
        startX: handScale * 0.02,
        startY: handScale * 0.1,
        midX: handScale * 0.48,
        midY: handScale * 0.12,
        tipX: handScale * 0.75,
        tipY: handScale * 0.18,
        r: handScale * 0.18,
      }, // Ring
      {
        startX: -handScale * 0.05,
        startY: handScale * 0.28,
        midX: handScale * 0.38,
        midY: handScale * 0.35,
        tipX: handScale * 0.65,
        tipY: handScale * 0.36,
        r: handScale * 0.16,
      }, // Pinky
    ];

    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "rgba(15, 23, 42, 0.95)";
    ctx.lineWidth = 2.4;

    for (const f of fingers) {
      ctx.beginPath();
      ctx.moveTo(f.startX, f.startY);
      ctx.quadraticCurveTo(f.midX, f.midY, f.tipX, f.tipY);
      ctx.stroke();

      // Bulbous cartoon fingertip pad
      ctx.beginPath();
      ctx.arc(f.tipX, f.tipY, f.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 5. Opposing chubby cartoon thumb curling from underneath
    const thumbStartX = -handScale * 0.18;
    const thumbStartY = handScale * 0.32;
    const thumbMidX = handScale * 0.22;
    const thumbMidY = handScale * 0.52;
    const thumbTipX = handScale * 0.45;
    const thumbTipY = handScale * 0.42;

    ctx.beginPath();
    ctx.moveTo(thumbStartX, thumbStartY);
    ctx.quadraticCurveTo(thumbMidX, thumbMidY, thumbTipX, thumbTipY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(thumbTipX, thumbTipY, handScale * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 6. Accent color energy rim / grab snatch glow
    ctx.beginPath();
    ctx.arc(
      handScale * 0.35,
      0,
      handScale * 0.65,
      -Math.PI * 0.42,
      Math.PI * 0.42,
    );
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.restore();
    return;
  }

  if (attack.type === "dash-attack") {
    // Dash Attack: dynamic sweeping ground-slide crescent wave with billowing slide dust & kinetic sparks
    ctx.save();
    const dir = facingRight ? 1 : -1;
    const floorY = centerY + heightPx * 0.48; // Stage floor contact level
    const progress = Math.min(1.0, (frame + 1) / 10);
    const easeOut = 1 - Math.pow(1 - progress, 3);
    // Keep late-hitting / long-active dash attacks (e.g. Bowser, Dedede, Slippy) clearly visible
    const fadeOut = frame > 14 ? Math.max(0.42, 1 - (frame - 14) / 22) : 1.0;

    if (fadeOut <= 0) {
      ctx.restore();
      return;
    }

    // 1. Billowing ground slide friction dust plumes behind sliding feet
    const backOffsetBase = poseBounds
      ? Math.max(halfWidth, poseBounds.maxBackX)
      : halfWidth;
    const dustPuffs = [
      { offsetDist: backOffsetBase * 0.7, r: 4.5, yOff: -3, alphaMul: 0.7 },
      {
        offsetDist: backOffsetBase * 1.1 + progress * 6,
        r: 3.5,
        yOff: -5,
        alphaMul: 0.55,
      },
      {
        offsetDist: backOffsetBase * 1.5 + progress * 10,
        r: 2.5,
        yOff: -6,
        alphaMul: 0.4,
      },
    ];
    for (const puff of dustPuffs) {
      const px = x - dir * puff.offsetDist;
      const py = floorY + puff.yOff;
      ctx.beginPath();
      ctx.arc(px, py, puff.r, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba("#e2e8f0", puff.alphaMul * fadeOut);
      ctx.fill();
    }

    // 2. Trailing curved kinetic speed ribbons (aerodynamic slipstream along the slide path)
    const slipstreams = [
      { yRatio: 0.42, startOff: -0.9, endOff: 0.6, w: 2.4, alpha: 0.65 },
      { yRatio: 0.15, startOff: -0.6, endOff: 1.1, w: 1.8, alpha: 0.5 },
      { yRatio: -0.15, startOff: -0.3, endOff: 0.8, w: 1.4, alpha: 0.35 },
    ];
    for (const s of slipstreams) {
      const sy = centerY + heightPx * s.yRatio;
      const sx = x + dir * (backOffsetBase * s.startOff);
      const ex = x + dir * (halfWidth * (s.endOff * easeOut));
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo((sx + ex) / 2, sy - 2, ex, sy);
      ctx.strokeStyle = hexToRgba(color, s.alpha * fadeOut);
      ctx.lineWidth = s.w;
      ctx.lineCap = "round";
      ctx.stroke();

      // White core on lowest / main friction streak
      if (s.w > 2) {
        ctx.beginPath();
        ctx.moveTo(sx + dir * 4, sy);
        ctx.lineTo(ex - dir * 2, sy);
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 * fadeOut})`;
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
    }

    // 3. Sweeping ground-slide crescent wave (expansive forward curved cutting blade)
    // When a posed dash attack is active, anchor the prow wave ahead of the fighter's
    // leading edge (so it sweeps in front of Kirby/Link/Ness instead of over their body).
    const frontRef = Math.max(halfWidth, heightPx * 0.35);
    const leadingEdge = poseBounds
      ? Math.max(frontRef, poseBounds.maxFrontX)
      : halfWidth;
    const reachX = poseBounds
      ? leadingEdge + frontRef * (0.45 + 0.55 * easeOut)
      : halfWidth * (1.2 + 0.7 * easeOut);
    const tipX = x + dir * reachX;
    const tipY = centerY - heightPx * 0.12;
    const baseFloorX =
      x + dir * (poseBounds ? leadingEdge * 0.72 : halfWidth * 0.2);
    const baseFloorY = floorY - 2;
    const tailX =
      x + dir * (poseBounds ? leadingEdge * 0.38 : -halfWidth * 0.4);
    const tailY = floorY - heightPx * 0.18;

    // Translucent crescent body fill
    ctx.beginPath();
    ctx.moveTo(baseFloorX, baseFloorY);
    // Outer leading edge curve: sweeps from floor up to the forward tip
    ctx.bezierCurveTo(
      baseFloorX + dir * ((reachX - Math.abs(baseFloorX - x)) * 0.75),
      floorY + 2,
      tipX + dir * 6,
      centerY + heightPx * 0.2,
      tipX,
      tipY,
    );
    // Inner trailing edge curve: scoops back inward to the tail
    ctx.bezierCurveTo(
      tailX + dir * ((reachX - (tailX - x) * dir) * 0.55),
      centerY + heightPx * 0.05,
      tailX + dir * (frontRef * 0.25),
      floorY - heightPx * 0.1,
      tailX,
      tailY,
    );
    // Close base back to baseFloorX
    ctx.quadraticCurveTo(
      (tailX + baseFloorX) / 2,
      floorY,
      baseFloorX,
      baseFloorY,
    );
    ctx.closePath();
    ctx.fillStyle = hexToRgba(color, 0.28 * fadeOut);
    ctx.fill();

    // 4. Vibrant outer cutting blade stroke along the leading edge
    const outerCtrl1X =
      baseFloorX + dir * ((reachX - Math.abs(baseFloorX - x)) * 0.75);
    ctx.beginPath();
    ctx.moveTo(baseFloorX, baseFloorY);
    ctx.bezierCurveTo(
      outerCtrl1X,
      floorY + 2,
      tipX + dir * 6,
      centerY + heightPx * 0.2,
      tipX,
      tipY,
    );
    ctx.strokeStyle = hexToRgba(color, 0.9 * fadeOut);
    ctx.lineWidth = 3.8;
    ctx.lineCap = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.stroke();

    // 5. White-hot leading razor edge core
    ctx.beginPath();
    ctx.moveTo(baseFloorX + dir * 2, baseFloorY - 1);
    ctx.bezierCurveTo(
      outerCtrl1X,
      floorY,
      tipX + dir * 4,
      centerY + heightPx * 0.2,
      tipX - dir * 1,
      tipY + 1,
    );
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * fadeOut})`;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 6. Kinetic impact sparks leaping from the floor strike zone
    const sparkCount = 4;
    for (let i = 0; i < sparkCount; i++) {
      const sparkT = (i + 1) / (sparkCount + 1);
      const sparkX =
        tipX * sparkT +
        (baseFloorX + dir * (halfWidth * 0.6)) * (1 - sparkT) +
        dir * (i * 3 * easeOut);
      const sparkY =
        tipY * sparkT + baseFloorY * (1 - sparkT) - (i % 2 === 0 ? 4 : -2);
      ctx.beginPath();
      ctx.arc(sparkX, sparkY, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * fadeOut})`;
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;
      ctx.fill();
    }

    ctx.restore();
    return;
  }

  // Determine stick tilt if this attack is angleable (e.g. Fox/Falcon/Samus tilt, Falcon/Samus smash)
  const rawStickY = joystick?.y ?? 0;
  const hasStickAngle = Boolean(
    canAngle && attack.direction === "forward" && Math.abs(rawStickY) > 8,
  );
  const tiltFactor = hasStickAngle
    ? Math.max(-1, Math.min(1, rawStickY / 45))
    : 0;
  // In screen coords, +Y is DOWN so stick UP (+Y) rotates counter-clockwise (-angle when facing right)
  const angleShift =
    (facingRight ? -1 : 1) * tiltFactor * ((18 * Math.PI) / 180);
  const effectiveCenter = centerAngle + angleShift;

  if (attack.type === "aerial") {
    // Directional aerial attacks (Fair, Bair, Uair, Dair):
    // Fast, agile, aerodynamic razor slash with multi-layered luminous blade ribbon,
    // move-specific angular spans, threat-level timing, and kinetic accents.
    const aerialDirReach = poseBounds
      ? attack.direction === "forward"
        ? poseBounds.reachForward
        : attack.direction === "back"
          ? poseBounds.reachBack
          : attack.direction === "up"
            ? poseBounds.reachUp
            : poseBounds.reachDown
      : 0;
    // For vertical aerials (uair/dair) on wide-silhouetted fighters (e.g. Bowser, Marina, Conker),
    // baseline against heightPx * 0.5 so horizontal tails/ribbons don't float a vertical gap.
    const aerialBaseline =
      poseBounds && (attack.direction === "up" || attack.direction === "down")
        ? heightPx * 0.5
        : baseRadius;
    const aerialBase = Math.max(aerialBaseline, (aerialDirReach * 1.08) / 1.85);
    const isEndlag = frame >= 9;
    const activeAlpha = isEndlag
      ? Math.max(0.42, 1.0 - (frame - 8) * 0.045)
      : 1.0;
    const progress = Math.min(1.0, (frame + 1) / 7);
    const easeOut = 1 - Math.pow(1 - progress, 3);
    const startRadius = aerialBase * 0.75;
    const peakRadius = aerialBase * 1.85;
    const currentRadius = startRadius + (peakRadius - startRadius) * easeOut;
    // Subtle energized shimmer once at peak (persists for entire duration of aerial state)
    const pulse =
      frame >= 7 ? Math.sin((frame - 7) * 0.4) * (aerialBase * 0.035) : 0;
    const radius = currentRadius + pulse;

    // Move-specific angular spans:
    // Fair: Expansive forward sweep (95°)
    // Bair: Compact punchy high-impact crescent (75°)
    // Uair: Upward canopy dome (90°)
    // Dair: Downward spike / drill wedge (80°)
    let span: number;
    if (attack.direction === "forward") {
      span = (95 * Math.PI) / 180;
    } else if (attack.direction === "back") {
      span = (75 * Math.PI) / 180;
    } else if (attack.direction === "up") {
      span = (90 * Math.PI) / 180;
    } else {
      span = (80 * Math.PI) / 180;
    }

    const startAngle = effectiveCenter - span / 2;
    const endAngle = effectiveCenter + span / 2;

    // 1. Trailing speed echo arc (wind smear behind the nimble razor slash)
    const echoRadius = Math.max(
      aerialBase * 0.7,
      radius - Math.min(radius * 0.18, baseRadius * 0.36),
    );
    ctx.beginPath();
    ctx.arc(x, centerY, echoRadius, startAngle + 0.08, endAngle - 0.08);
    ctx.strokeStyle = hexToRgba(color, 0.5 * activeAlpha);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.stroke();

    // 2. Primary outer slash arc in player color with vivid energetic glow
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, centerY, radius, startAngle, endAngle);
    ctx.strokeStyle = hexToRgba(color, 0.95 * activeAlpha);
    ctx.lineWidth = attack.direction === "back" ? 4.8 : 4.2;
    ctx.lineCap = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = isEndlag ? 4 : 10;
    ctx.stroke();
    ctx.restore();

    // 3. Mid-blade luminous core band (bridges outer arc & echo arc for solid silhouette readability without fill)
    const midRadius = (echoRadius + radius) / 2;
    ctx.beginPath();
    ctx.arc(x, centerY, midRadius, startAngle + 0.05, endAngle - 0.05);
    ctx.strokeStyle = hexToRgba(
      color,
      (attack.direction === "back" ? 0.55 : 0.42) * activeAlpha,
    );
    ctx.lineWidth = 3.0;
    ctx.lineCap = "round";
    ctx.stroke();

    if (hasStickAngle) {
      // Angled direction is significantly brighter in the direction of the joystick
      const highlightAngle =
        effectiveCenter + (facingRight ? -1 : 1) * (tiltFactor * (span * 0.28));
      const hx = x + Math.cos(highlightAngle) * radius;
      const hy = centerY + Math.sin(highlightAngle) * radius;

      ctx.save();
      const flareGrad = ctx.createRadialGradient(hx, hy, 0, hx, hy, 22);
      flareGrad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      flareGrad.addColorStop(0.35, hexToRgba(color, 0.92 * activeAlpha));
      flareGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(hx, hy, 22, 0, Math.PI * 2);
      ctx.fill();

      const hSpan = span * 0.5;
      ctx.beginPath();
      ctx.arc(
        x,
        centerY,
        radius,
        highlightAngle - hSpan / 2,
        highlightAngle + hSpan / 2,
      );
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 4.8;
      ctx.shadowColor = color;
      ctx.shadowBlur = isEndlag ? 6 : 14;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    } else {
      // 4. Inner white highlight core (bright during active frames, dims during endlag)
      if (!isEndlag) {
        ctx.beginPath();
        ctx.arc(x, centerY, radius, startAngle + 0.08, endAngle - 0.08);
        ctx.strokeStyle =
          attack.direction === "back"
            ? "rgba(255, 255, 255, 0.96)"
            : "rgba(255, 255, 255, 0.88)";
        ctx.lineWidth = attack.direction === "back" ? 2.4 : 2.0;
        ctx.lineCap = "round";
        ctx.stroke();
      }
    }

    // 5. Move-specific kinetic accents during active frames
    if (!isEndlag) {
      if (attack.direction === "down") {
        // Dair: 3 downward velocity streaks beneath the downward spike arc
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        for (let i = -1; i <= 1; i++) {
          const streakX = x + i * (halfWidth * 0.45);
          const streakY = centerY + radius * 0.72;
          ctx.beginPath();
          ctx.moveTo(streakX, streakY);
          ctx.lineTo(streakX, streakY + 8 + (i === 0 ? 3 : 0));
          ctx.stroke();
        }
        ctx.restore();
      } else if (attack.direction === "up") {
        // Uair: aerodynamic lift crown curve over the top of the canopy
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, centerY, radius + 3.5, startAngle + 0.22, endAngle - 0.22);
        ctx.strokeStyle = hexToRgba(color, 0.6);
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.restore();
      } else if (attack.direction === "back") {
        // Bair: dual kinetic impact sparks at rear apex
        ctx.save();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        for (const angleOff of [-0.15, 0.15]) {
          const sx = x + Math.cos(effectiveCenter + angleOff) * (radius + 2);
          const sy =
            centerY + Math.sin(effectiveCenter + angleOff) * (radius + 2);
          ctx.beginPath();
          ctx.moveTo(sx - 1.5, sy);
          ctx.lineTo(sx + 1.5, sy);
          ctx.moveTo(sx, sy - 1.5);
          ctx.lineTo(sx, sy + 1.5);
          ctx.stroke();
        }
        ctx.restore();
      } else if (attack.direction === "forward") {
        // Fair: forward cutting tip spark crosslet
        ctx.save();
        const tipAngle = effectiveCenter + (facingRight ? -0.1 : 0.1);
        const tipSparkX = x + Math.cos(tipAngle) * (radius + 2);
        const tipSparkY = centerY + Math.sin(tipAngle) * (radius + 2);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tipSparkX - 2, tipSparkY);
        ctx.lineTo(tipSparkX + 2, tipSparkY);
        ctx.moveTo(tipSparkX, tipSparkY - 2);
        ctx.lineTo(tipSparkX, tipSparkY + 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  } else if (attack.type === "smash") {
    // Smash attack: slow, heavy, massive energy crescents with concussive power
    // Multi-phase animation:
    // - Gather phase (frame < 3): dense compact crescent close to body
    // - Concussive surge phase (frame 3..8): expands heavily outward to peak reach (2.3 * smashBase)
    // - Sustained impact / recovery phase (frame >= 9): holds full wide crescent throughout endlag
    const smashDirReach = poseBounds
      ? attack.direction === "up"
        ? poseBounds.reachUp
        : attack.direction === "down"
          ? Math.max(poseBounds.reachForward, poseBounds.reachBack)
          : poseBounds.reachForward
      : 0;
    const smashBaseline =
      poseBounds && attack.direction === "up" ? heightPx * 0.5 : baseRadius;
    const smashBase = Math.max(smashBaseline, (smashDirReach * 1.08) / 2.3);
    const isEndlag = frame >= 15;
    const activeAlpha = isEndlag
      ? Math.max(0.4, 1.0 - (frame - 14) * 0.045)
      : 1.0;

    let radiusOuter: number;
    let radiusInner: number;

    if (frame < 3) {
      // Energy gather close to fighter
      radiusOuter = smashBase * (1.25 + frame * 0.08);
      radiusInner = smashBase * 0.95;
    } else if (frame <= 8) {
      // Heavy concussive outward expansion
      const surgeProgress = Math.min(1.0, (frame - 2) / 6);
      const surgeEase = 1 - Math.pow(1 - surgeProgress, 3);
      radiusOuter = smashBase * (1.45 + 0.85 * surgeEase);
      radiusInner = smashBase * (1.05 + 0.45 * surgeEase);
    } else {
      // Sustained power holding peak reach until smash state finishes
      const deepHum = Math.sin((frame - 8) * 0.3) * (smashBase * 0.02);
      radiusOuter = smashBase * 2.3 + deepHum;
      radiusInner = smashBase * 1.5 + deepHum * 0.5;
    }
    // Keep crescent band sleek when expanding for long-reach smashes (e.g. Kirby usmash, Ness yo-yo)
    radiusInner = Math.max(radiusInner, radiusOuter - baseRadius * 0.85);

    if (attack.direction === "down") {
      // Down Smash: low-to-the-ground bidirectional split sweeps hugging the stage floor on both sides
      // (Fox split kick, Mario breakdance, Pikachu tail sweep, Falcon double sweep)
      // Heavy dual wedge fills, outer cutting blades, white-hot cores, concussive floor sparks, and friction dust
      const dir = facingRight ? 1 : -1;
      const floorY = centerY + heightPx * 0.48;
      const arcCenterY = centerY + heightPx * 0.12;

      // 1. Stage floor ground pressure shockwave ring
      const ringProgress = Math.min(1.0, (frame + 1) / 12);
      const ringAlpha = Math.max(0, 1 - ringProgress);
      if (ringAlpha > 0.05) {
        ctx.beginPath();
        ctx.ellipse(
          x,
          floorY,
          radiusOuter * 0.8,
          Math.max(3, heightPx * 0.12),
          0,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = hexToRgba(color, 0.4 * ringAlpha);
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }

      // Front low sweep angles (grazing forward along floor)
      const fSpan = (76 * Math.PI) / 180;
      const fCenter = facingRight
        ? (18 * Math.PI) / 180
        : (162 * Math.PI) / 180;
      const fStart = fCenter - fSpan / 2;
      const fEnd = fCenter + fSpan / 2;

      // Back low sweep angles (grazing backward along floor)
      const bSpan = (72 * Math.PI) / 180;
      const bCenter = facingRight
        ? (162 * Math.PI) / 180
        : (18 * Math.PI) / 180;
      const bStart = bCenter - bSpan / 2;
      const bEnd = bCenter + bSpan / 2;

      // Front Sweep:
      // 2. Translucent wedge fill front
      ctx.beginPath();
      ctx.arc(x, arcCenterY, radiusOuter, fStart, fEnd);
      ctx.arc(x, arcCenterY, radiusInner, fEnd, fStart, true);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(color, 0.28 * activeAlpha);
      ctx.fill();

      // 3. Heavy outer glowing impact blade front
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, arcCenterY, radiusOuter, fStart, fEnd);
      ctx.strokeStyle = color;
      ctx.lineWidth = 5.2;
      ctx.lineCap = "round";
      ctx.shadowColor = color;
      ctx.shadowBlur = isEndlag ? 4 : 12;
      ctx.stroke();
      ctx.restore();

      // 4. White-hot core front (dissolves on endlag)
      if (!isEndlag) {
        ctx.beginPath();
        ctx.arc(x, arcCenterY, radiusOuter, fStart + 0.08, fEnd - 0.08);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // 5. Trailing inner speed line front
      ctx.beginPath();
      ctx.arc(x, arcCenterY, radiusInner, fStart + 0.1, fEnd - 0.1);
      ctx.strokeStyle = hexToRgba(color, 0.65 * activeAlpha);
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.stroke();

      // Back Sweep:
      // 6. Translucent wedge fill back
      const rOuterBack = radiusOuter * 0.92;
      const rInnerBack = radiusInner * 0.92;
      ctx.beginPath();
      ctx.arc(x, arcCenterY, rOuterBack, bStart, bEnd);
      ctx.arc(x, arcCenterY, rInnerBack, bEnd, bStart, true);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(color, 0.24 * activeAlpha);
      ctx.fill();

      // 7. Heavy outer glowing impact blade back
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, arcCenterY, rOuterBack, bStart, bEnd);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.8;
      ctx.lineCap = "round";
      ctx.shadowColor = color;
      ctx.shadowBlur = isEndlag ? 4 : 10;
      ctx.stroke();
      ctx.restore();

      // 8. White-hot core back (dissolves on endlag)
      if (!isEndlag) {
        ctx.beginPath();
        ctx.arc(x, arcCenterY, rOuterBack, bStart + 0.08, bEnd - 0.08);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
        ctx.lineWidth = 2.0;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // 9. Trailing inner speed line back
      ctx.beginPath();
      ctx.arc(x, arcCenterY, rInnerBack, bStart + 0.1, bEnd - 0.1);
      ctx.strokeStyle = hexToRgba(color, 0.6 * activeAlpha);
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.stroke();

      // 10. Floor friction streaks front and back
      const frontStreakLen = radiusOuter * 0.55;
      ctx.beginPath();
      ctx.moveTo(x + dir * (halfWidth * 0.5), floorY);
      ctx.lineTo(x + dir * (halfWidth * 0.5 + frontStreakLen), floorY);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.85 * activeAlpha})`;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.stroke();

      const backStreakLen = rOuterBack * 0.5;
      ctx.beginPath();
      ctx.moveTo(x - dir * (halfWidth * 0.5), floorY);
      ctx.lineTo(x - dir * (halfWidth * 0.5 + backStreakLen), floorY);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.75 * activeAlpha})`;
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      ctx.stroke();

      // 11. Concussive floor sparks during active impact frames (3..14)
      if (frame >= 3 && frame <= 14) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        for (const side of [1, -1]) {
          const sparkOriginX = x + side * dir * (halfWidth * 0.9);
          for (let i = 0; i < 2; i++) {
            const sx = sparkOriginX + side * dir * (i * 6);
            const sy = floorY;
            const sparkAngle =
              (side * dir > 0 ? -1 : 1) * (0.35 + i * 0.3) - Math.PI / 2;
            const len = 7 + i * 3;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(
              sx + Math.cos(sparkAngle) * len,
              sy + Math.sin(sparkAngle) * len,
            );
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 12. Lateral dust puffs under feet
      const dustPuffFrontX = x + dir * (halfWidth * 0.9);
      const dustPuffBackX = x - dir * (halfWidth * 0.9);
      for (const dpx of [dustPuffFrontX, dustPuffBackX]) {
        ctx.beginPath();
        ctx.arc(dpx, floorY - 3, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba("#e2e8f0", 0.6 * activeAlpha);
        ctx.fill();
      }

      return;
    }

    if (attack.direction === "up") {
      // Up Smash: explosive vertical launch dome canopy with upward energy streaks and ground stomp dust
      const span = (115 * Math.PI) / 180;
      const startAngle = effectiveCenter - span / 2;
      const endAngle = effectiveCenter + span / 2;

      // 1. Translucent energy wedge fill
      ctx.beginPath();
      ctx.arc(x, centerY, radiusOuter, startAngle, endAngle);
      ctx.arc(x, centerY, radiusInner, endAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(color, 0.28 * activeAlpha);
      ctx.fill();

      // 2. Heavy outer glowing impact blade
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, centerY, radiusOuter, startAngle, endAngle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 5.5;
      ctx.lineCap = "round";
      ctx.shadowColor = color;
      ctx.shadowBlur = isEndlag ? 4 : 12;
      ctx.stroke();
      ctx.restore();

      // 3. Bright intense white energy core (dissolves on endlag)
      if (!isEndlag) {
        ctx.beginPath();
        ctx.arc(x, centerY, radiusOuter, startAngle + 0.1, endAngle - 0.1);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // 4. Trailing inner speed line
      ctx.beginPath();
      ctx.arc(x, centerY, radiusInner, startAngle + 0.15, endAngle - 0.15);
      ctx.strokeStyle = hexToRgba(color, 0.65 * activeAlpha);
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.stroke();

      // 5. Upward vertical launch energy streaks leaping from canopy crest on active frames (3..12)
      if (frame >= 3 && frame <= 12) {
        ctx.save();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.0;
        ctx.lineCap = "round";
        const launchAngles = [
          effectiveCenter - 0.28,
          effectiveCenter,
          effectiveCenter + 0.28,
        ];
        const launchLen = baseRadius * 0.45;
        for (const la of launchAngles) {
          const sx = x + Math.cos(la) * radiusOuter;
          const sy = centerY + Math.sin(la) * radiusOuter;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy - launchLen);
          ctx.stroke();
        }
        ctx.restore();

        // Ground stomp foot shockwave dust at feet
        const floorY = centerY + heightPx * 0.48;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(
            x + side * (halfWidth * 0.8),
            floorY - 2,
            3.2,
            0,
            Math.PI * 2,
          );
          ctx.fillStyle = hexToRgba("#e2e8f0", 0.55 * activeAlpha);
          ctx.fill();
        }
      }

      return;
    }

    // Forward Smash (or angled forward smash)
    const span = (110 * Math.PI) / 180;
    const startAngle = effectiveCenter - span / 2;
    const endAngle = effectiveCenter + span / 2;

    // 1. Translucent energy wedge fill
    ctx.beginPath();
    ctx.arc(x, centerY, radiusOuter, startAngle, endAngle);
    ctx.arc(x, centerY, radiusInner, endAngle, startAngle, true);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(color, 0.28 * activeAlpha);
    ctx.fill();

    // 2. Heavy outer glowing impact blade
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, centerY, radiusOuter, startAngle, endAngle);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5.5;
    ctx.lineCap = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = isEndlag ? 4 : 12;
    ctx.stroke();
    ctx.restore();

    if (hasStickAngle) {
      // Angled direction is significantly brighter on the outer blade
      const highlightAngle =
        effectiveCenter + (facingRight ? -1 : 1) * (tiltFactor * (span * 0.28));
      const hx = x + Math.cos(highlightAngle) * radiusOuter;
      const hy = centerY + Math.sin(highlightAngle) * radiusOuter;

      ctx.save();
      const flareGrad = ctx.createRadialGradient(hx, hy, 0, hx, hy, 24);
      flareGrad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      flareGrad.addColorStop(0.35, hexToRgba(color, 0.95 * activeAlpha));
      flareGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(hx, hy, 24, 0, Math.PI * 2);
      ctx.fill();

      // Intense white-hot blade overlay on that side
      const hSpan = span * 0.5;
      ctx.beginPath();
      ctx.arc(
        x,
        centerY,
        radiusOuter,
        highlightAngle - hSpan / 2,
        highlightAngle + hSpan / 2,
      );
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 6.5;
      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = isEndlag ? 6 : 16;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    } else {
      // 3. Bright intense white energy core (dissolves during endlag)
      if (!isEndlag) {
        ctx.beginPath();
        ctx.arc(x, centerY, radiusOuter, startAngle + 0.1, endAngle - 0.1);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.stroke();
      }
    }

    // 4. Trailing inner speed line
    ctx.beginPath();
    ctx.arc(x, centerY, radiusInner, startAngle + 0.15, endAngle - 0.15);
    ctx.strokeStyle = hexToRgba(color, 0.65 * activeAlpha);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.stroke();

    // 5. Concussive radial impact sparks during active impact frames
    if (frame >= 3 && frame <= 14) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      const sparkAngles = [
        effectiveCenter - span * 0.35,
        effectiveCenter,
        effectiveCenter + span * 0.35,
      ];
      const sparkLen = baseRadius * 0.22;
      for (const sa of sparkAngles) {
        const sx1 = x + Math.cos(sa) * radiusOuter;
        const sy1 = centerY + Math.sin(sa) * radiusOuter;
        const sx2 = x + Math.cos(sa) * (radiusOuter + sparkLen);
        const sy2 = centerY + Math.sin(sa) * (radiusOuter + sparkLen);
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();
      }

      // Front foot friction streak on stage floor
      const dir = facingRight ? 1 : -1;
      const floorY = centerY + heightPx * 0.48;
      ctx.beginPath();
      ctx.moveTo(x + dir * (halfWidth * 0.3), floorY);
      ctx.lineTo(x + dir * (halfWidth * 0.3 + baseRadius * 0.55), floorY);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Grounded Tilts: crisp, sharp direct slash arc with 7-frame outward sweep, mid-blade ribbon, and trailing echo
    const tiltDirReach = poseBounds
      ? attack.direction === "up"
        ? poseBounds.reachUp
        : poseBounds.reachForward
      : 0;
    const tiltBaseline =
      poseBounds && attack.direction === "up" ? heightPx * 0.5 : baseRadius;
    const tiltBase = Math.max(tiltBaseline, (tiltDirReach * 1.08) / 1.7);
    const isEndlag = frame >= 8;
    const activeAlpha = isEndlag
      ? Math.max(0.42, 1.0 - (frame - 7) * 0.05)
      : 1.0;
    const progress = Math.min(1.0, (frame + 1) / 7);
    const easeOut = 1 - Math.pow(1 - progress, 3);
    const startRadius = tiltBase * 0.7;
    const peakRadius = tiltBase * 1.7;
    const radius = startRadius + (peakRadius - startRadius) * easeOut;
    const pulse =
      frame >= 7 ? Math.sin((frame - 7) * 0.35) * (tiltBase * 0.025) : 0;
    const effectiveRadius = radius + pulse;

    const dir = facingRight ? 1 : -1;
    const floorY = centerY + heightPx * 0.48;

    // Angle and span tailored by direction:
    // Dtilt: Low-grazing forward ankle sweep along the stage floor plane
    // Utilt: Upward canopy dome
    // Ftilt: Forward slash
    let tiltCenter: number;
    let span: number;
    if (attack.direction === "down") {
      if (poseBounds && effectiveRadius > baseRadius * 1.8) {
        // Long-reach posed dtilt (e.g. Kirby, Jigglypuff, Pikachu, Link): keep the bottom tip
        // grazing the stage floor instead of diving deep underground through the platform.
        const maxDownAngle = Math.asin(
          Math.min(0.95, (floorY - centerY + 4) / effectiveRadius),
        );
        span = (46 * Math.PI) / 180;
        tiltCenter = facingRight
          ? maxDownAngle - span / 2
          : Math.PI - (maxDownAngle - span / 2);
      } else {
        tiltCenter = facingRight ? (14 * Math.PI) / 180 : (166 * Math.PI) / 180;
        span = (78 * Math.PI) / 180;
      }
    } else if (attack.direction === "up") {
      tiltCenter = -Math.PI / 2;
      span = (92 * Math.PI) / 180;
    } else {
      tiltCenter = effectiveCenter;
      span = (82 * Math.PI) / 180;
    }

    const startAngle = tiltCenter - span / 2;
    const endAngle = tiltCenter + span / 2;

    // 1. Trailing speed echo arc (arc index 0)
    const echoRadius = Math.max(
      tiltBase * 0.65,
      effectiveRadius - Math.min(effectiveRadius * 0.18, baseRadius * 0.34),
    );
    ctx.beginPath();
    ctx.arc(x, centerY, echoRadius, startAngle + 0.08, endAngle - 0.08);
    ctx.strokeStyle = hexToRgba(color, 0.45 * activeAlpha);
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    ctx.stroke();

    // 2. Primary outer slash arc in player's color with glowing edge (arc index 1)
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, centerY, effectiveRadius, startAngle, endAngle);
    ctx.strokeStyle = hexToRgba(color, 0.95 * activeAlpha);
    ctx.lineWidth = 4.0;
    ctx.lineCap = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = isEndlag ? 3 : 8;
    ctx.stroke();
    ctx.restore();

    // 3. Mid-blade luminous core band (arc index 2, bridges outer arc & echo arc for solid silhouette readability)
    const midRadius = (echoRadius + effectiveRadius) / 2;
    ctx.beginPath();
    ctx.arc(x, centerY, midRadius, startAngle + 0.05, endAngle - 0.05);
    ctx.strokeStyle = hexToRgba(color, 0.42 * activeAlpha);
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.stroke();

    if (hasStickAngle) {
      // Angled direction is significantly brighter in the direction of the joystick
      const highlightAngle =
        tiltCenter + (facingRight ? -1 : 1) * (tiltFactor * (span * 0.28));
      const hx = x + Math.cos(highlightAngle) * effectiveRadius;
      const hy = centerY + Math.sin(highlightAngle) * effectiveRadius;

      ctx.save();
      const flareGrad = ctx.createRadialGradient(hx, hy, 0, hx, hy, 20);
      flareGrad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      flareGrad.addColorStop(0.35, hexToRgba(color, 0.9 * activeAlpha));
      flareGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(hx, hy, 20, 0, Math.PI * 2);
      ctx.fill();

      const hSpan = span * 0.5;
      ctx.beginPath();
      ctx.arc(
        x,
        centerY,
        effectiveRadius,
        highlightAngle - hSpan / 2,
        highlightAngle + hSpan / 2,
      );
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 4.4;
      ctx.shadowColor = color;
      ctx.shadowBlur = isEndlag ? 4 : 12;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    } else {
      // 4. Inner white highlight core (dissolves during endlag)
      if (!isEndlag) {
        ctx.beginPath();
        ctx.arc(
          x,
          centerY,
          effectiveRadius,
          startAngle + 0.08,
          endAngle - 0.08,
        );
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        ctx.stroke();
      }
    }

    // 5. Direction-specific grounded tilt accents during active frames
    if (!isEndlag) {
      if (attack.direction === "down") {
        // Dtilt: floor friction streak + ground dust puff along stage floor plane
        ctx.save();
        const streakLen = effectiveRadius * 0.5;
        ctx.beginPath();
        ctx.moveTo(x + dir * (halfWidth * 0.5), floorY);
        ctx.lineTo(x + dir * (halfWidth * 0.5 + streakLen), floorY);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x + dir * (halfWidth * 0.8), floorY - 2.5, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba("#e2e8f0", 0.65 * activeAlpha);
        ctx.fill();
        ctx.restore();
      } else if (attack.direction === "up") {
        // Utilt: aerodynamic lift crown curve
        ctx.save();
        ctx.beginPath();
        ctx.arc(
          x,
          centerY,
          effectiveRadius + 3.0,
          startAngle + 0.2,
          endAngle - 0.2,
        );
        ctx.strokeStyle = hexToRgba(color, 0.55 * activeAlpha);
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.restore();
      } else if (attack.direction === "forward") {
        // Ftilt: forward cutting tip spark crosslet
        ctx.save();
        const tipAngle = tiltCenter + (facingRight ? -0.1 : 0.1);
        const tipSparkX = x + Math.cos(tipAngle) * (effectiveRadius + 2);
        const tipSparkY = centerY + Math.sin(tipAngle) * (effectiveRadius + 2);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tipSparkX - 2, tipSparkY);
        ctx.lineTo(tipSparkX + 2, tipSparkY);
        ctx.moveTo(tipSparkX, tipSparkY - 2);
        ctx.lineTo(tipSparkX, tipSparkY + 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}

/**
 * Renders Samus's iconic Grapple Beam: an extended, slower electric plasma chain
 * emitted from her arm cannon featuring an energy corona, segmented plasma nodes,
 * crackling electric arcing, and a tripartite magnetic capture claw.
 */
export function drawSamusGrappleBeam(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  halfWidth: number,
  heightPx: number,
  facingRight: boolean,
  color: string,
  actionFrameCounter?: number,
): void {
  const dir = facingRight ? 1 : -1;
  const originX = x + dir * (halfWidth * 0.95);
  const originY = centerY - heightPx * 0.04;
  const frame = actionFrameCounter !== undefined ? actionFrameCounter : 22;

  // Slower, extended reach: extends out smoothly, dwells at peak, then retracts
  const maxReach = Math.max(halfWidth * 5.0, heightPx * 2.2) * 0.7;
  let reachProgress: number;
  if (actionFrameCounter === undefined) {
    reachProgress = 1.0;
  } else if (frame < 6) {
    reachProgress = 0.15 + 0.15 * (frame / 6);
  } else if (frame <= 22) {
    const t = (frame - 6) / 16;
    reachProgress = 0.3 + 0.7 * (1 - Math.pow(1 - t, 2));
  } else if (frame <= 32) {
    reachProgress = 1.0;
  } else {
    const t = Math.min(1.0, (frame - 32) / 28);
    reachProgress = Math.max(0.2, 1.0 - t * 0.8);
  }

  const reach = maxReach * reachProgress;
  const tipX = originX + dir * reach;
  const tipY = originY;

  ctx.save();

  // 1. Arm cannon muzzle flare & energy corona
  const coronaR = Math.max(6, heightPx * 0.14);
  const muzzleGrad = ctx.createRadialGradient(
    originX,
    originY,
    1,
    originX,
    originY,
    coronaR,
  );
  muzzleGrad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  muzzleGrad.addColorStop(0.4, "rgba(56, 189, 248, 0.85)");
  muzzleGrad.addColorStop(1, "rgba(14, 165, 233, 0)");
  ctx.beginPath();
  ctx.arc(originX, originY, coronaR, 0, Math.PI * 2);
  ctx.fillStyle = muzzleGrad;
  ctx.fill();

  // 2. High-voltage plasma beam core line
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(originX, originY);
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
  ctx.lineWidth = 5.0;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(originX, originY);
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.0;
  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.restore();

  // 3. Segmented diamond plasma chain nodes along the beam
  const linkDist = 13;
  const numLinks = Math.max(3, Math.floor(reach / linkDist));
  for (let i = 1; i <= numLinks; i++) {
    const t = i / (numLinks + 1);
    const nodeX = originX + dir * (reach * t);
    // Subtle electric vibration
    const jitter = Math.sin(frame * 0.65 + i * 1.4) * 2.2;
    const nodeY = originY + jitter;

    // Diamond energy link node
    ctx.save();
    ctx.translate(nodeX, nodeY);
    ctx.rotate(Math.PI / 4);

    ctx.beginPath();
    ctx.rect(-3.5, -3.5, 7, 7);
    ctx.fillStyle = "#38bdf8";
    ctx.shadowColor = "#0284c7";
    ctx.shadowBlur = 6;
    ctx.fill();

    ctx.beginPath();
    ctx.rect(-1.8, -1.8, 3.6, 3.6);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();

    // Occasional transverse electric spark
    if (i % 2 === 0) {
      const sparkDir = i % 4 === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(nodeX, nodeY);
      ctx.lineTo(nodeX + dir * 3, nodeY + sparkDir * 6);
      ctx.lineTo(nodeX + dir * 7, nodeY + sparkDir * 3);
      ctx.strokeStyle = "rgba(224, 242, 254, 0.85)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  // 4. Tripartite electric grapple capture claw at the tip
  ctx.save();
  ctx.translate(tipX, tipY);
  if (dir < 0) {
    ctx.scale(-1, 1);
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Central emitter node
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = "#38bdf8";
  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 8;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // Upper claw prong curving forward and inward
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.quadraticCurveTo(6, -11, 15, -7);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2.8;
  ctx.shadowColor = "#0284c7";
  ctx.shadowBlur = 6;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(1, -3);
  ctx.quadraticCurveTo(6, -10, 14, -7);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Lower claw prong curving forward and inward
  ctx.beginPath();
  ctx.moveTo(0, 3);
  ctx.quadraticCurveTo(6, 11, 15, 7);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2.8;
  ctx.shadowColor = "#0284c7";
  ctx.shadowBlur = 6;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(1, 3);
  ctx.quadraticCurveTo(6, 10, 14, 7);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Center capture probe
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(13, 0);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Energetic magnetic capture field arc connecting upper and lower claw tips
  const pulseField = Math.sin(frame * 0.7) * 2;
  ctx.beginPath();
  ctx.arc(8, 0, 10 + pulseField, -Math.PI * 0.38, Math.PI * 0.38, false);
  ctx.strokeStyle = "rgba(103, 232, 249, 0.9)";
  ctx.lineWidth = 1.8;
  ctx.shadowColor = "#67e8f9";
  ctx.shadowBlur = 8;
  ctx.stroke();

  // Accent port color aura
  ctx.beginPath();
  ctx.arc(6, 0, 14, -Math.PI * 0.45, Math.PI * 0.45, false);
  ctx.strokeStyle = hexToRgba(color, 0.85);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

/**
 * Renders Link's iconic Hookshot: an extended, slower heavy mechanical chain
 * grapple with alternating flat oval and edge-on steel links, launcher spool housing,
 * and a barbed triangular arrowhead spear tip.
 */
export function drawLinkHookshot(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  halfWidth: number,
  heightPx: number,
  facingRight: boolean,
  color: string,
  actionFrameCounter?: number,
): void {
  const dir = facingRight ? 1 : -1;
  const originX = x + dir * (halfWidth * 0.85);
  const originY = centerY - heightPx * 0.02;
  const frame = actionFrameCounter !== undefined ? actionFrameCounter : 22;

  // Slower, extended reach: unspools outward, holds at apex, then retracts
  const maxReach = Math.max(halfWidth * 4.6, heightPx * 2.0) * 0.7;
  let reachProgress: number;
  if (actionFrameCounter === undefined) {
    reachProgress = 1.0;
  } else if (frame < 5) {
    reachProgress = 0.15 + 0.15 * (frame / 5);
  } else if (frame <= 20) {
    const t = (frame - 5) / 15;
    reachProgress = 0.3 + 0.7 * (1 - Math.pow(1 - t, 2));
  } else if (frame <= 30) {
    reachProgress = 1.0;
  } else {
    const t = Math.min(1.0, (frame - 30) / 25);
    reachProgress = Math.max(0.2, 1.0 - t * 0.8);
  }

  const reach = maxReach * reachProgress;
  const tipX = originX + dir * reach;
  const tipY = originY;

  ctx.save();

  // 1. Hookshot launcher barrel / spool housing
  ctx.save();
  ctx.translate(originX, originY);
  if (dir < 0) {
    ctx.scale(-1, 1);
  }
  ctx.beginPath();
  ctx.rect(-8, -5, 10, 10);
  ctx.fillStyle = "#334155";
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1.6;
  ctx.fill();
  ctx.stroke();

  // Brass rivet bolt
  ctx.beginPath();
  ctx.arc(-3, 0, 2, 0, Math.PI * 2);
  ctx.fillStyle = "#d97706";
  ctx.fill();

  // Launcher muzzle rim
  ctx.beginPath();
  ctx.ellipse(2, 0, 2.5, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#94a3b8";
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 2. Interlocking tempered steel chain links
  const linkLength = 11;
  const numLinks = Math.max(3, Math.floor(reach / linkLength));

  for (let i = 1; i <= numLinks; i++) {
    const t = i / (numLinks + 1);
    const linkX = originX + dir * (reach * t);
    // Subtle chain sag / wave vibration
    const wave =
      Math.sin(t * Math.PI) * (1.8 + Math.sin(frame * 0.35 + i * 0.4) * 0.8);
    const linkY = originY + wave;

    ctx.save();
    ctx.translate(linkX, linkY);
    if (dir < 0) {
      ctx.scale(-1, 1);
    }

    if (i % 2 === 0) {
      // Horizontal flat oval link
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 3.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#94a3b8";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.4;
      ctx.fill();
      ctx.stroke();

      // Hollow inner center
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.8, 1.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.fill();

      // Specular highlight on top edge
      ctx.beginPath();
      ctx.arc(0, -2.0, 3.5, Math.PI * 1.1, Math.PI * 1.9, false);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 1.0;
      ctx.stroke();
    } else {
      // Vertical connector link
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(-2.2, -3.8, 4.4, 7.6, 1.6);
      } else {
        ctx.rect(-2.2, -3.8, 4.4, 7.6);
      }
      ctx.fillStyle = "#64748b";
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.4;
      ctx.fill();
      ctx.stroke();

      // Specular glint
      ctx.beginPath();
      ctx.moveTo(-1, -2.5);
      ctx.lineTo(-1, 2.5);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Barbed Hookshot arrowhead / spearhead at the tip
  ctx.save();
  ctx.translate(tipX, tipY);
  if (dir < 0) {
    ctx.scale(-1, 1);
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Rear mounting ring
  ctx.beginPath();
  ctx.rect(-3, -3.5, 4, 7);
  ctx.fillStyle = "#475569";
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1.4;
  ctx.fill();
  ctx.stroke();

  // Iconic Zelda Hookshot head: triangular spearhead with backward-swept anchor barbs
  ctx.beginPath();
  ctx.moveTo(17, 0); // Sharp forward point
  ctx.lineTo(2, -9); // Upper barb corner
  ctx.lineTo(-2, -12); // Upper backward hook tip
  ctx.lineTo(2, -3.5); // Upper barb underside notch
  ctx.lineTo(2, 3.5); // Lower barb underside notch
  ctx.lineTo(-2, 12); // Lower backward hook tip
  ctx.lineTo(2, 9); // Lower barb corner
  ctx.closePath();

  ctx.fillStyle = "#cbd5e1";
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1.8;
  ctx.fill();
  ctx.stroke();

  // Chisel ridge bevel (upper facet catches highlight)
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(2, -9);
  ctx.lineTo(-2, -12);
  ctx.lineTo(2, -3.5);
  ctx.lineTo(2, 0);
  ctx.closePath();
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.fill();

  // Center spine highlight
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(16, 0);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Star glint on the spear point
  ctx.beginPath();
  ctx.arc(17, 0, 2, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#ffffff";
  ctx.shadowBlur = 6;
  ctx.fill();

  // Port color capture tension aura
  ctx.beginPath();
  ctx.arc(10, 0, 13, -Math.PI * 0.42, Math.PI * 0.42, false);
  ctx.strokeStyle = hexToRgba(color, 0.8);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

/**
 * Renders Yoshi's slower, extended tongue grapple grab:
 * Distinct from Neutral-B Egg Lay (which is an upward arcing thin pink tongue with a round bulb),
 * Yoshi's standard grab features a wide-open gaping jaw silhouette with visible mouth cavity,
 * viscous saliva stretch filaments, a thick muscular segmented coral-crimson tongue with transverse
 * muscular ribbing, and a prehensile curling grasping clasp at the tip with grab tension brackets.
 */
export function drawYoshiTongueGrab(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  halfWidth: number,
  heightPx: number,
  facingRight: boolean,
  color: string,
  actionFrameCounter?: number,
): void {
  const dir = facingRight ? 1 : -1;
  const mouthX = x + dir * (halfWidth * 0.65);
  const mouthY = centerY - heightPx * 0.05;
  const frame = actionFrameCounter !== undefined ? actionFrameCounter : 22;

  // Slower, committal reach: jaws open, muscular tongue surges forward, clasps, then reels in
  const maxReach = Math.max(halfWidth * 4.4, heightPx * 1.9) * 0.7;
  let reachProgress: number;
  if (actionFrameCounter === undefined) {
    reachProgress = 1.0;
  } else if (frame < 6) {
    reachProgress = 0.15 + 0.15 * (frame / 6);
  } else if (frame <= 20) {
    const t = (frame - 6) / 14;
    reachProgress = 0.3 + 0.7 * (1 - Math.pow(1 - t, 2));
  } else if (frame <= 30) {
    reachProgress = 1.0;
  } else {
    const t = Math.min(1.0, (frame - 30) / 25);
    reachProgress = Math.max(0.2, 1.0 - t * 0.8);
  }

  const reach = maxReach * reachProgress;
  const tipX = mouthX + dir * reach;
  const tipY = mouthY + Math.sin(frame * 0.25) * 2;

  ctx.save();

  // 1. Wide Gaping Jaw / Maw Silhouette (Yoshi's jaws clamped wide open)
  ctx.save();
  ctx.translate(mouthX, mouthY);
  if (dir < 0) {
    ctx.scale(-1, 1);
  }

  // Dark crimson mouth interior cavity
  ctx.beginPath();
  ctx.ellipse(-2, 0, 9, 13, 0, -Math.PI * 0.5, Math.PI * 0.5, false);
  ctx.fillStyle = "#881337"; // Deep burgundy buccal cavern
  ctx.fill();

  // Upper snout jaw rim (curling upward)
  ctx.beginPath();
  ctx.arc(-2, -8, 8, -Math.PI * 0.2, Math.PI * 0.5, false);
  ctx.strokeStyle = "#16a34a"; // Yoshi green snout
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Lower jaw rim (dropping downward)
  ctx.beginPath();
  ctx.arc(-2, 8, 8, -Math.PI * 0.5, Math.PI * 0.2, false);
  ctx.strokeStyle = "#f8fafc"; // Yoshi white underbelly jaw
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Toothless gum ridges
  ctx.beginPath();
  ctx.arc(-2, -5, 5, 0, Math.PI * 0.5, false);
  ctx.strokeStyle = "#fecdd3";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-2, 5, 5, -Math.PI * 0.5, 0, false);
  ctx.strokeStyle = "#fecdd3";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 2. Viscous saliva stretch filaments bridging jaws to tongue
  ctx.beginPath();
  ctx.moveTo(-1, -7);
  ctx.quadraticCurveTo(4, -4, 8, -1);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-1, 7);
  ctx.quadraticCurveTo(4, 4, 8, 1);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Saliva droplet beads
  ctx.beginPath();
  ctx.arc(3, -4, 1.2, 0, Math.PI * 2);
  ctx.arc(3, 4, 1.2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.fill();

  ctx.restore();

  // 3. Thick, muscular, segmented grappling tongue path
  const midX = mouthX + dir * (reach * 0.5);
  const midY = mouthY - 3;

  // Base muscular stroke (deep coral-crimson, noticeably thicker than Neutral-B)
  ctx.beginPath();
  ctx.moveTo(mouthX, mouthY);
  ctx.quadraticCurveTo(midX, midY, tipX, tipY);
  ctx.strokeStyle = "#e11d48"; // Rich coral-crimson muscle
  ctx.lineWidth = 5.6;
  ctx.lineCap = "round";
  ctx.shadowColor = "#be123c";
  ctx.shadowBlur = 6;
  ctx.stroke();

  // Inner flesh core
  ctx.beginPath();
  ctx.moveTo(mouthX, mouthY);
  ctx.quadraticCurveTo(midX, midY, tipX, tipY);
  ctx.strokeStyle = "#fb7185";
  ctx.lineWidth = 3.0;
  ctx.stroke();

  // Luminous wet specular highlight along upper edge
  ctx.beginPath();
  ctx.moveTo(mouthX, mouthY - 1.5);
  ctx.quadraticCurveTo(midX, midY - 1.5, tipX, tipY - 1);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Transverse muscular striation / gripping ribbing bands
  const numRibs = Math.max(3, Math.floor(reach / 9));
  for (let i = 1; i <= numRibs; i++) {
    const t = i / (numRibs + 1);
    // Quadratic bezier point: B(t) = (1-t)^2 P0 + 2(1-t)t P1 + t^2 P2
    const rx =
      (1 - t) * (1 - t) * mouthX + 2 * (1 - t) * t * midX + t * t * tipX;
    const ry =
      (1 - t) * (1 - t) * mouthY + 2 * (1 - t) * t * midY + t * t * tipY;

    ctx.beginPath();
    ctx.moveTo(rx, ry - 3.0);
    ctx.lineTo(rx, ry + 3.0);
    ctx.strokeStyle = "#9f1239"; // Darker transverse muscle band
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 4. Prehensile Grasping Clasp / Curling Fork Tip (distinct from Neutral-B round bulb)
  ctx.save();
  ctx.translate(tipX, tipY);
  if (dir < 0) {
    ctx.scale(-1, 1);
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Prehensile upper grasping lip curling forward & over
  ctx.beginPath();
  ctx.moveTo(-2, -2);
  ctx.quadraticCurveTo(5, -7, 10, -5);
  ctx.strokeStyle = "#e11d48";
  ctx.lineWidth = 3.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-1, -2);
  ctx.quadraticCurveTo(5, -6.5, 9, -5);
  ctx.strokeStyle = "#fb7185";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Prehensile lower grasping lip curling forward & under
  ctx.beginPath();
  ctx.moveTo(-2, 2);
  ctx.quadraticCurveTo(5, 7, 10, 5);
  ctx.strokeStyle = "#e11d48";
  ctx.lineWidth = 3.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-1, 2);
  ctx.quadraticCurveTo(5, 6.5, 9, 5);
  ctx.strokeStyle = "#fb7185";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Suction clasp pads at each tip
  ctx.beginPath();
  ctx.arc(10, -5, 2.2, 0, Math.PI * 2);
  ctx.arc(10, 5, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = "#f43f5e";
  ctx.fill();

  // Wet gleam on pads
  ctx.beginPath();
  ctx.arc(9.5, -5.5, 0.9, 0, Math.PI * 2);
  ctx.arc(9.5, 4.5, 0.9, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // Flying saliva droplet flicked from tip
  ctx.beginPath();
  ctx.arc(14, -2, 1.2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  ctx.fill();

  // 5. Grab Latch & Capture Brackets in player port color
  ctx.beginPath();
  ctx.arc(6, 0, 11, -Math.PI * 0.45, Math.PI * 0.45, false);
  ctx.strokeStyle = hexToRgba(color, 0.9);
  ctx.lineWidth = 2.0;
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

/**
 * Renders Lucas's Rope Snake tether grab: a bright green lunging snake body
 * extending forward from Lucas's reaching hand with a rounded snapping head,
 * yellow belly stripe, eye dot, and a port-colored grab snatch arc at the tip.
 */
export function drawLucasRopeSnakeGrab(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  halfWidth: number,
  heightPx: number,
  facingRight: boolean,
  color: string,
  actionFrameCounter?: number,
  poseBounds?: AttackPoseBounds | null,
): void {
  const dir = facingRight ? 1 : -1;
  const originX = poseBounds
    ? poseBounds.grabTipX
    : x + dir * (halfWidth * 0.85);
  const originY = poseBounds ? poseBounds.grabTipY : centerY + heightPx * 0.05;
  const frame = actionFrameCounter !== undefined ? actionFrameCounter : 14;

  const maxReach = Math.max(halfWidth * 4.2, heightPx * 1.35);
  let reachProgress: number;
  if (actionFrameCounter === undefined) {
    reachProgress = 1.0;
  } else if (frame < 5) {
    reachProgress = 0.25 + 0.15 * (frame / 5);
  } else if (frame <= 16) {
    const t = (frame - 5) / 11;
    reachProgress = 0.4 + 0.6 * (1 - Math.pow(1 - t, 2));
  } else if (frame <= 26) {
    reachProgress = 1.0;
  } else {
    const t = Math.min(1.0, (frame - 26) / 22);
    reachProgress = Math.max(0.25, 1.0 - t * 0.75);
  }

  const reach = maxReach * reachProgress;
  const tipX = originX + dir * reach;
  const tipY = originY;
  const waveY = Math.sin(frame * 0.35) * Math.max(1.5, heightPx * 0.05);
  const bodyW = Math.max(3.6, heightPx * 0.12);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 1. Dark outline under-stroke for snake body
  ctx.beginPath();
  ctx.moveTo(originX, originY);
  ctx.quadraticCurveTo(
    originX + dir * (reach * 0.5),
    originY + waveY,
    tipX,
    tipY,
  );
  ctx.strokeStyle = "rgba(15, 23, 42, 0.9)";
  ctx.lineWidth = bodyW + 2.4;
  ctx.stroke();

  // 2. Green Rope Snake body fill
  ctx.beginPath();
  ctx.moveTo(originX, originY);
  ctx.quadraticCurveTo(
    originX + dir * (reach * 0.5),
    originY + waveY,
    tipX,
    tipY,
  );
  ctx.strokeStyle = "#4ade80";
  ctx.lineWidth = bodyW;
  ctx.stroke();

  // 3. Lighter dorsal highlight stripe
  ctx.beginPath();
  ctx.moveTo(originX, originY - bodyW * 0.18);
  ctx.quadraticCurveTo(
    originX + dir * (reach * 0.5),
    originY + waveY - bodyW * 0.18,
    tipX,
    tipY - bodyW * 0.18,
  );
  ctx.strokeStyle = "#bbf7d0";
  ctx.lineWidth = Math.max(1.2, bodyW * 0.28);
  ctx.stroke();

  // 4. Rounded snapping snake head at tip
  const headRx = Math.max(5.5, heightPx * 0.14);
  const headRy = Math.max(4.0, heightPx * 0.1);
  ctx.save();
  ctx.translate(tipX + dir * (headRx * 0.45), tipY);
  if (dir < 0) {
    ctx.scale(-1, 1);
  }

  ctx.beginPath();
  ctx.ellipse(0, 0, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#22c55e";
  ctx.strokeStyle = "rgba(15, 23, 42, 0.9)";
  ctx.lineWidth = 1.6;
  ctx.fill();
  ctx.stroke();

  // Snapping mouth line & eye
  ctx.beginPath();
  ctx.moveTo(headRx * 0.25, headRy * 0.15);
  ctx.lineTo(headRx * 0.95, headRy * 0.15);
  ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(
    headRx * 0.15,
    -headRy * 0.28,
    Math.max(1.6, headRy * 0.28),
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(
    headRx * 0.25,
    -headRy * 0.28,
    Math.max(0.9, headRy * 0.15),
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = "#0f172a";
  ctx.fill();

  // Port-colored grab snatch arc ahead of snake mouth
  ctx.beginPath();
  ctx.arc(headRx * 0.55, 0, headRx * 1.15, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.strokeStyle = hexToRgba(color, 0.9);
  ctx.lineWidth = 2.2;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}
