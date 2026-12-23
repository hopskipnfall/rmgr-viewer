import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { parseReplay, type Replay } from "@hopskipnfall/rmgr";
import { Camera } from "./camera.js";
import { aggregateFilteredGames } from "./data/aggregate.js";
import { summarizeReplay, type GameSummary } from "./data/gameSummary.js";
import { stageName } from "./lookups.js";
import { classifyMatchFrames } from "./matchTimeline.js";
import { computeNeutralHitsStats } from "./neutralHits.js";
import { STAGE_CAMERA_VALUES } from "./originalCameraData.js";
import { drawStage } from "./renderer/stage/stageGeometry.js";
import { STAGE_IDS, stageData } from "./stageData.js";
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

/** World 1-1, Game Boy Land, Rainbow Road, Toad's Turnpike, Poke Floats. */
const ALL_MOVING = [0x61, 0x88, 0xa3, 0xa6, 0xc6];

/** Every stage with fixed geometry except Dream Land. */
const OTHERS = STAGE_IDS.filter(
  (id) => id !== DREAM_LAND_STAGE_ID && !ALL_MOVING.includes(id),
);

/** Time Twister's stage select preview, which has no data. */
const UNKNOWN_STAGE_ID = 0xd3;

describe("extracted stage data", () => {
  const dreamLand = stageData(DREAM_LAND_STAGE_ID)!;

  it("covers every battle stage, once", () => {
    expect(new Set(STAGE_IDS).size).toBe(STAGE_IDS.length);
    // 0x0f is Race to the Finish, a bonus stage.
    expect(STAGE_IDS.filter((id) => id < 0x29)).toEqual(
      [...Array(17).keys()].filter((id) => id !== 0x0f),
    );
    // Remix's own, 0x29 to 0xd7, without the bonus stages.
    const remix = STAGE_IDS.filter((id) => id >= 0x29);
    expect(remix).toHaveLength(129);
    expect([remix[0], remix.at(-1)]).toEqual([0x29, 0xd7]);
    for (const id of STAGE_IDS) expect(stageData(id), `${id}`).toBeDefined();
  });

  it("gives every stage a sane blast zone around its camera bounds", () => {
    for (const id of STAGE_IDS) {
      const [top, bottom, right, left] = stageData(id)!.blastZone;
      const camera = stageData(id)!.cameraBounds;
      // Sector Z Remix's left edge is right of the origin, so no sign test there.
      expect(bottom < 0 && top > 0 && left < right, `${id}`).toBe(true);
      expect(top, `${id}`).toBeGreaterThan(camera[0]);
      expect(bottom, `${id}`).toBeLessThan(camera[1]);
      expect(right, `${id}`).toBeGreaterThan(camera[2]);
      expect(left, `${id}`).toBeLessThan(camera[3]);
    }
  });

  it("names every stage", () => {
    for (const id of STAGE_IDS) {
      expect(stageName(id, "en"), `${id}`).not.toMatch(/^Stage 0x/);
    }
    expect(stageName(0x29, "en")).toBe("Deku Tree");
    expect(stageName(UNKNOWN_STAGE_ID, "en")).toBe("Stage 0xd3");
  });

  it("draws nothing that only ever moves", () => {
    const empty = STAGE_IDS.filter((id) => !stageData(id)!.lines.length);
    expect(empty).toEqual(ALL_MOVING);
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

  it("leaves a walled room hollow", () => {
    // Allstar Rest Area is a floor inside two walls and a ceiling.
    expect(stageShape(stageData(0x8b)!).bodies).toEqual([]);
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
    expect(stageBlastZone(0x29)).toEqual({
      topY: 8100,
      bottomY: -5000,
      rightX: 10000,
      leftX: -11000,
    });
    expect(stageBlastZone(UNKNOWN_STAGE_ID)).toBeUndefined();
    expect(stageBlastZone(undefined)).toBeUndefined();
  });

  it("agrees with the camera's bounds", () => {
    for (const id of STAGE_IDS) {
      expect(STAGE_CAMERA_VALUES[id]!.slice(0, 4), `${id}`).toEqual(
        stageData(id)!.cameraBounds,
      );
    }
  });

  it("gives every stage surfaces that reach into its blast zone", () => {
    for (const id of OTHERS) {
      const { leftX, rightX, topY, bottomY } = stageBlastZone(id)!;
      const { surfaces } = stageShape(stageData(id)!);
      expect(surfaces.length, `stage ${id}`).toBeGreaterThan(0);
      // Some floors run on past the zone, to its edge or beyond.
      for (const { points } of surfaces) {
        const xs = points.map((p) => p.x);
        const ys = points.map((p) => p.y);
        expect(
          Math.min(...xs) < rightX &&
            Math.max(...xs) > leftX &&
            Math.max(...ys) > bottomY &&
            Math.min(...ys) < topY,
          `stage ${id}`,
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
      const shape = stageShape(stageData(id)!);
      expect(draw(id), `stage ${id}`).toEqual({
        fills: shape.bodies.length,
        strokes: shape.edges.length + 3 * shape.surfaces.length,
      });
    }
  });

  it("still draws something with no data or nothing fixed", () => {
    for (const id of ALL_MOVING) expect(draw(id).strokes).toBeGreaterThan(0);
    expect(draw(UNKNOWN_STAGE_ID).strokes).toBeGreaterThan(0);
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
