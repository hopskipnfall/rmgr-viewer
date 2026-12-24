import { describe, expect, it } from "vitest";
import {
  renderNeutralHeatmap,
  HEATMAP_ME_COLOR,
  HEATMAP_OPPONENT_COLOR,
} from "./neutralHeatmapRenderer.js";
import { DREAM_LAND_STAGE_ID } from "../packages/smash-analysis/src/index.js";

describe("renderNeutralHeatmap", () => {
  it("draws using blue (HEATMAP_ME_COLOR) when target is me and ignores opponent points", () => {
    const fillStyles: string[] = [];
    let fillRectCalls = 0;
    const fakeCtx = {
      clearRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fillRect: () => {
        fillRectCalls++;
        fillStyles.push(fakeCtx.fillStyle);
      },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
    };
    const fakeCanvas = {
      getContext: () => fakeCtx,
      width: 600,
      height: 360,
    } as unknown as HTMLCanvasElement;

    renderNeutralHeatmap(
      fakeCanvas,
      DREAM_LAND_STAGE_ID,
      {
        perspective: [{ x: 0, y: 0 }],
        opponent: [{ x: 100, y: 0 }],
      },
      "me",
    );

    expect(fillRectCalls).toBe(9);
    expect(fakeCtx.fillStyle).toBe(HEATMAP_ME_COLOR);
    expect(fillStyles).toContain(HEATMAP_ME_COLOR);
    expect(fillStyles).not.toContain(HEATMAP_OPPONENT_COLOR);
  });

  it("draws using red (HEATMAP_OPPONENT_COLOR) when target is opponent and hides perspective character", () => {
    const fillStyles: string[] = [];
    let fillRectCalls = 0;
    const fakeCtx = {
      clearRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fillRect: () => {
        fillRectCalls++;
        fillStyles.push(fakeCtx.fillStyle);
      },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
    };
    const fakeCanvas = {
      getContext: () => fakeCtx,
      width: 600,
      height: 360,
    } as unknown as HTMLCanvasElement;

    renderNeutralHeatmap(
      fakeCanvas,
      DREAM_LAND_STAGE_ID,
      {
        perspective: [{ x: 0, y: 0 }],
        opponent: [{ x: 100, y: 0 }],
      },
      "opponent",
    );

    expect(fillRectCalls).toBe(9);
    expect(fakeCtx.fillStyle).toBe(HEATMAP_OPPONENT_COLOR);
    expect(fillStyles).toContain(HEATMAP_OPPONENT_COLOR);
    expect(fillStyles).not.toContain(HEATMAP_ME_COLOR);
  });

  it("brightens overlapping squares when points are close to each other", () => {
    const alphas: number[] = [];
    const fakeCtx = {
      clearRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fillRect: () => {
        alphas.push(fakeCtx.globalAlpha);
      },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
    };
    const fakeCanvas = {
      getContext: () => fakeCtx,
      width: 600,
      height: 360,
    } as unknown as HTMLCanvasElement;

    // Two points 1 cell width apart horizontally
    renderNeutralHeatmap(
      fakeCanvas,
      DREAM_LAND_STAGE_ID,
      {
        perspective: [
          { x: 0, y: 0 },
          { x: 150, y: 0 },
        ],
        opponent: [],
      },
      "me",
    );

    // Some cells overlap and have higher weight than isolated peripheral cells
    expect(alphas.length).toBeGreaterThan(9);
    const maxAlpha = Math.max(...alphas);
    const minAlpha = Math.min(...alphas);
    expect(maxAlpha).toBeCloseTo(1, 1);
    expect(minAlpha).toBeLessThan(maxAlpha);
  });
});

describe("neutralHeatmap i18n", () => {
  it("provides correct English and Japanese labels including dynamic angel toggle labels", async () => {
    const { TRANSLATIONS } = await import("./i18n.js");
    const en = TRANSLATIONS.en;
    const ja = TRANSLATIONS.ja;

    expect(en.neutralHeatmapTitle).toBe("Neutral Heatmap");
    expect(en.neutralHeatmapCollapseTitle).toBe(
      "Collapse / expand Neutral Heatmap",
    );
    expect(en.neutralHeatmapTargetMe).toBe("Me");
    expect(en.neutralHeatmapTargetOpponent).toBe("Opponent");
    expect(en.neutralHeatmapAngelToggleLabelMe).toBe(
      "Only first 5s after opponent respawns (angel invincibility)",
    );
    expect(en.neutralHeatmapAngelToggleLabelOpponent).toBe(
      "Only first 5s after I respawn (angel invincibility)",
    );

    expect(ja.neutralHeatmapTitle).toBe("ニュートラルヒートマップ");
    expect(ja.neutralHeatmapCollapseTitle).toBe(
      "ニュートラルヒートマップの折りたたみ / 展開",
    );
    expect(ja.neutralHeatmapTargetMe).toBe("自分");
    expect(ja.neutralHeatmapTargetOpponent).toBe("相手");
    expect(ja.neutralHeatmapAngelToggleLabelMe).toBe(
      "相手のリスポーン無敵時間の最初の5秒のみ表示",
    );
    expect(ja.neutralHeatmapAngelToggleLabelOpponent).toBe(
      "自分のリスポーン無敵時間の最初の5秒のみ表示",
    );
  });
});
