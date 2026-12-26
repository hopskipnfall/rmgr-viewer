import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  GoodName,
  parseReplay,
  serializeReplay,
  SMASH_64_FAMILY,
  type Frame,
  type PauseSpan,
  type PortIndex,
  type Replay,
  type StateFrame,
} from "@hopskipnfall/rmgr";
import { PlaybackController } from "./playback.js";
import { DEMO_REPLAY_FILENAMES } from "./data/demoReplayFiles.js";
import { gameIdFor, summarizeReplay } from "./data/gameSummary.js";
import {
  computeMicroStats,
  computeNeutralHitEvents,
  computeNeutralHitsStats,
  computeEdgeGuardEvents,
  computeLedgeTrapEvents,
  computeAngelInvincibilityEvents,
  computeClassifiedSituations,
  computeKillCombos,
  extractAllHitsWithDI,
  collectHeatmapPoints,
  classifyMatchFrames,
  findStockLossFrames,
  computeRecoveryVerdictFrames,
  computeRecoveryVerdictSpans,
  computeJigglypuffFThrowEvents,
  computeJigglypuffFThrowStats,
  computeShieldPressureEvents,
  computeShieldPressureStats,
} from "@hopskipnfall/rmgr-analysis/detectors";
import { extractEdgeGuardSituations } from "./workshop/edgeGuardData.js";
import {
  loadVideoLink,
  recomputeInferredOffsets,
  saveVideoLink,
} from "./video/youtubeSync.js";
import { drawStageMatureSakuraTree } from "./renderer/stage/decorations.js";
import { Camera } from "./camera.js";
import { TRANSLATIONS } from "./i18n.js";
import { withPlaybackPlayerNames } from "./match/playbackPlayerNames.js";
import {
  extractPauseMarkers,
  findPauseNearFrame,
  formatPausingPlayer,
  formatPlaybackFrameLabel,
  formatScrubberPreviewLabel,
  formatSignedElapsed,
  getActivePauseForDisplay,
  getDisplayFrameNumber,
  getPlaybackFrame,
  getPlaybackTimelineBounds,
  PAUSE_BANNER_DURATION_FRAMES,
} from "./playbackTimeline.js";

function makeState(
  frame: number,
  port: PortIndex,
  overrides: Partial<StateFrame> = {},
): StateFrame {
  return {
    frame,
    port,
    characterId: port === 0 ? 5 : 1, // Pikachu vs Fox
    actionStateId: 0x0a, // Idle
    positionX: port === 0 ? -500 : 500,
    positionY: 0,
    facingDirection: port === 0 ? 1 : -1,
    velocityX: 0,
    velocityY: 0,
    damagePercent: 0,
    stocksRemaining: 3,
    jumpsRemaining: 1,
    grounded: true,
    hurtboxState: 1,
    hitstunCounter: 0,
    actionFrameCounter: 0,
    comboHitCount: 0,
    comboDamage: 0,
    ...overrides,
  };
}

function makeFrame(
  frame: number,
  stateOverrides?: Partial<Record<PortIndex, Partial<StateFrame>>>,
): Frame {
  return {
    frame,
    ports: {
      0: {
        input: { frame, port: 0, buttons: 0, stickX: 0, stickY: 0 },
        state: makeState(frame, 0, stateOverrides?.[0]),
      },
      1: {
        input: { frame, port: 1, buttons: 0, stickX: 0, stickY: 0 },
        state: makeState(frame, 1, stateOverrides?.[1]),
      },
    },
    items: [],
    hazardFlags: 0,
  };
}

function makePauseSpan(
  afterFrame: number,
  pausingPort: PortIndex,
  durationFrames: number,
): PauseSpan {
  return {
    afterFrame,
    pausingPort,
    frames: Array.from({ length: durationFrames }, (_, pauseIndex) => ({
      frame: afterFrame,
      pauseIndex,
      pausingPort,
      ports: {
        0: {
          frame: afterFrame,
          pauseIndex,
          port: 0,
          buttons: 0,
          stickX: 0,
          stickY: 0,
          pausingPort,
        },
        1: {
          frame: afterFrame,
          pauseIndex,
          port: 1,
          buttons: 0,
          stickX: 0,
          stickY: 0,
          pausingPort,
        },
      },
    })),
  };
}

function makeReplay(opts: {
  countdownCount?: number;
  ongoingCount?: number;
  pauses?: readonly PauseSpan[];
  playerNames?: readonly [string, string, string, string];
}): Replay {
  const countdownCount = opts.countdownCount ?? 0;
  const ongoingCount = opts.ongoingCount ?? 0;
  const countdownFrames = Array.from({ length: countdownCount }, (_, i) =>
    makeFrame(i - countdownCount),
  );
  const frames = Array.from({ length: ongoingCount }, (_, i) => makeFrame(i));
  return {
    header: {
      version: 6,
      fileId: null,
      familyVersion: 4,
      gameFamily: SMASH_64_FAMILY,
      goodName: GoodName.SuperSmashBros_U,
      clientName: "RMG-K test",
      recordedAtEpochMillis: 1700000000000,
      uncompressedLength: 1000,
      compressedLength: 500,
    },
    matchStart: {
      playerNames: opts.playerNames ?? ["Alice", "", "", ""],
      slotType: ["human", "human", "empty", "empty"],
    },
    matchSettings: {
      stageId: 4, // Dream Land
      gameType: 2,
      stockCountSetting: 3,
      timeLimitMinutes: 100,
      damageRatio: 100,
      itemFrequency: 0,
      teamsEnabled: false,
      handicapMode: "off",
      characterId: [5, 1, 0, 0],
      costumeId: [0, 0, 0, 0],
      teamColor: [0, 1, 2, 3],
      portTeam: [0, 1, 2, 3],
      portHandicap: [9, 9, 9, 9],
      portCpuLevel: [0, 0, 0, 0],
    },
    frames,
    countdownFrames,
    pauses: opts.pauses ?? [],
    hasPauseData: true,
    matchEnd: {
      finalFrame: ongoingCount > 0 ? ongoingCount - 1 : -1,
      endReason: ongoingCount > 0 ? "normal" : "aborted",
    },
    matchResult: {
      placements: [3, 3, -1, -1],
    },
  };
}

describe("playbackTimeline", () => {
  it("uses corrected port labels in playback without changing the recording", () => {
    const replay = makeReplay({
      ongoingCount: 1,
      playerNames: ["Alice", "Bob", "Spectator", ""],
    });
    const loaded = {
      replay,
      sourceName: "match.rmgr",
      recordedAt: new Date(replay.header.recordedAtEpochMillis),
    };
    const summary = {
      ports: [
        {
          port: 1 as const,
          playerName: "Robert",
          characterId: 1,
          finalStocks: 2,
        },
        { port: 0 as const, playerName: "", characterId: 5, finalStocks: 0 },
      ],
    };
    const playback = withPlaybackPlayerNames(loaded, summary);

    expect(formatPausingPlayer(playback.replay, 1)).toBe("Robert (P2)");
    expect(formatPausingPlayer(playback.replay, 0)).toBe("P1");
    expect(playback.replay.matchStart.playerNames[2]).toBe("Spectator");
    expect(playback.replay.frames).toBe(replay.frames);
    expect(replay.matchStart.playerNames).toEqual([
      "Alice",
      "Bob",
      "Spectator",
      "",
    ]);
    expect(withPlaybackPlayerNames(playback, summary)).toBe(playback);
  });

  it("computes unchanged bounds for v3 replays without countdown", () => {
    const replay = makeReplay({ ongoingCount: 600 });
    expect(getPlaybackTimelineBounds(replay)).toEqual({
      minIndex: 0,
      maxIndex: 599,
      initialIndex: 0,
      countdownCount: 0,
      ongoingCount: 600,
      totalCount: 600,
    });
    expect(getPlaybackFrame(replay, 0)?.frame).toBe(0);
    expect(getPlaybackFrame(replay, 599)?.frame).toBe(599);
    expect(getPlaybackFrame(replay, -1)).toBeUndefined();
    expect(formatPlaybackFrameLabel(replay, 0)).toBe("Frame 0 / 599 (0:00.00)");
    expect(formatScrubberPreviewLabel(replay, 120)).toBe("0:02.00 (Frame 120)");
  });

  it("maps negative countdown indices before GO (frame 0) for v4 replays", () => {
    const replay = makeReplay({ countdownCount: 180, ongoingCount: 600 });
    expect(getPlaybackTimelineBounds(replay)).toEqual({
      minIndex: -180,
      maxIndex: 599,
      initialIndex: 0,
      countdownCount: 180,
      ongoingCount: 600,
      totalCount: 780,
    });
    expect(getPlaybackFrame(replay, -180)?.frame).toBe(-180);
    expect(getPlaybackFrame(replay, -1)?.frame).toBe(-1);
    expect(getPlaybackFrame(replay, 0)?.frame).toBe(0);
    expect(getPlaybackFrame(replay, 599)?.frame).toBe(599);
    expect(getPlaybackFrame(replay, -181)).toBeUndefined();
    expect(getDisplayFrameNumber(replay, -180)).toBe(-180);

    expect(formatSignedElapsed(-180)).toBe("-3.00s");
    expect(formatSignedElapsed(-1)).toBe("-0.02s");
    expect(formatSignedElapsed(0)).toBe("0:00.00");
    expect(formatSignedElapsed(3660)).toBe("1:01.00");

    expect(formatPlaybackFrameLabel(replay, -180)).toBe(
      "Frame -180 / 599 (-3.00s)",
    );
    expect(formatPlaybackFrameLabel(replay, 0)).toBe("Frame 0 / 599 (0:00.00)");
    expect(formatScrubberPreviewLabel(replay, -90)).toBe("-1.50s (Frame -90)");
  });

  it("handles pre-GO abort replays (frames: [], countdownFrames non-empty) gracefully", () => {
    const replay = makeReplay({ countdownCount: 90, ongoingCount: 0 });
    expect(getPlaybackTimelineBounds(replay)).toEqual({
      minIndex: -90,
      maxIndex: -1,
      initialIndex: -90,
      countdownCount: 90,
      ongoingCount: 0,
      totalCount: 90,
    });
    expect(getPlaybackFrame(replay, -90)?.frame).toBe(-90);
    expect(getPlaybackFrame(replay, -1)?.frame).toBe(-1);
    expect(getPlaybackFrame(replay, 0)).toBeUndefined();
    expect(formatPlaybackFrameLabel(replay, -90)).toBe("Frame -90 (-1.50s)");
    expect(formatScrubberPreviewLabel(replay, -30)).toBe("-0.50s (Frame -30)");
  });

  it("handles completely empty replays without crashing", () => {
    const replay = makeReplay({ countdownCount: 0, ongoingCount: 0 });
    expect(getPlaybackTimelineBounds(replay)).toEqual({
      minIndex: 0,
      maxIndex: 0,
      initialIndex: 0,
      countdownCount: 0,
      ongoingCount: 0,
      totalCount: 0,
    });
    expect(getPlaybackFrame(replay, 0)).toBeUndefined();
  });

  it("extracts, queries, and formats multiple pause markers cleanly", () => {
    const replay = makeReplay({
      countdownCount: 60,
      ongoingCount: 1000,
      pauses: [
        makePauseSpan(120, 0, 150), // 2.50s by P1 (Alice)
        makePauseSpan(500, 1, 90), // 1.50s by P2 (unnamed)
      ],
      playerNames: ["Alice", "", "", ""],
    });

    const markers = extractPauseMarkers(replay);
    expect(markers).toEqual([
      {
        frameIndex: 120,
        afterFrame: 120,
        pausingPort: 0,
        durationFrames: 150,
        durationSeconds: 2.5,
      },
      {
        frameIndex: 500,
        afterFrame: 500,
        pausingPort: 1,
        durationFrames: 90,
        durationSeconds: 1.5,
      },
    ]);

    expect(formatPausingPlayer(replay, 0)).toBe("Alice (P1)");
    expect(formatPausingPlayer(replay, 1)).toBe("P2");

    // Hover proximity search
    expect(findPauseNearFrame(markers, 123, 5)?.afterFrame).toBe(120);
    expect(findPauseNearFrame(markers, 498, 5)?.afterFrame).toBe(500);
    expect(findPauseNearFrame(markers, 300, 5)).toBeNull();

    // Paused HUD display: exact frame match only
    expect(getActivePauseForDisplay(markers, 120, false)?.afterFrame).toBe(120);
    expect(getActivePauseForDisplay(markers, 121, false)).toBeNull();

    // Playing HUD display: visible across PAUSE_BANNER_DURATION_FRAMES after afterFrame
    expect(getActivePauseForDisplay(markers, 119, true)).toBeNull();
    expect(getActivePauseForDisplay(markers, 120, true)?.afterFrame).toBe(120);
    expect(
      getActivePauseForDisplay(
        markers,
        120 + PAUSE_BANNER_DURATION_FRAMES - 1,
        true,
      )?.afterFrame,
    ).toBe(120);
    expect(
      getActivePauseForDisplay(
        markers,
        120 + PAUSE_BANNER_DURATION_FRAMES,
        true,
      ),
    ).toBeNull();
  });

  it("provides countdown/pause i18n keys and DOM placeholders", () => {
    for (const lang of ["en", "ja"] as const) {
      const tr = TRANSLATIONS[lang];
      expect(tr.countdownBadge("-3.00s")).toContain("-3.00s");
      expect(tr.pauseBadge("P1", "2.50", 150)).toContain("P1");
      expect(tr.scrubberPauseTooltip("P1", "2.50", 150, 120)).toContain("120");
    }

    const htmlPath = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../index.html",
    );
    const html = readFileSync(htmlPath, "utf-8");
    expect(html).toContain('id="playbackStatusBadge"');
    expect(html).toContain('id="scrubberPreviewPauseLabel"');
  });
});

describe("v4 countdown & pause regression safety", () => {
  it("produces 100% identical gameId, summary, and all analysis outputs with vs without countdownFrames & pauses", async () => {
    const replaysDir = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../public/replays",
    );
    const demoName = DEMO_REPLAY_FILENAMES[0]!;
    const bytes = new Uint8Array(readFileSync(resolve(replaysDir, demoName)));
    const baseReplay = await parseReplay(bytes);

    // Construct a v4 replay with the exact same ongoing frames, plus rich
    // countdown frames (including artificial damage/hitstun/inputs that MUST
    // be ignored by analysis) and multiple pauses, then round-trip through
    // serializeReplay -> parseReplay.
    const countdownFrames: Frame[] = Array.from({ length: 180 }, (_, i) => {
      const f = i - 180;
      const firstOngoing = baseReplay.frames[0]!;
      const ports: Partial<Record<PortIndex, Frame["ports"][PortIndex]>> = {};
      for (const key of Object.keys(firstOngoing.ports)) {
        const port = Number(key) as PortIndex;
        const basePort = firstOngoing.ports[port]!;
        ports[port] = {
          input: { frame: f, port, buttons: 0x8000, stickX: 80, stickY: -80 },
          state: basePort.state
            ? {
                ...basePort.state,
                frame: f,
                damagePercent: i % 20,
                hitstunCounter: i % 5,
              }
            : undefined,
        };
      }
      return { frame: f, ports, items: [], hazardFlags: 0 };
    });

    const pauses: PauseSpan[] = [
      makePauseSpan(Math.min(120, baseReplay.frames.length - 1), 0, 180),
      makePauseSpan(Math.min(600, baseReplay.frames.length - 1), 1, 95),
    ];

    const v4Bytes = await serializeReplay({
      gameFamily: baseReplay.header.gameFamily,
      fileId: null,
      goodName: baseReplay.header.goodName,
      clientName: "RMG-K v4 test",
      recordedAtEpochMillis: baseReplay.header.recordedAtEpochMillis,
      matchStart: baseReplay.matchStart,
      matchSettings: baseReplay.matchSettings,
      frames: baseReplay.frames,
      countdownFrames,
      pauses,
      matchEnd: baseReplay.matchEnd,
      matchResult: baseReplay.matchResult,
    });
    const v4Replay = await parseReplay(v4Bytes);

    expect(v4Replay.countdownFrames?.length).toBe(180);
    expect(v4Replay.pauses?.length).toBe(2);
    expect(v4Replay.hasPauseData).toBe(true);
    expect(v4Replay.frames.length).toBe(baseReplay.frames.length);

    // Game ID must be identical
    expect(
      gameIdFor(v4Replay.header.recordedAtEpochMillis, v4Replay.frames.length),
    ).toBe(
      gameIdFor(
        baseReplay.header.recordedAtEpochMillis,
        baseReplay.frames.length,
      ),
    );

    // Compare identical recorded settings. The older fixture has no rules,
    // while the modern writer fills its absent flags with explicit zeroes.
    // Check that conversion separately from countdown/pause invariance.
    const recordedAt = new Date(baseReplay.header.recordedAtEpochMillis);
    const baseSummary = summarizeReplay({
      replay: baseReplay,
      sourceName: demoName,
      recordedAt,
    });
    const v4Summary = summarizeReplay({
      replay: v4Replay,
      sourceName: demoName,
      recordedAt,
    });
    expect(baseSummary.rules).toBe("Unknown");
    expect(v4Summary.rules).toBe("U");
    expect(v4Summary).toEqual({ ...baseSummary, rules: "U" });
    const withoutCountdown = summarizeReplay({
      replay: { ...v4Replay, countdownFrames: [], pauses: [] },
      sourceName: demoName,
      recordedAt,
    });
    expect(v4Summary).toEqual(withoutCountdown);

    // Every individual analysis module must produce deeply identical output
    const ports = baseSummary.ports.map((p) => p.port);
    const [pA, pB] = ports as [PortIndex, PortIndex];

    expect(computeMicroStats(v4Replay, pA)).toEqual(
      computeMicroStats(baseReplay, pA),
    );
    expect(computeMicroStats(v4Replay, pB)).toEqual(
      computeMicroStats(baseReplay, pB),
    );
    expect(computeNeutralHitEvents(v4Replay)).toEqual(
      computeNeutralHitEvents(baseReplay),
    );
    expect(computeNeutralHitsStats(v4Replay, pA)).toEqual(
      computeNeutralHitsStats(baseReplay, pA),
    );
    expect(computeEdgeGuardEvents(v4Replay)).toEqual(
      computeEdgeGuardEvents(baseReplay),
    );
    expect(computeLedgeTrapEvents(v4Replay)).toEqual(
      computeLedgeTrapEvents(baseReplay),
    );
    expect(computeAngelInvincibilityEvents(v4Replay)).toEqual(
      computeAngelInvincibilityEvents(baseReplay),
    );
    expect(computeClassifiedSituations(v4Replay)).toEqual(
      computeClassifiedSituations(baseReplay),
    );
    expect(computeKillCombos(v4Replay)).toEqual(computeKillCombos(baseReplay));
    expect(extractAllHitsWithDI(v4Replay)).toEqual(
      extractAllHitsWithDI(baseReplay),
    );
    expect(collectHeatmapPoints(v4Replay, pA, pB, false)).toEqual(
      collectHeatmapPoints(baseReplay, pA, pB, false),
    );
    expect(classifyMatchFrames(v4Replay, pA, pB)).toEqual(
      classifyMatchFrames(baseReplay, pA, pB),
    );
    expect(findStockLossFrames(v4Replay, pA, pB)).toEqual(
      findStockLossFrames(baseReplay, pA, pB),
    );
    expect(computeRecoveryVerdictFrames(v4Replay)).toEqual(
      computeRecoveryVerdictFrames(baseReplay),
    );
    expect(computeRecoveryVerdictSpans(v4Replay)).toEqual(
      computeRecoveryVerdictSpans(baseReplay),
    );
    const v4FThrowEvents = computeJigglypuffFThrowEvents(v4Replay);
    const baseFThrowEvents = computeJigglypuffFThrowEvents(baseReplay);
    expect(v4FThrowEvents).toEqual(baseFThrowEvents);
    expect(computeJigglypuffFThrowStats(v4FThrowEvents, pA)).toEqual(
      computeJigglypuffFThrowStats(baseFThrowEvents, pA),
    );
    const v4ShieldEvents = computeShieldPressureEvents(v4Replay);
    const baseShieldEvents = computeShieldPressureEvents(baseReplay);
    expect(v4ShieldEvents).toEqual(baseShieldEvents);
    expect(computeShieldPressureStats(v4ShieldEvents, pA)).toEqual(
      computeShieldPressureStats(baseShieldEvents, pA),
    );
    expect(
      extractEdgeGuardSituations(v4Replay, v4Summary, pA, pB, "session-1"),
    ).toEqual(
      extractEdgeGuardSituations(baseReplay, baseSummary, pA, pB, "session-1"),
    );

    // YouTube offset inference across a multi-game session must produce
    // identical inferred offsets regardless of countdownFrames / pauses.
    const storage = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
        removeItem: (k: string) => storage.delete(k),
        clear: () => storage.clear(),
      },
      configurable: true,
    });
    try {
      const inferOffsetFor = (summary: typeof baseSummary): number => {
        storage.clear();
        const anchorId = "anchor_game";
        saveVideoLink(anchorId, {
          videoId: "dQw4w9WgXcQ",
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          offsetSeconds: 100,
          viewMode: "video-pip",
          isOffsetManual: true,
        });
        recomputeInferredOffsets(
          [
            {
              id: anchorId,
              recordedAt: new Date(summary.recordedAt.getTime() - 120_000),
              frameCount: 3600,
            },
            {
              id: summary.id,
              recordedAt: summary.recordedAt,
              frameCount: summary.frameCount,
            },
          ],
          "dQw4w9WgXcQ",
          "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        );
        return loadVideoLink(summary.id)?.offsetSeconds ?? -1;
      };
      expect(inferOffsetFor(v4Summary)).toBe(inferOffsetFor(baseSummary));
    } finally {
      Object.defineProperty(globalThis, "localStorage", {
        value: prevStorage,
        configurable: true,
      });
    }
  }, 15_000);

  it("animates sakura petals smoothly during negative countdown frames without vanishing", () => {
    const ellipseAlphas: number[] = [];
    let currentAlpha = 1;
    const noop = () => {};
    const fakeCtx = new Proxy(
      {
        ellipse: () => {
          ellipseAlphas.push(currentAlpha);
        },
        createLinearGradient: () => ({ addColorStop: noop }),
        createRadialGradient: () => ({ addColorStop: noop }),
        get globalAlpha() {
          return currentAlpha;
        },
        set globalAlpha(v: number) {
          currentAlpha = v;
        },
      } as Record<string, unknown>,
      {
        get(target, prop, receiver) {
          if (prop in target) return Reflect.get(target, prop, receiver);
          return noop;
        },
      },
    ) as unknown as CanvasRenderingContext2D;

    const camera = new Camera(960, 540);
    drawStageMatureSakuraTree(fakeCtx, camera, 0, 0, -120, false);

    // Petals should be drawn during negative countdown frames with positive alpha
    expect(ellipseAlphas.length).toBeGreaterThan(0);
    for (const alpha of ellipseAlphas) {
      expect(alpha).toBeGreaterThan(0.01);
      expect(alpha).toBeLessThanOrEqual(1);
    }
  });

  it("handles pre-GO aborts across summarizeReplay and every analysis module without crashing", () => {
    const preGoAbort = makeReplay({ countdownCount: 120, ongoingCount: 0 });
    const summary = summarizeReplay({
      replay: preGoAbort,
      sourceName: "pre-go-abort.rmgr",
      recordedAt: new Date(preGoAbort.header.recordedAtEpochMillis),
    });

    expect(summary.frameCount).toBe(0);
    expect(summary.ports).toHaveLength(2);
    expect(computeMicroStats(preGoAbort, 0)).toEqual({});
    expect(computeNeutralHitEvents(preGoAbort)).toEqual([]);
    expect(computeNeutralHitsStats(preGoAbort, 0).totalHitsLanded).toBe(0);
    expect(computeEdgeGuardEvents(preGoAbort)).toEqual([]);
    expect(computeLedgeTrapEvents(preGoAbort)).toEqual([]);
    expect(computeAngelInvincibilityEvents(preGoAbort)).toEqual([]);
    expect(computeClassifiedSituations(preGoAbort)).toEqual([]);
    expect(computeKillCombos(preGoAbort)).toEqual([]);
    expect(extractAllHitsWithDI(preGoAbort)).toEqual([]);
    expect(collectHeatmapPoints(preGoAbort, 0, 1, false)).toEqual({
      perspective: [],
      opponent: [],
    });
    expect(classifyMatchFrames(preGoAbort, 0, 1)).toEqual([]);
    expect(findStockLossFrames(preGoAbort, 0, 1)).toEqual([]);
    expect(computeRecoveryVerdictFrames(preGoAbort)).toEqual([]);
  });
  it("handles familyVersion 5 files: bigint itemToggles, UTF-8 names, JSON-safe summaries", async () => {
    const base = makeReplay({ countdownCount: 120, ongoingCount: 300 });
    const bytes = await serializeReplay({
      gameFamily: base.header.gameFamily,
      fileId: null,
      goodName: GoodName.SmashRemix2_0_1,
      clientName: "v5 test",
      recordedAtEpochMillis: base.header.recordedAtEpochMillis,
      matchStart: {
        ...base.matchStart,
        playerNames: ["ジェイ", "Zoë", "", ""],
      },
      matchSettings: {
        ...base.matchSettings!,
        sceneFrameCounter: 7,
        itemToggles: 0x1_0000_0001n,
      },
      frames: base.frames,
      countdownFrames: base.countdownFrames,
      pauses: base.pauses,
      hasPauseData: true,
      matchEnd: base.matchEnd,
      matchResult: base.matchResult,
    });
    const replay = await parseReplay(bytes);

    expect(replay.header.familyVersion).toBe(5);
    expect(typeof replay.matchSettings?.itemToggles).toBe("bigint");
    expect(replay.matchStart.playerNames.slice(0, 2)).toEqual([
      "ジェイ",
      "Zoë",
    ]);
    expect(getPlaybackTimelineBounds(replay).initialIndex).toBe(0);

    const summary = summarizeReplay({
      replay,
      sourceName: "v5.rmgr",
      recordedAt: new Date(replay.header.recordedAtEpochMillis),
    });
    // Summaries are persisted as JSON; they must not carry the bigint.
    expect(() => JSON.stringify(summary)).not.toThrow();
    expect(summary.frameCount).toBe(300);
  });

  describe("opening a replay with countdown frames", () => {
    // matchView builds the controller from these bounds on every replay load,
    // so this mirrors initial load, switching replays, and the OS open-file path.
    function openController(replay: Replay, onChange = vi.fn()) {
      const b = getPlaybackTimelineBounds(replay);
      return new PlaybackController(
        b.totalCount,
        onChange,
        b.minIndex,
        b.initialIndex,
      );
    }

    it("rests paused at T=0 (GO), not the first countdown frame", () => {
      const replay = makeReplay({ countdownCount: 180, ongoingCount: 600 });
      const controller = openController(replay);
      expect(controller.currentIndex).toBe(0);
      expect(controller.isPlaying).toBe(false);
      expect(getPlaybackFrame(replay, controller.currentIndex)?.frame).toBe(0);
    });

    it("still opens at T=0 when the caller omits the initial index", () => {
      const replay = makeReplay({ countdownCount: 180, ongoingCount: 600 });
      const b = getPlaybackTimelineBounds(replay);
      const controller = new PlaybackController(
        b.totalCount,
        vi.fn(),
        b.minIndex,
      );
      expect(controller.currentIndex).toBe(0);
    });

    it("keeps the countdown reachable by stepping and scrubbing back", () => {
      const replay = makeReplay({ countdownCount: 180, ongoingCount: 600 });
      const controller = openController(replay);
      controller.stepBackward();
      expect(getPlaybackFrame(replay, controller.currentIndex)?.frame).toBe(-1);
      controller.seek(-1000);
      expect(controller.currentIndex).toBe(-180);
      expect(getPlaybackFrame(replay, controller.currentIndex)?.frame).toBe(
        -180,
      );
    });

    it("returns to T=0 when switching to another replay or replaying from the end", () => {
      vi.stubGlobal(
        "requestAnimationFrame",
        vi.fn(() => 1),
      );
      vi.stubGlobal("cancelAnimationFrame", vi.fn());
      const first = makeReplay({ countdownCount: 180, ongoingCount: 600 });
      const controller = openController(first);
      controller.seek(-90);

      const second = makeReplay({ countdownCount: 90, ongoingCount: 300 });
      const b = getPlaybackTimelineBounds(second);
      controller.setFrameCount(b.totalCount, b.minIndex, b.initialIndex);
      expect(controller.currentIndex).toBe(0);
      expect(controller.minIndex).toBe(-90);

      controller.seek(controller.maxIndex);
      controller.play();
      expect(controller.currentIndex).toBe(0);
      controller.pause();
      vi.unstubAllGlobals();
    });

    it("opens a countdown-only (pre-GO abort) replay at its first frame", () => {
      const replay = makeReplay({ countdownCount: 90, ongoingCount: 0 });
      expect(openController(replay).currentIndex).toBe(-90);
    });
  });
});
