import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  parseYouTubeTimestamp,
  parseYouTubeUrl,
  frameToVideoTime,
  videoTimeToFrame,
  isReplayBeforeVideoStart,
  getPauseAtVideoTime,
  pausedFramesBefore,
  formatVideoTime,
  loadVideoLink,
  saveVideoLink,
  deleteVideoLink,
  hasVideoLink,
  isRealtimeSession,
  propagateVideoLinkToSession,
  isOffsetManual,
  recomputeInferredOffsets,
  attachVideoToSession,
  clearVideoOffsetOverride,
  unlinkVideoFromSession,
  YouTubeSyncController,
  loadGlobalPlaybackMode,
  saveGlobalPlaybackMode,
  GLOBAL_VIEW_MODE_STORAGE_KEY,
  type VideoLinkData,
  type VideoViewMode,
  type SessionGameInfo,
  type VideoPauseSpan,
} from "./youtubeSync.js";

describe("parseYouTubeTimestamp", () => {
  it("parses plain seconds", () => {
    expect(parseYouTubeTimestamp("90")).toBe(90);
    expect(parseYouTubeTimestamp("45.5")).toBe(45.5);
  });

  it("parses mm:ss and hh:mm:ss timestamps", () => {
    expect(parseYouTubeTimestamp("1:30")).toBe(90);
    expect(parseYouTubeTimestamp("01:02:03")).toBe(3723);
  });

  it("parses compound h/m/s strings", () => {
    expect(parseYouTubeTimestamp("1h2m3s")).toBe(3723);
    expect(parseYouTubeTimestamp("2m15s")).toBe(135);
    expect(parseYouTubeTimestamp("45s")).toBe(45);
  });

  it("handles empty or invalid inputs gracefully", () => {
    expect(parseYouTubeTimestamp("")).toBe(0);
    expect(parseYouTubeTimestamp("invalid")).toBe(0);
  });
});

describe("parseYouTubeUrl", () => {
  it("parses standard watch URLs with video IDs and timestamps", () => {
    const res = parseYouTubeUrl(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s",
    );
    expect(res).not.toBeNull();
    expect(res?.videoId).toBe("dQw4w9WgXcQ");
    expect(res?.startSeconds).toBe(90);
  });

  it("parses youtu.be shortlinks", () => {
    const res = parseYouTubeUrl("https://youtu.be/dQw4w9WgXcQ?t=45");
    expect(res).not.toBeNull();
    expect(res?.videoId).toBe("dQw4w9WgXcQ");
    expect(res?.startSeconds).toBe(45);
  });

  it("parses embed URLs with start parameter", () => {
    const res = parseYouTubeUrl(
      "https://www.youtube.com/embed/dQw4w9WgXcQ?start=120",
    );
    expect(res).not.toBeNull();
    expect(res?.videoId).toBe("dQw4w9WgXcQ");
    expect(res?.startSeconds).toBe(120);
  });

  it("parses shorts URLs", () => {
    const res = parseYouTubeUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ");
    expect(res).not.toBeNull();
    expect(res?.videoId).toBe("dQw4w9WgXcQ");
    expect(res?.startSeconds).toBe(0);
  });

  it("parses raw 11-character video IDs", () => {
    const res = parseYouTubeUrl("dQw4w9WgXcQ");
    expect(res).not.toBeNull();
    expect(res?.videoId).toBe("dQw4w9WgXcQ");
    expect(res?.startSeconds).toBe(0);
  });

  it("returns null for invalid inputs", () => {
    expect(parseYouTubeUrl("")).toBeNull();
    expect(parseYouTubeUrl("https://google.com")).toBeNull();
    expect(parseYouTubeUrl("not-a-video-id")).toBeNull();
  });
});

describe("frameToVideoTime & videoTimeToFrame", () => {
  it("converts replay frames to video seconds correctly", () => {
    // Frame 0 at 10s offset -> 10.0s
    expect(frameToVideoTime(0, 10)).toBe(10);
    // Frame 60 (1s) at 10s offset -> 11.0s
    expect(frameToVideoTime(60, 10)).toBe(11);
    // Negative offset clamped to 0
    expect(frameToVideoTime(0, -5)).toBe(0);
  });

  it("converts video seconds to replay frames correctly", () => {
    // 10s video time at 10s offset -> Frame 0
    expect(videoTimeToFrame(10, 10)).toBe(0);
    // 11s video time at 10s offset -> Frame 60
    expect(videoTimeToFrame(11, 10)).toBe(60);
    // Before offset clamped to frame 0
    expect(videoTimeToFrame(5, 10)).toBe(0);
  });
});

describe("pause-aware frame <-> video time mapping", () => {
  // Pause of 120 frames (2s) after frame 600, and 30 frames after frame 1200.
  const pauses: VideoPauseSpan[] = [
    { frameIndex: 600, durationFrames: 120 },
    { frameIndex: 1200, durationFrames: 30 },
  ];

  it("matches the linear mapping when there are no pauses", () => {
    for (const frame of [0, 1, 599, 600, 601, 5000]) {
      expect(frameToVideoTime(frame, 10, [])).toBe(frameToVideoTime(frame, 10));
      const t = frameToVideoTime(frame, 10);
      expect(videoTimeToFrame(t, 10, 0, [])).toBe(videoTimeToFrame(t, 10));
    }
    expect(getPauseAtVideoTime(20, 10, [])).toBeNull();
  });

  it("delays frames after one pause by its length and holds on the pause frame", () => {
    const one = [pauses[0]!];
    // Up to and including the pause frame: unchanged.
    expect(frameToVideoTime(600, 10, one)).toBe(20);
    // First frame after the pause: 120 frames (2s) later than linear.
    expect(frameToVideoTime(601, 10, one)).toBeCloseTo(10 + (601 + 120) / 60);
    expect(frameToVideoTime(660, 10, one)).toBeCloseTo(23);

    // While the video plays through the pause, the replay holds on 600.
    expect(videoTimeToFrame(20, 10, 0, one)).toBe(600);
    expect(videoTimeToFrame(20 + 1 / 60, 10, 0, one)).toBe(600);
    expect(videoTimeToFrame(21, 10, 0, one)).toBe(600);
    expect(videoTimeToFrame(22, 10, 0, one)).toBe(600);
    // Just after the pause ends, frames continue from 601.
    expect(videoTimeToFrame(22 + 1 / 60, 10, 0, one)).toBe(601);
    expect(videoTimeToFrame(23, 10, 0, one)).toBe(660);

    expect(getPauseAtVideoTime(20, 10, one)).toBeNull();
    expect(getPauseAtVideoTime(20 + 1 / 60, 10, one)).toBe(one[0]);
    expect(getPauseAtVideoTime(22, 10, one)).toBe(one[0]);
    expect(getPauseAtVideoTime(22 + 1 / 60, 10, one)).toBeNull();
  });

  it("accumulates multiple pauses", () => {
    expect(pausedFramesBefore(600, pauses)).toBe(0);
    expect(pausedFramesBefore(601, pauses)).toBe(120);
    expect(pausedFramesBefore(1200, pauses)).toBe(120);
    expect(pausedFramesBefore(1201, pauses)).toBe(150);

    expect(frameToVideoTime(1200, 0, pauses)).toBeCloseTo((1200 + 120) / 60);
    expect(frameToVideoTime(1201, 0, pauses)).toBeCloseTo((1201 + 150) / 60);

    // Inside the second pause: hold on 1200.
    expect(videoTimeToFrame((1200 + 120 + 15) / 60, 0, 0, pauses)).toBe(1200);
    expect(getPauseAtVideoTime((1200 + 120 + 15) / 60, 0, pauses)).toBe(
      pauses[1],
    );
    // After both pauses.
    expect(videoTimeToFrame((1300 + 150) / 60, 0, 0, pauses)).toBe(1300);

    // Unsorted input gives the same answers.
    const reversed = [...pauses].reverse();
    expect(videoTimeToFrame((1300 + 150) / 60, 0, 0, reversed)).toBe(1300);
    expect(frameToVideoTime(1300, 0, reversed)).toBeCloseTo((1300 + 150) / 60);
  });

  it("leaves countdown frames unaffected and clamps before the countdown start", () => {
    // GO at 10s, 180 countdown frames start at 7s.
    expect(frameToVideoTime(-180, 10, pauses)).toBe(7);
    expect(videoTimeToFrame(7, 10, -180, pauses)).toBe(-180);
    expect(videoTimeToFrame(8.5, 10, -180, pauses)).toBe(-90);
    // Video before the countdown starts clamps to the first countdown frame.
    expect(videoTimeToFrame(2, 10, -180, pauses)).toBe(-180);
    // Without countdown frames, clamps to GO.
    expect(videoTimeToFrame(2, 10, 0, pauses)).toBe(0);
    expect(getPauseAtVideoTime(2, 10, pauses)).toBeNull();
    // Video starting at GO: countdown frames are before the video.
    expect(isReplayBeforeVideoStart(-1, 0, pauses)).toBe(true);
    expect(isReplayBeforeVideoStart(0, 0, pauses)).toBe(false);
    // Video starting 5s after GO: frame 601 is 721 video frames in.
    expect(isReplayBeforeVideoStart(601, -12, pauses)).toBe(false);
    expect(isReplayBeforeVideoStart(601, -12.1, pauses)).toBe(true);
  });

  it("round-trips every frame through video time and back", () => {
    for (let frame = -180; frame <= 1500; frame++) {
      const t = frameToVideoTime(frame, 10, pauses);
      expect(videoTimeToFrame(t, 10, -180, pauses)).toBe(frame);
    }
  });
});

describe("formatVideoTime", () => {
  it("formats positive and negative seconds correctly", () => {
    expect(formatVideoTime(0)).toBe("0:00.00");
    expect(formatVideoTime(83.45)).toBe("1:23.45");
    expect(formatVideoTime(-5.25)).toBe("-0:05.25");
  });
});

describe("localStorage persistence", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    };
    (
      globalThis as unknown as { localStorage: typeof mockStorage }
    ).localStorage = mockStorage;
  });

  it("saves, loads, and deletes video link data", () => {
    const replayId = "test-replay-123";
    const data: VideoLinkData = {
      videoId: "dQw4w9WgXcQ",
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      offsetSeconds: 15.5,
      viewMode: "video-pip",
    };

    expect(loadVideoLink(replayId)).toBeNull();

    saveVideoLink(replayId, data);
    const loaded = loadVideoLink(replayId);
    expect(loaded).not.toBeNull();
    expect(loaded?.videoId).toBe("dQw4w9WgXcQ");
    expect(loaded?.offsetSeconds).toBe(15.5);
    expect(loaded?.viewMode).toBe("video-pip");

    deleteVideoLink(replayId);
    expect(loadVideoLink(replayId)).toBeNull();
  });

  it("defaults to Replay 🔇 ('canvas-muted') when stored data has no viewMode", () => {
    const replayId = "test-replay-no-mode";
    localStorage.setItem(
      "rmgr_yt_link_" + replayId,
      JSON.stringify({
        videoId: "dQw4w9WgXcQ",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        offsetSeconds: 0,
      }),
    );
    expect(loadVideoLink(replayId)?.viewMode).toBe("canvas-muted");
    deleteVideoLink(replayId);
  });
});

describe("YouTubeSyncController", () => {
  it("initializes and updates link data and view modes", () => {
    let modeState: VideoViewMode = "canvas-muted";
    let linkState: VideoLinkData | null = null;
    const currentFrame = 120;

    const controller = new YouTubeSyncController(
      "testContainer",
      () => currentFrame,
      () => {},
      () => {},
      (m: VideoViewMode) => {
        modeState = m;
      },
      (l: VideoLinkData | null) => {
        linkState = l;
      },
    );

    expect(controller.getLinkData()).toBeNull();
    expect(controller.hasActiveVideo()).toBe(false);

    controller.setReplay("test-replay-1");
    const data: VideoLinkData = {
      videoId: "dQw4w9WgXcQ",
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      offsetSeconds: 10,
      viewMode: "video-pip",
    };

    controller.setLinkData(data);
    expect(controller.getLinkData()).toEqual(data);
    expect(modeState).toBe("video-pip");
    expect(linkState).toEqual(data);
    expect(controller.hasActiveVideo()).toBe(true);

    // Nudge offset +1s
    controller.nudgeOffset(1, currentFrame);
    expect(controller.getLinkData()?.offsetSeconds).toBe(11);

    // Change view mode to YouTube (video-only)
    controller.setViewMode("video-only");
    expect(controller.getLinkData()?.viewMode).toBe("video-only");
    expect(modeState).toBe("video-only");
    expect(controller.hasActiveVideo()).toBe(true);

    // Legacy "canvas" normalizes to "canvas-muted" ("Replay")
    controller.setViewMode("canvas");
    expect(controller.getLinkData()?.viewMode).toBe("canvas-muted");
    expect(modeState).toBe("canvas-muted");
    expect(controller.hasActiveVideo()).toBe(false);

    // Replay mode: "canvas-muted"
    controller.setViewMode("canvas-muted");
    expect(controller.getLinkData()?.viewMode).toBe("canvas-muted");
    expect(modeState).toBe("canvas-muted");
    expect(controller.hasActiveVideo()).toBe(false);

    // Unload
    controller.unloadVideo();
    expect(controller.getLinkData()).toBeNull();
    expect(modeState).toBe("canvas-muted");
    expect(linkState).toBeNull();
    expect(controller.hasActiveVideo()).toBe(false);
  });

  it("persists playback mode globally and applies it when another replay is played", () => {
    let modeState: VideoViewMode = "canvas-muted";
    const controller = new YouTubeSyncController(
      "testContainer",
      () => 0,
      () => {},
      () => {},
      (m: VideoViewMode) => {
        modeState = m;
      },
      () => {},
    );

    // Replay 1 has a linked video
    saveVideoLink("replay-game-1", {
      videoId: "video1",
      url: "https://www.youtube.com/watch?v=video1",
      offsetSeconds: 0,
      viewMode: "canvas-muted",
    });

    // Replay 2 also has a linked video
    saveVideoLink("replay-game-2", {
      videoId: "video2",
      url: "https://www.youtube.com/watch?v=video2",
      offsetSeconds: 10,
      viewMode: "canvas-muted",
    });

    // Loading game 1 starts with the global default ("canvas-muted" / Replay)
    controller.setReplay("replay-game-1");
    expect(modeState).toBe("canvas-muted");
    expect(loadGlobalPlaybackMode()).toBe("canvas-muted");

    // User changes playback mode on game 1 to "YouTube" ("video-only")
    controller.setViewMode("video-only");
    expect(modeState).toBe("video-only");
    expect(loadGlobalPlaybackMode()).toBe("video-only");

    // When another replay with a video is played, it automatically uses the new preference!
    controller.setReplay("replay-game-2");
    expect(modeState).toBe("video-only");
    expect(controller.getLinkData()?.viewMode).toBe("video-only");

    // User changes mode on game 2 to "PiP" ("video-pip")
    controller.setViewMode("video-pip");
    expect(modeState).toBe("video-pip");
    expect(loadGlobalPlaybackMode()).toBe("video-pip");

    // Switching back to game 1 now also opens in "PiP"
    controller.setReplay("replay-game-1");
    expect(modeState).toBe("video-pip");
    expect(controller.getLinkData()?.viewMode).toBe("video-pip");

    // Switching to Replay mode
    controller.setViewMode("canvas-muted");
    expect(modeState).toBe("canvas-muted");
    expect(loadGlobalPlaybackMode()).toBe("canvas-muted");

    // Next game opens in Replay mode
    controller.setReplay("replay-game-2");
    expect(modeState).toBe("canvas-muted");
    expect(controller.getLinkData()?.viewMode).toBe("canvas-muted");
  });
});

describe("globalPlaybackMode", () => {
  it("defaults to canvas-muted and persists changes to localStorage", () => {
    localStorage.removeItem(GLOBAL_VIEW_MODE_STORAGE_KEY);
    expect(loadGlobalPlaybackMode()).toBe("canvas-muted");

    saveGlobalPlaybackMode("video-pip");
    expect(localStorage.getItem(GLOBAL_VIEW_MODE_STORAGE_KEY)).toBe(
      "video-pip",
    );
    expect(loadGlobalPlaybackMode()).toBe("video-pip");

    saveGlobalPlaybackMode("video-only");
    expect(localStorage.getItem(GLOBAL_VIEW_MODE_STORAGE_KEY)).toBe(
      "video-only",
    );
    expect(loadGlobalPlaybackMode()).toBe("video-only");

    // Legacy "canvas" normalizes to "canvas-muted"
    saveGlobalPlaybackMode("canvas");
    expect(localStorage.getItem(GLOBAL_VIEW_MODE_STORAGE_KEY)).toBe(
      "canvas-muted",
    );
    expect(loadGlobalPlaybackMode()).toBe("canvas-muted");

    // Replay mode "canvas-muted"
    saveGlobalPlaybackMode("canvas-muted");
    expect(localStorage.getItem(GLOBAL_VIEW_MODE_STORAGE_KEY)).toBe(
      "canvas-muted",
    );
    expect(loadGlobalPlaybackMode()).toBe("canvas-muted");
  });
});

describe("isRealtimeSession", () => {
  it("detects real-time recording sessions", () => {
    const baseTime = new Date("2026-08-25T12:00:00Z");
    const games = [
      {
        id: "g1",
        recordedAt: baseTime,
        frameCount: 6000, // 100 seconds
      },
      {
        id: "g2",
        recordedAt: new Date(baseTime.getTime() + 130 * 1000), // 130s later (> 100s)
        frameCount: 4800, // 80 seconds
      },
      {
        id: "g3",
        recordedAt: new Date(baseTime.getTime() + 240 * 1000), // 110s later (> 80s)
        frameCount: 5400,
      },
    ];

    expect(isRealtimeSession(games)).toBe(true);
  });

  it("detects batch-exported non-realtime sessions", () => {
    const baseTime = new Date("2026-08-25T12:00:00Z");
    const games = [
      {
        id: "g1",
        recordedAt: baseTime,
        frameCount: 6000, // 100 seconds
      },
      {
        id: "g2",
        recordedAt: new Date(baseTime.getTime() + 15 * 1000), // Only 15s later! (< 100s)
        frameCount: 4800,
      },
    ];

    expect(isRealtimeSession(games)).toBe(false);
  });
});

describe("propagateVideoLinkToSession & hasVideoLink", () => {
  it("propagates video link and calculates relative timestamps in real-time sessions", () => {
    const baseTime = new Date("2026-08-25T12:00:00Z");
    const games = [
      {
        id: "game-1",
        recordedAt: baseTime,
        frameCount: 6000,
      },
      {
        id: "game-2",
        recordedAt: new Date(baseTime.getTime() + 150 * 1000), // +150 seconds
        frameCount: 4800,
      },
      {
        id: "game-3",
        recordedAt: new Date(baseTime.getTime() + 320 * 1000), // +320 seconds
        frameCount: 5000,
      },
    ];

    const linkData: VideoLinkData = {
      videoId: "cmw0olwhLaQ",
      url: "https://www.youtube.com/watch?v=cmw0olwhLaQ",
      offsetSeconds: 30, // Starts at 30s in video for game-1
      viewMode: "video-pip",
    };

    saveVideoLink("game-1", linkData);
    expect(hasVideoLink("game-1")).toBe(true);
    expect(hasVideoLink("game-2")).toBe(false);

    const result = propagateVideoLinkToSession("game-1", linkData, games);
    expect(result.updatedCount).toBe(2);
    expect(result.isRealtime).toBe(true);

    expect(hasVideoLink("game-2")).toBe(true);
    expect(hasVideoLink("game-3")).toBe(true);

    const g2Data = loadVideoLink("game-2");
    expect(g2Data?.videoId).toBe("cmw0olwhLaQ");
    expect(g2Data?.offsetSeconds).toBe(180); // 30 + 150s

    const g3Data = loadVideoLink("game-3");
    expect(g3Data?.offsetSeconds).toBe(350); // 30 + 320s
  });
});

describe("isOffsetManual", () => {
  const base: VideoLinkData = {
    videoId: "abc",
    url: "https://youtube.com/watch?v=abc",
    offsetSeconds: 10,
    viewMode: "canvas",
  };

  it("is true when explicitly set true", () => {
    expect(isOffsetManual({ ...base, isOffsetManual: true })).toBe(true);
  });

  it("is false when explicitly set false", () => {
    expect(isOffsetManual({ ...base, isOffsetManual: false })).toBe(false);
  });

  it("defaults to true when absent (pre-existing links are never silently overwritten)", () => {
    expect(isOffsetManual(base)).toBe(true);
  });
});

describe("recomputeInferredOffsets", () => {
  const videoId = "abc123xyz45";
  const url = `https://www.youtube.com/watch?v=${videoId}`;

  function game(
    id: string,
    tSeconds: number,
    frameCount: number,
  ): SessionGameInfo {
    return { id, recordedAt: new Date(tSeconds * 1000), frameCount };
  }

  it("falls back to a flat recordedAt-delta shift with only one manual anchor", () => {
    const anchor = game("anchor", 100, 600);
    const inferred = game("inferred", 250, 600);
    saveVideoLink(anchor.id, {
      videoId,
      url,
      offsetSeconds: 30,
      viewMode: "canvas",
      isOffsetManual: true,
    });

    const result = recomputeInferredOffsets(
      [anchor, inferred],
      videoId,
      url,
      "canvas",
    );
    expect(result.updatedCount).toBe(1);
    expect(loadVideoLink(inferred.id)?.offsetSeconds).toBe(180); // 30 + (250-100)
    expect(loadVideoLink(inferred.id)?.isOffsetManual).toBe(false);
  });

  it("interpolates an in-between game's offset using its own midpoint, not its frame 0", () => {
    // Anchors: t=0 -> offset 0, t=100 -> offset 50 (driftPerSecond = 0.5,
    // i.e. the estimated clock runs 2x "faster" than the true video clock
    // over this stretch). In-between game: t=40, 600 frames (10s duration,
    // 5s half-duration) -> midpoint at t=45.
    // videoTimeAtMidpoint = 0 + 0.5*(45-0) = 22.5; offset = 22.5 - 5 = 17.5.
    const first = game("first", 0, 100);
    const last = game("last", 100, 100);
    const mid = game("mid", 40, 600);
    saveVideoLink(first.id, {
      videoId,
      url,
      offsetSeconds: 0,
      viewMode: "canvas",
      isOffsetManual: true,
    });
    saveVideoLink(last.id, {
      videoId,
      url,
      offsetSeconds: 50,
      viewMode: "canvas",
      isOffsetManual: true,
    });

    recomputeInferredOffsets([first, mid, last], videoId, url, "canvas");
    expect(loadVideoLink(mid.id)?.offsetSeconds).toBe(17.5);
  });

  it("uses piecewise-linear interpolation across 3+ anchors, not a single global line", () => {
    // A: t=0 offset=0; B: t=100 offset=50 (drift 0.5 in A-B);
    // C: t=200 offset=250 (drift 2.0 in B-C).
    const a = game("a", 0, 100);
    const b = game("b", 100, 100);
    const c = game("c", 200, 100);
    const midAB = game("midAB", 40, 600); // 10s duration, falls in A-B
    const midBC = game("midBC", 150, 1200); // 20s duration, falls in B-C
    for (const [g, offset] of [
      [a, 0],
      [b, 50],
      [c, 250],
    ] as const) {
      saveVideoLink(g.id, {
        videoId,
        url,
        offsetSeconds: offset,
        viewMode: "canvas",
        isOffsetManual: true,
      });
    }

    recomputeInferredOffsets([a, midAB, b, midBC, c], videoId, url, "canvas");
    expect(loadVideoLink(midAB.id)?.offsetSeconds).toBe(17.5); // same A-B segment as the previous test
    // midBC: midpoint = 150+10 = 160; videoTimeAtMidpoint = 50 + 2.0*(160-100) = 170; offset = 170-10 = 160.
    expect(loadVideoLink(midBC.id)?.offsetSeconds).toBe(160);
  });

  it("extrapolates (clamped to 0) for a game outside the outermost anchors", () => {
    const a = game("a2", 0, 100);
    const b = game("b2", 100, 100);
    const before = game("before2", -20, 600); // 10s duration, 5s half
    saveVideoLink(a.id, {
      videoId,
      url,
      offsetSeconds: 0,
      viewMode: "canvas",
      isOffsetManual: true,
    });
    saveVideoLink(b.id, {
      videoId,
      url,
      offsetSeconds: 50,
      viewMode: "canvas",
      isOffsetManual: true,
    });

    recomputeInferredOffsets([before, a, b], videoId, url, "canvas");
    // videoTimeAtMidpoint = 0 + 0.5*(-15-0) = -7.5; offset = -7.5-5 = -12.5 -> clamped to 0.
    expect(loadVideoLink(before.id)?.offsetSeconds).toBe(0);
  });

  it("never touches a manual anchor's own offset", () => {
    const a = game("a3", 0, 100);
    const b = game("b3", 100, 100);
    saveVideoLink(a.id, {
      videoId,
      url,
      offsetSeconds: 5,
      viewMode: "canvas",
      isOffsetManual: true,
    });
    saveVideoLink(b.id, {
      videoId,
      url,
      offsetSeconds: 999,
      viewMode: "canvas",
      isOffsetManual: true,
    });

    const result = recomputeInferredOffsets([a, b], videoId, url, "canvas");
    expect(result.updatedCount).toBe(0);
    expect(loadVideoLink(a.id)?.offsetSeconds).toBe(5);
    expect(loadVideoLink(b.id)?.offsetSeconds).toBe(999);
  });

  it("preserves an inferred game's own existing viewMode instead of overwriting it with the default", () => {
    const a = game("a4", 0, 100);
    const inferred = game("inferred4", 50, 600);
    saveVideoLink(a.id, {
      videoId,
      url,
      offsetSeconds: 0,
      viewMode: "canvas",
      isOffsetManual: true,
    });
    saveVideoLink(inferred.id, {
      videoId,
      url,
      offsetSeconds: 0,
      viewMode: "video-only",
      isOffsetManual: false,
    });

    recomputeInferredOffsets([a, inferred], videoId, url, "canvas");
    expect(loadVideoLink(inferred.id)?.viewMode).toBe("video-only");
  });
});

describe("attachVideoToSession", () => {
  it("marks the source game manual and infers the rest of the session", () => {
    const videoId = "def456uvw78";
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    const source: SessionGameInfo = {
      id: "src1",
      recordedAt: new Date(0),
      frameCount: 100,
    };
    const sibling: SessionGameInfo = {
      id: "sib1",
      recordedAt: new Date(100_000),
      frameCount: 100,
    };
    const linkData: VideoLinkData = {
      videoId,
      url,
      offsetSeconds: 12,
      viewMode: "canvas",
    };

    const result = attachVideoToSession("src1", linkData, [source, sibling]);
    expect(result.updatedCount).toBe(1);
    expect(loadVideoLink("src1")?.isOffsetManual).toBe(true);
    expect(loadVideoLink("sib1")?.isOffsetManual).toBe(false);
    expect(loadVideoLink("sib1")?.offsetSeconds).toBe(112); // 12 + 100s, single-anchor fallback
  });
});

describe("clearVideoOffsetOverride", () => {
  it("converts a manual game back to inferred and recomputes it from remaining anchors", () => {
    const videoId = "ghi789rst01";
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    const a: SessionGameInfo = {
      id: "clearA",
      recordedAt: new Date(0),
      frameCount: 100,
    };
    const b: SessionGameInfo = {
      id: "clearB",
      recordedAt: new Date(100_000),
      frameCount: 100,
    };
    saveVideoLink(a.id, {
      videoId,
      url,
      offsetSeconds: 0,
      viewMode: "canvas",
      isOffsetManual: true,
    });
    saveVideoLink(b.id, {
      videoId,
      url,
      offsetSeconds: 999, // a stale/wrong manual value we're about to clear
      viewMode: "canvas",
      isOffsetManual: true,
    });

    const result = clearVideoOffsetOverride("clearB", [a, b]);
    expect(result.updatedCount).toBe(1);
    expect(loadVideoLink("clearB")?.isOffsetManual).toBe(false);
    expect(loadVideoLink("clearB")?.offsetSeconds).toBe(100); // 0 + 100s, single-remaining-anchor fallback
  });

  it("is a no-op for a game with no link at all", () => {
    const result = clearVideoOffsetOverride("nonexistent-game", []);
    expect(result.updatedCount).toBe(0);
  });
});

describe("unlinkVideoFromSession", () => {
  it("removes the link from siblings sharing the same video, leaving the source untouched", () => {
    const videoId = "jkl012mno34";
    const url = `https://www.youtube.com/watch?v=${videoId}`;
    const source: SessionGameInfo = {
      id: "unlinkSrc",
      recordedAt: new Date(0),
      frameCount: 100,
    };
    const sibling: SessionGameInfo = {
      id: "unlinkSib",
      recordedAt: new Date(100_000),
      frameCount: 100,
    };
    saveVideoLink(source.id, {
      videoId,
      url,
      offsetSeconds: 0,
      viewMode: "canvas",
      isOffsetManual: true,
    });
    saveVideoLink(sibling.id, {
      videoId,
      url,
      offsetSeconds: 100,
      viewMode: "canvas",
      isOffsetManual: false,
    });

    const result = unlinkVideoFromSession(source.id, [source, sibling]);
    expect(result.updatedCount).toBe(1);
    expect(loadVideoLink(sibling.id)).toBeNull();
    expect(loadVideoLink(source.id)).not.toBeNull();
  });

  it("leaves a sibling linked to a different video alone", () => {
    const videoId = "pqr567stu89";
    const otherVideoId = "vwx012yza34";
    const source: SessionGameInfo = {
      id: "unlinkSrc2",
      recordedAt: new Date(0),
      frameCount: 100,
    };
    const sibling: SessionGameInfo = {
      id: "unlinkSib2",
      recordedAt: new Date(100_000),
      frameCount: 100,
    };
    saveVideoLink(source.id, {
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      offsetSeconds: 0,
      viewMode: "canvas",
      isOffsetManual: true,
    });
    saveVideoLink(sibling.id, {
      videoId: otherVideoId,
      url: `https://www.youtube.com/watch?v=${otherVideoId}`,
      offsetSeconds: 5,
      viewMode: "canvas",
      isOffsetManual: true,
    });

    const result = unlinkVideoFromSession(source.id, [source, sibling]);
    expect(result.updatedCount).toBe(0);
    expect(loadVideoLink(sibling.id)?.videoId).toBe(otherVideoId);
  });

  it("is a no-op for a source game with no link at all", () => {
    const result = unlinkVideoFromSession("nonexistent-game", []);
    expect(result.updatedCount).toBe(0);
  });
});

describe("countdown frame support in YouTube sync", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("maps negative countdown frames cleanly in frameToVideoTime, videoTimeToFrame, and isReplayBeforeVideoStart", () => {
    // Normal case: video starts before GO (offsetSeconds = 10s), countdown = -180..-1
    expect(frameToVideoTime(-180, 10)).toBe(7);
    expect(frameToVideoTime(-90, 10)).toBe(8.5);
    expect(isReplayBeforeVideoStart(-180, 10)).toBe(false);

    expect(videoTimeToFrame(7, 10, -180)).toBe(-180);
    expect(videoTimeToFrame(8.5, 10, -180)).toBe(-90);
    // Clamps to minFrame when video time is earlier than countdown start
    expect(videoTimeToFrame(2, 10, -180)).toBe(-180);
    // Default minFrame = 0 preserves v3 behavior
    expect(videoTimeToFrame(7, 10)).toBe(0);

    // Pre-video case: video starts at GO (offsetSeconds = 0s), countdown = -180..-1
    expect(frameToVideoTime(-180, 0)).toBe(0);
    expect(isReplayBeforeVideoStart(-180, 0)).toBe(true);
    expect(isReplayBeforeVideoStart(0, 0)).toBe(false);
    expect(videoTimeToFrame(0, 0, -180)).toBe(0);
  });

  function setupMockYouTubePlayer(initialTime: number) {
    let playerTime = initialTime;
    let playerState = 2; // PAUSED
    let onReadyCb: (() => void) | undefined;
    let onStateChangeCb: ((e: { data: number }) => void) | undefined;

    const mockPlayer = {
      playVideo: vi.fn(() => {
        playerState = 1;
      }),
      pauseVideo: vi.fn(() => {
        playerState = 2;
      }),
      seekTo: vi.fn((seconds: number) => {
        playerTime = seconds;
      }),
      getCurrentTime: vi.fn(() => playerTime),
      getPlayerState: vi.fn(() => playerState),
      setPlaybackRate: vi.fn(),
      destroy: vi.fn(),
    };

    const YT = {
      PlayerState: {
        UNSTARTED: -1,
        ENDED: 0,
        PLAYING: 1,
        PAUSED: 2,
        BUFFERING: 3,
        CUED: 5,
      },
      Player: vi.fn(
        (
          _elId: string,
          opts: {
            events?: {
              onReady?: () => void;
              onStateChange?: (e: { data: number }) => void;
            };
          },
        ) => {
          onReadyCb = opts.events?.onReady;
          onStateChangeCb = opts.events?.onStateChange;
          return mockPlayer;
        },
      ),
    };

    const container = { innerHTML: "" } as unknown as HTMLElement;
    vi.stubGlobal("document", {
      getElementById: (id: string) =>
        id === "yt-countdown-test" ? container : null,
      getElementsByTagName: () => [],
    });
    vi.stubGlobal("window", {
      YT,
      location: { protocol: "https:", origin: "https://example.com" },
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
    });

    return {
      mockPlayer,
      setPlayerTime: (t: number) => {
        playerTime = t;
      },
      setPlayerState: (s: number) => {
        playerState = s;
      },
      triggerReady: () => onReadyCb?.(),
      triggerStateChange: (s: number) => {
        playerState = s;
        onStateChangeCb?.({ data: s });
      },
    };
  }

  it("preserves negative countdown frames during PLAYING, sync loop, and paused video scrubbing when video covers countdown", () => {
    vi.useFakeTimers();
    const env = setupMockYouTubePlayer(7);
    let currentFrame = -180;
    const seekRequests: number[] = [];
    const playRequests: boolean[] = [];

    const controller = new YouTubeSyncController(
      "yt-countdown-test",
      () => currentFrame,
      (frame) => {
        seekRequests.push(frame);
        currentFrame = frame;
      },
      (playing) => playRequests.push(playing),
      () => {},
      () => {},
      () => -180,
    );

    controller.setLinkData(
      {
        videoId: "dQw4w9WgXcQ",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        offsetSeconds: 10, // GO = 10s, countdown -180 = 7s
        viewMode: "video-pip",
      },
      false,
    );
    env.triggerReady();
    vi.advanceTimersByTime(350);

    // Pressing play on YouTube at 7.0s (frame -180) must NOT snap replay to 0
    env.setPlayerTime(7.0);
    env.triggerStateChange(1); // PLAYING
    expect(seekRequests).toEqual([]);
    expect(playRequests).toEqual([true]);
    vi.advanceTimersByTime(350);

    // Sync loop at 7.1s (frame -174) keeps countdown smoothly without snapping to 0
    env.setPlayerTime(7.1);
    vi.advanceTimersByTime(200);
    expect(seekRequests).toEqual([]);

    // Pausing and scrubbing video to 8.5s seeks replay into countdown frame -90
    env.setPlayerTime(7.1);
    env.triggerStateChange(2); // PAUSED
    vi.advanceTimersByTime(350);
    seekRequests.length = 0;

    env.setPlayerTime(8.5);
    vi.advanceTimersByTime(200);
    expect(seekRequests).toEqual([-90]);

    controller.destroy();
  });

  it("holds the replay on the pause frame while the video plays through an in-game pause, then resumes", () => {
    vi.useFakeTimers();
    const env = setupMockYouTubePlayer(19);
    let currentFrame = 540;
    const seekRequests: number[] = [];
    const playRequests: boolean[] = [];
    // 2s in-game pause after frame 600; GO is at 10s, so the pause runs
    // from just after 20s to 22s of video.
    const pause: VideoPauseSpan = { frameIndex: 600, durationFrames: 120 };

    const controller = new YouTubeSyncController(
      "yt-countdown-test",
      () => currentFrame,
      (frame) => {
        seekRequests.push(frame);
        currentFrame = frame;
      },
      (playing) => playRequests.push(playing),
      () => {},
      () => {},
      () => -180,
      () => [pause],
    );
    controller.setLinkData(
      {
        videoId: "dQw4w9WgXcQ",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        offsetSeconds: 10,
        viewMode: "video-pip",
      },
      false,
    );
    env.triggerReady();
    vi.advanceTimersByTime(350);

    env.setPlayerTime(19);
    env.triggerStateChange(1); // PLAYING, in sync at frame 540
    expect(seekRequests).toEqual([]);
    expect(playRequests).toEqual([true]);
    vi.advanceTimersByTime(350);
    playRequests.length = 0;

    // Video is 0.5s into the pause; the replay has run past frame 600.
    currentFrame = 615;
    env.setPlayerTime(20.5);
    vi.advanceTimersByTime(150);
    expect(seekRequests).toEqual([600]);
    expect(playRequests).toEqual([false]);

    // Still inside the pause: nothing more to do.
    env.setPlayerTime(21.5);
    vi.advanceTimersByTime(300);
    expect(seekRequests).toEqual([600]);
    expect(playRequests).toEqual([false]);

    // Pressing play on the replay while held must not restart the pause.
    env.mockPlayer.seekTo.mockClear();
    vi.advanceTimersByTime(200);
    controller.onReplayFrameChange(600, true, "jump");
    expect(env.mockPlayer.seekTo).not.toHaveBeenCalled();
    vi.advanceTimersByTime(350);

    // The replay starts playing again, but the video is still paused
    // in-game: it is held on frame 600 again.
    seekRequests.length = 0;
    playRequests.length = 0;
    currentFrame = 609;
    env.setPlayerTime(21.8);
    vi.advanceTimersByTime(150);
    expect(seekRequests).toEqual([600]);
    expect(playRequests).toEqual([false]);

    // Video passes the end of the pause: replay resumes at the mapped frame.
    seekRequests.length = 0;
    playRequests.length = 0;
    currentFrame = 600;
    env.setPlayerTime(22.5); // 750 video frames after GO - 120 paused = 630
    vi.advanceTimersByTime(150);
    expect(seekRequests).toEqual([630]);
    expect(playRequests).toEqual([true]);

    controller.destroy();
  });

  it("does not start the replay when the video starts playing inside an in-game pause", () => {
    vi.useFakeTimers();
    const env = setupMockYouTubePlayer(21);
    let currentFrame = 0;
    const seekRequests: number[] = [];
    const playRequests: boolean[] = [];
    const controller = new YouTubeSyncController(
      "yt-countdown-test",
      () => currentFrame,
      (frame) => {
        seekRequests.push(frame);
        currentFrame = frame;
      },
      (playing) => playRequests.push(playing),
      () => {},
      () => {},
      () => -180,
      () => [{ frameIndex: 600, durationFrames: 120 }],
    );
    controller.setLinkData(
      {
        videoId: "dQw4w9WgXcQ",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        offsetSeconds: 10,
        viewMode: "video-pip",
      },
      false,
    );
    env.triggerReady();
    vi.advanceTimersByTime(350);

    env.setPlayerTime(21);
    env.triggerStateChange(1); // PLAYING inside the pause
    expect(seekRequests).toEqual([600]);
    expect(playRequests).toEqual([false]);

    // Pausing the video inside the pause keeps the replay on frame 600.
    vi.advanceTimersByTime(350);
    seekRequests.length = 0;
    env.triggerStateChange(2);
    expect(seekRequests).toEqual([600]);

    controller.destroy();
  });

  it("holds video at 0.0s instead of snapping replay to GO when countdown precedes video start", () => {
    vi.useFakeTimers();
    const env = setupMockYouTubePlayer(0);
    let currentFrame = -180;
    const seekRequests: number[] = [];
    const playRequests: boolean[] = [];

    const controller = new YouTubeSyncController(
      "yt-countdown-test",
      () => currentFrame,
      (frame) => {
        seekRequests.push(frame);
        currentFrame = frame;
      },
      (playing) => playRequests.push(playing),
      () => {},
      () => {},
      () => -180,
    );

    controller.setLinkData(
      {
        videoId: "dQw4w9WgXcQ",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        offsetSeconds: 0, // Video begins at GO; countdown -180..-1 is before 0.0s
        viewMode: "video-pip",
      },
      false,
    );
    env.triggerReady();
    vi.advanceTimersByTime(350);
    env.mockPlayer.playVideo.mockClear();
    env.mockPlayer.pauseVideo.mockClear();

    // Starting replay playback at -180 holds video paused at 0.0s
    controller.onReplayFrameChange(-180, true, "jump");
    expect(env.mockPlayer.seekTo).toHaveBeenLastCalledWith(0, true);
    expect(env.mockPlayer.pauseVideo).toHaveBeenCalledTimes(1);
    expect(env.mockPlayer.playVideo).not.toHaveBeenCalled();
    vi.advanceTimersByTime(350);

    // Even if YT fires PLAYING at 0.0s or sync loop ticks while replay is at -120,
    // replay must NOT be snapped forward to 0
    currentFrame = -120;
    env.setPlayerTime(0);
    env.triggerStateChange(1); // PLAYING
    expect(seekRequests).toEqual([]);
    expect(playRequests).toEqual([true]);
    vi.advanceTimersByTime(400);
    expect(seekRequests).toEqual([]);

    // A slow YouTube PAUSED echo arriving AFTER the 300ms isSyncingFromReplay
    // window must NOT stop countdown playback or clear the pre-start hold
    currentFrame = -90;
    env.setPlayerTime(0);
    env.triggerStateChange(2); // delayed PAUSED echo at 0.0s
    expect(playRequests).toEqual([true]);
    expect(seekRequests).toEqual([]);

    // Once replay ticks to frame 0 (GO = 0.0s), held video still starts playing
    currentFrame = 0;
    controller.onReplayFrameChange(0, true, "tick");
    expect(env.mockPlayer.playVideo).toHaveBeenCalledTimes(1);

    controller.destroy();
  });
});
