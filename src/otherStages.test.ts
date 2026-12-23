import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { parseReplay, type Replay } from "@hopskipnfall/rmgr";
import { Camera } from "./camera.js";
import { aggregateFilteredGames } from "./data/aggregate.js";
import { summarizeReplay, type GameSummary } from "./data/gameSummary.js";
import { classifyMatchFrames } from "./matchTimeline.js";
import { computeNeutralHitsStats } from "./neutralHits.js";
import { STAGE_CAMERA_VALUES } from "./originalCameraData.js";
import { drawStage } from "./renderer/stage/stageGeometry.js";
import { STAGE_DATA } from "./stageData.js";
import {
  DREAM_LAND_BLAST_ZONE,
  DREAM_LAND_LEFT_SLOPE,
  DREAM_LAND_RIGHT_SLOPE,
  DREAM_LAND_STAGE_ID,
  stageBlastZone,
  stageGeometry,
  stageLedges,
} from "./stageGeometry.js";
import { buildStageShape, stageShape } from "./stageShape.js";

/** Every stage with data except Dream Land. */
const OTHERS = Object.keys(STAGE_DATA)
  .map(Number)
  .filter((id) => id !== DREAM_LAND_STAGE_ID);

describe("extracted stage data", () => {
  const dreamLand = STAGE_DATA[DREAM_LAND_STAGE_ID]!;

  it("covers every versus stage", () => {
    // 0x0f is Race to the Finish, a bonus stage.
    expect(Object.keys(STAGE_DATA).map(Number)).toEqual(
      [...Array(17).keys()].filter((id) => id !== 0x0f),
    );
  });

  it("matches Dream Land's measured surfaces and slopes", () => {
    const { surfaces, bodies } = buildStageShape(dreamLand.lines);
    const measured = stageGeometry(DREAM_LAND_STAGE_ID)!;
    expect(surfaces).toHaveLength(measured.length);
    for (const platform of measured) {
      const match = surfaces.find((s) => s.points[0]!.y === platform.y)!;
      const xs = match.points.map((p) => p.x);
      expect([Math.min(...xs), Math.max(...xs)]).toEqual([
        platform.leftX,
        platform.rightX,
      ]);
      expect(match.kind).toBe(platform.kind);
    }
    expect(bodies).toHaveLength(1);
    for (const vertex of [
      ...DREAM_LAND_LEFT_SLOPE,
      ...DREAM_LAND_RIGHT_SLOPE,
    ]) {
      expect(bodies[0]).toContainEqual(vertex);
    }
  });

  it("flags Dream Land's ledges", () => {
    const flagged = dreamLand.lines
      .filter((line) => line.kind === "floor")
      .filter((line) => line.points[0]![2] & 0x8000);
    expect(flagged).toHaveLength(1);
    const ends = [flagged[0]!.points[0]!, flagged[0]!.points.at(-1)!];
    expect(ends.map(([x]) => x).sort((a, b) => a - b)).toEqual(
      stageLedges(DREAM_LAND_STAGE_ID)!.map((ledge) => ledge.x),
    );
  });

  it("has each stage's own blast zone", () => {
    expect(stageBlastZone(DREAM_LAND_STAGE_ID)).toBe(DREAM_LAND_BLAST_ZONE);
    expect(dreamLand.blastZone).toEqual([8300, -3500, 9000, -9000]);
    expect(stageBlastZone(0x01)).toEqual({
      topY: 11000,
      bottomY: -6500,
      rightX: 14000,
      leftX: -14000,
    });
    expect(stageBlastZone(0x29)).toBeUndefined();
    expect(stageBlastZone(undefined)).toBeUndefined();
  });

  it("agrees with the camera's bounds", () => {
    for (const [id, data] of Object.entries(STAGE_DATA)) {
      expect(STAGE_CAMERA_VALUES[Number(id)]!.slice(0, 4)).toEqual(
        data!.cameraBounds,
      );
    }
  });

  it("gives every stage surfaces that reach into its blast zone", () => {
    for (const id of OTHERS) {
      const { leftX, rightX, topY, bottomY } = stageBlastZone(id)!;
      const { surfaces } = stageShape(STAGE_DATA[id]!);
      expect(surfaces.length).toBeGreaterThan(0);
      // Mushroom Kingdom's side floors run on past the zone.
      for (const { points } of surfaces) {
        expect(
          points.some(
            (p) => p.x > leftX && p.x < rightX && p.y > bottomY && p.y < topY,
          ),
        ).toBe(true);
      }
    }
  });
});

describe("drawing a stage", () => {
  const draw = (stageId: number | undefined) => {
    const calls = { fills: 0, strokes: 0 };
    const gradient = { addColorStop: () => {} };
    const ctx = new Proxy(
      {
        fill: () => calls.fills++,
        stroke: () => calls.strokes++,
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
      } as Record<string, unknown>,
      { get: (target, name: string) => target[name] ?? (() => {}) },
    ) as unknown as CanvasRenderingContext2D;
    drawStage(ctx, new Camera(800, 600), stageId, 0, "grid");
    return calls;
  };

  it("draws bodies and three lines per surface, and no scenery", () => {
    for (const id of OTHERS) {
      const shape = stageShape(STAGE_DATA[id]!);
      expect(draw(id), `stage ${id}`).toEqual({
        fills: shape.bodies.length,
        strokes: shape.edges.length + 3 * shape.surfaces.length,
      });
    }
  });

  it("still draws something on a stage with no data", () => {
    expect(draw(0x29).strokes).toBeGreaterThan(0);
    expect(draw(undefined).strokes).toBeGreaterThan(0);
  });
});

describe("neutral analysis off Dream Land", () => {
  let replay: Replay;
  let dreamLand: GameSummary;

  const onStage = (stageId: number): Replay => ({
    ...replay,
    matchSettings: { ...replay.matchSettings!, stageId },
  });
  const summarize = (r: Replay) =>
    summarizeReplay(
      { replay: r, sourceName: "demo", recordedAt: new Date(0) },
      null,
    );
  const aggregate = (summaries: GameSummary[]) =>
    aggregateFilteredGames(
      summaries.map((summary) => ({
        summary,
        yourPort: summary.ports[0]!.port,
        oppPort: summary.ports[1]!.port,
      })),
    );

  beforeAll(async () => {
    const path = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../public/replays/20260813-175723-George-Harold.rmgr",
    );
    replay = await parseReplay(new Uint8Array(readFileSync(path)));
    dreamLand = summarize(replay);
  });

  it("finds no openings and leaves the timeline plain", () => {
    const [a, b] = dreamLand.ports.map((p) => p.port);
    const jungle = onStage(0x02);
    expect(classifyMatchFrames(replay, a!, b!)).toContain("advantage");
    expect(new Set(classifyMatchFrames(jungle, a!, b!))).toEqual(
      new Set(["unanalyzed"]),
    );
    expect(computeNeutralHitsStats(jungle, a!).averageHitsPerStock).toBeNull();
  });

  it("stores no analysis for the game", () => {
    for (const stats of Object.values(summarize(onStage(0x02)).statsByPort)) {
      expect(stats).toMatchObject({
        openingsWon: 0,
        openingsLost: 0,
        neutralHitsLanded: 0,
        recoverySituations: 0,
        ledgeTrapSituations: 0,
      });
    }
  });

  it("leaves those games out of the totals, older summaries included", () => {
    const alone = aggregate([dreamLand]);
    expect(alone.openingsWon + alone.openingsLost).toBeGreaterThan(0);
    // A summary stored before the gate still has its openings.
    const older = { ...dreamLand, stageId: 0x02 };
    const mixed = aggregate([dreamLand, older]);
    for (const key of [
      "openingsWon",
      "openingsLost",
      "neutralHitsPerStock",
      "stocksTaken",
      "damageDealtOnOpenings",
      "totalFrames",
    ] as const) {
      expect(mixed[key], key).toEqual(alone[key]);
    }
    expect(mixed.totalGames).toBe(2);
    expect(aggregate([older]).neutralHitsPerStock).toBeNull();
    expect(aggregate([older]).openingShare).toBeNull();
  });
});
