/**
 * Turns a stage's collision lines (stageData.ts) into what gets drawn: the
 * surfaces fighters stand on, the solid bodies under them, and the remaining
 * walls and ceilings.
 */
import {
  type StageLine,
  type StageData,
} from "../packages/smash-analysis/src/index.js";

export { stageData } from "../packages/smash-analysis/src/index.js";

/** Vertex flag (mp/mpdef.h): a floor that can be dropped through. */
const PASS_FLAG = 0x4000;

export interface ShapePoint {
  readonly x: number;
  readonly y: number;
}

export interface StageSurface {
  /** "platform" can be dropped through, "ground" can't. */
  readonly kind: "ground" | "platform";
  readonly points: readonly ShapePoint[];
}

export interface StageShape {
  readonly surfaces: readonly StageSurface[];
  /** Closed polygons to fill. */
  readonly bodies: readonly (readonly ShapePoint[])[];
  /** Walls and ceilings. */
  readonly edges: readonly (readonly ShapePoint[])[];
}

interface Chain {
  points: ShapePoint[];
  hasSides: boolean;
  /** The widest floor segment in the chain. */
  floor?: readonly [ShapePoint, ShapePoint] | undefined;
}

const same = (a: ShapePoint, b: ShapePoint): boolean =>
  a.x === b.x && a.y === b.y;

type Segment = readonly [ShapePoint, ShapePoint] | undefined;

const wider = (a: Segment, b: Segment): Segment =>
  !a || (b && Math.abs(b[1].x - b[0].x) > Math.abs(a[1].x - a[0].x)) ? b : a;

/** Even-odd rule. */
function contains(polygon: readonly ShapePoint[], { x, y }: ShapePoint) {
  let inside = false;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length]!;
    if (a.y > y !== b.y > y) {
      if (x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)) inside = !inside;
    }
  });
  return inside;
}

/** A closed chain lying above its own floor is a room: hollow, not a body. */
function isRoom({ points, floor }: Chain): boolean {
  if (!floor || !same(points[0]!, points[points.length - 1]!)) return false;
  const [a, b] = floor;
  return !contains(points, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 1 });
}

/** A floor line split wherever it changes between solid and pass-through. */
function floorSurfaces(line: StageLine): StageSurface[] {
  const surfaces: { kind: StageSurface["kind"]; points: ShapePoint[] }[] = [];
  for (let i = 0; i + 1 < line.points.length; i++) {
    const [x, y, flags] = line.points[i]!;
    const [nextX, nextY] = line.points[i + 1]!;
    const kind = flags & PASS_FLAG ? "platform" : "ground";
    let surface = surfaces[surfaces.length - 1];
    if (surface?.kind !== kind) {
      surface = { kind, points: [{ x, y }] };
      surfaces.push(surface);
    }
    surface.points.push({ x: nextX, y: nextY });
  }
  return surfaces;
}

/** Joins lines that share end points into as few paths as possible. */
function chain(parts: Chain[]): Chain[] {
  const chains: Chain[] = [];
  const rest = [...parts];
  while (rest.length) {
    const current = rest.shift()!;
    for (let i = 0; i < rest.length; i++) {
      const next = rest[i]!;
      const head = current.points[0]!;
      const tail = current.points[current.points.length - 1]!;
      const start = next.points[0]!;
      const end = next.points[next.points.length - 1]!;
      let points: ShapePoint[];
      if (same(tail, start)) {
        points = [...current.points, ...next.points.slice(1)];
      } else if (same(tail, end)) {
        points = [...current.points, ...next.points.slice(0, -1).reverse()];
      } else if (same(head, end)) {
        points = [...next.points, ...current.points.slice(1)];
      } else if (same(head, start)) {
        points = [...next.points.slice(1).reverse(), ...current.points];
      } else continue;
      current.points = points;
      current.hasSides ||= next.hasSides;
      current.floor = wider(current.floor, next.floor);
      rest.splice(i, 1);
      i = -1;
    }
    chains.push(current);
  }
  return chains;
}

/**
 * The polygon a chain of solid lines encloses. Walls that run off the bottom
 * of the stage leave the chain open, so it is squared off at its lowest point.
 */
function body({ points }: Chain): ShapePoint[] {
  const head = points[0]!;
  const tail = points[points.length - 1]!;
  if (same(head, tail)) return points.slice(0, -1);
  const bottom = Math.min(...points.map((p) => p.y));
  return [...points, { x: tail.x, y: bottom }, { x: head.x, y: bottom }].filter(
    (p, i, all) => !same(p, all[(i + 1) % all.length]!),
  );
}

export function buildStageShape(lines: readonly StageLine[]): StageShape {
  const surfaces = lines
    .filter((line) => line.kind === "floor")
    .flatMap(floorSurfaces);
  const edges = lines
    .filter((line) => line.kind !== "floor")
    .map((line) => line.points.map(([x, y]) => ({ x, y })));
  const solid = [
    ...surfaces
      .filter((surface) => surface.kind === "ground")
      .map((s) => ({
        points: [...s.points],
        hasSides: false,
        floor: s.points
          .slice(1)
          .map((p, i): Segment => [s.points[i]!, p])
          .reduce(wider, undefined),
      })),
    ...edges.map((points) => ({ points: [...points], hasSides: true })),
  ];
  // A floor with no wall or ceiling attached encloses nothing.
  const bodies = chain(solid)
    .filter((c) => c.hasSides)
    .filter((c) => !isRoom(c))
    .map(body);
  return { surfaces, bodies, edges };
}

const shapes = new Map<StageData, StageShape>();

export function stageShape(data: StageData): StageShape {
  let shape = shapes.get(data);
  if (!shape) {
    shape = buildStageShape(data.lines);
    shapes.set(data, shape);
  }
  return shape;
}
