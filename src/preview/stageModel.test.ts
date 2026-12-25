import { describe, expect, it } from "vitest";
import { STAGE_IDS, stageBlastZone } from "@hopskipnfall/rmgr-analysis";
import {
  DREAM_LAND_STAGE_ID,
  stageLedges,
} from "@hopskipnfall/rmgr-analysis/drawing";
import {
  cameraBounds,
  dropPoint,
  ledgePoints,
  listStages,
  standPoint,
  viewRect,
} from "./stageModel.js";

describe("stage preview model", () => {
  it("lists every stage with data, and named ones without", () => {
    const stages = listStages();
    const ids = stages.map((s) => s.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    for (const id of STAGE_IDS) {
      expect(stages.find((s) => s.id === id)?.hasData).toBe(true);
    }
    expect(stages.find((s) => s.id === 15)?.hasData).toBe(false);
  });

  it("groups the original game's stages apart from Remix's", () => {
    const stages = listStages();
    expect(stages.find((s) => s.id === 16)?.group).toBe("original");
    for (const stage of stages.filter((s) => s.id > 16)) {
      expect(stage.group).toBe("remix");
    }
  });

  it("finds Dream Land's measured ledges from the collision flags", () => {
    const measured = stageLedges(DREAM_LAND_STAGE_ID)!;
    expect(ledgePoints(DREAM_LAND_STAGE_ID)).toEqual(
      measured.map(({ x, y }) => ({ x, y })),
    );
  });

  it("leaves out ledges under a wall or beyond the blast zone", () => {
    // Mushroom Kingdom: the pit's two sides, not the pipe's foot or the far
    // ends of the floors.
    expect(ledgePoints(8).map((p) => p.x)).toEqual([870, -885]);
  });

  it("has no ledges or views for a stage without data", () => {
    expect(ledgePoints(15)).toEqual([]);
    expect(viewRect(15, "fit")).toBeUndefined();
    expect(cameraBounds(15)).toBeUndefined();
    expect(standPoint(15)).toBeUndefined();
  });

  it("fits the whole blast zone, or closes in on the stage", () => {
    for (const { id } of listStages().filter((s) => s.hasData)) {
      const blast = stageBlastZone(id)!;
      const fit = viewRect(id, "fit")!;
      expect(fit.centerX - fit.width / 2).toBeLessThan(blast.leftX);
      expect(fit.centerX + fit.width / 2).toBeGreaterThan(blast.rightX);
      expect(fit.centerY - fit.height / 2).toBeLessThan(blast.bottomY);
      expect(fit.centerY + fit.height / 2).toBeGreaterThan(blast.topY);
      expect(viewRect(id, "close")!.width).toBeLessThan(fit.width);
    }
  });

  it("drops a fighter onto the floor below, or leaves them in the air", () => {
    expect(dropPoint(DREAM_LAND_STAGE_ID, { x: 0, y: 3000 })).toEqual({
      x: 0,
      y: 1542,
    });
    expect(dropPoint(DREAM_LAND_STAGE_ID, { x: 0, y: 1000 })).toEqual({
      x: 0,
      y: 0,
    });
    expect(dropPoint(DREAM_LAND_STAGE_ID, { x: 8000, y: 100 })).toEqual({
      x: 8000,
      y: 100,
    });
  });

  it("stands a fighter on the main ground by default", () => {
    expect(standPoint(DREAM_LAND_STAGE_ID)).toEqual({ x: 0, y: 0 });
  });
});
