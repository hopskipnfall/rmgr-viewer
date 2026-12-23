/**
 * Known platform/ground geometry, by stageId (see lookups.ts STAGE_NAMES).
 *
 * Derived empirically: a character's positionX is locked to the exact edge
 * X while in the Teeter action state (0x23), which only occurs standing at
 * the very edge of a surface. Scanned every recorded match's Teeter frames
 * and clustered positionX by surface - every edge came out as a single
 * exact float across hundreds of samples and many characters, so these are
 * ground truth, not estimates.
 *
 * Dream Land's ground leftX/rightX were originally recorded as ∓2278 via
 * that method, but a real ledge-grab visualization bug (a grounded
 * character at X=2318 wrongly reading as past the edge) plus an
 * independent data source both point to ∓2318 as the correct value -
 * corrected here. That same independent source also corrected the three
 * side/top platforms' X ranges (their Y values were already right and are
 * unchanged) - the Teeter-based method apparently had the same kind of
 * systematic offset on every platform, not just the ground.
 *
 * The other stages are drawn from their collision data instead (stageData.ts,
 * stageShape.ts); only their blast zones come through here.
 */
import { StageId } from "@hopskipnfall/rmgr";
import { STAGE_DATA } from "./stageData.js";

export interface PlatformSpec {
  leftX: number;
  rightX: number;
  y: number;
  kind: "ground" | "platform";
}

export const DREAM_LAND_STAGE_ID = StageId.DreamLand;

const DREAM_LAND_GROUND: PlatformSpec = {
  leftX: -2318,
  rightX: 2318,
  y: 0,
  kind: "ground",
};
const DREAM_LAND_LEFT_PLATFORM: PlatformSpec = {
  leftX: -1841,
  rightX: -951,
  y: 904,
  kind: "platform",
};
const DREAM_LAND_RIGHT_PLATFORM: PlatformSpec = {
  leftX: 951,
  rightX: 1892,
  y: 907,
  kind: "platform",
};
const DREAM_LAND_TOP_PLATFORM: PlatformSpec = {
  leftX: -570,
  rightX: 570,
  y: 1542,
  kind: "platform",
};

const DREAM_LAND_PLATFORMS: PlatformSpec[] = [
  DREAM_LAND_GROUND,
  DREAM_LAND_LEFT_PLATFORM,
  DREAM_LAND_RIGHT_PLATFORM,
  DREAM_LAND_TOP_PLATFORM,
];

const STAGE_GEOMETRY: Partial<Record<number, PlatformSpec[]>> = {
  [DREAM_LAND_STAGE_ID]: DREAM_LAND_PLATFORMS,
};

/**
 * Ground-to-side-platform vertical gap. Used to calibrate player marker
 * sizes to real character height (see characterSizes.ts) - the left/right
 * platforms sit at slightly different heights (904 vs 907), so this is
 * their average.
 */
export const DREAM_LAND_SIDE_PLATFORM_GAP =
  (DREAM_LAND_LEFT_PLATFORM.y + DREAM_LAND_RIGHT_PLATFORM.y) / 2 -
  DREAM_LAND_GROUND.y;

export function stageGeometry(
  stageId: number | undefined,
): PlatformSpec[] | undefined {
  return stageId !== undefined ? STAGE_GEOMETRY[stageId] : undefined;
}

export interface LedgePoint {
  x: number;
  y: number;
  side: "left" | "right";
}

/**
 * The two grabbable ledges (main stage edges) for a stage, derived from its
 * "ground" platform - side/top platforms don't have grabbable ledges. See
 * ledgeGrabRange.ts for the reach/grab-zone logic built on top of these.
 */
export function stageLedges(
  stageId: number | undefined,
): readonly [LedgePoint, LedgePoint] | undefined {
  const platforms = stageGeometry(stageId);
  const ground = platforms?.find((p) => p.kind === "ground");
  if (!ground) return undefined;
  return [
    { x: ground.leftX, y: ground.y, side: "left" },
    { x: ground.rightX, y: ground.y, side: "right" },
  ];
}

/**
 * Stage blast zone (death boundary) coordinates in world units.
 *
 * Derived empirically from recorded match death coordinates:
 * - Left blast zone: X <= -9000
 * - Right blast zone: X >= 9000
 * - Bottom blast zone: Y <= -3500
 * - Top blast zone: Y >= 8300
 */
export interface BlastZoneSpec {
  leftX: number;
  rightX: number;
  bottomY: number;
  topY: number;
}

export const DREAM_LAND_BLAST_ZONE: BlastZoneSpec = {
  leftX: -9000,
  rightX: 9000,
  bottomY: -3500,
  topY: 8300,
};

const STAGE_BLAST_ZONES: Partial<Record<number, BlastZoneSpec>> = {
  [DREAM_LAND_STAGE_ID]: DREAM_LAND_BLAST_ZONE,
};

export function stageBlastZone(
  stageId: number | undefined,
): BlastZoneSpec | undefined {
  if (stageId === undefined) return undefined;
  const measured = STAGE_BLAST_ZONES[stageId];
  if (measured) return measured;
  const data = STAGE_DATA[stageId];
  if (!data) return undefined;
  const [topY, bottomY, rightX, leftX] = data.blastZone;
  return { leftX, rightX, bottomY, topY };
}

/**
 * Whether the neutral analysis (openings, edge guards, ledge traps,
 * recoveries) applies to a stage. Each one needs its rules rethought per
 * stage, so only Dream Land has it.
 */
export function supportsNeutralAnalysis(stageId: number | undefined): boolean {
  return stageId === DREAM_LAND_STAGE_ID;
}

export interface StageHeatmapBounds {
  readonly leftX: number;
  readonly rightX: number;
  readonly bottomY: number;
  readonly topY: number;
}

/**
 * Tightly framed heatmap bounds around the stage with a balanced buffer area.
 * For Dream Land (stage width 4636, height 2614):
 * - X span [-3200, 3200] (width 6400): ~72.4% stage width with ~882 units buffer on each side.
 * - Y span [-1440, 2400] (height 3840): ground at y=0, top platform at y=1542, hull bottom at y=-1072.
 * - Aspect ratio: 6400 / 3840 = 5 / 3 = 1.6667, matching the 600x360 heatmap canvas (1:1 pixel aspect ratio).
 */
export const DREAM_LAND_HEATMAP_BOUNDS: StageHeatmapBounds = {
  leftX: -3200,
  rightX: 3200,
  bottomY: -1440,
  topY: 2400,
};

const STAGE_HEATMAP_BOUNDS: Partial<Record<number, StageHeatmapBounds>> = {
  [DREAM_LAND_STAGE_ID]: DREAM_LAND_HEATMAP_BOUNDS,
};

export function stageHeatmapBounds(
  stageId: number | undefined,
): StageHeatmapBounds | undefined {
  return stageId !== undefined ? STAGE_HEATMAP_BOUNDS[stageId] : undefined;
}

export interface StageVertex {
  readonly x: number;
  readonly y: number;
}

export interface StageSlopes {
  readonly leftSlope: readonly StageVertex[];
  readonly rightSlope: readonly StageVertex[];
  /**
   * Complete closed silhouette polygon of the stage landmass (main floor,
   * descending left/right slopes, and bottom boundary).
   */
  readonly bodyPolygon: readonly StageVertex[];
}

/**
 * Dream Land descending cliff slope vertices:
 * Left slope: (-2318, 0) -> (-2307, -124) -> (-2290, -331) -> (-2075, -834) -> (-1972, -1072)
 * Right slope: exact mirror across x=0
 */
export const DREAM_LAND_LEFT_SLOPE: readonly StageVertex[] = [
  { x: -2318, y: 0 },
  { x: -2307, y: -124 },
  { x: -2290, y: -331 },
  { x: -2075, y: -834 },
  { x: -1972, y: -1072 },
];

export const DREAM_LAND_RIGHT_SLOPE: readonly StageVertex[] = [
  { x: 2318, y: 0 },
  { x: 2307, y: -124 },
  { x: 2290, y: -331 },
  { x: 2075, y: -834 },
  { x: 1972, y: -1072 },
];

export const DREAM_LAND_BODY_POLYGON: readonly StageVertex[] = [
  { x: -2318, y: 0 },
  { x: 2318, y: 0 },
  { x: 2307, y: -124 },
  { x: 2290, y: -331 },
  { x: 2075, y: -834 },
  { x: 1972, y: -1072 },
  { x: -1972, y: -1072 },
  { x: -2075, y: -834 },
  { x: -2290, y: -331 },
  { x: -2307, y: -124 },
];

const STAGE_SLOPES: Partial<Record<number, StageSlopes>> = {
  [DREAM_LAND_STAGE_ID]: {
    leftSlope: DREAM_LAND_LEFT_SLOPE,
    rightSlope: DREAM_LAND_RIGHT_SLOPE,
    bodyPolygon: DREAM_LAND_BODY_POLYGON,
  },
};

export function stageSlopes(
  stageId: number | undefined,
): StageSlopes | undefined {
  return stageId !== undefined ? STAGE_SLOPES[stageId] : undefined;
}
