import { libraryStorage } from "../data/libraryStorage";
import { notifyUserDataChanged } from "../data/userDataChanged.js";

// "canvas-muted" = 2D replay only, YouTube playback fully stopped, no video/audio ("Replay").
// "video-only" = Full YouTube video.
// "video-pip" = Video with mini 2D replay overlay.
// ("canvas" is deprecated and normalized to "canvas-muted").
export type VideoViewMode =
  "video-pip" | "video-only" | "canvas-muted" | "canvas";

export const GLOBAL_VIEW_MODE_STORAGE_KEY = "rmgr_video_playback_mode";

/**
 * Loads the global playback mode preference from localStorage.
 * Defaults to "canvas-muted" ("Replay").
 */
export function loadGlobalPlaybackMode(): VideoViewMode {
  if (typeof localStorage === "undefined") return "canvas-muted";
  try {
    const raw = localStorage.getItem(GLOBAL_VIEW_MODE_STORAGE_KEY);
    if (raw === "video-pip" || raw === "video-only" || raw === "canvas-muted") {
      return raw;
    }
    if (raw === "canvas") {
      return "canvas-muted";
    }
  } catch {
    // Ignore localStorage read errors
  }
  return "canvas-muted";
}

/**
 * Saves the global playback mode preference to localStorage.
 */
export function saveGlobalPlaybackMode(mode: VideoViewMode): void {
  if (typeof localStorage === "undefined") return;
  try {
    const normalized: VideoViewMode = mode === "canvas" ? "canvas-muted" : mode;
    localStorage.setItem(GLOBAL_VIEW_MODE_STORAGE_KEY, normalized);
  } catch {
    // Ignore localStorage write errors
  }
}

export interface VideoLinkData {
  videoId: string;
  url: string;
  offsetSeconds: number; // Video time (seconds) corresponding to replay frame 0
  viewMode: VideoViewMode;
  /**
   * True if a person explicitly set/confirmed this specific game's own
   * offset (nudge, typed commit, or a future "sync to current frame") - an
   * interpolation anchor. False means this offset was automatically
   * inferred from sibling anchors in the same session (see
   * recomputeInferredOffsets()) and is silently recomputed whenever those
   * change, with no confirmation needed.
   *
   * Absent (links saved before this field existed) is treated as true -
   * manual - rather than false, so an already-confirmed offset from before
   * this feature shipped is never silently overwritten. See
   * isOffsetManual().
   */
  isOffsetManual?: boolean;
}

/** True unless explicitly marked false - see VideoLinkData.isOffsetManual's own doc comment for why absent defaults to manual. */
export function isOffsetManual(data: VideoLinkData): boolean {
  return data.isOffsetManual !== false;
}

export interface ParsedYouTubeUrl {
  videoId: string;
  startSeconds: number;
}

const STORAGE_KEY_PREFIX = "rmgr_yt_link_";

/**
 * Parses a YouTube timestamp string into seconds.
 * Supports: "1h2m3s", "2m15s", "45s", "123", "1:23", "1:02:03"
 */
export function parseYouTubeTimestamp(raw: string): number {
  if (!raw) return 0;
  const trimmed = raw.trim().toLowerCase();

  // Handle standard mm:ss or hh:mm:ss format
  if (trimmed.includes(":")) {
    const parts = trimmed.split(":").map((p) => parseFloat(p) || 0);
    if (parts.length === 2) {
      return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
    }
    if (parts.length === 3) {
      return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
    }
  }

  // Handle compound formats like 1h2m3s or 90s
  const hourMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*h/);
  const minMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*m/);
  const secMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*s/);

  if (hourMatch || minMatch || secMatch) {
    const hours = hourMatch ? parseFloat(hourMatch[1] ?? "0") : 0;
    const mins = minMatch ? parseFloat(minMatch[1] ?? "0") : 0;
    const secs = secMatch ? parseFloat(secMatch[1] ?? "0") : 0;
    return hours * 3600 + mins * 60 + secs;
  }

  // Handle plain number in seconds
  const numeric = parseFloat(trimmed);
  return isNaN(numeric) ? 0 : Math.max(0, numeric);
}

/**
 * Parses a YouTube URL, extracting the video ID and any embedded start timestamp.
 * Supports:
 * - https://www.youtube.com/watch?v=VIDEO_ID&t=1m30s
 * - https://youtu.be/VIDEO_ID?t=90
 * - https://www.youtube.com/embed/VIDEO_ID?start=90
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - Plain video ID (11 characters)
 */
export function parseYouTubeUrl(input: string): ParsedYouTubeUrl | null {
  if (!input) return null;
  const trimmed = input.trim();

  // Direct 11-char ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { videoId: trimmed, startSeconds: 0 };
  }

  try {
    const url = new URL(trimmed);
    let videoId: string | null = null;
    let startSeconds = 0;

    // Check query parameters for timestamp (?t=... or ?start=...)
    const tParam = url.searchParams.get("t") || url.searchParams.get("start");
    if (tParam) {
      startSeconds = parseYouTubeTimestamp(tParam);
    }

    if (url.hostname === "youtu.be" || url.hostname === "www.youtu.be") {
      const pathPart = url.pathname.slice(1);
      if (pathPart && /^[a-zA-Z0-9_-]{11}/.test(pathPart)) {
        videoId = pathPart.slice(0, 11);
      }
    } else if (
      url.hostname.includes("youtube.com") ||
      url.hostname.includes("youtube-nocookie.com")
    ) {
      if (url.searchParams.has("v")) {
        const v = url.searchParams.get("v");
        if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) {
          videoId = v;
        }
      } else if (url.pathname.startsWith("/embed/")) {
        const embedId = url.pathname.split("/")[2];
        if (embedId && /^[a-zA-Z0-9_-]{11}/.test(embedId)) {
          videoId = embedId.slice(0, 11);
        }
      } else if (url.pathname.startsWith("/shorts/")) {
        const shortId = url.pathname.split("/")[2];
        if (shortId && /^[a-zA-Z0-9_-]{11}/.test(shortId)) {
          videoId = shortId.slice(0, 11);
        }
      }
    }

    if (videoId) {
      return { videoId, startSeconds };
    }
  } catch {
    // If URL constructor fails, attempt regex fallback
    const match = trimmed.match(
      /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i,
    );
    if (match && match[1]) {
      const tMatch = trimmed.match(/[?&](?:t|start)=([^"&?/\s]+)/i);
      const startSeconds =
        tMatch && tMatch[1] ? parseYouTubeTimestamp(tMatch[1]) : 0;
      return { videoId: match[1], startSeconds };
    }
  }

  return null;
}

/**
 * An in-game pause as the video sees it. The match video keeps running
 * through a pause while the replay's frame counter stands still, so every
 * video time from just after `frameIndex` until the pause ends shows the
 * replay held on `frameIndex`. `PauseMarker` (playbackTimeline.ts) satisfies
 * this shape.
 */
export interface VideoPauseSpan {
  /** Ongoing frame index (>= 0) the replay holds on: the last frame before the pause. */
  readonly frameIndex: number;
  /** Paused duration in emulated frames at 60 FPS. */
  readonly durationFrames: number;
}

const NO_PAUSES: readonly VideoPauseSpan[] = [];

function sortedPauses(
  pauses: readonly VideoPauseSpan[],
): readonly VideoPauseSpan[] {
  if (pauses.length < 2) return pauses;
  for (let i = 1; i < pauses.length; i++) {
    if (pauses[i]!.frameIndex < pauses[i - 1]!.frameIndex) {
      return [...pauses].sort((a, b) => a.frameIndex - b.frameIndex);
    }
  }
  return pauses;
}

/**
 * Total paused frames the video plays before replay frame `frameIndex` is
 * shown: the sum of every pause that began after an earlier frame. A pause
 * after `frameIndex` itself is not counted, since `frameIndex` is shown
 * before that pause starts.
 */
export function pausedFramesBefore(
  frameIndex: number,
  pauses: readonly VideoPauseSpan[] = NO_PAUSES,
): number {
  let total = 0;
  for (const p of pauses) {
    if (p.frameIndex < frameIndex && p.durationFrames > 0) {
      total += p.durationFrames;
    }
  }
  return total;
}

/**
 * Video frames (at 60 FPS, relative to GO) between GO and replay frame
 * `frameIndex`, including every pause the video plays through on the way.
 */
function frameToVideoFrames(
  frameIndex: number,
  pauses: readonly VideoPauseSpan[],
): number {
  return frameIndex + pausedFramesBefore(frameIndex, pauses);
}

/**
 * Returns true when `frameIndex` (e.g. a pre-GO countdown frame) falls before
 * the start of the linked YouTube video, meaning the video cannot seek any
 * earlier than `0.0s`.
 */
export function isReplayBeforeVideoStart(
  frameIndex: number,
  offsetSeconds: number,
  pauses: readonly VideoPauseSpan[] = NO_PAUSES,
): boolean {
  return offsetSeconds + frameToVideoFrames(frameIndex, pauses) / 60 < 0;
}

/**
 * Converts a replay frame index to corresponding YouTube video time in seconds.
 *
 * `offsetSeconds` is the video time of frame 0 (GO). Countdown frames
 * (negative indices) come before it; each in-game pause in `pauses` that
 * ends before `frameIndex` pushes it later by the pause's length, because
 * the video kept playing through that pause. Clamped at `0` (the video
 * cannot seek earlier than its start).
 */
export function frameToVideoTime(
  frameIndex: number,
  offsetSeconds: number,
  pauses: readonly VideoPauseSpan[] = NO_PAUSES,
): number {
  return Math.max(
    0,
    offsetSeconds + frameToVideoFrames(frameIndex, pauses) / 60,
  );
}

/**
 * Finds the in-game pause the video is playing through at `videoTime`, or
 * `null` when the video is showing live gameplay (or countdown). While a
 * pause is returned, the replay should hold on its `frameIndex`.
 */
export function getPauseAtVideoTime(
  videoTime: number,
  offsetSeconds: number,
  pauses: readonly VideoPauseSpan[] = NO_PAUSES,
): VideoPauseSpan | null {
  if (pauses.length === 0) return null;
  const videoFrames = Math.round((videoTime - offsetSeconds) * 60);
  let shift = 0;
  for (const p of sortedPauses(pauses)) {
    if (p.durationFrames <= 0) continue;
    const frame = videoFrames - shift;
    if (frame <= p.frameIndex) return null;
    if (frame <= p.frameIndex + p.durationFrames) return p;
    shift += p.durationFrames;
  }
  return null;
}

/**
 * Converts a YouTube video time in seconds to the corresponding replay frame
 * index - the inverse of `frameToVideoTime()`. Video times inside an in-game
 * pause map to the frame the pause began after (the replay holds there), and
 * times after a pause are shifted back by its length. Clamped below at
 * `minFrame` (default `0`, or `-countdownCount` when a replay has pre-GO
 * countdown frames), so a video time before the countdown starts maps to
 * the first countdown frame.
 */
export function videoTimeToFrame(
  videoTime: number,
  offsetSeconds: number,
  minFrame = 0,
  pauses: readonly VideoPauseSpan[] = NO_PAUSES,
): number {
  const videoFrames = Math.round((videoTime - offsetSeconds) * 60);
  let frame = videoFrames;
  let shift = 0;
  for (const p of sortedPauses(pauses)) {
    if (p.durationFrames <= 0) continue;
    frame = videoFrames - shift;
    if (frame <= p.frameIndex) break;
    if (frame <= p.frameIndex + p.durationFrames) {
      frame = p.frameIndex;
      break;
    }
    shift += p.durationFrames;
    frame = videoFrames - shift;
  }
  return Math.max(minFrame, frame);
}

/**
 * Formats seconds into a human-readable string (e.g. "1:23.45" or "0:00.00").
 */
export function formatVideoTime(seconds: number): string {
  const isNeg = seconds < 0;
  const absSec = Math.abs(seconds);
  const mins = Math.floor(absSec / 60);
  const secs = absSec % 60;
  const formatted = `${mins}:${secs.toFixed(2).padStart(5, "0")}`;
  return isNeg ? `-${formatted}` : formatted;
}

/**
 * Loads video link data from localStorage for a given replay ID.
 */
export function loadVideoLink(replayId: string): VideoLinkData | null {
  if (!replayId) return null;
  try {
    const raw = libraryStorage().getItem(STORAGE_KEY_PREFIX + replayId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VideoLinkData> & {
      viewMode?: string;
    };
    if (parsed && typeof parsed.videoId === "string") {
      return {
        videoId: parsed.videoId,
        url: parsed.url || `https://www.youtube.com/watch?v=${parsed.videoId}`,
        offsetSeconds:
          typeof parsed.offsetSeconds === "number" ? parsed.offsetSeconds : 0,
        viewMode: loadGlobalPlaybackMode(),
        // Preserve as-is (including absent/undefined) rather than
        // defaulting here - isOffsetManual()'s own "absent means manual"
        // logic is the single source of truth for that default.
        isOffsetManual: parsed.isOffsetManual,
      };
    }
  } catch {
    // Ignore localStorage read errors
  }
  return null;
}

/**
 * Saves video link data to localStorage for a given replay ID.
 */
export function saveVideoLink(replayId: string, data: VideoLinkData): void {
  if (!replayId || !data.videoId) return;
  try {
    if (data.viewMode) {
      saveGlobalPlaybackMode(data.viewMode);
    }
    const viewMode = loadGlobalPlaybackMode();
    libraryStorage().setItem(
      STORAGE_KEY_PREFIX + replayId,
      JSON.stringify({ ...data, viewMode }),
    );
    notifyUserDataChanged();
  } catch {
    // Ignore localStorage write errors
  }
}

/**
 * Deletes video link data from localStorage for a given replay ID.
 */
export function deleteVideoLink(replayId: string): void {
  if (!replayId) return;
  try {
    libraryStorage().removeItem(STORAGE_KEY_PREFIX + replayId);
    notifyUserDataChanged();
  } catch {
    // Ignore localStorage errors
  }
}

/**
 * Checks whether a video link exists in localStorage for a given replay ID.
 */
export function hasVideoLink(replayId: string): boolean {
  if (!replayId) return false;
  try {
    return libraryStorage().getItem(STORAGE_KEY_PREFIX + replayId) !== null;
  } catch {
    return false;
  }
}

/**
 * Moves a video link saved under an old game id to a new one - used once
 * per game when game ids switched from filename-based to
 * `gameIdFor(timestamp, frameCount)`. Never overwrites an existing link.
 */
export function migrateVideoLink(fromId: string, toId: string): void {
  if (fromId === toId || hasVideoLink(toId)) return;
  const link = loadVideoLink(fromId);
  if (!link) return;
  saveVideoLink(toId, link);
  deleteVideoLink(fromId);
}

export interface SessionGameInfo {
  readonly id: string;
  readonly recordedAt: Date;
  readonly frameCount: number;
}

/**
 * Determines whether a list of game replays was recorded in real-time.
 * A session is considered real-time if chronological games do not overlap faster
 * than their in-game durations (i.e. Game N+1 starts at or after Game N ends, allowing a 5s leeway).
 */
export function isRealtimeSession(games: readonly SessionGameInfo[]): boolean {
  if (games.length < 2) return true;

  // Sort by recordedAt timestamp
  const sorted = [...games].sort(
    (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
  );

  for (let i = 0; i < sorted.length - 1; i++) {
    const cur = sorted[i]!;
    const next = sorted[i + 1]!;
    const deltaSeconds =
      (next.recordedAt.getTime() - cur.recordedAt.getTime()) / 1000;
    const durationSeconds = cur.frameCount / 60;

    // If consecutive game starts sooner than current game duration minus 5s margin,
    // they were batch-exported faster than real-time.
    if (deltaSeconds < Math.max(1, durationSeconds - 5)) {
      return false;
    }
  }

  return true;
}

/**
 * Propagates a video link from a source game across sibling games in the same session.
 * If the session is real-time (or forceRealtimeSync is true), relative start offsets
 * are calculated based on recordedAt timestamps.
 */
export function propagateVideoLinkToSession(
  sourceGameId: string,
  linkData: VideoLinkData,
  allGames: readonly SessionGameInfo[],
  forceRealtimeSync = false,
): { updatedCount: number; isRealtime: boolean } {
  if (!sourceGameId || !linkData || allGames.length <= 1) {
    return { updatedCount: 0, isRealtime: true };
  }

  const sourceGame = allGames.find((g) => g.id === sourceGameId);
  if (!sourceGame) {
    return { updatedCount: 0, isRealtime: false };
  }

  const isRealtime = forceRealtimeSync || isRealtimeSession(allGames);
  const sourceEpochSeconds = sourceGame.recordedAt.getTime() / 1000;
  let updatedCount = 0;

  for (const game of allGames) {
    if (game.id === sourceGameId) continue;

    let offset = linkData.offsetSeconds;
    if (isRealtime) {
      const gameEpochSeconds = game.recordedAt.getTime() / 1000;
      const deltaSeconds = gameEpochSeconds - sourceEpochSeconds;
      offset = Math.max(
        0,
        Number((linkData.offsetSeconds + deltaSeconds).toFixed(2)),
      );
    }

    const siblingLinkData: VideoLinkData = {
      videoId: linkData.videoId,
      url: linkData.url,
      offsetSeconds: offset,
      viewMode: linkData.viewMode,
    };

    saveVideoLink(game.id, siblingLinkData);
    updatedCount++;
  }

  return { updatedCount, isRealtime };
}

interface OffsetAnchor {
  recordedAtSeconds: number;
  offsetSeconds: number;
}

/**
 * Recomputes offsetSeconds for every game in a session that does NOT have a
 * manually-confirmed offset (see VideoLinkData.isOffsetManual), given
 * whichever games in the session currently do - the fix for cumulative
 * 60fps-assumption drift in RMG-K's bulk-exported .rmgr timestamps (session
 * matches aren't recorded at an exactly constant frame rate, so estimating
 * every match's start time by adding elapsedFrames/60 to the session's
 * base timestamp drifts further from the truth the later a match falls in
 * the session - see docs on the .rmgr format's recordedAtEpochMillis).
 *
 * With 2+ manual anchors: piecewise-linear interpolation between the two
 * nearest anchors (by recordedAt) surrounding each inferred game - or
 * linear extrapolation from the nearest two anchors, for a game outside
 * the outermost ones. Each inferred game's own OFFSET (which corresponds
 * to ITS frame 0, per VideoLinkData's own doc comment) is solved so that
 * the game's MIDPOINT - not its frame 0 - lands exactly on the
 * interpolated line: since a single game's own recordedAt/frameCount are
 * themselves subject to the same (small, single-match-scale) 60fps
 * assumption error the whole feature exists to correct for at the
 * session scale, anchoring at the midpoint splits that residual error
 * evenly across the game rather than concentrating it at one end.
 *
 * With exactly 1 manual anchor: every inferred game just gets that
 * anchor's offset shifted by the raw recordedAt delta - the best estimate
 * available with a single data point (matches propagateVideoLinkToSession's
 * long-standing behavior).
 *
 * Silent by design - call this after ANY change to which games are manual
 * or what their manual offsets are (a fresh manual set, an edit, or
 * clearVideoOffsetOverride()), never gated behind a confirmation prompt;
 * only attachVideoToSession() (extending the *set* of linked games) asks
 * the user anything.
 */
export function recomputeInferredOffsets(
  allGames: readonly SessionGameInfo[],
  videoId: string,
  url: string,
  defaultViewMode: VideoViewMode = loadGlobalPlaybackMode(),
): { updatedCount: number } {
  const withLinks = allGames.map((game) => ({
    game,
    link: loadVideoLink(game.id),
  }));

  const anchors: OffsetAnchor[] = withLinks
    .filter(
      ({ link }) => link && link.videoId === videoId && isOffsetManual(link),
    )
    .map(({ game, link }) => ({
      recordedAtSeconds: game.recordedAt.getTime() / 1000,
      offsetSeconds: link!.offsetSeconds,
    }))
    .sort((a, b) => a.recordedAtSeconds - b.recordedAtSeconds);

  if (anchors.length === 0) return { updatedCount: 0 };

  let updatedCount = 0;
  for (const { game, link } of withLinks) {
    if (link && link.videoId === videoId && isOffsetManual(link)) continue;

    const t = game.recordedAt.getTime() / 1000;
    const halfDuration = game.frameCount / 60 / 2;
    let offsetSeconds: number;

    if (anchors.length === 1) {
      const only = anchors[0]!;
      offsetSeconds = only.offsetSeconds + (t - only.recordedAtSeconds);
    } else {
      let lo = anchors[0]!;
      let hi = anchors[anchors.length - 1]!;
      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i]!;
        const b = anchors[i + 1]!;
        if (a.recordedAtSeconds <= t && t <= b.recordedAtSeconds) {
          lo = a;
          hi = b;
          break;
        }
      }
      if (t < anchors[0]!.recordedAtSeconds) {
        lo = anchors[0]!;
        hi = anchors[1]!;
      } else if (t > anchors[anchors.length - 1]!.recordedAtSeconds) {
        lo = anchors[anchors.length - 2]!;
        hi = anchors[anchors.length - 1]!;
      }

      const span = hi.recordedAtSeconds - lo.recordedAtSeconds;
      const driftPerSecond =
        span === 0 ? 0 : (hi.offsetSeconds - lo.offsetSeconds) / span;
      const midpoint = t + halfDuration;
      const videoTimeAtMidpoint =
        lo.offsetSeconds + driftPerSecond * (midpoint - lo.recordedAtSeconds);
      offsetSeconds = videoTimeAtMidpoint - halfDuration;
    }

    offsetSeconds = Math.max(0, Number(offsetSeconds.toFixed(2)));
    saveVideoLink(game.id, {
      videoId,
      url,
      offsetSeconds,
      viewMode: link?.viewMode ?? defaultViewMode,
      isOffsetManual: false,
    });
    updatedCount++;
  }

  return { updatedCount };
}

/**
 * The one confirmation-gated video-sync action: attaches `linkData` (with
 * its offset treated as a fresh manual anchor) to `sourceGameId`, then
 * silently infers every other linked-or-unlinked game in the session via
 * recomputeInferredOffsets(). Call this from a "link this video to the
 * other N games in this session?" prompt shown when a video is newly
 * attached to a game that's part of a multi-game session - never for a
 * plain offset edit on a game whose video is already attached (that just
 * needs a silent recomputeInferredOffsets() call, no prompt).
 */
export function attachVideoToSession(
  sourceGameId: string,
  linkData: VideoLinkData,
  allGames: readonly SessionGameInfo[],
): { updatedCount: number } {
  saveVideoLink(sourceGameId, { ...linkData, isOffsetManual: true });
  if (allGames.length <= 1) return { updatedCount: 0 };
  return recomputeInferredOffsets(
    allGames,
    linkData.videoId,
    linkData.url,
    linkData.viewMode,
  );
}

/**
 * Marks a game's offset as no-longer-manual and immediately recomputes it
 * (and any other non-manual siblings) from whichever manual anchors remain
 * in the session - the "clear override" action next to a manually-set
 * offset. A no-op if the game has no link at all, or its video doesn't
 * match any other game's (nothing to infer from/into).
 */
export function clearVideoOffsetOverride(
  gameId: string,
  allGames: readonly SessionGameInfo[],
): { updatedCount: number } {
  const link = loadVideoLink(gameId);
  if (!link) return { updatedCount: 0 };
  saveVideoLink(gameId, { ...link, isOffsetManual: false });
  return recomputeInferredOffsets(
    allGames,
    link.videoId,
    link.url,
    link.viewMode,
  );
}

/**
 * Removes the video link from every OTHER game in the session that shares
 * `sourceGameId`'s linked video (a sibling linked to a *different* video is
 * left untouched) - the bulk counterpart to attachVideoToSession(), for
 * undoing a session-wide link. Does not touch sourceGameId's own link;
 * callers that want the source unlinked too should also call
 * deleteVideoLink(sourceGameId) (or YouTubeSyncController.setLinkData(null)
 * if it's the currently-loaded game).
 */
export function unlinkVideoFromSession(
  sourceGameId: string,
  allGames: readonly SessionGameInfo[],
): { updatedCount: number } {
  const sourceLink = loadVideoLink(sourceGameId);
  if (!sourceLink) return { updatedCount: 0 };

  let updatedCount = 0;
  for (const game of allGames) {
    if (game.id === sourceGameId) continue;
    const link = loadVideoLink(game.id);
    if (link && link.videoId === sourceLink.videoId) {
      deleteVideoLink(game.id);
      updatedCount++;
    }
  }
  return { updatedCount };
}

// Global declaration for YouTube IFrame API
declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string | HTMLElement,
        config: {
          videoId?: string;
          host?: string;
          playerVars?: Record<string, unknown>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: {
              data: number;
              target: YTPlayerInstance;
            }) => void;
            onError?: (event: { data: number }) => void;
          };
        },
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YTPlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  getPlaybackRate(): number;
  destroy(): void;
  getIframe(): HTMLIFrameElement;
}

/**
 * Synchronizes playback between rmgr-viewer and an embedded YouTube video.
 */
export class YouTubeSyncController {
  private player: YTPlayerInstance | null = null;
  private isApiReady = false;
  private isPlayerReady = false;
  private currentReplayId: string | null = null;
  private linkData: VideoLinkData | null = null;
  private isSyncingFromReplay = false;
  private syncFromReplayTimer: ReturnType<typeof setTimeout> | null = null;
  private isSyncingFromVideo = false;
  private videoHeldBeforeStart = false;
  /**
   * The in-game pause the video is currently playing through while this
   * controller holds the replay (paused) on the pause's frame, or `null`.
   * Released - replay resumed - once the video plays past the pause.
   */
  private replayHeldForPause: VideoPauseSpan | null = null;
  private syncIntervalHandle: number | null = null;
  private lastPolledVideoTime = -1;

  private beginSyncFromReplay(durationMs = 300): void {
    this.isSyncingFromReplay = true;
    if (this.syncFromReplayTimer !== null) {
      clearTimeout(this.syncFromReplayTimer);
    }
    this.syncFromReplayTimer = setTimeout(() => {
      this.syncFromReplayTimer = null;
      this.isSyncingFromReplay = false;
    }, durationMs);
  }

  constructor(
    private readonly containerId: string,
    private readonly getCurrentReplayFrame: () => number,
    private readonly onFrameSeekRequest: (frameIndex: number) => void,
    private readonly onPlayStateChangeRequest: (playing: boolean) => void,
    private readonly onViewModeChange: (mode: VideoViewMode) => void,
    private readonly onLinkDataChange: (data: VideoLinkData | null) => void,
    private readonly getMinReplayFrame: () => number = () => 0,
    private readonly getPauseSpans: () => readonly VideoPauseSpan[] = () =>
      NO_PAUSES,
  ) {
    this.ensureYouTubeApiLoaded();
  }

  /**
   * The video is playing through in-game pause `pause`: seek the replay to
   * the pause's frame and stop it there while the video keeps running. The
   * replay itself has no paused frames to play, so without this it would
   * run ahead of the video by the pause's length.
   */
  private holdReplayForPause(
    pause: VideoPauseSpan,
    currentFrame: number,
  ): void {
    if (
      this.replayHeldForPause === pause &&
      currentFrame === pause.frameIndex
    ) {
      return;
    }
    this.replayHeldForPause = pause;
    this.isSyncingFromVideo = true;
    if (currentFrame !== pause.frameIndex) {
      this.onFrameSeekRequest(pause.frameIndex);
    }
    this.onPlayStateChangeRequest(false);
    setTimeout(() => {
      this.isSyncingFromVideo = false;
    }, 150);
  }

  /** The video played past the held pause: resume the replay at `frameIndex`. */
  private releasePauseHold(frameIndex: number): void {
    this.replayHeldForPause = null;
    this.isSyncingFromVideo = true;
    this.onFrameSeekRequest(frameIndex);
    this.onPlayStateChangeRequest(true);
    setTimeout(() => {
      this.isSyncingFromVideo = false;
    }, 150);
  }

  private ensureYouTubeApiLoaded(): void {
    if (typeof window === "undefined") {
      return;
    }

    if (window.YT && window.YT.Player) {
      this.isApiReady = true;
      return;
    }

    if (
      typeof document !== "undefined" &&
      !document.getElementById("yt-iframe-api-script")
    ) {
      const tag = document.createElement("script");
      tag.id = "yt-iframe-api-script";
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName("script")[0];
      if (firstScriptTag && firstScriptTag.parentNode) {
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
      } else if (document.head) {
        document.head.appendChild(tag);
      }
    }

    const prevOnReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      this.isApiReady = true;
      if (prevOnReady) prevOnReady();
      if (this.linkData) {
        this.createOrUpdatePlayer();
      }
    };
  }

  public setReplay(replayId: string | null): void {
    this.currentReplayId = replayId;
    if (!replayId) {
      this.unloadVideo();
      return;
    }

    const saved = loadVideoLink(replayId);
    if (saved) {
      const preferredMode = loadGlobalPlaybackMode();
      this.setLinkData({ ...saved, viewMode: preferredMode }, false);
    } else {
      this.unloadVideo();
    }
  }

  public getLinkData(): VideoLinkData | null {
    return this.linkData;
  }

  /**
   * Returns true if a YouTube video is currently linked and active
   * (in "video-pip", "video-only", or "canvas" with audio mode, i.e. not "canvas-muted").
   */
  public hasActiveVideo(): boolean {
    return this.linkData !== null && this.linkData.viewMode !== "canvas-muted";
  }

  public setLinkData(data: VideoLinkData | null, persist = true): void {
    if (data) {
      const normalized: VideoViewMode =
        data.viewMode === "canvas" ? "canvas-muted" : data.viewMode;
      this.linkData = { ...data, viewMode: normalized };
      if (persist) {
        saveGlobalPlaybackMode(normalized);
      }
    } else {
      this.linkData = null;
    }

    if (persist && this.currentReplayId) {
      if (this.linkData) {
        saveVideoLink(this.currentReplayId, this.linkData);
      } else {
        deleteVideoLink(this.currentReplayId);
      }
    }

    this.onLinkDataChange(this.linkData);

    if (this.linkData) {
      this.onViewModeChange(this.linkData.viewMode);
      // Replay 🔇 means YouTube shouldn't be involved at all, not just
      // silent/paused - no iframe, no async postMessage traffic, nothing
      // that can race with or "correct" the replay's own playback. See
      // createOrUpdatePlayer()'s own guard for the other half of this.
      if (this.linkData.viewMode === "canvas-muted") {
        this.destroyPlayer();
      } else {
        this.createOrUpdatePlayer();
      }
    } else {
      this.onViewModeChange("canvas-muted");
      this.destroyPlayer();
    }
  }

  public setViewMode(mode: VideoViewMode): void {
    const normalized: VideoViewMode = mode === "canvas" ? "canvas-muted" : mode;
    saveGlobalPlaybackMode(normalized);
    if (!this.linkData) return;
    this.linkData = { ...this.linkData, viewMode: normalized };
    if (this.currentReplayId) {
      saveVideoLink(this.currentReplayId, this.linkData);
    }
    if (normalized === "canvas-muted") {
      // Leaving any video-involved mode for Replay: tear the player
      // down entirely rather than just pausing it - see createOrUpdatePlayer()'s
      // doc comment for why "paused but still there" isn't good enough.
      this.destroyPlayer();
    } else if (!this.player) {
      // Coming FROM Replay (no player exists yet) into a video-involved
      // mode - create it now, lazily.
      this.createOrUpdatePlayer();
    }
    this.onViewModeChange(normalized);
    this.onLinkDataChange(this.linkData);
  }

  public nudgeOffset(deltaSeconds: number, currentReplayFrame: number): void {
    if (!this.linkData) return;
    const newOffset = Number(
      (this.linkData.offsetSeconds + deltaSeconds).toFixed(3),
    );
    this.linkData = {
      ...this.linkData,
      offsetSeconds: newOffset,
      isOffsetManual: true,
    };
    if (this.currentReplayId) {
      saveVideoLink(this.currentReplayId, this.linkData);
    }
    this.onLinkDataChange(this.linkData);
    this.seekVideoToFrame(currentReplayFrame);
  }

  public setOffsetSeconds(
    offsetSeconds: number,
    currentReplayFrame: number,
  ): void {
    if (!this.linkData) return;
    const newOffset = Number(offsetSeconds.toFixed(3));
    this.linkData = {
      ...this.linkData,
      offsetSeconds: newOffset,
      isOffsetManual: true,
    };
    if (this.currentReplayId) {
      saveVideoLink(this.currentReplayId, this.linkData);
    }
    this.onLinkDataChange(this.linkData);
    this.seekVideoToFrame(currentReplayFrame);
  }

  public syncCurrentFrame(currentReplayFrame: number): void {
    if (!this.linkData || !this.player || !this.isPlayerReady) return;
    try {
      const currentVideoTime = this.player.getCurrentTime();
      const replayTime =
        (currentReplayFrame +
          pausedFramesBefore(currentReplayFrame, this.getPauseSpans())) /
        60;
      const newOffset = Number((currentVideoTime - replayTime).toFixed(3));
      this.linkData = {
        ...this.linkData,
        offsetSeconds: newOffset,
        isOffsetManual: true,
      };
      if (this.currentReplayId) {
        saveVideoLink(this.currentReplayId, this.linkData);
      }
      this.onLinkDataChange(this.linkData);
    } catch {
      // Ignore player get time errors
    }
  }

  public onReplayFrameChange(
    frameIndex: number,
    playing: boolean,
    reason: "jump" | "tick",
  ): void {
    if (
      !this.linkData ||
      !this.player ||
      !this.isPlayerReady ||
      this.isSyncingFromVideo
    )
      return;

    const targetTime = frameToVideoTime(
      frameIndex,
      this.linkData.offsetSeconds,
      this.getPauseSpans(),
    );
    const beforeVideoStart = isReplayBeforeVideoStart(
      frameIndex,
      this.linkData.offsetSeconds,
      this.getPauseSpans(),
    );

    if (reason === "jump") {
      this.replayHeldForPause = null;
      // No "canvas-muted" branch needed here - createOrUpdatePlayer() never
      // creates a player at all in that mode (see its own doc comment), so
      // this.player is only ever non-null when a video-involved mode owns it.
      this.beginSyncFromReplay();
      try {
        // Already partway through the in-game pause that holds on this
        // frame (e.g. play/pause pressed while held): stay put rather than
        // restarting the pause from its beginning.
        const inThisPause =
          getPauseAtVideoTime(
            this.player.getCurrentTime(),
            this.linkData.offsetSeconds,
            this.getPauseSpans(),
          )?.frameIndex === frameIndex;
        if (!inThisPause) {
          this.player.seekTo(targetTime, true);
        }
        if (playing && !beforeVideoStart) {
          this.videoHeldBeforeStart = false;
          this.player.playVideo();
        } else {
          this.videoHeldBeforeStart = playing && beforeVideoStart;
          this.player.pauseVideo();
        }
      } catch {
        // Player not ready
      }
    } else if (this.videoHeldBeforeStart && playing && !beforeVideoStart) {
      // Replay finished counting down to the video's 0.0s mark; start the video now.
      this.videoHeldBeforeStart = false;
      this.beginSyncFromReplay();
      try {
        this.player.seekTo(targetTime, true);
        this.player.playVideo();
      } catch {
        // Player not ready
      }
    }
  }

  public onPlaybackSpeedChange(speed: number): void {
    if (!this.player || !this.isPlayerReady) return;
    try {
      this.player.setPlaybackRate(speed);
    } catch {
      // Ignore
    }
  }

  public onReplayPlayStateChange(playing: boolean, currentFrame: number): void {
    if (
      !this.linkData ||
      !this.player ||
      !this.isPlayerReady ||
      this.isSyncingFromVideo
    )
      return;

    // No "canvas-muted" branch needed here - createOrUpdatePlayer() never
    // creates a player at all in that mode (see its own doc comment), so
    // this.player is only ever non-null when a video-involved mode owns it.
    this.beginSyncFromReplay();
    try {
      const beforeVideoStart = isReplayBeforeVideoStart(
        currentFrame,
        this.linkData.offsetSeconds,
        this.getPauseSpans(),
      );
      if (playing && !beforeVideoStart) {
        this.videoHeldBeforeStart = false;
        const targetTime = frameToVideoTime(
          currentFrame,
          this.linkData.offsetSeconds,
          this.getPauseSpans(),
        );
        const currentTime = this.player.getCurrentTime();
        if (Math.abs(currentTime - targetTime) > 0.3) {
          this.player.seekTo(targetTime, true);
        }
        this.player.playVideo();
      } else {
        this.videoHeldBeforeStart = playing && beforeVideoStart;
        if (beforeVideoStart) {
          this.player.seekTo(0, true);
        }
        this.player.pauseVideo();
      }
    } catch {
      // Ignore
    }
  }

  private seekVideoToFrame(frameIndex: number): void {
    if (!this.linkData || !this.player || !this.isPlayerReady) return;
    const targetTime = frameToVideoTime(
      frameIndex,
      this.linkData.offsetSeconds,
      this.getPauseSpans(),
    );
    try {
      this.player.seekTo(targetTime, true);
    } catch {
      // Ignore
    }
  }

  private createOrUpdatePlayer(): void {
    if (!this.linkData) return;
    // Replay 🔇 means YouTube shouldn't be involved at all - no iframe, no
    // async postMessage traffic to race with the replay's own playback.
    // Redundant with setLinkData()/setViewMode()'s own guards, but this is
    // also reachable from the global onYouTubeIframeAPIReady callback,
    // which can fire well after either of those ran.
    if (this.linkData.viewMode === "canvas-muted") return;
    if (typeof window !== "undefined" && window.YT && window.YT.Player) {
      this.isApiReady = true;
    }
    if (
      !this.isApiReady ||
      typeof window === "undefined" ||
      !window.YT ||
      !window.YT.Player
    ) {
      return;
    }

    if (this.player) {
      this.destroyPlayer();
    }

    if (typeof document === "undefined") return;
    const container = document.getElementById(this.containerId);
    if (!container) return;

    // Clear previous children and create element for player
    container.innerHTML = `<div id="${this.containerId}_yt"></div>`;

    const origin =
      typeof window !== "undefined" &&
      (window.location.protocol === "http:" ||
        window.location.protocol === "https:")
        ? window.location.origin
        : undefined;

    this.player = new window.YT.Player(`${this.containerId}_yt`, {
      videoId: this.linkData.videoId,
      host: "https://www.youtube-nocookie.com",
      playerVars: {
        autoplay: 0,
        controls: 1,
        disablekb: 0,
        enablejsapi: 1,
        modestbranding: 1,
        rel: 0,
        origin,
        start: Math.max(
          0,
          Math.floor(
            frameToVideoTime(
              this.getCurrentReplayFrame(),
              this.linkData.offsetSeconds,
              this.getPauseSpans(),
            ),
          ),
        ),
      },
      events: {
        onReady: () => {
          this.isPlayerReady = true;
          // The player just loaded sitting at its `start:` param (this
          // game's own frame-0 video time) - any seek attempted before now
          // (e.g. onReplayFrameChange() firing while a playlist clip
          // seeks straight to a mid-game frame) was silently dropped,
          // since it requires isPlayerReady. Without this resync, the
          // player's next state-change event reads back that stale
          // frame-0 position and "corrects" the replay to match it -
          // yanking a correctly-seeked playlist clip back to frame 0 a
          // moment after it started. Catch up to wherever the replay
          // actually is right now before that can happen.
          this.beginSyncFromReplay();
          try {
            if (this.linkData) {
              const targetTime = frameToVideoTime(
                this.getCurrentReplayFrame(),
                this.linkData.offsetSeconds,
                this.getPauseSpans(),
              );
              this.player?.seekTo(targetTime, true);
            }
          } catch {
            // Player not ready
          }
          this.startSyncLoop();
        },
        onStateChange: (event) => {
          this.handlePlayerStateChange(event.data);
        },
        onError: (event) => {
          console.warn("YouTube Player error:", event.data);
        },
      },
    });
  }

  private handlePlayerStateChange(state: number): void {
    if (
      typeof window === "undefined" ||
      !window.YT ||
      this.isSyncingFromReplay
    ) {
      return;
    }

    if (state === window.YT.PlayerState.PLAYING) {
      this.isSyncingFromVideo = true;
      // Video started inside an in-game pause: hold the replay on the
      // pause's frame instead of playing it.
      let heldPause: VideoPauseSpan | null = null;
      if (this.player && this.linkData && this.isPlayerReady) {
        try {
          const videoTime = this.player.getCurrentTime();
          const currentFrame = this.getCurrentReplayFrame();
          if (
            isReplayBeforeVideoStart(
              currentFrame,
              this.linkData.offsetSeconds,
              this.getPauseSpans(),
            ) &&
            videoTime <= 0.05
          ) {
            // Replay is in countdown before video 0.0s; hold video at 0.0s
            // instead of snapping the replay forward to GO.
            this.videoHeldBeforeStart = true;
            this.beginSyncFromReplay();
            this.player.pauseVideo();
          } else {
            this.videoHeldBeforeStart = false;
            heldPause = getPauseAtVideoTime(
              videoTime,
              this.linkData.offsetSeconds,
              this.getPauseSpans(),
            );
            const targetFrame = videoTimeToFrame(
              videoTime,
              this.linkData.offsetSeconds,
              this.getMinReplayFrame(),
              this.getPauseSpans(),
            );
            if (
              heldPause
                ? currentFrame !== targetFrame
                : Math.abs(currentFrame - targetFrame) > 15
            ) {
              this.onFrameSeekRequest(targetFrame);
            }
          }
        } catch {
          // Ignore
        }
      }
      this.replayHeldForPause = heldPause;
      this.onPlayStateChangeRequest(heldPause === null);
      setTimeout(() => {
        this.isSyncingFromVideo = false;
      }, 300);
    } else if (
      state === window.YT.PlayerState.PAUSED ||
      state === window.YT.PlayerState.ENDED
    ) {
      if (
        state === window.YT.PlayerState.PAUSED &&
        this.videoHeldBeforeStart &&
        this.player &&
        this.linkData &&
        this.isPlayerReady
      ) {
        try {
          const videoTime = this.player.getCurrentTime();
          const currentFrame = this.getCurrentReplayFrame();
          if (
            isReplayBeforeVideoStart(
              currentFrame,
              this.linkData.offsetSeconds,
              this.getPauseSpans(),
            ) &&
            videoTime <= 0.05
          ) {
            // Delayed PAUSED echo from our own pre-video-start hold: ignore it
            // so a slow YouTube iframe event never stops countdown playback.
            return;
          }
        } catch {
          // Ignore
        }
      }
      this.isSyncingFromVideo = true;
      this.videoHeldBeforeStart = false;
      this.replayHeldForPause = null;
      if (this.player && this.linkData && this.isPlayerReady) {
        try {
          const videoTime = this.player.getCurrentTime();
          const currentFrame = this.getCurrentReplayFrame();
          if (!(
            isReplayBeforeVideoStart(
              currentFrame,
              this.linkData.offsetSeconds,
              this.getPauseSpans(),
            ) && videoTime <= 0.05
          )) {
            const targetFrame = videoTimeToFrame(
              videoTime,
              this.linkData.offsetSeconds,
              this.getMinReplayFrame(),
              this.getPauseSpans(),
            );
            this.onFrameSeekRequest(targetFrame);
          }
        } catch {
          // Ignore
        }
      }
      this.onPlayStateChangeRequest(false);
      setTimeout(() => {
        this.isSyncingFromVideo = false;
      }, 300);
    }
  }

  private startSyncLoop(): void {
    this.stopSyncLoop();
    this.syncIntervalHandle = window.setInterval(() => {
      if (
        !this.player ||
        !this.linkData ||
        !this.isPlayerReady ||
        this.isSyncingFromReplay
      ) {
        return;
      }
      try {
        const state = this.player.getPlayerState();
        const videoTime = this.player.getCurrentTime();
        const currentReplayFrame = this.getCurrentReplayFrame();
        if (
          isReplayBeforeVideoStart(
            currentReplayFrame,
            this.linkData.offsetSeconds,
            this.getPauseSpans(),
          ) &&
          videoTime <= 0.05
        ) {
          // Video is pinned at 0.0s while the replay is still in pre-video
          // countdown; don't snap the replay forward.
          this.lastPolledVideoTime = videoTime;
          return;
        }
        const expectedReplayFrame = videoTimeToFrame(
          videoTime,
          this.linkData.offsetSeconds,
          this.getMinReplayFrame(),
          this.getPauseSpans(),
        );
        const frameDiff = Math.abs(currentReplayFrame - expectedReplayFrame);
        const videoPause = getPauseAtVideoTime(
          videoTime,
          this.linkData.offsetSeconds,
          this.getPauseSpans(),
        );

        if (
          window.YT &&
          state === window.YT.PlayerState.PLAYING &&
          videoPause
        ) {
          // The video is playing through an in-game pause; the replay has
          // no paused frames, so hold it on the pause's frame.
          this.holdReplayForPause(videoPause, currentReplayFrame);
        } else if (
          window.YT &&
          state === window.YT.PlayerState.PLAYING &&
          this.replayHeldForPause
        ) {
          // The video just played past the held pause: resume the replay.
          this.releasePauseHold(expectedReplayFrame);
        } else if (window.YT && state === window.YT.PlayerState.PLAYING) {
          // While playing, only resync if drift is significant (> 25 frames / ~0.42s)
          // such as when the video player buffered or user scrubbed the video.
          // This avoids YouTube's coarse ~250ms polling from jittering smooth 60fps playback.
          if (frameDiff > 25) {
            this.isSyncingFromVideo = true;
            this.onFrameSeekRequest(expectedReplayFrame);
            setTimeout(() => {
              this.isSyncingFromVideo = false;
            }, 150);
          }
        } else if (
          window.YT &&
          (state === window.YT.PlayerState.PAUSED ||
            state === window.YT.PlayerState.CUED ||
            state === window.YT.PlayerState.UNSTARTED)
        ) {
          // When video is paused, if user scrubs the YouTube progress bar, update replay
          if (
            Math.abs(videoTime - this.lastPolledVideoTime) > 0.05 &&
            frameDiff > 2
          ) {
            this.isSyncingFromVideo = true;
            this.onFrameSeekRequest(expectedReplayFrame);
            setTimeout(() => {
              this.isSyncingFromVideo = false;
            }, 100);
          }
        }

        this.lastPolledVideoTime = videoTime;
      } catch {
        // Ignore errors during video poll
      }
    }, 150);
  }

  private stopSyncLoop(): void {
    if (this.syncIntervalHandle !== null) {
      window.clearInterval(this.syncIntervalHandle);
      this.syncIntervalHandle = null;
    }
  }

  public unloadVideo(): void {
    this.linkData = null;
    this.stopSyncLoop();
    this.destroyPlayer();
    this.onLinkDataChange(null);
    this.onViewModeChange("canvas-muted");
  }

  public destroy(): void {
    this.unloadVideo();
  }

  private destroyPlayer(): void {
    this.stopSyncLoop();
    if (this.syncFromReplayTimer !== null) {
      clearTimeout(this.syncFromReplayTimer);
      this.syncFromReplayTimer = null;
    }
    this.isSyncingFromReplay = false;
    this.isPlayerReady = false;
    this.videoHeldBeforeStart = false;
    this.replayHeldForPause = null;
    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // Ignore
      }
      this.player = null;
    }
    if (typeof document !== "undefined") {
      const container = document.getElementById(this.containerId);
      if (container) {
        container.innerHTML = "";
      }
    }
  }
}
