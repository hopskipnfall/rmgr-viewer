import { describe, it, expect } from "vitest";
import {
  renderMatchTimeline,
  COUNTDOWN_SEGMENT_COLOR,
  GO_BOUNDARY_COLOR,
  OPPONENT_STOCK_LOSS_COLOR,
  PAUSE_MARKER_COLOR,
  STOCK_LOSS_MARKER_WIDTH_PX,
} from "./matchTimelineRenderer.js";
import { MAIN_PLAYER_COLOR } from "./players.js";
import type {
  FrameClassification,
  StockLossMarker,
} from "../packages/smash-analysis/src/index.js";

describe("matchTimelineRenderer", () => {
  it("renders opponent stock losses with red color and perspective stock losses with blue color", () => {
    interface FillRectCall {
      x: number;
      y: number;
      width: number;
      height: number;
      fillStyle: string;
    }

    const fillRectCalls: FillRectCall[] = [];
    let currentFillStyle = "";

    const fakeCtx = {
      get fillStyle() {
        return currentFillStyle;
      },
      set fillStyle(val: string) {
        currentFillStyle = val;
      },
      fillRect(x: number, y: number, width: number, height: number) {
        fillRectCalls.push({
          x,
          y,
          width,
          height,
          fillStyle: currentFillStyle,
        });
      },
      clearRect: () => {},
    };

    const fakeCanvas = {
      getContext: () => fakeCtx,
      width: 1000,
      height: 40,
    } as unknown as HTMLCanvasElement;

    const classifications: FrameClassification[] = [
      "neutral",
      "neutral",
      "advantage",
      "advantage",
      "disadvantage",
      "disadvantage",
      "other",
      "other",
      "neutral",
      "neutral",
    ];

    const stockLossMarkers: StockLossMarker[] = [
      { frameIndex: 4, side: "opponent" },
      { frameIndex: 7, side: "perspective" },
    ];

    renderMatchTimeline(fakeCanvas, classifications, stockLossMarkers);

    // Verify stock loss markers were rendered across full canvas height
    const opponentLossDraws = fillRectCalls.filter(
      (c) =>
        c.fillStyle === OPPONENT_STOCK_LOSS_COLOR &&
        c.height === fakeCanvas.height,
    );
    expect(opponentLossDraws.length).toBe(1);
    expect(opponentLossDraws[0]!.width).toBeGreaterThanOrEqual(
      STOCK_LOSS_MARKER_WIDTH_PX,
    );
    expect(OPPONENT_STOCK_LOSS_COLOR).toBe("#ef4444");

    const perspectiveLossDraws = fillRectCalls.filter(
      (c) =>
        c.fillStyle === MAIN_PLAYER_COLOR && c.height === fakeCanvas.height,
    );
    expect(perspectiveLossDraws.length).toBe(1);
    expect(perspectiveLossDraws[0]!.width).toBeGreaterThanOrEqual(
      STOCK_LOSS_MARKER_WIDTH_PX,
    );

    // Verify dark outline precedes the marker draws
    const outlineCalls = fillRectCalls.filter(
      (c) => c.fillStyle === "rgba(0, 0, 0, 0.9)",
    );
    expect(outlineCalls.length).toBe(2);
    for (const outline of outlineCalls) {
      expect(outline.height).toBe(fakeCanvas.height);
      expect(outline.width).toBeGreaterThan(STOCK_LOSS_MARKER_WIDTH_PX);
    }
  });

  it("handles empty classifications gracefully", () => {
    let cleared = false;
    const fakeCtx = {
      clearRect: () => {
        cleared = true;
      },
      fillRect: () => {},
    };
    const fakeCanvas = {
      getContext: () => fakeCtx,
      width: 500,
      height: 20,
    } as unknown as HTMLCanvasElement;

    renderMatchTimeline(fakeCanvas, []);
    expect(cleared).toBe(true);
  });

  it("renders countdown band, GO boundary, shifted stock losses, and amber double-bar pause markers", () => {
    interface FillRectCall {
      x: number;
      y: number;
      width: number;
      height: number;
      fillStyle: string;
    }

    const fillRectCalls: FillRectCall[] = [];
    let currentFillStyle = "";
    const fakeCtx = {
      get fillStyle() {
        return currentFillStyle;
      },
      set fillStyle(val: string) {
        currentFillStyle = val;
      },
      fillRect(x: number, y: number, width: number, height: number) {
        fillRectCalls.push({
          x,
          y,
          width,
          height,
          fillStyle: currentFillStyle,
        });
      },
      clearRect: () => {},
    };
    const fakeCanvas = {
      getContext: () => fakeCtx,
      width: 1000,
      height: 40,
    } as unknown as HTMLCanvasElement;

    const classifications: FrameClassification[] = new Array(80).fill(
      "neutral",
    );
    renderMatchTimeline(
      fakeCanvas,
      classifications,
      [{ frameIndex: 40, side: "opponent" }],
      {
        countdownFrameCount: 20,
        totalFrameCount: 100,
        pauseMarkers: [
          {
            frameIndex: 20,
            afterFrame: 20,
            pausingPort: 0,
            durationFrames: 120,
            durationSeconds: 2,
          },
          {
            frameIndex: 60,
            afterFrame: 60,
            pausingPort: 1,
            durationFrames: 90,
            durationSeconds: 1.5,
          },
        ],
      },
    );

    // Countdown segment occupies first 20% (x=0, width=200)
    const countdownDraws = fillRectCalls.filter(
      (c) => c.fillStyle === COUNTDOWN_SEGMENT_COLOR,
    );
    expect(countdownDraws).toHaveLength(1);
    expect(countdownDraws[0]!.x).toBe(0);
    expect(countdownDraws[0]!.width).toBeCloseTo(200);

    // GO boundary tick sits at x ≈ 200
    const goDraws = fillRectCalls.filter(
      (c) => c.fillStyle === GO_BOUNDARY_COLOR,
    );
    expect(goDraws).toHaveLength(1);
    expect(goDraws[0]!.x + goDraws[0]!.width / 2).toBeCloseTo(200);

    // Stock loss marker at ongoing frame 40 -> shifted to slot 60 -> x ≈ 600
    const stockDraws = fillRectCalls.filter(
      (c) =>
        c.fillStyle === OPPONENT_STOCK_LOSS_COLOR &&
        c.height === fakeCanvas.height,
    );
    expect(stockDraws).toHaveLength(1);
    expect(stockDraws[0]!.x + stockDraws[0]!.width / 2).toBeCloseTo(600);

    // 2 pause markers -> 4 amber vertical bars (2 parallel bars per pause)
    const pauseBars = fillRectCalls.filter(
      (c) => c.fillStyle === PAUSE_MARKER_COLOR,
    );
    expect(pauseBars).toHaveLength(4);
    for (const bar of pauseBars) {
      expect(bar.height).toBe(fakeCanvas.height);
    }
  });

  it("renders countdown band for pre-GO abort when classifications is empty", () => {
    const fillRectCalls: Array<{ fillStyle: string; width: number }> = [];
    let currentFillStyle = "";
    const fakeCtx = {
      get fillStyle() {
        return currentFillStyle;
      },
      set fillStyle(val: string) {
        currentFillStyle = val;
      },
      fillRect(_x: number, _y: number, width: number) {
        fillRectCalls.push({ fillStyle: currentFillStyle, width });
      },
      clearRect: () => {},
    };
    const fakeCanvas = {
      getContext: () => fakeCtx,
      width: 500,
      height: 20,
    } as unknown as HTMLCanvasElement;

    renderMatchTimeline(fakeCanvas, [], [], {
      countdownFrameCount: 60,
      totalFrameCount: 60,
    });

    expect(fillRectCalls).toHaveLength(1);
    expect(fillRectCalls[0]!.fillStyle).toBe(COUNTDOWN_SEGMENT_COLOR);
    expect(fillRectCalls[0]!.width).toBeCloseTo(500);
  });
});
