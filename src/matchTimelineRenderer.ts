import { MAIN_PLAYER_COLOR, OPPONENT_COLOR } from "./players.js";
import type {
  FrameClassification,
  StockLossMarker,
} from "../packages/smash-analysis/src/index.js";
import type { PauseMarker } from "./playbackTimeline.js";

const DISADVANTAGE_COLOR = "#ef4444"; // matches the app's existing failure/danger red
const OTHER_COLOR = "#ec4899"; // pink

const COLOR_BY_CLASSIFICATION: Record<FrameClassification, string> = {
  neutral: OPPONENT_COLOR,
  advantage: MAIN_PLAYER_COLOR,
  disadvantage: DISADVANTAGE_COLOR,
  other: OTHER_COLOR,
  unanalyzed: "#334155",
};

export const OPPONENT_STOCK_LOSS_COLOR = "#ef4444";
export const STOCK_LOSS_MARKER_WIDTH_PX = 4;
export const COUNTDOWN_SEGMENT_COLOR = "#64748b";
export const GO_BOUNDARY_COLOR = "#22c55e";
export const PAUSE_MARKER_COLOR = "#f59e0b";
export const PAUSE_MARKER_BAR_WIDTH_PX = 2;
/** The colored classification strip only fills the middle 40% of the bar's height - stock-loss markers span the full height (see below), so they visibly stick out above/below it rather than blending into a same-colored segment. */
const COLOR_BAND_FRACTION = 0.4;

export interface MatchTimelineRenderOptions {
  /** Number of pre-GO countdown frames rendered before frame 0. */
  readonly countdownFrameCount?: number;
  /** Pauses recorded during the match, drawn as vertical amber markers at `afterFrame`. */
  readonly pauseMarkers?: readonly PauseMarker[];
  /**
   * Total playable frames (`countdownFrameCount + ongoingFrames`) used to scale
   * countdown and pause markers even when `classifications` is empty (e.g. FFA
   * or pre-GO abort).
   */
  readonly totalFrameCount?: number;
}

/**
 * Renders `classifications` (one entry per match frame, from
 * classifyMatchFrames) as a horizontal strip of colored segments, vertically
 * centered within `canvas` at COLOR_BAND_FRACTION of its height. When
 * `options.countdownFrameCount > 0`, reserves the leading countdown band on
 * the left and draws a thin GO divider at frame 0. Then draws vertical lines
 * spanning the canvas's FULL height at each of `stockLossMarkers`' frame
 * positions (blue for the perspective player, red for the opponent, with a
 * dark outline), and amber double-bar pause markers for `options.pauseMarkers`
 * on top. Clears the canvas (no-op draw) if there are no frames to render.
 */
export function renderMatchTimeline(
  canvas: HTMLCanvasElement,
  classifications: readonly FrameClassification[],
  stockLossMarkers: readonly StockLossMarker[] = [],
  options?: MatchTimelineRenderOptions,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const countdownCount = Math.max(0, options?.countdownFrameCount ?? 0);
  const pauseMarkers = options?.pauseMarkers ?? [];
  const ongoingCount =
    classifications.length > 0
      ? classifications.length
      : Math.max(
          0,
          (options?.totalFrameCount ?? countdownCount) - countdownCount,
        );
  const totalFrames = countdownCount + ongoingCount;

  if (totalFrames === 0) return;

  const bandHeight = canvas.height * COLOR_BAND_FRACTION;
  const bandY = (canvas.height - bandHeight) / 2;

  const frameWidth = canvas.width / totalFrames;

  if (countdownCount > 0) {
    ctx.fillStyle = COUNTDOWN_SEGMENT_COLOR;
    ctx.fillRect(0, bandY, countdownCount * frameWidth, bandHeight);
  }

  if (classifications.length > 0) {
    let runStart = 0;
    let runClassification = classifications[0]!;

    const flushRun = (endIndexExclusive: number) => {
      ctx.fillStyle = COLOR_BY_CLASSIFICATION[runClassification];
      const x = (countdownCount + runStart) * frameWidth;
      const width = (countdownCount + endIndexExclusive) * frameWidth - x;
      ctx.fillRect(x, bandY, width, bandHeight);
    };

    for (let i = 1; i < classifications.length; i++) {
      const c = classifications[i]!;
      if (c !== runClassification) {
        flushRun(i);
        runStart = i;
        runClassification = c;
      }
    }
    flushRun(classifications.length);
  }

  const dpr =
    typeof window !== "undefined" && window.devicePixelRatio
      ? window.devicePixelRatio
      : 1;
  const outlineWidth = Math.max(1, Math.round(dpr));

  if (countdownCount > 0 && ongoingCount > 0) {
    const goWidth = Math.max(2, Math.round(2 * dpr));
    const goX = countdownCount * frameWidth - goWidth / 2;
    ctx.fillStyle = "rgba(0, 0, 0, 0.85)";
    ctx.fillRect(
      goX - outlineWidth,
      0,
      goWidth + outlineWidth * 2,
      canvas.height,
    );
    ctx.fillStyle = GO_BOUNDARY_COLOR;
    ctx.fillRect(goX, 0, goWidth, canvas.height);
  }

  const markerWidth = Math.max(
    STOCK_LOSS_MARKER_WIDTH_PX,
    Math.round(STOCK_LOSS_MARKER_WIDTH_PX * dpr),
  );

  for (const marker of stockLossMarkers) {
    const x =
      (countdownCount + marker.frameIndex) * frameWidth - markerWidth / 2;
    ctx.fillStyle = "rgba(0, 0, 0, 0.9)";
    ctx.fillRect(
      x - outlineWidth,
      0,
      markerWidth + outlineWidth * 2,
      canvas.height,
    );
    ctx.fillStyle =
      marker.side === "perspective"
        ? MAIN_PLAYER_COLOR
        : OPPONENT_STOCK_LOSS_COLOR;
    ctx.fillRect(x, 0, markerWidth, canvas.height);
  }

  if (pauseMarkers.length > 0) {
    const barWidth = Math.max(
      PAUSE_MARKER_BAR_WIDTH_PX,
      Math.round(PAUSE_MARKER_BAR_WIDTH_PX * dpr),
    );
    const gapWidth = Math.max(1, Math.round(1.5 * dpr));
    const totalPauseWidth = barWidth * 2 + gapWidth;

    for (const pause of pauseMarkers) {
      const centerX = (countdownCount + pause.frameIndex) * frameWidth;
      const clampedLeft = Math.max(
        outlineWidth,
        Math.min(
          canvas.width - totalPauseWidth - outlineWidth,
          centerX - totalPauseWidth / 2,
        ),
      );
      ctx.fillStyle = "rgba(0, 0, 0, 0.9)";
      ctx.fillRect(
        clampedLeft - outlineWidth,
        0,
        totalPauseWidth + outlineWidth * 2,
        canvas.height,
      );
      ctx.fillStyle = PAUSE_MARKER_COLOR;
      ctx.fillRect(clampedLeft, 0, barWidth, canvas.height);
      ctx.fillRect(
        clampedLeft + barWidth + gapWidth,
        0,
        barWidth,
        canvas.height,
      );
    }
  }
}
