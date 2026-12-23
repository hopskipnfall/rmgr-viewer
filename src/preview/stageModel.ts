/**
 * What the stage preview needs to know about a stage, worked out from the
 * app's stage data. Nothing here lists stages by hand, so stages added to the
 * data show up by themselves.
 */
import { StageId } from "@hopskipnfall/rmgr";
import { STAGE_NAMES } from "../lookups.js";
import { STAGE_IDS } from "../stageData.js";
import { stageBlastZone } from "../stageGeometry.js";
import { stageData, stageShape } from "../stageShape.js";

export interface StageEntry {
  id: number;
  group: "original" | "remix";
  hasData: boolean;
}

export interface Point {
  x: number;
  y: number;
}

/** A world rectangle, as Camera.showRect() takes it. */
export interface ViewRect {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

export interface Bounds {
  leftX: number;
  rightX: number;
  bottomY: number;
  topY: number;
}

export type ViewPreset = "fit" | "close";

/** Vertex flag (mp/mpdef.h): a floor whose ends can be grabbed. */
const CLIFF_FLAG = 0x8000;

/** Final Destination is the last stage id of the original game. */
const LAST_ORIGINAL_STAGE_ID: number = StageId.FinalDestination;

/** Every stage with a name or with geometry, in id order. */
export function listStages(): StageEntry[] {
  const ids = new Set([...Object.keys(STAGE_NAMES).map(Number), ...STAGE_IDS]);
  return [...ids]
    .sort((a, b) => a - b)
    .map((id) => ({
      id,
      group: id <= LAST_ORIGINAL_STAGE_ID ? "original" : "remix",
      hasData: stageData(id) !== undefined,
    }));
}

export function cameraBounds(stageId: number): Bounds | undefined {
  const data = stageData(stageId);
  if (!data) return undefined;
  const [topY, bottomY, rightX, leftX] = data.cameraBounds;
  return { leftX, rightX, bottomY, topY };
}

/**
 * The grabbable ends of the floors: ends of a line whose last segment there is
 * flagged as a cliff. Left out are ends another floor carries on from, ends at
 * the foot of a wall, and ends beyond the blast zone.
 */
export function ledgePoints(stageId: number): Point[] {
  const lines = stageData(stageId)?.lines ?? [];
  const blast = stageBlastZone(stageId);
  const ledges: Point[] = [];
  for (const line of lines) {
    const count = line.points.length;
    if (line.kind !== "floor" || count < 2) continue;
    // A vertex's flags describe the segment that starts at it.
    const ends = [
      { point: line.points[0]!, flags: line.points[0]![2] },
      { point: line.points[count - 1]!, flags: line.points[count - 2]![2] },
    ];
    for (const { point, flags } of ends) {
      const [x, y] = point;
      if (!(flags & CLIFF_FLAG)) continue;
      if (blast && (x <= blast.leftX || x >= blast.rightX)) continue;
      const blocked = lines.some(
        (other) =>
          other !== line &&
          other.kind !== "ceil" &&
          other.points.some(([px, py]) => px === x && py === y) &&
          (other.kind === "floor" || other.points.some(([, py]) => py > y)),
      );
      if (!blocked) ledges.push({ x, y });
    }
  }
  return ledges;
}

function rectAround(bounds: Bounds, margin: number): ViewRect {
  return {
    centerX: (bounds.leftX + bounds.rightX) / 2,
    centerY: (bounds.bottomY + bounds.topY) / 2,
    width: (bounds.rightX - bounds.leftX) * (1 + margin),
    height: (bounds.topY - bounds.bottomY) * (1 + margin),
  };
}

/** "fit" shows the whole blast zone, "close" just the stage itself. */
export function viewRect(
  stageId: number,
  preset: ViewPreset,
): ViewRect | undefined {
  const blast = stageBlastZone(stageId);
  const data = stageData(stageId);
  if (!blast || !data) return undefined;
  const shape = stageShape(data);
  const points = shape.surfaces.flatMap((s) => s.points);
  if (preset === "fit") return rectAround(blast, 0.06);
  // Nothing fixed to close in on.
  if (points.length === 0) return rectAround(cameraBounds(stageId)!, 0.06);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const lowest = Math.min(...ys, ...shape.bodies.flat().map((p) => p.y));
  // Floors that run on past the camera bounds are cut off there.
  const limit = cameraBounds(stageId)!;
  return rectAround(
    {
      leftX: Math.max(Math.min(...xs), limit.leftX),
      rightX: Math.min(Math.max(...xs), limit.rightX),
      // Room under the stage, and for a fighter above the top.
      bottomY: Math.max(lowest - 200, limit.bottomY),
      topY: Math.min(Math.max(...ys) + 700, limit.topY),
    },
    0.08,
  );
}

/** Height of a path at `x`, the highest if it passes there more than once. */
function heightAt(points: readonly Point[], x: number): number | undefined {
  let best: number | undefined;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue;
    const y =
      a.x === b.x
        ? Math.max(a.y, b.y)
        : a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
    if (best === undefined || y > best) best = y;
  }
  return best;
}

/** Where a fighter dropped at `point` would land; `point` itself if nowhere. */
export function dropPoint(stageId: number, point: Point): Point {
  const data = stageData(stageId);
  if (!data) return point;
  // A little tolerance, so a click just under a floor still lands on it.
  const limit = point.y + 100;
  let best: number | undefined;
  for (const surface of stageShape(data).surfaces) {
    const y = heightAt(surface.points, point.x);
    if (y === undefined || y > limit) continue;
    if (best === undefined || y > best) best = y;
  }
  return best === undefined ? point : { x: point.x, y: best };
}

/** The middle of the widest piece of solid ground (or of any floor). */
export function standPoint(stageId: number): Point | undefined {
  const data = stageData(stageId);
  if (!data) return undefined;
  const { surfaces } = stageShape(data);
  const ground = surfaces.filter((s) => s.kind === "ground");
  let best: { x: number; y: number; width: number } | undefined;
  for (const { points } of ground.length ? ground : surfaces) {
    const xs = points.map((p) => p.x);
    const width = Math.max(...xs) - Math.min(...xs);
    const x = (Math.max(...xs) + Math.min(...xs)) / 2;
    const y = heightAt(points, x);
    if (y !== undefined && (!best || width > best.width)) {
      best = { x, y, width };
    }
  }
  return best && { x: best.x, y: best.y };
}
