import {
  type BackgroundTheme,
  type DKSpecialType,
  resolveColor,
} from "../../renderer/common/index.js";

/** Backward windmill angular speed (rad/frame) shared between DK's arm pose and windup VFX. */
export const DK_WINDUP_SPIN_SPEED = 0.45;

/**
 * Action frame counter at which DK's Giant Punch (0xe2..0xe5) transitions into
 * the active punch strike. Matches `DK_ACTIONS` (`frames: [10, 12]` / `[10, 17]`,
 * `counterOffset: 1` => `10 - 1 = 9`) so the shockwave burst aligns on the exact
 * frame DK's punch pose switches on.
 */
export const DK_GIANT_PUNCH_STRIKE_START_FRAME = 9;

export interface DKSpecialAnchor {
  /** Shoulder / pivot joint in screen pixels (DK's real right shoulder). */
  readonly pivotX: number;
  readonly pivotY: number;
  /** Fist / arm-tip position in screen pixels (tracks rotating right arm or punching right fist). */
  readonly fistX: number;
  readonly fistY: number;
  /** Optional windmill radius in screen pixels when winding up. */
  readonly armRadius?: number;
}

/**
 * Visualizes Donkey Kong's signature special moves:
 * - Spinning Kong (Up-B): Rapid helicopter arm rotation discs and wind vortex swooshes.
 * - Hand Slap (Down-B): Rhythmic ground quake slam with expanding earthquake shockwave rings and floor cracks.
 * - Giant Punch (Neutral-B): Circular wind-trail swoosh & charge glow aligned to DK's real rotating arm
 *   during windup, and forward shockwave/starburst aligned to DK's real punching fist on release.
 */
export function drawDKSpecial(
  ctx: CanvasRenderingContext2D,
  backgroundTheme: BackgroundTheme,
  x: number,
  y: number,
  centerY: number,
  halfWidth: number,
  heightPx: number,
  facingRight: boolean,
  _color: string,
  specialType: DKSpecialType,
  frameCounter: number,
  characterSpecific?: number,
  anchor?: DKSpecialAnchor | null,
): void {
  const dir = facingRight ? 1 : -1;
  const isMountainTheme = backgroundTheme === "mountain";
  const isAutumnTheme = backgroundTheme === "autumn";

  if (specialType === "spinning_kong") {
    ctx.save();
    // Helicopter spin vortex discs
    const spinSpeed = 0.45;
    const vortexR = halfWidth * 1.55;

    // 1. Horizontal wind vortex ellipse
    ctx.beginPath();
    ctx.ellipse(x, centerY, vortexR, heightPx * 0.35, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
    ctx.lineWidth = 2.4;
    ctx.shadowColor = isMountainTheme
      ? "#ec4899"
      : isAutumnTheme
        ? "#f59e0b"
        : "#fbbf24";
    ctx.shadowBlur = 8;
    ctx.stroke();

    // 2. Spinning arm blur trails orbiting DK
    const armFur = isMountainTheme
      ? "#6366f1"
      : isAutumnTheme
        ? "#451a03"
        : "#92400e";
    const armSkin = isMountainTheme
      ? "#fdf4ff"
      : isAutumnTheme
        ? "#fde68a"
        : "#fed7aa";
    for (let i = 0; i < 2; i++) {
      const angle = frameCounter * spinSpeed + i * Math.PI;
      const armX = x + Math.cos(angle) * vortexR;
      const armY = centerY + Math.sin(angle) * (heightPx * 0.25);

      ctx.beginPath();
      ctx.arc(armX, armY, Math.max(1.5, halfWidth * 0.32), 0, Math.PI * 2);
      ctx.fillStyle = armFur;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(armX, armY, Math.max(1.0, halfWidth * 0.2), 0, Math.PI * 2);
      ctx.fillStyle = armSkin;
      ctx.fill();
    }

    ctx.restore();
    return;
  }

  if (specialType === "hand_slap") {
    ctx.save();
    // Down-B: Hand Slap ground earthquake shockwaves
    const slamProg = (frameCounter % 14) / 14;
    const shockRadius = halfWidth * (1.4 + slamProg * 1.4);
    const alpha = 1 - slamProg;

    const ripple1Color = isMountainTheme
      ? "#c084fc"
      : isAutumnTheme
        ? "#f97316"
        : "#f59e0b";
    const ripple1Glow = isMountainTheme
      ? "#a855f7"
      : isAutumnTheme
        ? "#ea580c"
        : "#d97706";
    const ripple2Color = isMountainTheme
      ? "#38bdf8"
      : isAutumnTheme
        ? "#facc15"
        : "#fbbf24";
    const crackColor = isMountainTheme
      ? "#7e22ce"
      : isAutumnTheme
        ? "#78350f"
        : "#b45309";

    // 1. Expanding earthquake floor ripple ellipse
    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      shockRadius,
      Math.max(1, heightPx * (0.08 + slamProg * 0.05)),
      0,
      0,
      Math.PI * 2,
    );
    ctx.strokeStyle = resolveColor(ripple1Color, false, alpha * 0.95);
    ctx.lineWidth = Math.max(1, 2.8 * (halfWidth / 25));
    ctx.shadowColor = ripple1Glow;
    ctx.shadowBlur = Math.max(2, 10 * (halfWidth / 25));
    ctx.stroke();

    // 2. Secondary inner shock ripple
    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      shockRadius * 0.6,
      Math.max(0.8, heightPx * 0.05),
      0,
      0,
      Math.PI * 2,
    );
    ctx.strokeStyle = resolveColor(ripple2Color, false, alpha * 0.7);
    ctx.lineWidth = Math.max(0.8, 1.8 * (halfWidth / 25));
    ctx.stroke();

    // 3. Jagged floor fracture fissure lines radiating outwards
    ctx.lineWidth = Math.max(0.8, 2 * (halfWidth / 25));
    ctx.strokeStyle = resolveColor(crackColor, false, alpha * 0.85);
    for (const side of [-1, 1]) {
      const crackX1 = x + side * (halfWidth * 0.5);
      const crackX2 = x + side * (shockRadius * 0.9);
      ctx.beginPath();
      ctx.moveTo(crackX1, y);
      ctx.lineTo(crackX1 + side * (halfWidth * 0.3), y - heightPx * 0.04);
      ctx.lineTo(crackX1 + side * (halfWidth * 0.6), y + heightPx * 0.03);
      ctx.lineTo(crackX2, y);
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  if (specialType === "giant_punch_windup") {
    ctx.save();
    // Neutral-B: Giant Punch circular wind-trail & charge aura aligned to DK's real winding arm
    // (no extra third arm or fake fist drawn on top of DK's body).
    const pivotX = anchor?.pivotX ?? x - dir * (halfWidth * 0.25);
    const pivotY = anchor?.pivotY ?? centerY - heightPx * 0.12;

    ctx.translate(pivotX, pivotY);
    if (dir < 0) {
      ctx.scale(-1, 1);
    }

    let armRadius: number;
    let armRadiusY: number;
    let rotAngle: number;
    let fistX: number;
    let fistY: number;

    if (anchor) {
      fistX = (anchor.fistX - anchor.pivotX) * dir;
      fistY = anchor.fistY - anchor.pivotY;
      const dist = Math.hypot(fistX, fistY);
      armRadius = Math.max(
        halfWidth * 0.6,
        anchor.armRadius ?? (dist > 1 ? dist : halfWidth * 1.45),
      );
      armRadiusY = armRadius;
      rotAngle =
        dist > 1
          ? Math.atan2(fistY, fistX)
          : -frameCounter * DK_WINDUP_SPIN_SPEED;
    } else {
      rotAngle = -frameCounter * DK_WINDUP_SPIN_SPEED;
      armRadius = halfWidth * 1.55;
      armRadiusY = armRadius * 0.86;
      fistX = Math.cos(rotAngle) * armRadius;
      fistY = Math.sin(rotAngle) * armRadiusY;
    }

    const charge = Math.min(10, Math.max(0, characterSpecific ?? 0));
    const isFullCharge = charge >= 10;
    const chargeRatio = charge / 10;

    const primaryColor = isFullCharge
      ? `hsl(${(frameCounter * 8) % 360}, 95%, 65%)`
      : isMountainTheme
        ? "rgba(236, 72, 153, 0.72)"
        : isAutumnTheme
          ? "rgba(249, 115, 22, 0.72)"
          : "rgba(251, 191, 36, 0.75)";
    const glowColor = isFullCharge
      ? `hsl(${(frameCounter * 8) % 360}, 95%, 65%)`
      : isMountainTheme
        ? "#f43f5e"
        : isAutumnTheme
          ? "#ea580c"
          : "#f59e0b";

    // 1. Primary circular wind trail swoosh arc trailing behind DK's real rotating fist
    const trailArc = Math.PI * 1.15;
    ctx.beginPath();
    ctx.ellipse(0, 0, armRadius, armRadiusY, 0, rotAngle, rotAngle + trailArc);
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = Math.max(1, halfWidth * 0.16);
    ctx.lineCap = "round";
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = Math.max(2, 10 * (halfWidth / 25));
    ctx.stroke();

    // 2. Inner crisp motion-streak accent arc so spin direction reads clearly even when paused
    ctx.beginPath();
    ctx.ellipse(
      0,
      0,
      armRadius * 0.78,
      armRadiusY * 0.78,
      0,
      rotAngle + 0.08,
      rotAngle + Math.PI * 0.65,
    );
    ctx.strokeStyle = isFullCharge
      ? "rgba(255, 255, 255, 0.85)"
      : "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = Math.max(0.8, halfWidth * 0.07);
    ctx.shadowBlur = 0;
    ctx.stroke();

    // 3. Charge energy aura centered on DK's real rotating fist
    const auraR = halfWidth * (0.34 + chargeRatio * 0.16);
    ctx.beginPath();
    ctx.arc(fistX, fistY, auraR, 0, Math.PI * 2);
    ctx.fillStyle = isFullCharge
      ? `hsla(${(frameCounter * 8) % 360}, 95%, 70%, 0.45)`
      : isMountainTheme
        ? "rgba(236, 72, 153, 0.28)"
        : isAutumnTheme
          ? "rgba(249, 115, 22, 0.28)"
          : "rgba(251, 191, 36, 0.32)";
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = Math.max(2, (isFullCharge ? 14 : 8) * (halfWidth / 25));
    ctx.fill();

    ctx.beginPath();
    ctx.arc(fistX, fistY, auraR * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = isFullCharge
      ? "rgba(255, 255, 255, 0.88)"
      : "rgba(254, 240, 138, 0.55)";
    ctx.shadowBlur = 0;
    ctx.fill();

    // Full-charge sparkling glint star on the rotating fist
    if (isFullCharge) {
      const flare = auraR * 1.25;
      ctx.beginPath();
      ctx.moveTo(fistX - flare, fistY);
      ctx.lineTo(fistX + flare, fistY);
      ctx.moveTo(fistX, fistY - flare);
      ctx.lineTo(fistX, fistY + flare);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = Math.max(1, halfWidth * 0.08);
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = Math.max(2, 10 * (halfWidth / 25));
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  if (specialType === "giant_punch") {
    ctx.save();
    // Neutral-B: Giant Punch release VFX aligned to DK's real punching arm & fist
    // (no extra third arm or fake fist drawn on top of DK's body).
    const charge = Math.min(10, Math.max(0, characterSpecific ?? 0));
    const isFullCharge = charge >= 10;
    const chargeRatio = charge / 10;

    const primaryGlow = isFullCharge
      ? `hsl(${(frameCounter * 12) % 360}, 95%, 65%)`
      : isMountainTheme
        ? "#ec4899"
        : isAutumnTheme
          ? "#ea580c"
          : "#f59e0b";
    const secondaryGlow = isFullCharge
      ? `hsl(${(frameCounter * 12 + 60) % 360}, 95%, 70%)`
      : isMountainTheme
        ? "#f43f5e"
        : isAutumnTheme
          ? "#f97316"
          : "#fbbf24";

    if (frameCounter < DK_GIANT_PUNCH_STRIKE_START_FRAME) {
      // Pre-strike startup (frames 0..8, before punch pose switches on at frame 9):
      // compact gathering charge glow at DK's shoulder/hand without forward impact bursts.
      const gatherX = anchor?.fistX ?? x - dir * (halfWidth * 0.25);
      const gatherY = anchor?.fistY ?? centerY - heightPx * 0.08;
      const prog = frameCounter / DK_GIANT_PUNCH_STRIKE_START_FRAME;
      const pulse = 1 + 0.15 * Math.sin(frameCounter * 0.8);
      const coreR =
        halfWidth * (0.28 + chargeRatio * 0.18) * (0.8 + prog * 0.35) * pulse;

      ctx.beginPath();
      ctx.arc(gatherX, gatherY, coreR * 1.4, 0, Math.PI * 2);
      ctx.fillStyle = isFullCharge
        ? `hsla(${(frameCounter * 12) % 360}, 95%, 65%, 0.35)`
        : "rgba(251, 191, 36, 0.32)";
      ctx.shadowColor = primaryGlow;
      ctx.shadowBlur = Math.max(2, 12 * (halfWidth / 25));
      ctx.fill();

      ctx.beginPath();
      ctx.arc(gatherX, gatherY, coreR * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = isFullCharge ? "#ffffff" : "rgba(254, 240, 138, 0.85)";
      ctx.fill();

      ctx.restore();
      return;
    }

    // Active punch strike & follow-through (frames 9+, synchronized to DK's punch pose)
    const strikeFrame = frameCounter - DK_GIANT_PUNCH_STRIKE_START_FRAME;
    const fadeAlpha =
      strikeFrame <= 10 ? 1.0 : Math.max(0, 1 - (strikeFrame - 10) / 14);
    if (fadeAlpha <= 0.02) {
      ctx.restore();
      return;
    }

    const fistX =
      anchor?.fistX ?? x + dir * halfWidth * (1.7 + chargeRatio * 0.5);
    const fistY = anchor?.fistY ?? centerY - heightPx * 0.05;
    const armLocalX = anchor
      ? (anchor.pivotX - anchor.fistX) * dir
      : -halfWidth * 1.5;
    const armLocalY = anchor ? anchor.pivotY - anchor.fistY : 0;

    ctx.translate(fistX, fistY);
    if (dir < 0) {
      ctx.scale(-1, 1);
    }
    ctx.globalAlpha = fadeAlpha;

    const fistRadius = halfWidth * (0.42 + chargeRatio * 0.14);
    const armThickness = halfWidth * 0.4;

    // 1. Kinetic speed streaks trailing behind DK's real thrusting arm
    ctx.lineWidth = Math.max(1, 2.2 * (halfWidth / 25));
    ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
    const streakOffsets = [-armThickness * 0.6, 0, armThickness * 0.6];
    for (let i = 0; i < streakOffsets.length; i++) {
      const offY = streakOffsets[i] ?? 0;
      const ratio = i === 1 ? 0.92 : 0.65;
      ctx.beginPath();
      ctx.moveTo(armLocalX * ratio, armLocalY * ratio + offY);
      ctx.lineTo(-halfWidth * 0.1, offY);
      ctx.stroke();
    }

    // 2. Glowing impact energy aura around DK's real punching fist
    ctx.beginPath();
    ctx.arc(0, 0, fistRadius * 0.95, 0, Math.PI * 2);
    ctx.fillStyle = isFullCharge
      ? `hsla(${(frameCounter * 12) % 360}, 95%, 65%, 0.42)`
      : "rgba(251, 191, 36, 0.34)";
    ctx.shadowColor = primaryGlow;
    ctx.shadowBlur = Math.max(2, (isFullCharge ? 16 : 10) * (halfWidth / 25));
    ctx.fill();

    // 3. Conical impact shockwaves radiating forward in front of DK's real fist
    const shockwaveCount = isFullCharge ? 3 : 2;
    for (let s = 1; s <= shockwaveCount; s++) {
      const swDist =
        fistRadius * 0.45 +
        s * halfWidth * (0.38 + chargeRatio * 0.24) +
        Math.min(strikeFrame, 8) * halfWidth * 0.04;
      const swRadiusX = halfWidth * (0.2 + s * 0.13) * (1 + chargeRatio * 0.35);
      const swRadiusY = fistRadius * (1.05 + s * 0.42);
      ctx.beginPath();
      ctx.ellipse(
        swDist,
        0,
        swRadiusX,
        swRadiusY,
        0,
        -Math.PI * 0.42,
        Math.PI * 0.42,
      );
      ctx.strokeStyle = s === 1 ? primaryGlow : secondaryGlow;
      ctx.lineWidth = Math.max(
        1,
        (3.6 - s * 0.7 + chargeRatio * 1.4) * (halfWidth / 25),
      );
      ctx.shadowColor = primaryGlow;
      ctx.shadowBlur = Math.max(2, (10 + s * 4) * (halfWidth / 25));
      ctx.stroke();
    }

    // 4. Full-charge or high-charge explosive starburst impact flash ahead of DK's real fist
    if (charge >= 5) {
      const burstX = fistRadius * 0.72;
      const starR = fistRadius * (0.65 + chargeRatio * 0.55);
      ctx.save();
      ctx.translate(burstX, 0);
      ctx.beginPath();
      for (let p = 0; p < 8; p++) {
        const angle = (p * Math.PI) / 4 + frameCounter * 0.2;
        const r = p % 2 === 0 ? starR : starR * 0.35;
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = isFullCharge ? "#ffffff" : secondaryGlow;
      ctx.shadowColor = primaryGlow;
      ctx.shadowBlur = Math.max(3, 12 * (halfWidth / 25));
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    return;
  }
}
