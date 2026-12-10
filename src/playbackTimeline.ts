import type { Frame, PauseSpan, PortIndex, Replay } from "@hopskipnfall/rmgr";
import { PORT_LABELS } from "./players.js";

/** A pause occurring immediately after ongoing match frame `frameIndex`. */
export interface PauseMarker {
  /** 0-based index into `replay.frames` immediately before the pause. */
  readonly frameIndex: number;
  /** Recorded `PauseSpan.afterFrame` frame number. */
  readonly afterFrame: number;
  /** Controller port (0-3) that initiated and controls this pause. */
  readonly pausingPort: PortIndex;
  /** Paused duration in emulated frames (`span.frames.length`). */
  readonly durationFrames: number;
  /** Paused duration in seconds at 60 FPS. */
  readonly durationSeconds: number;
}

/**
 * Signed playback index bounds for a replay.
 *
 * Countdown frames occupy negative indices `[-countdownCount, -1]`, and
 * ongoing match frames occupy `[0, ongoingCount - 1]`. Frame `0` is always
 * "GO", matching every ongoing-frame reference across the app.
 */
export interface PlaybackTimelineBounds {
  readonly minIndex: number;
  readonly maxIndex: number;
  /** Initial resting position on replay load: `0` (GO) whenever ongoing frames exist, else `minIndex`. */
  readonly initialIndex: number;
  readonly countdownCount: number;
  readonly ongoingCount: number;
  readonly totalCount: number;
}

/** How long (in ongoing frames @ 60 FPS) to keep the pause indicator visible while playing past a pause. */
export const PAUSE_BANNER_DURATION_FRAMES = 90;

export function getPlaybackTimelineBounds(
  replay: Replay,
): PlaybackTimelineBounds {
  const countdownCount = replay.countdownFrames?.length ?? 0;
  const ongoingCount = replay.frames.length;
  const totalCount = countdownCount + ongoingCount;
  const minIndex = countdownCount > 0 ? -countdownCount : 0;
  const maxIndex =
    ongoingCount > 0 ? ongoingCount - 1 : countdownCount > 0 ? -1 : 0;
  const initialIndex = ongoingCount > 0 ? 0 : minIndex;
  return {
    minIndex,
    maxIndex,
    initialIndex,
    countdownCount,
    ongoingCount,
    totalCount,
  };
}

/**
 * Resolves a signed playback index to its `Frame`:
 * - `index < 0` indexes `replay.countdownFrames` counting back from `-1`
 * - `index >= 0` indexes `replay.frames` directly
 */
export function getPlaybackFrame(
  replay: Replay,
  index: number,
): Frame | undefined {
  if (index < 0) {
    const countdown = replay.countdownFrames;
    if (!countdown || countdown.length === 0) return undefined;
    const arrayIdx = countdown.length + index;
    return arrayIdx >= 0 && arrayIdx < countdown.length
      ? countdown[arrayIdx]
      : undefined;
  }
  return replay.frames[index];
}

/** Returns the recorded signed frame number for a signed playback index. */
export function getDisplayFrameNumber(replay: Replay, index: number): number {
  return getPlaybackFrame(replay, index)?.frame ?? index;
}

/** Formats a non-negative frame count as match clock `M:SS.cc`, e.g. `"0:00.00"`. */
export function formatElapsed(frameNumber: number): string {
  const totalSeconds = frameNumber / 60;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toFixed(2).padStart(5, "0")}`;
}

/**
 * Formats a signed match-relative frame number as elapsed time:
 * - `frameNumber < 0`: countdown seconds before GO, e.g. `"-3.00s"`
 * - `frameNumber >= 0`: match clock `M:SS.cc`, e.g. `"0:00.00"`
 */
export function formatSignedElapsed(frameNumber: number): string {
  if (frameNumber < 0) {
    const absSeconds = Math.abs(frameNumber) / 60;
    return `-${absSeconds.toFixed(2)}s`;
  }
  return formatElapsed(frameNumber);
}

/** Formats the footer `#frameLabel` text for both countdown and ongoing frames. */
export function formatPlaybackFrameLabel(
  replay: Replay,
  index: number,
): string {
  const ongoingCount = replay.frames.length;
  if (index < 0) {
    const displayFrame = getDisplayFrameNumber(replay, index);
    const elapsed = formatSignedElapsed(displayFrame);
    if (ongoingCount === 0) {
      return `Frame ${displayFrame} (${elapsed})`;
    }
    return `Frame ${displayFrame} / ${ongoingCount - 1} (${elapsed})`;
  }
  const elapsed = formatSignedElapsed(index);
  return `Frame ${index} / ${Math.max(0, ongoingCount - 1)} (${elapsed})`;
}

/** Formats the scrubber hover/drag tooltip frame label. */
export function formatScrubberPreviewLabel(
  replay: Replay,
  index: number,
): string {
  if (index < 0) {
    const displayFrame = getDisplayFrameNumber(replay, index);
    return `${formatSignedElapsed(displayFrame)} (Frame ${displayFrame})`;
  }
  return `${formatSignedElapsed(index)} (Frame ${index})`;
}

function resolveOngoingFrameIndex(
  frames: readonly Frame[],
  targetFrameNumber: number,
): number {
  if (frames.length === 0) return targetFrameNumber;
  if (
    targetFrameNumber >= 0 &&
    targetFrameNumber < frames.length &&
    frames[targetFrameNumber]?.frame === targetFrameNumber
  ) {
    return targetFrameNumber;
  }
  // Binary search in ascending-sorted ongoing frames
  let lo = 0;
  let hi = frames.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const fNum = frames[mid]!.frame;
    if (fNum === targetFrameNumber) return mid;
    if (fNum < targetFrameNumber) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

/** Extracts timeline pause markers from `replay.pauses` (empty for v3 files or pause-free matches). */
export function extractPauseMarkers(replay: Replay): PauseMarker[] {
  const pauses: readonly PauseSpan[] | undefined = replay.pauses;
  if (!pauses || pauses.length === 0) return [];

  const markers: PauseMarker[] = [];
  for (const span of pauses) {
    const durationFrames = span.frames.length;
    if (durationFrames <= 0) continue;
    const frameIndex = resolveOngoingFrameIndex(replay.frames, span.afterFrame);
    markers.push({
      frameIndex,
      afterFrame: span.afterFrame,
      pausingPort: span.pausingPort,
      durationFrames,
      durationSeconds: durationFrames / 60,
    });
  }
  return markers;
}

/**
 * Returns the closest pause marker within `toleranceFrames` of `frameIndex`,
 * or `null` if none is within range.
 */
export function findPauseNearFrame(
  pauseMarkers: readonly PauseMarker[],
  frameIndex: number,
  toleranceFrames: number,
): PauseMarker | null {
  if (pauseMarkers.length === 0 || toleranceFrames < 0) return null;
  let closest: PauseMarker | null = null;
  let closestDist = Infinity;
  for (const marker of pauseMarkers) {
    const dist = Math.abs(marker.frameIndex - frameIndex);
    if (dist <= toleranceFrames && dist < closestDist) {
      closest = marker;
      closestDist = dist;
    }
  }
  return closest;
}

/**
 * Returns the pause marker that should be surfaced on the HUD at `frameIndex`:
 * - When paused/stepping: only when standing directly on `marker.frameIndex`.
 * - When playing: for `PAUSE_BANNER_DURATION_FRAMES` after crossing `marker.frameIndex`
 *   so the user sees that a pause happened even at 1x/2x playback.
 */
export function getActivePauseForDisplay(
  pauseMarkers: readonly PauseMarker[],
  frameIndex: number,
  isPlaying: boolean,
): PauseMarker | null {
  if (pauseMarkers.length === 0 || frameIndex < 0) return null;
  if (!isPlaying) {
    for (const marker of pauseMarkers) {
      if (marker.frameIndex === frameIndex) return marker;
    }
    return null;
  }
  let active: PauseMarker | null = null;
  for (const marker of pauseMarkers) {
    if (
      frameIndex >= marker.frameIndex &&
      frameIndex < marker.frameIndex + PAUSE_BANNER_DURATION_FRAMES
    ) {
      active = marker;
    }
  }
  return active;
}

/** Formats the pausing player label (e.g. "Alice (P1)" or "P1"). */
export function formatPausingPlayer(
  replay: Replay,
  pausingPort: PortIndex,
): string {
  const portLabel = PORT_LABELS[pausingPort];
  const name = replay.matchStart.playerNames[pausingPort]?.trim();
  return name ? `${name} (${portLabel})` : portLabel;
}
