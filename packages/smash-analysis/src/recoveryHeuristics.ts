/**
 * Recovery-reachability classifiers, ported from
 * /Users/ness/workspaces/smashremix/docs/recovery-analysis-plan.md's Python simulators
 * (scripts/recovery_analysis/*.py) and independently validated there against real replay data
 * (1,733/1,733 correct as of this port). Pure physics only - no replay-scanning logic; see
 * packages/smash-analysis/src/recoveryVerdicts.ts for how this gets applied to a real Replay.
 *
 * NA (US) character variants, plus their JP region variants -- per the Game Expert session's
 * smashremix decomp audit (2026-09-11): Fox, Samus, Pikachu, Jigglypuff, and Kirby are genuinely
 * region-independent for recovery physics; DK, Link, Falcon, and Yoshi have real region-specific
 * constants (see each one's own `_JP` attrs object/constant for exactly what differs). See
 * SUPPORTED_CHARACTERS' own doc comment for the full character list. Dream Land only.
 */

import {
  DREAM_LAND_BLAST_ZONE,
  DREAM_LAND_RIGHT_SLOPE,
} from "./stageGeometry.js";

// ---------------------------------------------------------------------------
// Shared Dream Land geometry/physics helpers (dreamland_common.py, ported 1:1)
// ---------------------------------------------------------------------------

export const LEDGE_L_X = -2318.0;
export const LEDGE_R_X = 2318.0;
const CORNER_WINDOW = 800.0;

// Dream Land solid underside collision geometry from ssb-decomp-re
// (104_StagePupupuFile2.c MPGeometryData + src/mp/mpprocess.c).
//
// In SSB64, every fighter's environmental collision box (ECB, `MPObjectColl`
// `{ top, center, bottom = 0, width }`) is a diamond with vertices at
// (0, 0), (0, top), and (±width, center). `mpProcessRunLWallCollisionAdjNew` /
// `mpProcessRunRWallCollisionAdjNew` push `x` outside the Minkowski sum of the
// cliff wall with this diamond while leaving `y` intact, and
// `mpProcessRunCeilCollisionAdjNew` pushes `y` below `ceilY = -1072 - top`
// while leaving `x` intact.
const DREAM_LAND_HULL_TOP_HALF_X = DREAM_LAND_RIGHT_SLOPE[0]!.x; // 2318
const DREAM_LAND_HULL_BOTTOM_VERTEX =
  DREAM_LAND_RIGHT_SLOPE[DREAM_LAND_RIGHT_SLOPE.length - 1]!;
const DREAM_LAND_HULL_BOTTOM_Y = DREAM_LAND_HULL_BOTTOM_VERTEX.y; // -1072
const DREAM_LAND_HULL_BOTTOM_HALF_X = DREAM_LAND_HULL_BOTTOM_VERTEX.x; // 1972
const HULL_SURFACE_EPS = 1e-3;

interface FighterEcb {
  readonly top: number;
  readonly center: number;
  readonly width: number;
}

interface UndersideEdge {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  /** Geometric outward normal of the Minkowski boundary edge (for incoming crossing test). */
  readonly gnx: number;
  readonly gny: number;
  /** Real SSB64 cliff-wall / ceiling outward normal (104_StagePupupuFile2.c) for move angle rules. */
  readonly nx: number;
  readonly ny: number;
  readonly kind: "ceil" | "wall";
  readonly side: 0 | 1 | -1;
}

interface DreamLandEcbHull {
  readonly ceilY: number;
  readonly maxHalfX: number;
  readonly rightVertices: readonly { readonly x: number; readonly y: number }[];
  readonly edges: readonly UndersideEdge[];
}

function buildDreamLandEcbHull(ecb: FighterEcb): DreamLandEcbHull {
  const pts = DREAM_LAND_RIGHT_SLOPE;
  const ceilY = DREAM_LAND_HULL_BOTTOM_Y - ecb.top;
  const maxHalfX = DREAM_LAND_HULL_TOP_HALF_X + ecb.width;

  // Compute the 4 real cliff-wall outward unit normals from 104_StagePupupuFile2.c.
  const slopeNormals: { nx: number; ny: number }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const edx = b.x - a.x;
    const edy = b.y - a.y;
    const len = Math.hypot(edx, edy);
    slopeNormals.push({ nx: -edy / len, ny: edx / len });
  }

  // Exact right-hand Minkowski boundary DreamLand ⊕ (-ECB_diamond). Since
  // width / (top - center) > max(slope dx/dy) (~0.433) for every supported
  // fighter, the boundary is the 7-vertex monotone-Y polyline from (2318, 0)
  // down to (1972, -1072 - top).
  const rightVertices: { x: number; y: number }[] = [
    { x: pts[0]!.x, y: pts[0]!.y },
    ...pts.map((p) => ({ x: p.x + ecb.width, y: p.y - ecb.center })),
    { x: DREAM_LAND_HULL_BOTTOM_HALF_X, y: ceilY },
  ];

  const edges: UndersideEdge[] = [
    // Flat underside ceiling (y = -1072 - top, normal pointing straight down).
    {
      ax: -DREAM_LAND_HULL_BOTTOM_HALF_X,
      ay: ceilY,
      bx: DREAM_LAND_HULL_BOTTOM_HALF_X,
      by: ceilY,
      gnx: 0,
      gny: -1,
      nx: 0,
      ny: -1,
      kind: "ceil",
      side: 0,
    },
  ];

  for (let i = 0; i < rightVertices.length - 1; i++) {
    const a = rightVertices[i]!;
    const b = rightVertices[i + 1]!;
    const edx = b.x - a.x;
    const edy = b.y - a.y;
    const len = Math.hypot(edx, edy);
    const rgnx = -edy / len;
    const rgny = edx / len;
    // Upper corner flank uses top cliff normal; lower corner flank uses bottom cliff normal.
    const realNormal =
      i === 0
        ? slopeNormals[0]!
        : i <= slopeNormals.length
          ? slopeNormals[i - 1]!
          : slopeNormals[slopeNormals.length - 1]!;
    edges.push({
      ax: a.x,
      ay: a.y,
      bx: b.x,
      by: b.y,
      gnx: rgnx,
      gny: rgny,
      nx: realNormal.nx,
      ny: realNormal.ny,
      kind: "wall",
      side: 1,
    });
    edges.push({
      ax: -a.x,
      ay: a.y,
      bx: -b.x,
      by: b.y,
      gnx: -rgnx,
      gny: rgny,
      nx: -realNormal.nx,
      ny: realNormal.ny,
      kind: "wall",
      side: -1,
    });
  }

  return { ceilY, maxHalfX, rightVertices, edges };
}

// Verified fighter `map_coll` (`{ top, center, bottom = 0, width }`) from
// ssb-decomp-re relocData `*Main.c` (identical US/JP for all 9 fighters).
const HULL_MEDIUM = buildDreamLandEcbHull({
  top: 400,
  center: 250,
  width: 150,
}); // Fox, Link, Falcon
const HULL_HEAVY = buildDreamLandEcbHull({ top: 500, center: 250, width: 150 }); // DK, Samus
const HULL_YOSHI = buildDreamLandEcbHull({ top: 400, center: 250, width: 210 }); // Yoshi
const HULL_PIKACHU = buildDreamLandEcbHull({
  top: 300,
  center: 150,
  width: 140,
}); // Pikachu
const HULL_PUFFBALL = buildDreamLandEcbHull({
  top: 230,
  center: 160,
  width: 130,
}); // Kirby, Jigglypuff
const HULL_MARIO = buildDreamLandEcbHull({
  top: 320,
  center: 190,
  width: 150,
}); // Mario (203_MarioMain.c)
const HULL_LUIGI = buildDreamLandEcbHull({
  top: 370,
  center: 250,
  width: 150,
}); // Luigi (221_LuigiMain.c)
const HULL_NESS = buildDreamLandEcbHull({
  top: 250,
  center: 140,
  width: 115,
}); // Ness (239_NessMain.c)
const HULL_NESS_PKT1 = buildDreamLandEcbHull({
  top: 100,
  center: 0,
  width: 100,
}); // PK Thunder 1 head projectile (239_NessMain.c:91, map_coll bottom=-100)

function dreamLandEcbHalfWidthAtY(y: number, hull: DreamLandEcbHull): number {
  const pts = hull.rightVertices;
  if (y >= pts[0]!.y) return pts[0]!.x;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (y <= a.y && y >= b.y) {
      const t = (a.y - y) / (a.y - b.y);
      return a.x + t * (b.x - a.x);
    }
  }
  return DREAM_LAND_HULL_BOTTOM_HALF_X;
}

function isInsideDreamLandEcbHull(
  x: number,
  y: number,
  hull: DreamLandEcbHull,
): boolean {
  return (
    y < 0 && y > hull.ceilY && Math.abs(x) < dreamLandEcbHalfWidthAtY(y, hull)
  );
}

interface UndersideCollisionResult {
  collided: boolean;
  x: number;
  y: number;
  nx: number;
  ny: number;
  kind: "ceil" | "wall" | null;
}

// Reused scratch object to avoid per-frame allocations inside search loops.
const undersideCollisionScratch: UndersideCollisionResult = {
  collided: false,
  x: 0,
  y: 0,
  nx: 0,
  ny: 0,
  kind: null,
};

/**
 * Resolves a single-frame step `(prevX, prevY) -> (x, y)` against Dream Land's
 * solid underside ceiling and cliff walls inflated by the fighter's SSB64 ECB
 * diamond (`104_StagePupupuFile2.c`, `src/mp/mpprocess.c`).
 *
 * Matches `mpProcessRunLWallCollisionAdjNew` / `mpProcessRunRWallCollisionAdjNew`
 * (pushes `x` outside the cliff wall while preserving full vertical motion `y`)
 * and `mpProcessRunCeilCollisionAdjNew` (pushes `y` below `-1072 - top` while
 * preserving full horizontal motion `x`). Returns the resolved position and
 * SSB64 surface normal `(nx, ny)` in `undersideCollisionScratch` so callers can
 * apply move-specific angle rules (Pikachu's 135° halt angle, Fox's 20° wall/
 * ceiling slide deflection).
 */
function resolveDreamLandUndersideCollision(
  prevX: number,
  prevY: number,
  x: number,
  y: number,
  hull: DreamLandEcbHull,
): UndersideCollisionResult {
  const out = undersideCollisionScratch;
  out.collided = false;
  out.x = x;
  out.y = y;
  out.nx = 0;
  out.ny = 0;
  out.kind = null;

  if (prevY >= 0 && y >= 0) return out;
  if (prevY <= hull.ceilY && y <= hull.ceilY) return out;
  if (
    (prevX <= -hull.maxHalfX && x <= -hull.maxHalfX) ||
    (prevX >= hull.maxHalfX && x >= hull.maxHalfX)
  ) {
    return out;
  }

  const dx = x - prevX;
  const dy = y - prevY;
  let bestT = 2;
  let hitEdge: UndersideEdge | null = null;
  const edges = hull.edges;

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]!;
    // Only collide with edges we are moving INTO (dot(vel, geometricOutwardNormal) < 0).
    if (dx * e.gnx + dy * e.gny >= 0) continue;
    const edx = e.bx - e.ax;
    const edy = e.by - e.ay;
    const denom = dx * edy - dy * edx;
    if (Math.abs(denom) < 1e-9) continue;
    const rx = e.ax - prevX;
    const ry = e.ay - prevY;
    const t = (rx * edy - ry * edx) / denom;
    const u = (rx * dy - ry * dx) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && t < bestT) {
      bestT = t;
      hitEdge = e;
    }
  }

  if (hitEdge !== null) {
    out.collided = true;
    out.nx = hitEdge.nx;
    out.ny = hitEdge.ny;
    out.kind = hitEdge.kind;
    if (hitEdge.kind === "ceil") {
      out.x = x;
      out.y = hull.ceilY - HULL_SURFACE_EPS;
    } else {
      const s = hitEdge.side;
      out.y = y;
      if (y >= 0) {
        out.x = s * (DREAM_LAND_HULL_TOP_HALF_X + HULL_SURFACE_EPS);
      } else if (y > hull.ceilY) {
        out.x = s * (dreamLandEcbHalfWidthAtY(y, hull) + HULL_SURFACE_EPS);
      } else if (x * s < DREAM_LAND_HULL_BOTTOM_HALF_X) {
        out.x = s * (DREAM_LAND_HULL_BOTTOM_HALF_X + HULL_SURFACE_EPS);
      } else {
        out.x = x;
      }
    }
    return out;
  }

  // Fallback if the step started or landed inside the hull without crossing an
  // edge (e.g. a starting frame right on the wall/ceiling boundary): push
  // outward to the nearest underside surface.
  if (isInsideDreamLandEcbHull(x, y, hull)) {
    const halfW = dreamLandEcbHalfWidthAtY(y, hull);
    const sideSign = x < 0 ? -1 : 1;
    const distWall = halfW - Math.abs(x);
    const distCeil = y - hull.ceilY;
    out.collided = true;
    if (distCeil <= distWall && Math.abs(x) <= DREAM_LAND_HULL_BOTTOM_HALF_X) {
      out.x = x;
      out.y = hull.ceilY - HULL_SURFACE_EPS;
      out.nx = 0;
      out.ny = -1;
      out.kind = "ceil";
    } else {
      out.x = sideSign * (halfW + HULL_SURFACE_EPS);
      out.y = y;
      out.nx = sideSign;
      out.ny = 0;
      out.kind = "wall";
    }
  } else if (
    prevY < 0 &&
    y >= 0 &&
    isInsideDreamLandEcbHull(prevX, prevY, hull) &&
    Math.abs(x) < DREAM_LAND_HULL_TOP_HALF_X
  ) {
    const sideSign = prevX < 0 ? -1 : 1;
    out.collided = true;
    out.x = sideSign * (DREAM_LAND_HULL_TOP_HALF_X + HULL_SURFACE_EPS);
    out.y = y;
    out.nx = sideSign;
    out.ny = 0;
    out.kind = "wall";
  }
  return out;
}

// canReachStage -> canReachLedge holds by construction (see checkLedgeGrab below), so
// outcomeThisFrame can no longer return a bare "stage" in practice -- landing on the floor always
// also satisfies the ledge check on the same frame, producing "both" instead. "both" can also
// occur independent of that (the probe and the body are different points that can each satisfy
// their own check on the same frame) -- callers must treat "both" as satisfying EITHER the
// "ledge" or "stage" branch.
export type Outcome = "ledge" | "stage" | "both" | null;

export function applyGravity(
  vy: number,
  gravity: number,
  tvel: number,
): number {
  vy -= gravity;
  if (vy < -tvel) vy = -tvel;
  return vy;
}

export function clampAirVelX(
  vx: number,
  stickX: number,
  accel: number,
  speedMax: number,
): number {
  const target = (stickX / 80.0) * speedMax;
  if (vx < target) {
    vx = Math.min(vx + accel * Math.abs(stickX), target);
  } else if (vx > target) {
    vx = Math.max(vx - accel * Math.abs(stickX), target);
  }
  return vx;
}

export function clampMagnitude(vx: number, maxSpeed: number): number {
  if (vx > maxSpeed) return maxSpeed;
  if (vx < -maxSpeed) return -maxSpeed;
  return vx;
}

export function applyFriction(vx: number, friction: number): number {
  if (vx > 0) vx = Math.max(vx - friction, 0.0);
  else if (vx < 0) vx = Math.min(vx + friction, 0.0);
  return vx;
}

/** ftPhysicsClampAirVelXStickRange + friction applied unconditionally afterward -- the special-
 * move-specific air-drift shape used by moves whose own physics function calls this directly
 * (Falcon Dive, Kirby Final Cutter), as opposed to the ordinary Fall-state clampAirVelX
 * target-interpolation above. Adds stick*accel then clamps to +-cap (rather than interpolating
 * toward a target), so a strong push and a low cap can make vx climb toward -- and hold at -- the
 * cap each frame, rather than smoothly approaching it. */
function clampAirVelXStickRange(
  vx: number,
  stickX: number,
  accel: number,
  cap: number,
  friction: number,
): number {
  if (Math.abs(stickX) >= 8) {
    vx = clampMagnitude(vx + stickX * accel, cap);
  }
  return applyFriction(vx, friction);
}

/** Interpolated x where the segment (prevX,prevY)->(x,y) crosses y=0 DESCENDING, or null if it
 * doesn't (either not descending, or doesn't bracket 0). Kept as the descending-only requirement
 * to match the decomp's real ledge-catch logic (ram-map.md section 4.6) -- an earlier version
 * dropped this requirement entirely and let characters "catch" while still ascending, which
 * collapsed predicted death rates to near-zero. That was reverted. */
function descendingCrossingX(
  prevX: number,
  prevY: number,
  x: number,
  y: number,
): number | null {
  if (!(y < prevY && prevY >= 0.0 && 0.0 >= y)) return null;
  const t = prevY / (prevY - y);
  return prevX + t * (x - prevX);
}

/**
 * A landing doesn't require the DESCENDING crossing of y=0 itself to fall strictly between both
 * edges -- per the user (2026-09-25): a real player who's already passing over the stage's X span
 * while still clearly above it (prevY/y both > 0) could simply stop drifting and fall straight
 * down onto it right there, rather than being forced to keep holding the stick all the way to
 * y=0 the way this simulation otherwise would. So EITHER the classic landing crossing (within
 * bounds) OR merely passing through the stage's X span while still airborne counts.
 *
 * REVISION HISTORY, for whoever touches this next: an earlier version of this relaxation instead
 * widened the OLD two-sided bound (LEDGE_L_X <= crossX <= LEDGE_R_X) to a one-sided check keyed off
 * a `targetLr` direction parameter ("only the edge you're drifting TOWARD matters"). That was a
 * real bug, not just an approximation: `targetLr` is the SEARCH BRANCH's arbitrary chosen drift
 * direction, not the character's actual starting side, and the search always tries BOTH directions
 * -- including the branch that drifts AWAY from the stage entirely. For that branch, the one-sided
 * check trivially passed once the character was already past the edge on the far side of their
 * OWN starting position (which is true almost immediately, since they started outside stage bounds
 * in the first place), producing unbounded false "reaches-stage" results with no cap on distance at
 * all (confirmed via a debug sweep: x = 10,000,000 falsely resolved "reaches-stage"). The X-span-
 * overlap check here needs no direction parameter and has no such failure mode: a branch drifting
 * away from the stage never re-enters [LEDGE_L_X, LEDGE_R_X] at all, so it correctly finds nothing.
 */
function checkLandsOnMainFloor(
  prevX: number,
  prevY: number,
  x: number,
  y: number,
): boolean {
  const crossX = descendingCrossingX(prevX, prevY, x, y);
  if (crossX !== null && LEDGE_L_X <= crossX && crossX <= LEDGE_R_X) {
    return true;
  }
  if (prevY > 0 && y > 0) {
    const xLo = Math.min(prevX, x);
    const xHi = Math.max(prevX, x);
    if (xHi >= LEDGE_L_X && xLo <= LEDGE_R_X) return true;
  }
  return false;
}

/** The real decomp ledge-catch mechanic (ram-map.md section 4.6): the ledge-grab PROBE is offset
 * from the character's own position by (lr*cliffcatchX, cliffcatchY), swept between frames, and
 * must cross y=0 DESCENDING within CORNER_WINDOW (800) units of the relevant corner. Tests both
 * corners (lr=+1 left, lr=-1 right) every frame.
 *
 * CORRECTION, found via a live-feature bug report (a real match where the recovering player's own
 * position never neared the ledge on a frame-for-frame body check, but the ledge-grab PROBE
 * clearly swept through the corner window) and confirmed against the decomp: an earlier version
 * of this function replaced this probe-offset mechanic with a symmetric window widened around the
 * character's own (non-offset) position, in order to force canReachStage to imply canReachLedge
 * as a strict guarantee. That traded real-game correctness for a consistency property -- the
 * probe-offset mechanic here is what the game actually does; the wide-window version was not.
 * Reverted. See checkLedgeGrab below for how canReachStage -> canReachLedge is restored as a
 * guarantee without touching this function. */
function checkLedgeGrabProbeOnly(
  prevX: number,
  prevY: number,
  x: number,
  y: number,
  cliffcatchX: number,
  cliffcatchY: number,
): boolean {
  for (const lr of [1, -1] as const) {
    const probePrevX = prevX + lr * cliffcatchX;
    const probePrevY = prevY + cliffcatchY;
    const probeX = x + lr * cliffcatchX;
    const probeY = y + cliffcatchY;
    const crossX = descendingCrossingX(probePrevX, probePrevY, probeX, probeY);
    if (crossX === null) continue;
    if (lr === 1) {
      if (
        LEDGE_L_X <= crossX &&
        crossX <= LEDGE_R_X &&
        crossX - LEDGE_L_X < CORNER_WINDOW
      )
        return true;
    } else {
      if (
        LEDGE_L_X <= crossX &&
        crossX <= LEDGE_R_X &&
        LEDGE_R_X - crossX < CORNER_WINDOW
      )
        return true;
    }
  }
  return false;
}

/** canReachStage -> canReachLedge holds by construction: the stage's own interaction hitboxes
 * physically prevent a character from crossing into the main floor's interior without first
 * passing through the cliff-grab area, and a player who can stick a landing on stage could just
 * as easily pull back and grab the ledge instead (the earlier, easier target on the same
 * approach). Both are real properties of the game, not conveniences -- so landing on the floor
 * (`stage` below) is OR'd in as a second, independently-true way to satisfy a ledge grab, alongside
 * (not instead of) the probe-offset mechanic in checkLedgeGrabProbeOnly, which is still needed on
 * its own for a character who never lands on the floor at all (e.g. undershooting right at the
 * corner). A bare "stage" return can't actually happen as a result -- landing on the floor always
 * also satisfies ledge on that same frame, so this returns "both" instead; "ledge" alone remains
 * possible on its own. `stage` is computed once and passed into the OR directly rather than via a
 * separate checkLedgeGrab helper that would recompute checkLandsOnMainFloor a second time. */
export function outcomeThisFrame(
  prevX: number,
  prevY: number,
  x: number,
  y: number,
  cliffcatchX: number,
  cliffcatchY: number,
): Outcome {
  const stage = checkLandsOnMainFloor(prevX, prevY, x, y);
  const ledge =
    stage ||
    checkLedgeGrabProbeOnly(prevX, prevY, x, y, cliffcatchX, cliffcatchY);
  if (stage && ledge) return "both";
  if (stage) return "stage";
  if (ledge) return "ledge";
  return null;
}

const STICK_TOWARD = 80;
const MAX_HELPLESS_FRAMES = 400;
/**
 * A simulated character below this height has died: Dream Land's real bottom blast zone. Was
 * -6000, which gave every simulated recovery ~2500 units of fall that don't exist in the game
 * (all 737 bottom-blast-zone deaths in the reference corpus happened between y = -3322 and -3500).
 */
const DEATH_Y = DREAM_LAND_BLAST_ZONE.bottomY;

// ---------------------------------------------------------------------------
// Closed-form replacements for the per-frame simulation primitives above
// (dreamland_analysis/closed_form.py, ported 1:1). Motivation: brute-force
// frame-by-frame simulation is fine for deriving/validating the physics, but
// too slow to run live, per-frame, in a viewer overlay -- Pikachu's search
// alone measured 35ms average / 477ms worst case per call on real match
// data. Each of these makes ONE strategy evaluation O(1)/O(log n) instead of
// O(n frames), while preserving the exact same outer search (same candidate
// delays/directions/angles, same physics constants, same crossing
// semantics) -- fuzz-verified against the original frame-stepped simulators
// to match up to floating-point rounding (not guaranteed bit-for-bit: two
// float computations of the "same" quantity via a different order of
// operations can differ by ~1 ULP, which only matters on a trajectory that
// lands within a ULP of an exact crossing threshold -- not reachable on any
// realistic replay-derived input, per the other side's fuzz testing).
//
// Within any single "phase" of constant gravity/tvel (applyGravity) and
// constant drift target/step (clampAirVelX), both vy(k) and vx(k) are
// piecewise ramp-then-flat functions of frame count k -- a linear ramp until
// hitting a cap (gravity's -tvel floor, drift's target ceiling/floor), then
// constant. That makes y(k) and x(k) piecewise quadratic-then-linear in k,
// evaluable in O(1) for any k without stepping through the frames in
// between. Finding the exact integer frame where a trajectory crosses a
// target height then becomes a binary search over that O(1) evaluator.
// ---------------------------------------------------------------------------

/** The smallest k >= 1 such that the UNCLAMPED formula vy0 - gravity*k has already dropped to or
 * past -tvel -- i.e. the first frame whose real (clamped) vy is exactly -tvel rather than the raw
 * unclamped value. Frames strictly before this are still unclamped. Returns 0 as a sentinel
 * meaning "already clamped from the start" when vy0 <= -tvel. Depends only on (vy0, gravity,
 * tvel), reusable across any number of y0/target combinations that share those three values. */
function gravityHitFrame(vy0: number, gravity: number, tvel: number): number {
  if (vy0 <= -tvel) return 0;
  return Math.max(1, Math.ceil((vy0 + tvel) / gravity - 1e-9));
}

/** vy after k frames (k >= 0) of repeatedly applying applyGravity from above. O(1). Pass a
 * precomputed nHit (from gravityHitFrame) to skip recomputing it. */
export function vyAtFrame(
  vy0: number,
  gravity: number,
  tvel: number,
  k: number,
  nHit?: number,
): number {
  if (k <= 0) return vy0;
  const n = nHit ?? gravityHitFrame(vy0, gravity, tvel);
  if (n === 0) return -tvel;
  if (k < n) return vy0 - gravity * k;
  return -tvel;
}

/** y after k frames of the same per-frame update as vyAtFrame, applied in the same order used
 * everywhere in this project: vy = applyGravity(...); y += vy (vy updated BEFORE the position
 * add). O(1) -- exact closed form of the arithmetic-sequence sum, not an approximation. */
export function yAtFrame(
  y0: number,
  vy0: number,
  gravity: number,
  tvel: number,
  k: number,
  nHit?: number,
): number {
  if (k <= 0) return y0;
  const n = nHit ?? gravityHitFrame(vy0, gravity, tvel);
  if (n === 0) return y0 + k * -tvel;
  if (k < n) return y0 + k * vy0 - (gravity * k * (k + 1)) / 2.0;
  // Frames 1..n-1 are unclamped; frame n onward is exactly -tvel each frame.
  const yAtPrehit = y0 + (n - 1) * vy0 - (gravity * (n - 1) * n) / 2.0;
  return yAtPrehit + (k - n + 1) * -tvel;
}

/** The smallest k >= 1 such that the unclamped ramp vx0 + sign*step*k has reached or passed
 * `target` -- i.e. the first frame whose real (clamped) vx is exactly `target` rather than the
 * raw unclamped ramp value. Frames strictly before this are still ramping. */
function driftReachFrame(vx0: number, target: number, step: number): number {
  const delta = target - vx0;
  return Math.max(1, Math.ceil(Math.abs(delta) / step - 1e-9));
}

/** vx after k frames of repeatedly applying clampAirVelX(vx, stickX, accel, speedMax), where
 * `target` is that call's implied target velocity ((stickX/80)*speedMax) and `step` is its
 * per-frame acceleration magnitude (accel*80, since stickX is always full-magnitude everywhere in
 * this project) -- OR, equivalently, applyFriction(vx, friction) via target=0, step=friction
 * directly (the same ramp-toward-target formula generalizes both). O(1). */
export function vxAtFrame(
  vx0: number,
  target: number,
  step: number,
  k: number,
): number {
  if (k <= 0) return vx0;
  const delta = target - vx0;
  if (step <= 0 || delta === 0) {
    // accel == 0 (or already at target) means clampAirVelX's own min/max is a no-op -- vx never
    // moves toward target at all, matching xAtFrame's treatment of this case.
    return vx0;
  }
  const n = driftReachFrame(vx0, target, step);
  const sign = delta > 0 ? 1 : -1;
  if (k < n) return vx0 + sign * step * k;
  return target;
}

/** x after k frames, same update order as yAtFrame (vx updated then added). O(1). */
export function xAtFrame(
  x0: number,
  vx0: number,
  target: number,
  step: number,
  k: number,
): number {
  if (k <= 0) return x0;
  const delta = target - vx0;
  if (step <= 0 || delta === 0) return x0 + k * vx0;
  const n = driftReachFrame(vx0, target, step);
  const sign = delta > 0 ? 1 : -1;
  if (k < n) return x0 + k * vx0 + (sign * step * k * (k + 1)) / 2.0;
  const xAtPrereach = x0 + (n - 1) * vx0 + (sign * step * (n - 1) * n) / 2.0;
  return xAtPrereach + (k - n + 1) * target;
}

/**
 * Smallest k in [0, nMax] such that yAtFrame(k) >= 0 (Y has risen to/past the stage's height) -
 * the ascending counterpart to firstCrossingFrame's descending search, needed because a phase can
 * start BELOW the stage (y0 <= 0, e.g. still rising out of a hit) and only become airborne-above-
 * the-stage partway through, once a jump's vy0 has lifted it back up. Y is unimodal (rises to a
 * peak, then falls - see firstCrossingFrame's own peak-finding logic, duplicated here for the
 * rising segment specifically), so this search is confined to [0, peakK]. Returns null if Y never
 * reaches 0 within the phase at all (peak itself stays <= 0).
 */
function firstAscendingCrossingFrame(
  y0: number,
  vy0: number,
  gravity: number,
  tvel: number,
  nMax: number,
  nHit?: number,
): number | null {
  if (y0 >= 0) return 0;
  if (vy0 <= 0) return null; // already falling (or flat) and starting below 0 -> never rises to 0

  const n = nHit ?? gravityHitFrame(vy0, gravity, tvel);
  const y = (k: number): number => {
    if (n === 0) return y0 + k * -tvel;
    if (k < n) return y0 + k * vy0 - gravity * k * (k + 1) * 0.5;
    const yAtPrehit = y0 + (n - 1) * vy0 - gravity * (n - 1) * n * 0.5;
    return yAtPrehit + (k - n + 1) * -tvel;
  };

  const peakContinuous = vy0 / gravity;
  const loP = Math.max(0, Math.min(nMax, Math.floor(peakContinuous)));
  const hiP = Math.max(0, Math.min(nMax, loP + 1));
  const peakK = y(hiP) > y(loP) ? hiP : loP;
  if (y(peakK) < 0) return null; // never actually reaches 0, even at the peak

  let lo = 0;
  let hi = peakK;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (y(mid) >= 0) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/**
 * True if X ever enters [LEDGE_L_X, LEDGE_R_X] at any frame in [kStart, kEnd] under xAtFrame's
 * ramp-then-constant velocity model - the closed-form counterpart to checkLandsOnMainFloor's
 * "passing over the stage while still airborne counts" relaxation (see its own doc comment), used
 * by evaluatePhase to stay consistent with the frame-stepped path. X(k) is monotonic in k UNLESS
 * vx0 and driftTarget have opposite signs, in which case velocity crosses zero exactly once during
 * the ramp (a linear ramp can only cross once) and X has a turning point there - checked as
 * candidates alongside both endpoints, since the true min/max over the range isn't necessarily at
 * either endpoint in that case. `kStart` need not be 0 (e.g. a phase that starts below the stage
 * and only becomes airborne-above-it partway through, once a jump's vy0 has lifted it back up -
 * see firstAscendingCrossingFrame).
 *
 * The turning point itself is found at INTEGER frames only, not the continuous zero of
 * vx0+sign*step*k: xAtFrame's own ramp term is the discrete sum sign*step*k*(k+1)/2 (matching the
 * frame-stepped reference's actual accumulation, velocity applied THEN added each frame), whose
 * derivative w.r.t. a continuous k is sign*step*(2k+1)/2 - offset by half a step from the
 * "velocity" ramp vx0+sign*step*k used to locate kZero. Evaluating xAtFrame AT that fractional
 * kZero (as an earlier version of this function did) silently extrapolates the discrete formula
 * off-grid and can land strictly between the true integer minimum and its neighbors, missing a
 * real one-frame dip into the stage's X range entirely - found via a real fuzz mismatch against the
 * frame-stepped reference, which naturally samples only at integers. floor(kZero)/ceil(kZero),
 * clamped into [kStart, kEnd], bracket the actual discrete extremum exactly.
 */
function xRangeOverlapsStageWithinFrames(
  x0: number,
  vx0: number,
  driftTarget: number,
  driftStep: number,
  kStart: number,
  kEnd: number,
): boolean {
  if (kEnd < kStart) return false;
  const xStart = xAtFrame(x0, vx0, driftTarget, driftStep, kStart);
  const xEnd = xAtFrame(x0, vx0, driftTarget, driftStep, kEnd);
  let lo = Math.min(xStart, xEnd);
  let hi = Math.max(xStart, xEnd);
  const delta = driftTarget - vx0;
  if (
    driftStep > 0 &&
    delta !== 0 &&
    vx0 !== 0 &&
    Math.sign(vx0) !== Math.sign(driftTarget)
  ) {
    const sign = delta > 0 ? 1 : -1;
    const n = driftReachFrame(vx0, driftTarget, driftStep);
    const kZero = -vx0 / (sign * driftStep);
    if (kZero > kStart && kZero < Math.min(n, kEnd)) {
      for (const kCandidate of [Math.floor(kZero), Math.ceil(kZero)]) {
        const kClamped = Math.max(kStart, Math.min(kEnd, kCandidate));
        const xTurn = xAtFrame(x0, vx0, driftTarget, driftStep, kClamped);
        lo = Math.min(lo, xTurn);
        hi = Math.max(hi, xTurn);
      }
    }
  }
  return hi >= LEDGE_L_X && lo <= LEDGE_R_X;
}

/** Smallest k in [1, nMax] such that yAtFrame(k-1) >= target >= yAtFrame(k) -- a DESCENDING
 * crossing of `target`, matching descendingCrossingX's requirement (prevY >= targetLine >= y)
 * exactly, just generalized from a hardcoded 0 to an arbitrary target height. Passing target=0
 * with the character's own (x0,y0) gives the stage condition; passing target=-cliffcatchY gives
 * the ledge-grab PROBE's condition on the SAME trajectory, since the probe's y is just the body's
 * y shifted by the constant +cliffcatchY (so probeY crosses 0 exactly when bodyY crosses
 * -cliffcatchY). Returns null if no such k exists in [1, nMax]. O(log nMax).
 *
 * Pass a precomputed nHit when the caller is making several calls that share the same
 * (vy0, gravity, tvel) -- e.g. evaluatePhase's stage/probe/death checks -- to avoid recomputing it
 * redundantly. */
export function firstCrossingFrame(
  y0: number,
  vy0: number,
  gravity: number,
  tvel: number,
  target: number,
  nMax: number,
  nHit?: number,
): number | null {
  const n = nHit ?? gravityHitFrame(vy0, gravity, tvel);

  let y: (k: number) => number;
  if (n === 0) {
    y = (k) => y0 + k * -tvel - target;
  } else {
    const yAtPrehit = y0 + (n - 1) * vy0 - gravity * (n - 1) * n * 0.5;
    y = (k) => {
      if (k < n) return y0 + k * vy0 - gravity * k * (k + 1) * 0.5 - target;
      return yAtPrehit + (k - n + 1) * -tvel - target;
    };
  }

  let peakK: number;
  if (vy0 <= 0) {
    peakK = 0;
  } else {
    const peakContinuous = vy0 / gravity;
    const loP = Math.max(0, Math.min(nMax, Math.floor(peakContinuous)));
    const hiP = Math.max(0, Math.min(nMax, loP + 1));
    peakK = y(hiP) > y(loP) ? hiP : loP;
  }

  const searchStart = Math.max(1, peakK);
  if (searchStart > nMax) return null;
  if (y(nMax) > 0) return null;

  // Non-strict: y(k) <= 0 (i.e. yAtFrame(k) <= target), matching descendingCrossingX's own
  // non-strict `prevY >= target >= y` exactly -- landing EXACTLY on the target counts as a
  // crossing there, so the search predicate must too.
  let lo = searchStart;
  let hi = nMax;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (y(mid) <= 0) hi = mid;
    else lo = mid + 1;
  }
  const foundK = lo;
  if (foundK > searchStart) return foundK; // y(foundK - 1) > 0 guaranteed by leftmost-search property
  // foundK === searchStart: the leftmost-search guarantee only holds relative to the search
  // range's own start, not the true continuous peak (peakK may have been clamped up to 1) -- so
  // this needs two explicit checks descendingCrossingX also makes: the frame just before it was
  // still at/above target (non-strict), AND the step was a genuine descent (STRICT
  // y(foundK) < y(foundK - 1)), not a flat/tied step. A flat step can only happen exactly at
  // searchStart === the true peak, when vy0 is an exact multiple of gravity so vy hits precisely
  // 0 right as the trajectory reaches its max height -- landing there with zero net movement
  // isn't a descending crossing even if the height happens to already be at/below target.
  if (y(foundK - 1) < 0) return null;
  if (y(foundK) < y(foundK - 1)) return foundK;
  // Flat step into the peak itself: the very next frame -- strictly past the peak, where descent
  // is guaranteed genuine -- is the real answer, provided it exists within nMax. Guaranteed to
  // also satisfy y <= 0, since y(foundK) was already <= 0 and the next frame is strictly less.
  if (foundK + 1 <= nMax) return foundK + 1;
  return null;
}

export interface ClosedFormPhaseResult {
  outcome: Outcome;
  /** [x, y, vx, vy] at frame nMax, for chaining into the next phase. Only meaningful when outcome
   * is null; ignored otherwise (matching the original loop, which stops immediately once any
   * outcome is found and never computes a "final" state after that point). */
  endState: readonly [number, number, number, number] | null;
  /** True if outcome is null AND the trajectory drops below deathY within [1, nMax] (or already
   * started below it) -- the caller should stop rather than chain further. */
  died: boolean;
}

/** Evaluates one phase of constant physics constants (gravity/tvel for vy, a fixed drift
 * target/step for vx) for up to nMax frames, replicating outcomeThisFrame called every frame
 * across that span -- but via O(log nMax) closed-form crossing lookups instead of an actual
 * per-frame loop.
 *
 * Two independent crossings are checked, exactly mirroring outcomeThisFrame's two checks:
 * 1. The body's OWN descending crossing of y=0 (the stage condition) -- occurs at most once in a
 *    monotonic descent, found directly via firstCrossingFrame.
 * 2. The ledge-grab PROBE's descending crossing of y=0, which (since probeY = bodyY + cliffcatchY,
 *    a constant shift) happens at exactly the frame where the BODY crosses -cliffcatchY -- i.e.
 *    the same firstCrossingFrame call with a shifted target instead of a separate probe
 *    simulation. Because cliffcatchY > 0, this shifted crossing always happens at or after the
 *    stage crossing (if both exist) in a single monotonic descent, so checking stage first and
 *    only falling back to the probe when stage doesn't land within the stage span is equivalent to
 *    the original loop always reaching the stage frame first. */
export function evaluatePhase(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  gravity: number,
  tvel: number,
  driftTarget: number,
  driftStep: number,
  cliffcatchX: number,
  cliffcatchY: number,
  nMax: number,
  deathY: number = DEATH_Y,
): ClosedFormPhaseResult {
  if (y0 < deathY) return { outcome: null, endState: null, died: true };

  const nHit = gravityHitFrame(vy0, gravity, tvel);
  const xAt = (k: number) => xAtFrame(x0, vx0, driftTarget, driftStep, k);
  const yAt = (k: number) => yAtFrame(y0, vy0, gravity, tvel, k, nHit);

  const stageK = firstCrossingFrame(y0, vy0, gravity, tvel, 0, nMax, nHit);
  if (stageK !== null) {
    const cx = descendingCrossingX(
      xAt(stageK - 1),
      yAt(stageK - 1),
      xAt(stageK),
      yAt(stageK),
    );
    if (cx !== null && LEDGE_L_X <= cx && cx <= LEDGE_R_X) {
      return { outcome: "both", endState: null, died: false };
    }
  }
  // checkLandsOnMainFloor's own relaxation (see its doc comment): passing over the stage's X span
  // while still airborne counts too, not just the eventual landing crossing. Y is > 0 for frames
  // [ascendK, stageK) - ascendK instead of a flat 0 because a phase can START below the stage
  // (y0 <= 0, e.g. still rising out of a hit) and only become airborne-above-it partway through,
  // once vy0 has lifted it back up (gravity physics are unimodal - a single peak then monotonic
  // descent - so there's at most one rising crossing and one falling crossing per phase).
  //
  // The frame-stepped reference only credits a TRANSITION whose two endpoints are BOTH strictly
  // > 0 (checkLandsOnMainFloor's own `prevY > 0 && y > 0`). The first such transition is
  // (ascendK -> ascendK+1): y(ascendK) is the first non-negative sample (its OWN predecessor,
  // ascendK-1, was still <= 0, so the transition INTO ascendK doesn't qualify), and y(ascendK+1),
  // still rising, is positive too. So X VALUES from frame ascendK onward are what's relevant - but
  // only if a frame AFTER ascendK actually exists within the window (kEndRaw > ascendK); if the
  // ascending crossing lands exactly on the last checked frame with nothing after it to confirm a
  // positive-positive transition, no relaxation applies at all, matching the reference exactly.
  // Found both directions via real fuzz mismatches (evaluatePhase vs. the naive per-frame
  // reference) before this two-part condition existed.
  const ascendK = firstAscendingCrossingFrame(
    y0,
    vy0,
    gravity,
    tvel,
    nMax,
    nHit,
  );
  if (ascendK !== null) {
    const kEndRaw = stageK !== null ? stageK - 1 : nMax;
    if (
      ascendK < kEndRaw &&
      xRangeOverlapsStageWithinFrames(
        x0,
        vx0,
        driftTarget,
        driftStep,
        ascendK,
        kEndRaw,
      )
    ) {
      return { outcome: "both", endState: null, died: false };
    }
  }

  const probeK = firstCrossingFrame(
    y0 + cliffcatchY,
    vy0,
    gravity,
    tvel,
    0,
    nMax,
    nHit,
  );
  if (probeK !== null) {
    const pyPrev = yAt(probeK - 1) + cliffcatchY;
    const pyCur = yAt(probeK) + cliffcatchY;
    for (const lr of [1, -1] as const) {
      const pxPrev = xAt(probeK - 1) + lr * cliffcatchX;
      const pxCur = xAt(probeK) + lr * cliffcatchX;
      const cx = descendingCrossingX(pxPrev, pyPrev, pxCur, pyCur);
      if (cx === null) continue;
      if (
        lr === 1 &&
        LEDGE_L_X <= cx &&
        cx <= LEDGE_R_X &&
        cx - LEDGE_L_X < CORNER_WINDOW
      ) {
        return { outcome: "ledge", endState: null, died: false };
      }
      if (
        lr === -1 &&
        LEDGE_L_X <= cx &&
        cx <= LEDGE_R_X &&
        LEDGE_R_X - cx < CORNER_WINDOW
      ) {
        return { outcome: "ledge", endState: null, died: false };
      }
    }
  }

  const deathK = firstCrossingFrame(y0, vy0, gravity, tvel, deathY, nMax, nHit);
  const endState: readonly [number, number, number, number] = [
    xAt(nMax),
    yAt(nMax),
    vxAtFrame(vx0, driftTarget, driftStep, nMax),
    vyAtFrame(vy0, gravity, tvel, nMax, nHit),
  ];
  return { outcome: null, endState, died: deathK !== null };
}

export interface RecoveryOutcomes {
  canReachLedge: boolean;
  canReachStage: boolean;
}

/**
 * The public-facing shape of a classify() result: collapses RecoveryOutcomes' two booleans into
 * one 4-value verdict. The 4th boolean combination (canReachStage true, canReachLedge false) is
 * unreachable by construction (see checkLedgeGrab's own doc comment -- landing on the floor
 * always also satisfies the ledge condition on the same frame), so there's no information lost:
 * - "reaches-stage": can land on the main floor outright (and therefore also could grab the ledge
 *   instead, per the same invariant, but stage is the strictly better outcome so that's what's
 *   reported).
 * - "dead-if-ledge-occupied": can't reach the stage, but CAN grab the ledge -- survival depends on
 *   the ledge actually being free when they get there. Named this way (rather than just "ledge")
 *   specifically to surface the classifier's known unmodeled gap: it has no idea whether an
 *   opponent is hogging that ledge, so this verdict is conditionally correct, not a guarantee.
 * - "dead": neither reachable.
 * - "not-implemented": we don't have an assessment. Currently only produced for a character whose
 *   facing direction (away from the stage) puts them into a turnaround-recovery edge case this
 *   classifier doesn't model (DK/Samus, see classify()'s own per-character comments) -- distinct
 *   from classify() returning null (character/jump-count/action-state entirely out of scope):
 *   this means "we could model this in principle, we just haven't."
 */
export type RecoveryVerdict =
  "dead" | "dead-if-ledge-occupied" | "reaches-stage" | "not-implemented";

/**
 * Vanilla SSB64 characters cannot grab the ledge while facing away from the stage, even mid-move
 * -- and since getting hit turns a character to face whoever hit them, and hits typically launch
 * a character away from their attacker (who's usually positioned between them and the stage after
 * an edge-guard read), a recovering character faces the stage the large majority of the time by
 * default. Some characters can deliberately turn around using their recovery move itself (up-B,
 * neutral-B, or a jump) before or during the fall -- see classify()'s per-character comments for
 * which. facingDirection is 1 (right) or -1 (left), matching StateFrame's own convention.
 */
function facingTowardStage(x: number, facingDirection: 1 | -1): boolean {
  return x <= 0 ? facingDirection === 1 : facingDirection === -1;
}

function toRecoveryVerdict(outcomes: RecoveryOutcomes): RecoveryVerdict {
  if (outcomes.canReachStage) return "reaches-stage";
  if (outcomes.canReachLedge) return "dead-if-ledge-occupied";
  return "dead";
}

// ---------------------------------------------------------------------------
// Link — Spin Attack, 0 jumps only (link_recovery_sim.py)
// ---------------------------------------------------------------------------

const LINK = {
  GRAVITY: 3.4,
  TVEL_BASE: 64.0,
  AIR_ACCEL: 0.04,
  AIR_SPEED_MAX_X: 31.0,
  CLIFFCATCH_X: 280.0,
  CLIFFCATCH_Y: 400.0,
  SPINATTACK_AIR_VEL_Y: 69.0,
  SPINATTACK_GRAVITY_MUL: 0.23,
  SPINATTACK_AIR_DRIFT_MUL: 0.5,
  // ftLinkSpecialAirHiProcPhysics switches to full gravity once the motion script's SetFlag1
  // fires: animation frame 12 of dLinkMainMotion_UpSpecial (224_LinkMainMotion.c). Was 45 --
  // the script's WaitAsync(N) arguments are ABSOLUTE animation frames, not deltas, and summing
  // them gives 45. Confirmed against 120 real JP Link Spin Attacks (low gravity ends ~frame 10).
  SPINATTACK_GRAVITY_SWITCH_FRAME: 12,
  SPINATTACK_DURATION_FRAMES: 161,
  FALLSPECIAL_DRIFT: 0.6,
  MAX_DELAY_FRAMES: 90,
  // Jump formula constants (225_LinkMain.c), for jumpsRemaining === 1.
  JUMP_HEIGHT_MUL: 0.7,
  JUMP_HEIGHT_BASE: 36.0,
  JUMPAERIAL_HEIGHT: 0.9,
  JUMPAERIAL_VEL_X: 0.35,
};

/**
 * JP region variant: gravity, Spin Attack's initial launch speed, and its post-move helpless-fall
 * drift all differ from US -- per the Game Expert session's smashremix decomp audit (2026-09-11),
 * confirmed against the full dLinkMain_attr table (every other field -- jump formula constants,
 * air accel/speed, cliffcatch reach -- is unchanged, single-value, no region gating).
 */
const LINK_JP: typeof LINK = {
  ...LINK,
  GRAVITY: 3.2,
  SPINATTACK_AIR_VEL_Y: 71.0,
  FALLSPECIAL_DRIFT: 0.75,
};

/** Link-specific facing-gated ledge check: unlike every other character (and the shared
 * checkLedgeGrabProbeOnly, which tests both corners unconditionally), Link's up-B has no aim --
 * drift is stick-driven toward whichever ledge targetLr is currently testing -- so only that one
 * corner is ever reachable on this trajectory. Testing both corners here would let a trajectory
 * drifting toward the LEFT ledge also "catch" a crossing shaped like the RIGHT corner, which can't
 * happen for a move with no aim of its own. */
function linkCheckLedgeGrabProbeOnly(
  prevX: number,
  prevY: number,
  x: number,
  y: number,
  targetLr: 1 | -1,
  cliffcatchX: number,
  cliffcatchY: number,
): boolean {
  const probePrevX = prevX + targetLr * cliffcatchX;
  const probePrevY = prevY + cliffcatchY;
  const probeX = x + targetLr * cliffcatchX;
  const probeY = y + cliffcatchY;
  const crossX = descendingCrossingX(probePrevX, probePrevY, probeX, probeY);
  if (crossX === null) return false;
  if (targetLr === 1) {
    return (
      LEDGE_L_X <= crossX &&
      crossX <= LEDGE_R_X &&
      crossX - LEDGE_L_X < CORNER_WINDOW
    );
  }
  return (
    LEDGE_L_X <= crossX &&
    crossX <= LEDGE_R_X &&
    LEDGE_R_X - crossX < CORNER_WINDOW
  );
}

function linkOutcomeThisFrame(
  prevX: number,
  prevY: number,
  x: number,
  y: number,
  targetLr: 1 | -1,
  cliffcatchX: number,
  cliffcatchY: number,
): Outcome {
  const stage = checkLandsOnMainFloor(prevX, prevY, x, y);
  const ledge =
    stage ||
    linkCheckLedgeGrabProbeOnly(
      prevX,
      prevY,
      x,
      y,
      targetLr,
      cliffcatchX,
      cliffcatchY,
    );
  if (stage && ledge) return "both";
  if (stage) return "stage";
  if (ledge) return "ledge";
  return null;
}

function linkSimulateUpB(
  x0: number,
  y0: number,
  vx0: number,
  targetLr: 1 | -1,
  attrs: typeof LINK,
): Outcome {
  let vy = attrs.SPINATTACK_AIR_VEL_Y;
  let vx = vx0;
  let x = x0;
  let y = y0;
  for (let frame = 0; frame < attrs.SPINATTACK_DURATION_FRAMES; frame++) {
    const gravity =
      frame >= attrs.SPINATTACK_GRAVITY_SWITCH_FRAME
        ? attrs.GRAVITY
        : attrs.GRAVITY * attrs.SPINATTACK_GRAVITY_MUL;
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, gravity, attrs.TVEL_BASE);
    vx = clampAirVelX(
      vx,
      targetLr * STICK_TOWARD,
      attrs.AIR_ACCEL * attrs.SPINATTACK_AIR_DRIFT_MUL,
      attrs.AIR_SPEED_MAX_X,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = linkOutcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      targetLr,
      attrs.CLIFFCATCH_X,
      attrs.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
  }
  for (let frame = 0; frame < MAX_HELPLESS_FRAMES; frame++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
    vx = clampAirVelX(
      vx,
      targetLr * STICK_TOWARD,
      attrs.AIR_ACCEL * attrs.FALLSPECIAL_DRIFT,
      attrs.AIR_SPEED_MAX_X,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = linkOutcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      targetLr,
      attrs.CLIFFCATCH_X,
      attrs.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return null;
}

function linkRecoveryOutcomes(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
  attrs: typeof LINK = LINK,
): RecoveryOutcomes {
  let reachedLedge = false;
  let reachedStage = false;
  for (const targetLr of [1, -1] as const) {
    if (reachedLedge && reachedStage) break;
    let jumpVx0: number, jumpVy0: number;
    if (jumpsRemaining === 1) {
      jumpVx0 = targetLr * STICK_TOWARD * attrs.JUMPAERIAL_VEL_X;
      jumpVy0 =
        (80 * attrs.JUMP_HEIGHT_MUL + attrs.JUMP_HEIGHT_BASE) *
        attrs.JUMPAERIAL_HEIGHT;
    } else {
      jumpVx0 = vx0;
      jumpVy0 = vy0;
    }
    for (let delay = 0; delay <= attrs.MAX_DELAY_FRAMES; delay++) {
      if (reachedLedge && reachedStage) break;
      let x = x0;
      let y = y0;
      let vx = jumpVx0;
      let vy = jumpVy0;
      let outcome: Outcome = null;
      let died = false;
      for (let frame = 0; frame < delay; frame++) {
        const prevX = x;
        const prevY = y;
        vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
        vx = clampAirVelX(
          vx,
          targetLr * STICK_TOWARD,
          attrs.AIR_ACCEL,
          attrs.AIR_SPEED_MAX_X,
        );
        x += vx;
        y += vy;
        if (prevY < 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_MEDIUM,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        outcome = linkOutcomeThisFrame(
          prevX,
          prevY,
          x,
          y,
          targetLr,
          attrs.CLIFFCATCH_X,
          attrs.CLIFFCATCH_Y,
        );
        if (outcome) break;
        if (prevY >= 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_MEDIUM,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        if (y < DEATH_Y) {
          died = true;
          break;
        }
      }
      if (outcome === null && !died) {
        outcome = linkSimulateUpB(x, y, vx, targetLr, attrs);
      }
      if (outcome === "ledge" || outcome === "both") reachedLedge = true;
      if (outcome === "stage" || outcome === "both") reachedStage = true;
    }
  }
  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

// ---------------------------------------------------------------------------
// Pikachu — Quick Attack, 0 jumps only (pikachu_recovery_sim.py)
//
// This is the character whose search cost was directly reported as a live-viewer problem (35ms
// average / 477ms worst case per call on real match data, later re-measured corpus-wide at 6.0ms
// average / 542.8ms worst case -- Pikachu alone accounted for 94.7% of all classify() time across
// every character combined). The dominant cost is the angle x magnitude x recursive-second-zip
// explosion in pikaTryActivation/pikaSimulateEndAndBeyond (up to ~11,664 branches for a genuinely-
// dead situation), not any single phase's frame count.
//
// TRIED converting the shared 400-frame helpless-fall tail (every leaf of that search tree ends
// in it) to the closed-form evaluatePhase used by DK below -- the Python port did this and
// reported a real partial win there (~2x on genuinely-dead worst cases, up to ~6x on easily-
// reachable ones). Measured directly here instead of trusting that number to carry over: it was a
// net REGRESSION in this V8 runtime for the realistic case -- e.g. one real 2-Pikachu match's full
// overlay precompute went from ~1.4s (frame-stepped) to ~2.4s (closed-form) under identical
// throttling, even though the isolated pathological worst-case DID improve in isolation (~363ms vs
// ~477ms, matching the Python-side ratio). evaluatePhase's fixed per-call overhead (closures
// allocated every call, three separate firstCrossingFrame binary searches per phase, peak-frame
// precomputation) apparently costs more than it saves across the bulk of the search tree, where
// most branches resolve in well under the full 400 frames anyway -- unlike Python, where avoiding
// per-frame interpreter overhead is a bigger win than the closure/allocation cost of the
// closed-form machinery is here. Reverted; kept fully frame-stepped. See
// pikaSimulateEndAndBeyond's tail for the numbers.
//
// FIXED (2026-09-11, via a dedicated optimization pass -- see PIKA_PRUNE_MARGIN's own block right
// above pikaSimulateEndAndBeyond): exact, answer-preserving early exits that recognize when a
// remaining branch's deterministic trajectory (friction-decayed drift, or vy already <= 0 and
// below outcome-check height) provably cannot produce an outcome, and return the same flags that
// branch would have returned anyway instead of frame-stepping it out to death/the 400-frame cap.
// No search order, grid, or delay step changed -- verified via a differential check against a
// frozen pre-optimization reference across every real Pikachu input in the corpus plus thousands
// of random ones (0 mismatches), the existing test suite, and scripts/recoveryValidation.ts's
// real-corpus wrong-count (unchanged). Result: corpus-wide Pikachu total time dropped ~25x (27.1s
// -> 1.08s across 283 files), worst single call from 542.8ms to 21.2ms. The memoization idea below
// was never pursued once this landed -- remaining headroom is well under 1s total, not worth the
// complexity.
//
// A higher-leverage fix that was considered but not implemented: pikaTryActivation(x0, y0) takes
// ONLY position (activation zeroes both vx and vy), making the entire expensive subtree a pure
// function of two scalars -- a memoization/tabulation candidate that could turn this into a lookup
// rather than a search. Left on the table given the pruning fix above already closed nearly all of
// the gap.
// ---------------------------------------------------------------------------

const PIKA = {
  GRAVITY: 3.0,
  TVEL_BASE: 52.0,
  AIR_ACCEL: 0.055, // general (pre-activation) air control -- 243_PikachuMain.c
  AIR_SPEED_MAX_X: 37.5,
  AIR_FRICTION: 0.45,
  CLIFFCATCH_X: 400.0,
  CLIFFCATCH_Y: 280.0,
  START_TIME: 20,
  WINDUP_GRAVITY: 0.8,
  ZIP_TIME: 5,
  CONTROLLER_RANGE_MAX: 80.0,
  VEL_BASE: 3.0,
  VEL_ADD: 90.0,
  VEL_MUL: 0.9,
  ANGLE_DIFF_MIN: (42.0 * Math.PI) / 180,
  VEL_BAK_MUL: 0.2,
  END_WINDOW_FRAME: 9,
  VEL_Y_DIV: 9.0,
  FALLSPECIAL_DRIFT: 0.4,
  // Jump formula constants (243_PikachuMain.c), for jumpsRemaining === 1.
  JUMP_HEIGHT_MUL: 0.67,
  JUMP_HEIGHT_BASE: 37.0,
  JUMPAERIAL_HEIGHT: 1.0,
  JUMPAERIAL_VEL_X: 0.35,
  ANGLE_STEPS: 36,
  MAGNITUDE_SAMPLES: [60.0, 70.0, 80.0],
  MAX_HELPLESS_FRAMES: 400,
  MAX_ACTIVATION_DELAY_FRAMES: 90,
  // Coarser than DK/Samus/Fox's step-1 -- Pikachu's per-delay cost (angle x magnitude x
  // recursive second-zip search) is ~75ms per activation attempt, vs their single cheap
  // simulation. Step-1 took 13.7s worst-case in the Python port; step-5 cuts that to ~2-3s
  // while verified (against a full step-1 sweep near the boundary) not to change the
  // classification at any tested point -- see recovery-analysis-plan.md.
  ACTIVATION_DELAY_STEP: 5,
};

type PikaAngle = number | "straight_up";

function pikaAngleCandidates(): PikaAngle[] {
  const angles: PikaAngle[] = [];
  for (let i = 0; i < PIKA.ANGLE_STEPS; i++) {
    angles.push((2 * Math.PI * i) / PIKA.ANGLE_STEPS);
  }
  angles.push("straight_up");
  return angles;
}

function pikaZipVelocity(
  angle: PikaAngle,
  magnitude: number,
  isSubsequent: boolean,
): [number, number] {
  let vx: number, vy: number;
  if (angle === "straight_up") {
    const speed = PIKA.VEL_BASE * PIKA.CONTROLLER_RANGE_MAX + PIKA.VEL_ADD;
    vx = 0.0;
    vy = speed;
  } else {
    const speed = PIKA.VEL_BASE * magnitude + PIKA.VEL_ADD;
    vx = Math.cos(angle) * speed;
    vy = Math.sin(angle) * speed;
  }
  if (isSubsequent) {
    vx *= PIKA.VEL_MUL;
    vy *= PIKA.VEL_MUL;
  }
  return [vx, vy];
}

// FTPIKACHU_QUICKATTACK_HALT_ANGLE = 135 deg (ftpikachu.h): Quick Attack
// transitions early to SpecialAirHiEnd when colliding with a wall or ceiling
// steeper than 135 deg from the outward surface normal (cos(angle) < -sqrt(1/2)),
// and otherwise slides along the surface for the remaining zip frames.
const PIKA_HALT_ANGLE_COS = -Math.SQRT1_2;

function pikaSimulateWindup(
  x0: number,
  y0: number,
): { outcome: Outcome | "died"; x: number; y: number } {
  let vy = 0.0;
  let x = x0;
  let y = y0;
  for (let i = 0; i < PIKA.START_TIME; i++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, PIKA.WINDUP_GRAVITY, PIKA.TVEL_BASE);
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PIKACHU,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      PIKA.CLIFFCATCH_X,
      PIKA.CLIFFCATCH_Y,
    );
    if (outcome) return { outcome, x, y };
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PIKACHU,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return { outcome: "died", x, y };
  }
  return { outcome: null, x, y };
}

function pikaSimulateZip(
  x0: number,
  y0: number,
  angle: PikaAngle,
  magnitude: number,
  isSubsequent: boolean,
): {
  outcome: Outcome | "died";
  x: number;
  y: number;
  actualAngle: number;
  vx: number;
  vy: number;
} {
  const [vx, vy] = pikaZipVelocity(angle, magnitude, isSubsequent);
  const speed = Math.hypot(vx, vy);
  const actualAngle = angle === "straight_up" ? Math.PI / 2 : angle;
  let x = x0;
  let y = y0;
  for (let i = 0; i < PIKA.ZIP_TIME; i++) {
    const prevX = x;
    const prevY = y;
    x += vx;
    y += vy;
    // Resolve Dream Land's solid underside ceiling/walls before outcome checks
    // when starting below y = 0 so zips cannot pass through the stage body,
    // while still allowing top-floor landings from prevY >= 0 first.
    let collided = false;
    let collNx = 0;
    let collNy = 0;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PIKACHU,
      );
      if (coll.collided) {
        collided = true;
        x = coll.x;
        y = coll.y;
        collNx = coll.nx;
        collNy = coll.ny;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      PIKA.CLIFFCATCH_X,
      PIKA.CLIFFCATCH_Y,
    );
    if (outcome) return { outcome, x, y, actualAngle, vx, vy };
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PIKACHU,
      );
      if (coll.collided) {
        collided = true;
        x = coll.x;
        y = coll.y;
        collNx = coll.nx;
        collNy = coll.ny;
      }
    }
    // ftpikachuspecialhi.c (ftPikachuSpecialAirHiProcMap): colliding steeper
    // than 135 deg halts the zip into SpecialAirHiEnd (still allowing a second
    // zip if !isSubsequent); shallower angles slide along the surface.
    if (
      collided &&
      speed > 0 &&
      (vx * collNx + vy * collNy) / speed < PIKA_HALT_ANGLE_COS
    ) {
      return { outcome: null, x, y, actualAngle, vx, vy };
    }
    if (y < DEATH_Y) return { outcome: "died", x, y, actualAngle, vx, vy };
  }
  return { outcome: null, x, y, actualAngle, vx, vy };
}

/** End state: velocity cut to 20%, then either the frame-9 re-aim (if not already used and a
 * valid re-aim angle exists), or decay-then-gravity-then-helpless-fall. Returns
 * {reachedLedge, reachedStage}.
 *
 * BUG FIX, found via a real validated miss (a Pikachu recovery in
 * 260828205834-nue-Kurabba-54.rmgr, frame 1010, where the real player's actual executed strategy
 * -- reconstructed and replayed through this exact model -- produces "both", but the previous
 * version of this search reported ledge-only): this function used to return the FIRST non-null
 * outcome found while scanning the re-aim window's angle x magnitude grid, on the assumption that
 * a caller wanting the full ledge+stage union would retry across the OUTER first-zip search
 * instead. That assumption doesn't hold: for a FIXED first-zip angle, the re-aim grid can and does
 * contain both a worse match (found via a smaller magnitude, checked first since
 * PIKA.MAGNITUDE_SAMPLES is ascending) and a strictly better one (found via a larger magnitude at
 * the exact same angle) -- confirmed directly: angle=180deg/magnitude=60 resolves to "ledge" and
 * was returned immediately, never reaching magnitude=70 at that SAME angle, which resolves to
 * "both". The outer first-zip loop (pikaTryActivation) never gets a chance to compensate, because
 * it only tries OTHER first-zip angles, not a wider re-aim search for the one that already
 * returned something. Now exhaustively accumulates both flags across the whole re-aim grid, same
 * OR-everything pattern used everywhere else in this project, stopping early only once both flags
 * are true. Also now unconditionally tries the "don't re-aim, just fall" alternative regardless of
 * what the re-aim search found (a re-aim that only reaches "ledge" doesn't rule out "just fall"
 * reaching "stage" on its own) -- that was also silently skipped before whenever re-aim found
 * *something*. */
function pikaFullReAimGrid(): { angle: PikaAngle; magnitude: number }[] {
  const grid: { angle: PikaAngle; magnitude: number }[] = [];
  for (const angle of pikaAngleCandidates()) {
    for (const magnitude of PIKA.MAGNITUDE_SAMPLES) {
      grid.push({ angle, magnitude });
    }
  }
  return grid;
}

const PIKA_FULL_REAIM_GRID = pikaFullReAimGrid();

// ---- Exact (answer-preserving) pruning bounds for the search below ----
//
// Every outcomeThisFrame hit needs a DESCENDING crossing of y=0 by either the body (stage, crossing
// x within the ledges) or the ledge probe (body + (+-CLIFFCATCH_X, CLIFFCATCH_Y), crossing x within
// CORNER_WINDOW of a corner). So a frame can only produce an outcome if (a) its prevY >=
// -CLIFFCATCH_Y and (b) the crossing point -- interpolated between prevX and x -- has |x| <=
// LEDGE_R_X + CLIFFCATCH_X. A branch of the search whose remaining trajectory provably violates
// (a) or (b) on every future frame contributes nothing, and every exit path of that remainder
// (death, frame cap, loop exhaustion) returns the same flags either way -- so skipping it is exact,
// not an approximation. The bounds below are all deliberately loose upper bounds on travel, with a
// PIKA_PRUNE_MARGIN of slack far larger than any floating-point accumulation error (~1e-11 units).
const PIKA_PRUNE_MARGIN = 1.0;
const PIKA_OUTCOME_ABS_X_MAX = LEDGE_R_X + PIKA.CLIFFCATCH_X;
/** Upper bound on total future |dx| while vx only decays by AIR_FRICTION per frame (the end window
 * and the helpless-fall tail both do exactly that): sum_k max(v - f*k, 0) <= v^2 / (2f). */
function pikaFrictionDriftBound(vx: number): number {
  return (vx * vx) / (2 * PIKA.AIR_FRICTION);
}

/**
 * Whether an outcome is still possibly reachable from x, with `driftBudget` additional travel
 * available in either direction. A symmetric distance bound is valid for both directions:
 * checkLandsOnMainFloor's relaxation (see its own doc comment) only credits X actually passing
 * through [LEDGE_L_X, LEDGE_R_X] (or the ledge probe's slightly wider reach) at some point while
 * still airborne - a character drifting AWAY from that range never re-enters it no matter how far
 * it travels, so this bound was never actually invalidated by that relaxation (an earlier version
 * of this function assumed otherwise, added a directional shortcut, and reintroduced the exact
 * unbounded-reach bug the relaxation itself was fixed for - see checkLandsOnMainFloor's own
 * revision-history comment).
 */
function pikaOutcomeStillReachable(x: number, driftBudget: number): boolean {
  return (
    Math.abs(x) - driftBudget - PIKA_PRUNE_MARGIN <= PIKA_OUTCOME_ABS_X_MAX
  );
}
/** Fastest possible second zip (magnitude 80 or straight-up, both = CONTROLLER_RANGE_MAX). */
const PIKA_SECOND_ZIP_SPEED_MAX =
  (PIKA.VEL_BASE * PIKA.CONTROLLER_RANGE_MAX + PIKA.VEL_ADD) * PIKA.VEL_MUL;
/** Max upward dy over an entire re-aim subtree: the zip itself, then the end window (vy shrinks
 * geometrically by 8/9, so total rise <= 8 * vy), then the tail (gravity 3/frame from at most that
 * same vy: rise <= vy^2 / (2g) + vy). Very loose on purpose. */
const PIKA_REAIM_SUBTREE_Y_RISE = (() => {
  const v = PIKA_SECOND_ZIP_SPEED_MAX * PIKA.VEL_BAK_MUL;
  return (
    PIKA.ZIP_TIME * PIKA_SECOND_ZIP_SPEED_MAX +
    (PIKA.VEL_Y_DIV - 1) * v +
    (v * v) / (2 * PIKA.GRAVITY) +
    v
  );
})();

function pikaSimulateEndAndBeyond(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  firstZipAngle: number,
  usedSecondZip: boolean,
  reAimCandidates: {
    angle: PikaAngle;
    magnitude: number;
  }[] = PIKA_FULL_REAIM_GRID,
): { reachedLedge: boolean; reachedStage: boolean } {
  let vx = vx0 * PIKA.VEL_BAK_MUL;
  let vy = vy0 * PIKA.VEL_BAK_MUL;
  let x = x0;
  let y = y0;

  // Exact prune (see PIKA_PRUNE_MARGIN's block): with the second zip already spent, everything
  // left is deterministic -- the end window then the helpless tail, both only decaying vx by
  // AIR_FRICTION -- so if that can't carry the body back within outcome range, the result is
  // already known to be {false, false}.
  if (
    usedSecondZip &&
    !pikaOutcomeStillReachable(x, pikaFrictionDriftBound(vx))
  ) {
    return { reachedLedge: false, reachedStage: false };
  }

  for (let frame = 0; frame < PIKA.END_WINDOW_FRAME; frame++) {
    const prevX = x;
    const prevY = y;
    // Exact prune: with no re-aim left, vy <= 0 stays <= 0 through the rest of the window (it only
    // shrinks by vy/9) and the tail (applyGravity never raises a non-positive vy above 0), so y
    // never increases again -- and prevY < -CLIFFCATCH_Y already rules out every outcome check.
    if (usedSecondZip && vy <= 0 && prevY < -PIKA.CLIFFCATCH_Y) {
      return { reachedLedge: false, reachedStage: false };
    }
    vy -= vy / PIKA.VEL_Y_DIV;
    vx = applyFriction(vx, PIKA.AIR_FRICTION);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PIKACHU,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      PIKA.CLIFFCATCH_X,
      PIKA.CLIFFCATCH_Y,
    );
    if (outcome) {
      return {
        reachedLedge: outcome === "ledge" || outcome === "both",
        reachedStage: outcome === "stage" || outcome === "both",
      };
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PIKACHU,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return { reachedLedge: false, reachedStage: false };
  }

  let reachedLedge = false;
  let reachedStage = false;

  // frame 9: the re-aim window. Tries every candidate in reAimCandidates (the full grid by
  // default; a single canonical-technique candidate when called from pikaCanonicalProbe).
  // Exact prune: skip the whole re-aim grid when no second zip (+ its own deterministic
  // remainder) could bring the body back within outcome range vertically. This used to also gate
  // on an X-reach bound (PIKA_REAIM_SUBTREE_X_REACH vs. PIKA_OUTCOME_ABS_X_MAX) - dropped for
  // simplicity when re-deriving pikaOutcomeStillReachable's bound (see its own doc comment for the
  // directional bug that prompted that), not because the bound itself was wrong. Safe either way -
  // omitting a prune only costs speed, never correctness - just slightly less tight than before.
  const reAimCanMatter =
    y + PIKA_REAIM_SUBTREE_Y_RISE + PIKA_PRUNE_MARGIN >= -PIKA.CLIFFCATCH_Y;
  if (!usedSecondZip && reAimCanMatter) {
    for (const { angle, magnitude } of reAimCandidates) {
      if (reachedLedge && reachedStage) break;
      const testAngle = angle === "straight_up" ? Math.PI / 2 : angle;
      const rawDiff =
        ((testAngle - firstZipAngle + Math.PI) % (2 * Math.PI)) - Math.PI;
      const diff = Math.abs(rawDiff);
      if (diff <= PIKA.ANGLE_DIFF_MIN) continue;
      const zip = pikaSimulateZip(x, y, angle, magnitude, true);
      if (
        zip.outcome === "ledge" ||
        zip.outcome === "stage" ||
        zip.outcome === "both"
      ) {
        if (zip.outcome === "ledge" || zip.outcome === "both")
          reachedLedge = true;
        if (zip.outcome === "stage" || zip.outcome === "both")
          reachedStage = true;
        continue;
      }
      if (zip.outcome === null) {
        const sub = pikaSimulateEndAndBeyond(
          zip.x,
          zip.y,
          zip.vx,
          zip.vy,
          testAngle,
          true,
          reAimCandidates,
        );
        reachedLedge = reachedLedge || sub.reachedLedge;
        reachedStage = reachedStage || sub.reachedStage;
      }
      // outcome "died": keep trying other candidates
    }
  }

  if (reachedLedge && reachedStage) return { reachedLedge, reachedStage };

  // Also try NOT re-aiming at all (letting the window close, or already used it): full gravity +
  // halved drift, then helpless fall. Tried unconditionally alongside whatever the re-aim search
  // found, per this function's own doc comment above.
  //
  // NOT converted to evaluatePhase, unlike DK -- see this function's section header. The Python
  // port did convert this tail and reported a real speedup there, but measured directly here (real
  // match precompute, not just an isolated worst-case call): it was a net REGRESSION in this V8
  // runtime, not an improvement -- e.g. one real 2-Pikachu match's full overlay precompute went
  // from ~1.4s (frame-stepped, as below) to ~2.4s (closed-form) with the exact same outer
  // throttling. evaluatePhase's fixed per-call overhead (closures created every call, three
  // separate firstCrossingFrame binary searches per phase, peak-frame precomputation) apparently
  // costs more than it saves across the bulk of pikaTryActivation's ~11,664-branch search tree,
  // where most branches resolve in well under the full 400 frames anyway -- unlike Python, where
  // avoiding per-frame interpreter overhead is a bigger win than the closure/allocation cost of the
  // closed-form machinery. Isolated single-call timing on genuinely-dead (full 400-frame) cases DID
  // improve here (~363ms vs ~477ms, matching the ~2x Python claim) -- it's specifically the
  // majority non-pathological case that got worse. Kept frame-stepped until/unless evaluatePhase
  // itself gets cheap enough (e.g. non-closure-based) to win here too.
  //
  // Both exits below are exact prunes (see PIKA_PRUNE_MARGIN's block): every way out of this loop
  // other than an outcome returns the current flags unchanged, so once no future frame can
  // produce an outcome, returning now gives the identical result.
  if (!pikaOutcomeStillReachable(x, pikaFrictionDriftBound(vx))) {
    return { reachedLedge, reachedStage };
  }
  for (let frame = 0; frame < PIKA.MAX_HELPLESS_FRAMES; frame++) {
    const prevX = x;
    const prevY = y;
    // Falling (applyGravity keeps a non-positive vy non-positive) and already below the lowest
    // height any outcome check can fire from.
    if (vy <= 0 && prevY < -PIKA.CLIFFCATCH_Y)
      return { reachedLedge, reachedStage };
    vy = applyGravity(vy, PIKA.GRAVITY, PIKA.TVEL_BASE);
    vx = applyFriction(vx, PIKA.AIR_FRICTION);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PIKACHU,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      PIKA.CLIFFCATCH_X,
      PIKA.CLIFFCATCH_Y,
    );
    if (outcome) {
      if (outcome === "ledge" || outcome === "both") reachedLedge = true;
      if (outcome === "stage" || outcome === "both") reachedStage = true;
      return { reachedLedge, reachedStage };
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PIKACHU,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return { reachedLedge, reachedStage };
  }
  return { reachedLedge, reachedStage };
}

// Canonical double-Quick-Attack probe: diagonal zip1, horizontal re-aim zip2, release to neutral
// for the extended drift. Decomp-verified against ftpikachuspecialhi.c/ftphysics.c (relay from the
// Game Expert session, 2026-09-10): zip1/zip2 velocities are locked at activation and never
// re-read mid-zip, the frame-9 re-aim is a single stick-angle sample gated by ANGLE_DIFF_MIN, and
// releasing to neutral after zip2 is provably optimal for a full-magnitude zip (any stick
// deflection past the ~8-unit deadzone clamps speed down toward air_speed_max_x*0.5, well below
// what a strong zip carries out of VEL_BAK_MUL).
//
// Angles independently confirmed optimal-for-horizontal-distance two ways (same relay,
// 2026-09-10): simulating the decomp formulas directly shows a hard cliff at the 42deg gate itself
// (below it, no second zip fires at all -- ~43% less total distance in their test) and a gradual
// falloff above it as more of zip1's launch speed goes to height instead of reach, so the true
// optimum sits right at the gate boundary; separately, 2544 real zip1->zip2 pairs pulled from the
// nue corpus cluster hardest in exactly the 40-50deg (zip1) / 0-10deg (zip2) bands, matching that
// theoretical optimum. 45deg/0deg used here rather than the literal 42deg cliff edge, since 42
// itself risks landing just under the gate (losing the whole second zip) with no discretized input
// able to hit it exactly -- their 45/0 difference (45deg) still comfortably clears ANGLE_DIFF_MIN.
const PIKA_CANONICAL_DIAG_DEG = 45;
const PIKA_CANONICAL_REAIM_DEG = 0;

function pikaOutcomeToFlags(outcome: Outcome): {
  reachedLedge: boolean;
  reachedStage: boolean;
} {
  return {
    reachedLedge: outcome === "ledge" || outcome === "both",
    reachedStage: outcome === "stage" || outcome === "both",
  };
}

function pikaCanonicalReAimCandidates(
  targetLr: 1 | -1,
): { angle: PikaAngle; magnitude: number }[] {
  const deg = (PIKA_CANONICAL_REAIM_DEG * Math.PI) / 180;
  const angle = targetLr === 1 ? deg : Math.PI - deg;
  return [{ angle, magnitude: 80 }];
}

/**
 * Cheap first probe using the community-standard technique, tried before the full exhaustive
 * angle x magnitude search. Any "reaches stage" result here comes from actually simulating that
 * exact input sequence through the real physics functions -- a genuine proof of reachability, not
 * an approximation -- so it's purely a fast-path and can never produce a false positive. Only
 * covers delay=0 (activating immediately, the position-relevant part of the search is identical
 * for any jumpsRemaining at delay=0 since the delay loop that consumes jump velocity doesn't run).
 * Anything this probe doesn't resolve to "stage" still falls through to the full search below.
 */
function pikaCanonicalProbe(
  x0: number,
  y0: number,
  targetLr: 1 | -1,
): { reachedLedge: boolean; reachedStage: boolean } {
  const windup = pikaSimulateWindup(x0, y0);
  if (windup.outcome === "died")
    return { reachedLedge: false, reachedStage: false };
  if (windup.outcome) return pikaOutcomeToFlags(windup.outcome);

  const diagDeg = (PIKA_CANONICAL_DIAG_DEG * Math.PI) / 180;
  const diagAngle = targetLr === 1 ? diagDeg : Math.PI - diagDeg;
  const zip1 = pikaSimulateZip(windup.x, windup.y, diagAngle, 80, false);
  if (zip1.outcome === "died")
    return { reachedLedge: false, reachedStage: false };
  if (zip1.outcome) return pikaOutcomeToFlags(zip1.outcome);

  return pikaSimulateEndAndBeyond(
    zip1.x,
    zip1.y,
    zip1.vx,
    zip1.vy,
    zip1.actualAngle,
    false,
    pikaCanonicalReAimCandidates(targetLr),
  );
}

function pikaTryActivation(
  x0: number,
  y0: number,
): { reachedLedge: boolean; reachedStage: boolean } {
  const windup = pikaSimulateWindup(x0, y0);
  if (
    windup.outcome === "ledge" ||
    windup.outcome === "stage" ||
    windup.outcome === "both"
  ) {
    return {
      reachedLedge: windup.outcome === "ledge" || windup.outcome === "both",
      reachedStage: windup.outcome === "stage" || windup.outcome === "both",
    };
  }
  if (windup.outcome === "died")
    return { reachedLedge: false, reachedStage: false };

  let reachedLedge = false;
  let reachedStage = false;
  for (const angle of pikaAngleCandidates()) {
    if (reachedLedge && reachedStage) break;
    for (const magnitude of PIKA.MAGNITUDE_SAMPLES) {
      if (reachedLedge && reachedStage) break;
      const zip = pikaSimulateZip(windup.x, windup.y, angle, magnitude, false);
      if (zip.outcome === "ledge" || zip.outcome === "both")
        reachedLedge = true;
      if (zip.outcome === "stage" || zip.outcome === "both")
        reachedStage = true;
      if (zip.outcome === null) {
        const sub = pikaSimulateEndAndBeyond(
          zip.x,
          zip.y,
          zip.vx,
          zip.vy,
          zip.actualAngle,
          false,
        );
        reachedLedge = reachedLedge || sub.reachedLedge;
        reachedStage = reachedStage || sub.reachedStage;
      }
    }
  }
  return { reachedLedge, reachedStage };
}

export function pikachuRecoveryOutcomes(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
): RecoveryOutcomes {
  // Pikachu's activation zeroes BOTH vx and vy outright (the most aggressive version of the
  // "activation discards momentum" issue on this roster) -- search over how long to wait before
  // activating, mirroring Fox/DK/Samus. Coarser step (PIKA.ACTIVATION_DELAY_STEP) than the
  // others -- see the constant's comment for why.
  let reachedLedge = false;
  let reachedStage = false;

  // Fast path: try the canonical double-Quick-Attack technique first (see pikaCanonicalProbe).
  // If it already reaches the stage, we're done -- canReachStage implies canReachLedge by
  // construction (the decomp-accurate probe-offset ledge-catch mechanic), so there's no need to
  // run the full exhaustive search at all.
  for (const targetLr of [1, -1] as const) {
    const probe = pikaCanonicalProbe(x0, y0, targetLr);
    if (probe.reachedStage) return { canReachLedge: true, canReachStage: true };
    if (probe.reachedLedge) reachedLedge = true;
  }

  for (const targetLr of [1, -1] as const) {
    if (reachedLedge && reachedStage) break;
    let jumpVx0: number, jumpVy0: number;
    if (jumpsRemaining === 1) {
      jumpVx0 = targetLr * STICK_TOWARD * PIKA.JUMPAERIAL_VEL_X;
      jumpVy0 =
        (80 * PIKA.JUMP_HEIGHT_MUL + PIKA.JUMP_HEIGHT_BASE) *
        PIKA.JUMPAERIAL_HEIGHT;
    } else {
      jumpVx0 = vx0;
      jumpVy0 = vy0;
    }
    for (
      let delay = 0;
      delay <= PIKA.MAX_ACTIVATION_DELAY_FRAMES;
      delay += PIKA.ACTIVATION_DELAY_STEP
    ) {
      if (reachedLedge && reachedStage) break;
      let x = x0;
      let y = y0;
      let vx = jumpVx0;
      let vy = jumpVy0;
      let died = false;
      let activated = false;
      for (let frame = 0; frame < delay; frame++) {
        const prevX = x;
        const prevY = y;
        vy = applyGravity(vy, PIKA.GRAVITY, PIKA.TVEL_BASE);
        vx = clampAirVelX(
          vx,
          targetLr * STICK_TOWARD,
          PIKA.AIR_ACCEL,
          PIKA.AIR_SPEED_MAX_X,
        );
        x += vx;
        y += vy;
        if (prevY < 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_PIKACHU,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        const outcome = outcomeThisFrame(
          prevX,
          prevY,
          x,
          y,
          PIKA.CLIFFCATCH_X,
          PIKA.CLIFFCATCH_Y,
        );
        if (outcome) {
          if (outcome === "ledge" || outcome === "both") reachedLedge = true;
          if (outcome === "stage" || outcome === "both") reachedStage = true;
          activated = true;
          break;
        }
        if (prevY >= 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_PIKACHU,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        if (y < DEATH_Y) {
          died = true;
          break;
        }
      }
      if (died || activated) continue;
      const { reachedLedge: l, reachedStage: s } = pikaTryActivation(x, y);
      reachedLedge = reachedLedge || l;
      reachedStage = reachedStage || s;
    }
  }
  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

// ---------------------------------------------------------------------------
// Samus — Screw Attack, 0 jumps only (samus_recovery_sim.py)
//
// Includes a delay-before-pressing search, same reasoning as DK below: Screw Attack's launch
// overwrites vy to a fixed 62.0 regardless of incoming vy, so pressing immediately when already
// moving upward faster than that discards free height. Not confirmed on a real Samus miss, but
// it's the identical structural gap as DK's, fixed proactively.
// ---------------------------------------------------------------------------

const SAMUS = {
  GRAVITY: 1.9,
  TVEL_BASE: 42.0,
  AIR_ACCEL: 0.03,
  AIR_SPEED_MAX_X: 28.0,
  CLIFFCATCH_X: 440.0,
  CLIFFCATCH_Y: 550.0,
  SCREWATTACK_VEL_Y_BASE: 62.0,
  SCREWATTACK_DRIFT_MUL: 0.5,
  SCREWATTACK_DRIFT_CLAMP: 20.0,
  FALLSPECIAL_DRIFT: 0.66,
  MOVE_DURATION_FRAMES: 32,
  MAX_DELAY_FRAMES: 90,
  // Jump formula constants (217_SamusMain.c), for jumpsRemaining === 1.
  JUMP_HEIGHT_MUL: 0.5,
  JUMP_HEIGHT_BASE: 36.0,
  JUMPAERIAL_HEIGHT: 0.94,
  JUMPAERIAL_VEL_X: 0.35,
};

function samusSimulateScrewAttack(
  x0: number,
  y0: number,
  vx0: number,
  targetLr: 1 | -1,
): Outcome {
  let vy = SAMUS.SCREWATTACK_VEL_Y_BASE;
  let vx = clampMagnitude(vx0, SAMUS.SCREWATTACK_DRIFT_CLAMP);
  let x = x0;
  let y = y0;
  for (let i = 0; i < SAMUS.MOVE_DURATION_FRAMES; i++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, SAMUS.GRAVITY, SAMUS.TVEL_BASE);
    vx = clampAirVelX(
      vx,
      targetLr * STICK_TOWARD,
      SAMUS.AIR_ACCEL * SAMUS.SCREWATTACK_DRIFT_MUL,
      SAMUS.SCREWATTACK_DRIFT_CLAMP,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      SAMUS.CLIFFCATCH_X,
      SAMUS.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
  }
  for (let i = 0; i < MAX_HELPLESS_FRAMES; i++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, SAMUS.GRAVITY, SAMUS.TVEL_BASE);
    vx = clampAirVelX(
      vx,
      targetLr * STICK_TOWARD,
      SAMUS.AIR_ACCEL * SAMUS.FALLSPECIAL_DRIFT,
      SAMUS.TVEL_BASE,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      SAMUS.CLIFFCATCH_X,
      SAMUS.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return null;
}

function samusRecoveryOutcomes(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
): RecoveryOutcomes {
  let reachedLedge = false;
  let reachedStage = false;
  for (const targetLr of [1, -1] as const) {
    if (reachedLedge && reachedStage) break;
    let jumpVx0: number, jumpVy0: number;
    if (jumpsRemaining === 1) {
      jumpVx0 = targetLr * STICK_TOWARD * SAMUS.JUMPAERIAL_VEL_X;
      jumpVy0 =
        (80 * SAMUS.JUMP_HEIGHT_MUL + SAMUS.JUMP_HEIGHT_BASE) *
        SAMUS.JUMPAERIAL_HEIGHT;
    } else {
      jumpVx0 = vx0;
      jumpVy0 = vy0;
    }
    for (let delay = 0; delay <= SAMUS.MAX_DELAY_FRAMES; delay++) {
      if (reachedLedge && reachedStage) break;
      let x = x0;
      let y = y0;
      let vx = jumpVx0;
      let vy = jumpVy0;
      let outcome: Outcome = null;
      let died = false;
      for (let frame = 0; frame < delay; frame++) {
        const prevX = x;
        const prevY = y;
        vy = applyGravity(vy, SAMUS.GRAVITY, SAMUS.TVEL_BASE);
        vx = clampAirVelX(
          vx,
          targetLr * STICK_TOWARD,
          SAMUS.AIR_ACCEL,
          SAMUS.AIR_SPEED_MAX_X,
        );
        x += vx;
        y += vy;
        if (prevY < 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_HEAVY,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        outcome = outcomeThisFrame(
          prevX,
          prevY,
          x,
          y,
          SAMUS.CLIFFCATCH_X,
          SAMUS.CLIFFCATCH_Y,
        );
        if (outcome) break;
        if (prevY >= 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_HEAVY,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        if (y < DEATH_Y) {
          died = true;
          break;
        }
      }
      if (outcome === null && !died) {
        outcome = samusSimulateScrewAttack(x, y, vx, targetLr);
      }
      if (outcome === "ledge" || outcome === "both") reachedLedge = true;
      if (outcome === "stage" || outcome === "both") reachedStage = true;
    }
  }
  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

// ---------------------------------------------------------------------------
// Donkey Kong — Spinning Kong, 0 jumps only (dk_recovery_sim.py)
//
// Includes a delay-before-pressing search. Found via a real validated miss (DK entering a
// recovery situation at vy0=+81.3, already moving upward faster than Spinning Kong's own fixed
// launch velocity of 20.3): pressing immediately discards free height for no reason. The
// height-maximizing press moment is the apex of the free-falling arc (vy crossing from positive
// to non-positive), but rather than special-case that single closed-form moment, this searches
// every delay 0..MAX_DELAY_FRAMES the same way Link's simulator already does -- provably at
// least as good as the apex heuristic alone, and horizontal drift also accumulates during the
// wait, which the pure height argument doesn't account for.
//
// CLOSED-FORM: fully converted -- no per-frame simulation loops left. Every candidate
// delay/direction is evaluated via evaluatePhase's O(log n) crossing lookups instead of an O(n)
// simulation loop. Same search space (same delays, same directions, same physics constants) as
// the original frame-stepped version -- fuzz-verified to match up to floating-point rounding
// across ~3000 random trials + a dense boundary grid, 0 mismatches. Measured ~4.6-5.3x wall-clock
// speedup.
// ---------------------------------------------------------------------------

const DK = {
  GRAVITY: 3.0,
  TVEL_BASE: 56.0,
  AIR_ACCEL: 0.025, // general (pre-press) air control, NOT the move-specific value below
  AIR_SPEED_MAX_X: 30.0,
  CLIFFCATCH_X: 500.0,
  CLIFFCATCH_Y: 600.0,
  SPINNINGKONG_AIR_VEL_Y: 20.3,
  SPINNINGKONG_AIR_ACCEL: 0.05,
  SPINNINGKONG_AIR_VEL_MAX: 38.0,
  SPINNINGKONG_START_GRAVITY_MUL: 0.07,
  SPINNINGKONG_END_GRAVITY_MUL: 1.0,
  SPINNINGKONG_FALLSPECIAL_DRIFT: 1.0,
  GRAVITY_SWITCH_FRAME: 57,
  MOVE_DURATION_FRAMES: 73,
  MAX_DELAY_FRAMES: 90,
  // Jump formula constants (213_DonkeyMain.c), for jumpsRemaining === 1.
  JUMP_HEIGHT_MUL: 0.47,
  JUMP_HEIGHT_BASE: 55.0,
  JUMPAERIAL_HEIGHT: 0.91,
  JUMPAERIAL_VEL_X: 0.5,
};

/**
 * JP region variant differs in exactly one field -- per the Game Expert session's smashremix
 * decomp audit (2026-09-11), confirmed against the full dDonkeyMain_attr table AND the Spinning
 * Kong header block (ground/air accel, vel max, gravity multipliers, fallspecial drift, landing
 * lag): everything else is single-value, no region gating.
 */
const DK_JP_SPINNINGKONG_AIR_VEL_Y = 18.0;

function phaseMayTouchHull(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  gravity: number,
  tvel: number,
  driftTarget: number,
  driftStep: number,
  nMax: number,
  hull: DreamLandEcbHull,
): boolean {
  if (nMax <= 0) return false;
  const nHit = gravityHitFrame(vy0, gravity, tvel);
  const yEnd = yAtFrame(y0, vy0, gravity, tvel, nMax, nHit);
  const kPeak = vy0 > 0 ? Math.min(nMax, Math.floor(vy0 / gravity)) : 0;
  const maxY = kPeak === 0 ? y0 : yAtFrame(y0, vy0, gravity, tvel, kPeak, nHit);
  const minY = Math.min(y0, yEnd);
  if (minY >= 0 || maxY <= hull.ceilY) return false;

  const xEnd = xAtFrame(x0, vx0, driftTarget, driftStep, nMax);
  let minX = Math.min(x0, xEnd);
  let maxX = Math.max(x0, xEnd);
  if (vx0 * driftTarget < 0 && driftStep > 0) {
    const kFloor = Math.min(nMax, Math.floor(Math.abs(vx0) / driftStep));
    const xTurn1 = xAtFrame(x0, vx0, driftTarget, driftStep, kFloor);
    if (xTurn1 < minX) minX = xTurn1;
    if (xTurn1 > maxX) maxX = xTurn1;
    if (kFloor < nMax) {
      const xTurn2 = xAtFrame(x0, vx0, driftTarget, driftStep, kFloor + 1);
      if (xTurn2 < minX) minX = xTurn2;
      if (xTurn2 > maxX) maxX = xTurn2;
    }
  }
  return !(maxX <= -hull.maxHalfX || minX >= hull.maxHalfX);
}

/**
 * Evaluates a DK constant-physics phase with Dream Land ECB underside
 * collision (`HULL_HEAVY`). Uses the O(log n) closed-form `evaluatePhase`
 * whenever the phase's trajectory stays completely outside Dream Land's
 * underside ECB bounding box, and falls back to exact per-frame ECB collision
 * stepping only when contact with the cliff wall or underside ceiling is
 * possible.
 */
function dkEvaluatePhase(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  gravity: number,
  tvel: number,
  targetLr: 1 | -1,
  airAccel: number,
  airSpeedMax: number,
  nMax: number,
): ClosedFormPhaseResult {
  const driftTarget = targetLr * airSpeedMax;
  const driftStep = airAccel * 80;
  if (
    !phaseMayTouchHull(
      x0,
      y0,
      vx0,
      vy0,
      gravity,
      tvel,
      driftTarget,
      driftStep,
      nMax,
      HULL_HEAVY,
    )
  ) {
    return evaluatePhase(
      x0,
      y0,
      vx0,
      vy0,
      gravity,
      tvel,
      driftTarget,
      driftStep,
      DK.CLIFFCATCH_X,
      DK.CLIFFCATCH_Y,
      nMax,
    );
  }
  if (y0 < DEATH_Y) return { outcome: null, endState: null, died: true };
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let frame = 0; frame < nMax; frame++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, gravity, tvel);
    vx = clampAirVelX(vx, targetLr * STICK_TOWARD, airAccel, airSpeedMax);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      DK.CLIFFCATCH_X,
      DK.CLIFFCATCH_Y,
    );
    if (outcome) return { outcome, endState: null, died: false };
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return { outcome: null, endState: null, died: true };
  }
  return { outcome: null, endState: [x, y, vx, vy], died: false };
}

function dkSimulateSpinningKong(
  x0: number,
  y0: number,
  vx0: number,
  targetLr: 1 | -1,
  spinningKongAirVelY: number,
): Outcome {
  const vy0 = spinningKongAirVelY;
  const vxClamped = clampMagnitude(vx0, DK.SPINNINGKONG_AIR_VEL_MAX);

  const durationEarly = Math.min(
    DK.GRAVITY_SWITCH_FRAME,
    DK.MOVE_DURATION_FRAMES,
  );
  let phase = dkEvaluatePhase(
    x0,
    y0,
    vxClamped,
    vy0,
    DK.GRAVITY * DK.SPINNINGKONG_START_GRAVITY_MUL,
    DK.TVEL_BASE,
    targetLr,
    DK.SPINNINGKONG_AIR_ACCEL,
    DK.SPINNINGKONG_AIR_VEL_MAX,
    durationEarly,
  );
  if (phase.outcome) return phase.outcome;
  if (phase.died) return null;

  const durationLate = DK.MOVE_DURATION_FRAMES - durationEarly;
  if (durationLate > 0) {
    const [x, y, vx, vy] = phase.endState!;
    phase = dkEvaluatePhase(
      x,
      y,
      vx,
      vy,
      DK.GRAVITY * DK.SPINNINGKONG_END_GRAVITY_MUL,
      DK.TVEL_BASE,
      targetLr,
      DK.SPINNINGKONG_AIR_ACCEL,
      DK.SPINNINGKONG_AIR_VEL_MAX,
      durationLate,
    );
    if (phase.outcome) return phase.outcome;
    if (phase.died) return null;
  }

  const [x, y, vx, vy] = phase.endState!;
  const final = dkEvaluatePhase(
    x,
    y,
    vx,
    vy,
    DK.GRAVITY,
    DK.TVEL_BASE,
    targetLr,
    DK.SPINNINGKONG_AIR_ACCEL,
    DK.SPINNINGKONG_AIR_VEL_MAX * DK.SPINNINGKONG_FALLSPECIAL_DRIFT,
    MAX_HELPLESS_FRAMES,
  );
  return final.outcome;
}

function dkRecoveryOutcomes(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
  spinningKongAirVelY: number = DK.SPINNINGKONG_AIR_VEL_Y,
): RecoveryOutcomes {
  let reachedLedge = false;
  let reachedStage = false;
  for (const targetLr of [1, -1] as const) {
    if (reachedLedge && reachedStage) break;
    let jumpVx0: number, jumpVy0: number;
    if (jumpsRemaining === 1) {
      jumpVx0 = targetLr * STICK_TOWARD * DK.JUMPAERIAL_VEL_X;
      jumpVy0 =
        (80 * DK.JUMP_HEIGHT_MUL + DK.JUMP_HEIGHT_BASE) * DK.JUMPAERIAL_HEIGHT;
    } else {
      jumpVx0 = vx0;
      jumpVy0 = vy0;
    }
    for (let delay = 0; delay <= DK.MAX_DELAY_FRAMES; delay++) {
      if (reachedLedge && reachedStage) break;
      const phase = dkEvaluatePhase(
        x0,
        y0,
        jumpVx0,
        jumpVy0,
        DK.GRAVITY,
        DK.TVEL_BASE,
        targetLr,
        DK.AIR_ACCEL,
        DK.AIR_SPEED_MAX_X,
        delay,
      );
      let outcome = phase.outcome;
      if (outcome === null && !phase.died) {
        const [x, y, vx] = phase.endState!;
        outcome = dkSimulateSpinningKong(
          x,
          y,
          vx,
          targetLr,
          spinningKongAirVelY,
        );
      }
      if (outcome === "ledge" || outcome === "both") reachedLedge = true;
      if (outcome === "stage" || outcome === "both") reachedStage = true;
    }
  }
  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

/**
 * TEST-ONLY frame-stepped oracle: the original implementation of dkSimulateSpinningKong, before
 * the closed-form conversion above. Not called from classify() or anywhere in production -- kept
 * only so recoveryHeuristics.test.ts can regression-test the closed-form DK against a real
 * per-frame simulation, the same way Python's *_frame_stepped copies serve as a frozen oracle for
 * its own closed-form modules. Shares DK's real constants automatically (no separate copy to go
 * stale), since it lives in this same file right next to them.
 */
export function dkSimulateSpinningKongFrameStepped(
  x0: number,
  y0: number,
  vx0: number,
  targetLr: 1 | -1,
): Outcome {
  if (y0 < DEATH_Y) return null;
  let vy = DK.SPINNINGKONG_AIR_VEL_Y;
  let vx = clampMagnitude(vx0, DK.SPINNINGKONG_AIR_VEL_MAX);
  let x = x0;
  let y = y0;
  for (let frame = 0; frame < DK.MOVE_DURATION_FRAMES; frame++) {
    const prevX = x;
    const prevY = y;
    const gravityMul =
      frame >= DK.GRAVITY_SWITCH_FRAME
        ? DK.SPINNINGKONG_END_GRAVITY_MUL
        : DK.SPINNINGKONG_START_GRAVITY_MUL;
    vy = applyGravity(vy, DK.GRAVITY * gravityMul, DK.TVEL_BASE);
    vx = clampAirVelX(
      vx,
      targetLr * STICK_TOWARD,
      DK.SPINNINGKONG_AIR_ACCEL,
      DK.SPINNINGKONG_AIR_VEL_MAX,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      DK.CLIFFCATCH_X,
      DK.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  for (let i = 0; i < MAX_HELPLESS_FRAMES; i++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, DK.GRAVITY, DK.TVEL_BASE);
    vx = clampAirVelX(
      vx,
      targetLr * STICK_TOWARD,
      DK.SPINNINGKONG_AIR_ACCEL,
      DK.SPINNINGKONG_AIR_VEL_MAX * DK.SPINNINGKONG_FALLSPECIAL_DRIFT,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      DK.CLIFFCATCH_X,
      DK.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_HEAVY,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return null;
}

/** TEST-ONLY frame-stepped oracle: see dkSimulateSpinningKongFrameStepped's doc comment. The
 * original implementation of dkRecoveryOutcomes, before the closed-form conversion. */
export function dkRecoveryOutcomesFrameStepped(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
): RecoveryOutcomes {
  let reachedLedge = false;
  let reachedStage = false;
  for (const targetLr of [1, -1] as const) {
    if (reachedLedge && reachedStage) break;
    let jumpVx0: number, jumpVy0: number;
    if (jumpsRemaining === 1) {
      jumpVx0 = targetLr * STICK_TOWARD * DK.JUMPAERIAL_VEL_X;
      jumpVy0 =
        (80 * DK.JUMP_HEIGHT_MUL + DK.JUMP_HEIGHT_BASE) * DK.JUMPAERIAL_HEIGHT;
    } else {
      jumpVx0 = vx0;
      jumpVy0 = vy0;
    }
    for (let delay = 0; delay <= DK.MAX_DELAY_FRAMES; delay++) {
      if (reachedLedge && reachedStage) break;
      let x = x0;
      let y = y0;
      let vx = jumpVx0;
      let vy = jumpVy0;
      let outcome: Outcome = null;
      let died = y0 < DEATH_Y;
      for (let frame = 0; !died && frame < delay; frame++) {
        const prevX = x;
        const prevY = y;
        vy = applyGravity(vy, DK.GRAVITY, DK.TVEL_BASE);
        vx = clampAirVelX(
          vx,
          targetLr * STICK_TOWARD,
          DK.AIR_ACCEL,
          DK.AIR_SPEED_MAX_X,
        );
        x += vx;
        y += vy;
        if (prevY < 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_HEAVY,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        outcome = outcomeThisFrame(
          prevX,
          prevY,
          x,
          y,
          DK.CLIFFCATCH_X,
          DK.CLIFFCATCH_Y,
        );
        if (outcome) break;
        if (prevY >= 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_HEAVY,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        if (y < DEATH_Y) {
          died = true;
          break;
        }
      }
      if (outcome === null && !died) {
        outcome = dkSimulateSpinningKongFrameStepped(x, y, vx, targetLr);
      }
      if (outcome === "ledge" || outcome === "both") reachedLedge = true;
      if (outcome === "stage" || outcome === "both") reachedStage = true;
    }
  }
  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

// ---------------------------------------------------------------------------
// Fox — Firefox, 0 jumps only (fox_recovery_sim.py)
//
// No delay-search fix needed here: Fox's hold phase is a MANDATORY fixed 35-frame windup with
// no timing choice at all (unlike DK/Samus, which press immediately by default), so there's no
// "should I wait longer" decision to search over.
// ---------------------------------------------------------------------------

const FOX = {
  GRAVITY: 4.0,
  TVEL_BASE: 60.0,
  AIR_ACCEL: 0.03, // general (pre-activation) air control -- 209_FoxMain.c
  AIR_SPEED_MAX_X: 36.0,
  CLIFFCATCH_X: 400.0,
  CLIFFCATCH_Y: 400.0,
  LAUNCH_DELAY: 35,
  GRAVITY_DELAY: 15,
  HOLD_GRAVITY: 0.5,
  FIREFOX_VEL: 115.0,
  TRAVEL_TIME: 30,
  DECELERATE_DELAY: 2,
  DECELERATE_VEL: 3.03571438789,
  AIR_FRICTION: 0.3,
  // Jump formula constants (209_FoxMain.c), for jumpsRemaining === 1.
  JUMP_HEIGHT_MUL: 1.0,
  JUMP_HEIGHT_BASE: 23.0,
  JUMPAERIAL_HEIGHT: 1.1,
  JUMPAERIAL_VEL_X: 0.5,
  ANGLE_STEPS: 36,
  MAX_ACTIVATION_DELAY_FRAMES: 90,
};

// FTFOX_FIREFOX_BOUND_ANGLE = 20 deg (ftfox.h, ftfoxspecialhi.c:241-268):
// when Firefox collides with a wall or ceiling within 20 deg of tangent
// (dot(normal, vel) / |vel| >= cos(110 deg)), lbCommonCheckAdjustSim2D
// redirects velocity along the surface tangent while preserving speed.
const FOX_SLIDE_ANGLE_COS = Math.cos((110.0 * Math.PI) / 180);

function foxSimulateHold(
  x0: number,
  y0: number,
  vx0: number,
): { outcome: Outcome | "died"; x: number; y: number; vx: number } {
  let vy = 0.0;
  let vx = vx0 / 2.0;
  let x = x0;
  let y = y0;
  for (let frame = 0; frame < FOX.LAUNCH_DELAY; frame++) {
    const prevX = x;
    const prevY = y;
    if (frame >= FOX.GRAVITY_DELAY) {
      vy -= FOX.HOLD_GRAVITY;
      if (vy < -FOX.TVEL_BASE) vy = -FOX.TVEL_BASE;
    }
    vx = applyFriction(vx, FOX.AIR_FRICTION);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      FOX.CLIFFCATCH_X,
      FOX.CLIFFCATCH_Y,
    );
    if (outcome) return { outcome, x, y, vx };
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return { outcome: "died", x, y, vx };
  }
  return { outcome: null, x, y, vx };
}

function foxSimulateDash(x0: number, y0: number, angle: number): Outcome {
  let dashAngle = angle;
  let vx = Math.cos(dashAngle) * FOX.FIREFOX_VEL;
  let vy = Math.sin(dashAngle) * FOX.FIREFOX_VEL;
  let x = x0;
  let y = y0;
  for (let frame = 0; frame < FOX.TRAVEL_TIME; frame++) {
    const prevX = x;
    const prevY = y;
    if (frame >= FOX.DECELERATE_DELAY) {
      vx -= FOX.DECELERATE_VEL * Math.cos(dashAngle);
      vy -= FOX.DECELERATE_VEL * Math.sin(dashAngle);
    }
    x += vx;
    y += vy;
    let collided = false;
    let collNx = 0;
    let collNy = 0;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        collided = true;
        x = coll.x;
        y = coll.y;
        collNx = coll.nx;
        collNy = coll.ny;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      FOX.CLIFFCATCH_X,
      FOX.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        collided = true;
        x = coll.x;
        y = coll.y;
        collNx = coll.nx;
        collNy = coll.ny;
      }
    }
    if (collided) {
      const speed = Math.hypot(vx, vy);
      if (speed > 1e-6) {
        // lbCommonSim2D(normal, vel) in src/lb/lbcommon.c divides by
        // (|vel| + |normal|) = speed + 1 rather than |vel| * |normal|.
        const similarity = (collNx * vx + collNy * vy) / (speed + 1.0);
        if (similarity <= 0 && similarity >= FOX_SLIDE_ANGLE_COS) {
          const orientation = collNx * vy - collNy * vx < 0 ? -1 : 1;
          const mag = speed * orientation;
          vx = -collNy * mag;
          vy = collNx * mag;
          dashAngle = Math.atan2(vy, vx);
        }
      }
    }
    if (y < DEATH_Y) return null;
  }
  for (let i = 0; i < MAX_HELPLESS_FRAMES; i++) {
    const prevX = x;
    const prevY = y;
    vy -= FOX.GRAVITY;
    if (vy < -FOX.TVEL_BASE) vy = -FOX.TVEL_BASE;
    vx = applyFriction(vx, FOX.AIR_FRICTION);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      FOX.CLIFFCATCH_X,
      FOX.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return null;
}

function foxTryActivation(
  x0: number,
  y0: number,
  vx0: number,
): { reachedLedge: boolean; reachedStage: boolean } {
  const held = foxSimulateHold(x0, y0, vx0);
  if (
    held.outcome === "ledge" ||
    held.outcome === "stage" ||
    held.outcome === "both"
  ) {
    return {
      reachedLedge: held.outcome === "ledge" || held.outcome === "both",
      reachedStage: held.outcome === "stage" || held.outcome === "both",
    };
  }
  if (held.outcome === "died")
    return { reachedLedge: false, reachedStage: false };

  let reachedLedge = false;
  let reachedStage = false;
  for (let i = 0; i < FOX.ANGLE_STEPS; i++) {
    if (reachedLedge && reachedStage) break;
    const angle = (2 * Math.PI * i) / FOX.ANGLE_STEPS;
    const outcome = foxSimulateDash(held.x, held.y, angle);
    if (outcome === "ledge" || outcome === "both") reachedLedge = true;
    if (outcome === "stage" || outcome === "both") reachedStage = true;
  }
  return { reachedLedge, reachedStage };
}

function foxRecoveryOutcomes(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
): RecoveryOutcomes {
  // Fox's activation zeroes vy outright (not just caps it), so entering with any positive vy
  // and pressing B immediately discards it -- same failure class as DK's validated miss, just
  // more severe. Search over how long to wait before activating at all, mirroring DK/Samus.
  let reachedLedge = false;
  let reachedStage = false;
  for (const targetLr of [1, -1] as const) {
    if (reachedLedge && reachedStage) break;
    let jumpVx0: number, jumpVy0: number;
    if (jumpsRemaining === 1) {
      jumpVx0 = targetLr * STICK_TOWARD * FOX.JUMPAERIAL_VEL_X;
      jumpVy0 =
        (80 * FOX.JUMP_HEIGHT_MUL + FOX.JUMP_HEIGHT_BASE) *
        FOX.JUMPAERIAL_HEIGHT;
    } else {
      jumpVx0 = vx0;
      jumpVy0 = vy0;
    }
    for (let delay = 0; delay <= FOX.MAX_ACTIVATION_DELAY_FRAMES; delay++) {
      if (reachedLedge && reachedStage) break;
      let x = x0;
      let y = y0;
      let vx = jumpVx0;
      let vy = jumpVy0;
      let died = false;
      let activated = false;
      for (let frame = 0; frame < delay; frame++) {
        const prevX = x;
        const prevY = y;
        vy = applyGravity(vy, FOX.GRAVITY, FOX.TVEL_BASE);
        vx = clampAirVelX(
          vx,
          targetLr * STICK_TOWARD,
          FOX.AIR_ACCEL,
          FOX.AIR_SPEED_MAX_X,
        );
        x += vx;
        y += vy;
        if (prevY < 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_MEDIUM,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        const outcome = outcomeThisFrame(
          prevX,
          prevY,
          x,
          y,
          FOX.CLIFFCATCH_X,
          FOX.CLIFFCATCH_Y,
        );
        if (outcome) {
          if (outcome === "ledge" || outcome === "both") reachedLedge = true;
          if (outcome === "stage" || outcome === "both") reachedStage = true;
          activated = true;
          break;
        }
        if (prevY >= 0) {
          const coll = resolveDreamLandUndersideCollision(
            prevX,
            prevY,
            x,
            y,
            HULL_MEDIUM,
          );
          if (coll.collided) {
            x = coll.x;
            y = coll.y;
          }
        }
        if (y < DEATH_Y) {
          died = true;
          break;
        }
      }
      if (died || activated) continue;
      const { reachedLedge: l, reachedStage: s } = foxTryActivation(x, y, vx);
      reachedLedge = reachedLedge || l;
      reachedStage = reachedStage || s;
    }
  }
  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

// ---------------------------------------------------------------------------
// Yoshi / Jigglypuff — no up-B recovery, pure jump/freefall physics
// (no_upb_recovery_sim.py). Supports 0 or 1 jumps remaining (Jigglypuff);
// Yoshi is 0-jumps-only, gated further at dispatch by actionStateId (see classify()).
// ---------------------------------------------------------------------------

interface NoUpBAttr {
  gravity: number;
  tvelBase: number;
  airAccel: number;
  airSpeedMaxX: number;
  cliffcatchX: number;
  cliffcatchY: number;
  jumpHeightMul: number;
  jumpHeightBase: number;
  jumpaerialHeight: number;
  jumpaerialVelX: number;
  hull: DreamLandEcbHull;
  /** Set only for Yoshi (root-motion double jump) - see YOSHI_DOUBLE_JUMP_DY_CURVE below. */
  doubleJumpDyCurve?: readonly number[];
}

/**
 * Yoshi's double-jump vertical motion, 70 frames, decoded directly from
 * `1827_FTYoshiAnimJumpAerialB.c` (`dFTYoshiAnimJumpAerialB_joint1` TransN
 * `FT_ANIM_TRAY` cubic Hermite track, `src/sys/objanim.c` `nGCAnimKindCubic`,
 * `src/ft/ftanim.c` value scale `1/4`, rate scale `1/32`, and
 * `247_YoshiMain.c` `size = 1.1`).
 *
 * Each entry is the per-frame world-space `dy` delta for frames 1..70 of the
 * animation (`7 + 11 + 34 + 18 = 70` frames). Previously this table had been
 * scraped from a single real replay, which inadvertently included three 8-frame
 * `0.0` hitlag stretches from Yoshi's double-jump super armor absorbing hits
 * (24 extra frozen-Y frames that pushed Yoshi horizontally underneath Dream
 * Land's ceiling). Decoding directly from the decomp removes those 24 bogus
 * zeros and matches real unhit replay frames to <= 0.0005 units across the
 * entire jump.
 *
 * Horizontal (`vx`) is NOT part of this curve -- Yoshi's double jump only
 * overrides Y; X still evolves via ordinary `clampAirVelX`. `vy` resets to 0
 * at activation, while `vx` carries over unchanged.
 */
const YOSHI_DOUBLE_JUMP_DY_CURVE: readonly number[] = [
  -24.4409, -20.9982, -17.4437, -13.7773, -9.999, -6.1089, -2.107, 8.2143,
  20.1032, 30.7515, 40.1593, 48.3264, 55.253, 60.9389, 65.3843, 68.589, 70.5532,
  71.2768, 70.9747, 70.4116, 69.7546, 69.0036, 68.1588, 67.2201, 66.1874,
  65.0609, 63.8404, 62.5261, 61.1179, 59.6157, 58.0197, 56.3298, 54.5459,
  52.6682, 50.6966, 48.631, 46.4716, 44.2183, 41.871, 39.4299, 36.8949, 34.2659,
  31.5431, 28.7264, 25.8158, 22.8112, 19.7128, 16.5205, 13.2342, 9.8541, 6.3801,
  2.8121, -0.9434, -4.7399, -8.4104, -11.9549, -15.3733, -18.6656, -21.8319,
  -24.8722, -27.7865, -30.5747, -33.2368, -35.7729, -38.183, -40.467, -42.625,
  -44.6569, -46.5628, -48.3427,
];

/** The curve's implied vy at the point it ends, used as the starting vy for ordinary
 * applyGravity-driven freefall once the 70-frame animation transitions into FallAerial. */
const YOSHI_DOUBLE_JUMP_FINAL_VY =
  YOSHI_DOUBLE_JUMP_DY_CURVE[YOSHI_DOUBLE_JUMP_DY_CURVE.length - 1]!;

const YOSHI_ATTR: NoUpBAttr = {
  gravity: 2.8,
  tvelBase: 58.0,
  airAccel: 0.04,
  airSpeedMaxX: 44.0,
  cliffcatchX: 420.0,
  cliffcatchY: 400.0,
  jumpHeightMul: 0.7,
  jumpHeightBase: 27.5,
  jumpaerialHeight: 1.2,
  jumpaerialVelX: 0.4,
  hull: HULL_YOSHI,
  doubleJumpDyCurve: YOSHI_DOUBLE_JUMP_DY_CURVE,
};

/**
 * JP region variant -- per the Game Expert session's smashremix decomp audit (2026-09-11):
 * gravity, tvelBase, airSpeedMaxX, and jumpaerialVelX all differ (nearly every constant Yoshi's
 * recovery model touches, since it's entirely the jump-aerial root-motion move). jumpHeightMul/
 * jumpHeightBase/jumpaerialHeight/airAccel/cliffcatchX/cliffcatchY are unchanged.
 *
 * doubleJumpDyCurve is DELIBERATELY the same curve object, not a new extraction: the decomp's raw
 * animation keyframe data has zero region gating, and this was directly confirmed against a real
 * 106-frame JP Yoshi double-jump trace in our corpus (260822222803-kusora_JPN-nue-22.rmgr, port 1,
 * frame 5359) -- its first 16 real (non-keyframe-frozen) samples match YOSHI_DOUBLE_JUMP_DY_CURVE
 * exactly, not even rescaled.
 */
const YOSHI_ATTR_JP: NoUpBAttr = {
  ...YOSHI_ATTR,
  gravity: 2.7,
  tvelBase: 55.0,
  airSpeedMaxX: 40.0,
  jumpaerialVelX: 0.35,
};

const JIGGLYPUFF_ATTR: NoUpBAttr = {
  gravity: 2.0,
  tvelBase: 38.0,
  airAccel: 0.07,
  airSpeedMaxX: 35.0,
  cliffcatchX: 250.0,
  cliffcatchY: 400.0,
  jumpHeightMul: 0.7,
  jumpHeightBase: 20.0,
  jumpaerialHeight: 0.7,
  jumpaerialVelX: 0.35,
  hull: HULL_PUFFBALL,
};

function noUpBSimulateFreefall(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  attr: NoUpBAttr,
  targetLr: 1 | -1,
): Outcome {
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let i = 0; i < 1000; i++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, attr.gravity, attr.tvelBase);
    vx = clampAirVelX(
      vx,
      targetLr * STICK_TOWARD,
      attr.airAccel,
      attr.airSpeedMaxX,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attr.hull,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      attr.cliffcatchX,
      attr.cliffcatchY,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attr.hull,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return null;
}

/** Replays YOSHI_DOUBLE_JUMP_DY_CURVE for Y while X follows ordinary clampAirVelX drift, then
 * hands off to normal freefall once the curve is exhausted. Only meaningful for Yoshi (attr.
 * doubleJumpDyCurve set). When `clearCeilingFirst` is true, holds neutral stick while below the
 * underside ceiling outside `±1972` so Yoshi rises cleanly past the roof corner before drifting
 * inward toward the ledge/stage. */
function simulateYoshiDoubleJump(
  x0: number,
  y0: number,
  vx0: number,
  targetLr: 1 | -1,
  attr: NoUpBAttr,
  clearCeilingFirst: boolean = false,
): Outcome {
  const curve = attr.doubleJumpDyCurve!;
  let x = x0;
  let y = y0;
  let vx = vx0;
  for (const dy of curve) {
    const prevX = x;
    const prevY = y;
    const holdNeutral =
      clearCeilingFirst &&
      y <= attr.hull.ceilY &&
      Math.abs(x) > DREAM_LAND_HULL_BOTTOM_HALF_X;
    vx = holdNeutral
      ? applyFriction(vx, 0.4)
      : clampAirVelX(
          vx,
          targetLr * STICK_TOWARD,
          attr.airAccel,
          attr.airSpeedMaxX,
        );
    x += vx;
    y += dy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attr.hull,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      attr.cliffcatchX,
      attr.cliffcatchY,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attr.hull,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return noUpBSimulateFreefall(
    x,
    y,
    vx,
    YOSHI_DOUBLE_JUMP_FINAL_VY,
    attr,
    targetLr,
  );
}

function noUpBRecoveryOutcomes(
  x: number,
  y: number,
  vx: number,
  vy: number,
  jumpsRemaining: number,
  attr: NoUpBAttr,
): RecoveryOutcomes {
  let reachedLedge = false;
  let reachedStage = false;
  for (const targetLr of [1, -1] as const) {
    if (reachedLedge && reachedStage) break;
    const outcomes: Outcome[] = [];
    if (jumpsRemaining === 1 && attr.doubleJumpDyCurve) {
      // Root-motion double jump (Yoshi): vy resets to 0 at activation and is then replayed from
      // the decomp-decoded curve; vx is NOT reset. Also try NOT using the jump at all
      // (plain freefall from the current vx/vy) -- the curve's first several frames actually
      // sink DOWN before climbing (an animation wind-up dip), so for an entry already falling
      // at/near terminal velocity with height/drift room to spare, spending the jump can be
      // strictly worse than just drifting straight to the stage. When starting below Dream Land's
      // underside ceiling outside ±1972, also try rising straight up past the ceiling height
      // before drifting inward so immediate inward drift doesn't bonk into the flat roof.
      outcomes.push(simulateYoshiDoubleJump(x, y, vx, targetLr, attr, false));
      if (y <= attr.hull.ceilY && Math.abs(x) > DREAM_LAND_HULL_BOTTOM_HALF_X) {
        outcomes.push(simulateYoshiDoubleJump(x, y, vx, targetLr, attr, true));
      }
      outcomes.push(noUpBSimulateFreefall(x, y, vx, vy, attr, targetLr));
    } else {
      let vx0 = vx;
      let vy0 = vy;
      if (jumpsRemaining === 1) {
        // Standard single-aerial-jump formula (Jigglypuff only reaches here -- confirmed
        // identical to every other non-root-motion character's first aerial jump).
        vy0 =
          (80 * attr.jumpHeightMul + attr.jumpHeightBase) *
          attr.jumpaerialHeight;
        vx0 = targetLr * STICK_TOWARD * attr.jumpaerialVelX;
      }
      outcomes.push(noUpBSimulateFreefall(x, y, vx0, vy0, attr, targetLr));
    }
    for (const outcome of outcomes) {
      if (outcome === "ledge" || outcome === "both") reachedLedge = true;
      if (outcome === "stage" || outcome === "both") reachedStage = true;
    }
  }
  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

// ---------------------------------------------------------------------------
// Captain Falcon — Falcon Dive, 0 or 1 jumps (relay from the Game Expert session, 2026-09-10;
// ftcaptainspecialhi.c/236_CaptainMain.c/ftcaptain.h, plus a root-motion animation-curve
// interpreter built specifically for this -- Falcon Dive is root-motion for its ENTIRE duration,
// not formula-driven like the other seven characters).
//
// NO ANGLE/MAGNITUDE SEARCH, BUT A DELAY SEARCH IS STILL NEEDED: the Game Expert's relay said "no
// search" meaning no angle x magnitude search -- the dive's direction/power isn't a free choice
// the way Quick Attack's is, so that part holds. But their strategy (activate immediately, no
// delay) turned out to be an incomplete recovery model, caught via this project's own
// recoveryValidation.ts run against real Falcon matches in the corpus: 6/51 real situations came
// back WRONG with immediate-only activation, all with the recovering player already falling near
// terminal velocity (vy roughly -66, i.e. TVEL_BASE) before diving -- activating immediately from
// there discards the option to drift closer to the stage under ordinary Fall-state control first,
// the exact same "activation resets momentum, so pressing immediately can be strictly worse than
// waiting" issue DK/Samus/Pikachu's own delay searches already exist to cover (see
// DK.MAX_DELAY_FRAMES / SAMUS.MAX_DELAY_FRAMES elsewhere in this file). So: jumpsRemaining and
// entry vx/vy DO matter here after all, through the standard jump-formula + delay-search shape
// used by every other special-move character below, right up until the moment of activation --
// only AT activation does ftCaptainSpecialHiProcStatus's confirmed zero-drift reset apply. Full
// revalidation after adding the delay search: WRONG dropped from 6/51 to 0/51 (see
// recoveryHeuristics.test.ts's Falcon fuzz suite and the corpus run in this change's commit
// message). Relayed back to the Game Expert since their "no search needed" framing needs this
// caveat for future characters (Ness/Kirby) built with the same root-motion interpreter.
//
// FACING: modeled as facing-independent (tries both target directions unconditionally, like
// Fox/Pikachu). Confirmed against source by the Game Expert (2026-09-10 follow-up):
// ftCaptainSpecialHiProcInterrupt updates fp->lr mid-dive via ftParamSetStickLR, gated by a
// motion-script timing window (motion_vars.flags.flag1) and |stick.x| >
// FTCAPTAIN_FALCONDIVE_TURN_STICK_RANGE_MIN (=18) -- genuinely stick-driven, not locked at
// activation. It's a windowed correction (only re-checked during that flag1 window) rather than
// continuous, but that doesn't change this model's conclusion or need modeling here.
// ---------------------------------------------------------------------------

const FALCON = {
  GRAVITY: 3.4,
  TVEL_BASE: 66.0,
  AIR_ACCEL: 0.04,
  AIR_SPEED_MAX_X: 31.0,
  AIR_FRICTION: 0.2,
  CLIFFCATCH_X: 440.0,
  CLIFFCATCH_Y: 550.0,
  JUMP_HEIGHT_MUL: 1.0,
  JUMP_HEIGHT_BASE: 24.0,
  JUMPAERIAL_HEIGHT: 0.9,
  JUMPAERIAL_VEL_X: 0.35,
  FALCONDIVE_AIR_ACCEL_MUL: 1.1,
  FALCONDIVE_AIR_SPEED_MAX_MUL: 0.8,
  FALLSPECIAL_DRIFT: 0.72,
  MAX_DELAY_FRAMES: 240,
};

/**
 * JP region variant -- per the Game Expert session's smashremix decomp audit (2026-09-11),
 * confirmed against the full FTAttributes table and ftcaptain.h. Note: decomp's `jump_vel_x`
 * (0.31 US / 0.35 JP) is a SEPARATE, ground-jump-only field this classifier never touches (we only
 * ever evaluate at jumpsRemaining <= 1, i.e. the double jump, which uses `jumpaerial_vel_x` --
 * confirmed region-independent at 0.35 both regions, matching our existing JUMPAERIAL_VEL_X). Also
 * unchanged: gravity, air_accel, air_speed_max_x, cliffcatch reach, Dive's own
 * UNK_TIMER/TURN_STICK_RANGE_MIN/FALLSPECIAL_DRIFT/LANDING_LAG.
 */
const FALCON_JP: typeof FALCON = {
  ...FALCON,
  TVEL_BASE: 60.0,
  JUMP_HEIGHT_BASE: 25.0,
  JUMPAERIAL_HEIGHT: 0.95,
  FALCONDIVE_AIR_ACCEL_MUL: 1.2,
  FALCONDIVE_AIR_SPEED_MAX_MUL: 0.84,
};

/**
 * Aerial Falcon Dive (`nFTCaptainStatusSpecialAirHi`, 0x0ee) root-motion Y curve,
 * 64 frames, decoded directly from `1661_FTCaptainAnimFalconDiveEnd2.c`
 * (`dFTCaptainAnimFalconDiveEnd2_joint1` TransN `FT_ANIM_TRAY`, per `ftdata.c:4368`
 * mapping `nFTCaptainMotionSpecialAirHi` to `llFTCaptainAnimFalconDiveEnd2FileID`,
 * `ftanim.c` value scale `1/4`, rate scale `1/32`, and `236_CaptainMain.c`
 * `size = 1.05`, identical US/JP).
 *
 * Frame 64 transitions into `FallSpecial` in `ftCaptainSpecialHiProcUpdate` before
 * `ProcPhysics` runs, so 64 frames (`t = 0..63`) apply TransN motion and frame 63's
 * `-60.5493` hands off to `FallSpecial`. Verified to <= 0.0005 units against real
 * US and JP Falcon replays.
 */
const FALCON_DIVE_DY: readonly number[] = [
  0.1622, 0.1518, 0.1313, 0.1008, 0.0603, 0.0097, -0.0509, -0.1215, -0.2022,
  -0.2929, -0.3937, -0.5045, -0.6253, 104.5716, 98.7019, 92.991, 87.4389,
  82.0456, 76.8111, 71.7353, 66.8183, 62.0602, 57.4607, 53.0201, 48.7383,
  44.6152, 40.651, 36.8455, 33.1988, 29.7109, 26.3817, 23.2114, 20.1998,
  17.3471, 14.6531, 12.1179, 9.7414, 7.5238, 5.4649, 3.5649, 1.8236, 0.2411,
  -1.1827, -2.4476, -3.5537, -4.5011, -7.7133, -13.1059, -18.2128, -23.0343,
  -27.5701, -31.8204, -35.7851, -39.4642, -42.8578, -45.9658, -48.7882, -51.325,
  -53.5763, -55.5421, -57.2222, -58.6168, -59.7258, -60.5493,
];

/**
 * Forward TransN `FT_ANIM_TRAZ` velocity per frame during aerial Falcon Dive
 * (`1661_FTCaptainAnimFalconDiveEnd2.c` `joint1`): linear track from `-6` to `2502`
 * over 52 frames starting at `t = 13` (`(2508 / 52) * 0.25 * 1.05 = 12.6606`),
 * mapped to world `vel_air.x` as `+targetLr * dz` by `ftPhysicsApplyAirVelTransNAll`.
 */
const FALCON_DIVE_FORWARD_START_FRAME = 13;
const FALCON_DIVE_FORWARD_DZ = ((2502 - -6) / 52) * 0.25 * 1.05;

/** Final TransN `vy` at frame 63, handed off into `FallSpecial` gravity. */
const FALCON_DIVE_FINAL_VY = FALCON_DIVE_DY[FALCON_DIVE_DY.length - 1]!;

function falconSimulateDiveAndBeyond(
  x0: number,
  y0: number,
  targetLr: 1 | -1,
  attrs: typeof FALCON,
): Outcome {
  let x = x0;
  let y = y0;
  let specialVelX = 0;
  const diveCap = attrs.AIR_SPEED_MAX_X * attrs.FALCONDIVE_AIR_SPEED_MAX_MUL;
  const diveAccel = attrs.AIR_ACCEL * attrs.FALCONDIVE_AIR_ACCEL_MUL;

  for (let t = 0; t < FALCON_DIVE_DY.length; t++) {
    const prevX = x;
    const prevY = y;
    if (Math.abs(specialVelX) > diveCap) {
      specialVelX += specialVelX >= 0 ? -1.0 : 1.0;
      if (Math.abs(specialVelX) < diveCap) {
        specialVelX = Math.sign(specialVelX) * diveCap;
      }
    } else {
      const stickX = targetLr * STICK_TOWARD;
      if (Math.abs(stickX) >= 8) {
        specialVelX = clampMagnitude(specialVelX + stickX * diveAccel, diveCap);
      }
      specialVelX = applyFriction(specialVelX, attrs.AIR_FRICTION);
    }
    const transNZ =
      t >= FALCON_DIVE_FORWARD_START_FRAME
        ? targetLr * FALCON_DIVE_FORWARD_DZ
        : 0;
    x += specialVelX + transNZ;
    y += FALCON_DIVE_DY[t]!;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      attrs.CLIFFCATCH_X,
      attrs.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }

  // FallSpecial: ordinary gravity/tvel, drift via the standard clampAirVelX formula (a different,
  // lower cap than the dive's own -- FALLSPECIAL_DRIFT=0.72 vs FALCONDIVE_AIR_SPEED_MAX_MUL=0.8),
  // stick still held toward the target. Frame 63's combined vel_air.x (specialVelX + transNZ)
  // carries over into FallSpecial, where clampAirVelX decays it toward fallSpecialCap.
  let vx = specialVelX + targetLr * FALCON_DIVE_FORWARD_DZ;
  let vy = FALCON_DIVE_FINAL_VY;
  const fallSpecialCap = attrs.AIR_SPEED_MAX_X * attrs.FALLSPECIAL_DRIFT;
  for (let i = 0; i < 1000; i++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
    vx = clampAirVelX(
      vx,
      targetLr * STICK_TOWARD,
      attrs.AIR_ACCEL,
      fallSpecialCap,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      attrs.CLIFFCATCH_X,
      attrs.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return null;
}

/**
 * Aerial Falcon Punch as a repositioning tool (relay from the Game Expert session, 2026-09-15;
 * ftcaptainspecialn.c, 235_CaptainMainMotion.c's dCaptainMainMotion_FalconPunchAir,
 * ftcaptainstatus.h). Real players get back from far out by whiffing an aerial Falcon Punch
 * (with or without a remaining double jump -- `ftcaptainspecialn.c` has no jump requirement)
 * purely for its release burst (~65 units/frame, over twice normal air speed), then Falcon
 * Diving. Timeline in frames from entering SpecialAirN, identical US/JP:
 * - 0-39, charge: ordinary gravity; vx only decays by AIR_FRICTION (no stick drift).
 * - 40, release: vel = (cos(a) * lr * 65, sin(a) * 65), angle `a` in [-30 deg, +30 deg] per
 *   `ftCaptainSpecialNGetAngle` (`ftcaptainspecialn.c:29-51`); we test 0 deg and +30 deg.
 * - 40-54: vel *= 0.92 every frame, no gravity at all.
 * - 55-88: ordinary gravity + air drift, same as plain falling.
 * - 89: the animation ends into FallAerial. ProcInterrupt is NULL, so nothing (Dive included)
 *   can cancel the move before then.
 * The move's ProcMap only checks floor landing -- no cliff catch -- so only a stage landing counts
 * during it.
 */
const FALCON_PUNCH = {
  CHARGE_FRAMES: 40,
  VEL_BASE: 65,
  VEL_MUL: 0.92,
  DECAY_END_FRAME: 55,
  TOTAL_FRAMES: 89,
};

/**
 * Release angles tried for aerial Falcon Punch (`ftcaptainspecialn.c:29-51`
 * `ftCaptainSpecialNGetAngle`): 0 deg maximizes horizontal burst (`vx = 65`),
 * while +30 deg (`stick_y >= 50`) trades slight horizontal speed (`vx = 56.3`)
 * for +32.5 upward velocity (~295 extra units of vertical gain over the 15-frame
 * decay window).
 */
const FALCON_PUNCH_ANGLES: readonly number[] = [0, Math.PI / 6];

/** Frames after starting to trigger Falcon Punch, searched coarsely. */
const FALCON_PUNCH_DELAYS = [0, 4, 8, 12, 16, 20];

interface FalconState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** `frames` of ordinary Fall-state physics (gravity + standard clampAirVelX drift toward the
 * target), stopping early on a ledge grab/landing or death. */
function falconFreefall(
  start: FalconState,
  frames: number,
  targetLr: 1 | -1,
  attrs: typeof FALCON,
): { outcome: Outcome; died: boolean; end: FalconState } {
  let { x, y, vx, vy } = start;
  for (let frame = 0; frame < frames; frame++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
    vx = clampAirVelX(
      vx,
      targetLr * STICK_TOWARD,
      attrs.AIR_ACCEL,
      attrs.AIR_SPEED_MAX_X,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      attrs.CLIFFCATCH_X,
      attrs.CLIFFCATCH_Y,
    );
    if (outcome) return { outcome, died: false, end: { x, y, vx, vy } };
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y)
      return { outcome: null, died: true, end: { x, y, vx, vy } };
  }
  return { outcome: null, died: false, end: { x, y, vx, vy } };
}

/** Fall for `0..attrs.MAX_DELAY_FRAMES` frames (stepping incrementally in O(N) until reaching
 * `DEATH_Y` or an outcome, so high-altitude recoveries from `y > 2000` can drift all the way
 * down before activating Falcon Dive), then Falcon Dive. */
function falconDelayThenDive(
  start: FalconState,
  targetLr: 1 | -1,
  attrs: typeof FALCON,
  driftLr: 1 | -1 = targetLr,
): { ledge: boolean; stage: boolean } {
  let ledge = false;
  let stage = false;
  let { x, y, vx, vy } = start;
  for (let delay = 0; delay <= attrs.MAX_DELAY_FRAMES; delay++) {
    if (ledge && stage) break;
    const outcome = falconSimulateDiveAndBeyond(x, y, targetLr, attrs);
    if (outcome === "ledge" || outcome === "both") ledge = true;
    if (outcome === "stage" || outcome === "both") stage = true;
    if (ledge && stage) break;

    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
    vx = clampAirVelX(
      vx,
      driftLr * STICK_TOWARD,
      attrs.AIR_ACCEL,
      attrs.AIR_SPEED_MAX_X,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const fallOutcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      attrs.CLIFFCATCH_X,
      attrs.CLIFFCATCH_Y,
    );
    if (fallOutcome) {
      if (fallOutcome === "ledge" || fallOutcome === "both") ledge = true;
      if (fallOutcome === "stage" || fallOutcome === "both") stage = true;
      break;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) break;
  }
  return { ledge, stage };
}

/** One aerial Falcon Punch from `start` at release `angle` (0 to +30 deg per
 * `ftcaptainspecialn.c:29-51`). `landed` = touched down on the stage during the move;
 * otherwise `end` is the state as it ends into FallAerial at frame 89. */
function falconSimulatePunch(
  start: FalconState,
  targetLr: 1 | -1,
  attrs: typeof FALCON,
  angle: number = 0,
): { landed: boolean; died: boolean; end: FalconState } {
  let { x, y, vx, vy } = start;
  const releaseVx = Math.cos(angle) * targetLr * FALCON_PUNCH.VEL_BASE;
  const releaseVy = Math.sin(angle) * FALCON_PUNCH.VEL_BASE;
  for (let frame = 0; frame < FALCON_PUNCH.TOTAL_FRAMES; frame++) {
    const prevX = x;
    const prevY = y;
    if (frame < FALCON_PUNCH.CHARGE_FRAMES) {
      vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
      vx = applyFriction(vx, attrs.AIR_FRICTION);
    } else if (frame < FALCON_PUNCH.DECAY_END_FRAME) {
      if (frame === FALCON_PUNCH.CHARGE_FRAMES) {
        vx = releaseVx;
        vy = releaseVy;
      }
      vx *= FALCON_PUNCH.VEL_MUL;
      vy *= FALCON_PUNCH.VEL_MUL;
    } else {
      vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
      vx = clampAirVelX(
        vx,
        targetLr * STICK_TOWARD,
        attrs.AIR_ACCEL,
        attrs.AIR_SPEED_MAX_X,
      );
    }
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (checkLandsOnMainFloor(prevX, prevY, x, y)) {
      return { landed: true, died: false, end: { x, y, vx, vy } };
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_MEDIUM,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y)
      return { landed: false, died: true, end: { x, y, vx, vy } };
  }
  return { landed: false, died: false, end: { x, y, vx, vy } };
}

function falconRecoveryOutcomes(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
  attrs: typeof FALCON = FALCON,
): RecoveryOutcomes {
  let reachedLedge = false;
  let reachedStage = false;
  const record = (r: { ledge: boolean; stage: boolean }): void => {
    reachedLedge ||= r.ledge;
    reachedStage ||= r.stage;
  };
  for (const targetLr of [1, -1] as const) {
    if (reachedLedge && reachedStage) break;
    const afterJump: FalconState =
      jumpsRemaining === 1
        ? {
            x: x0,
            y: y0,
            vx: targetLr * STICK_TOWARD * attrs.JUMPAERIAL_VEL_X,
            vy:
              (80 * attrs.JUMP_HEIGHT_MUL + attrs.JUMP_HEIGHT_BASE) *
              attrs.JUMPAERIAL_HEIGHT,
          }
        : { x: x0, y: y0, vx: vx0, vy: vy0 };

    // (a) Fall, then Falcon Dive.
    record(falconDelayThenDive(afterJump, targetLr, attrs));
    if (reachedLedge && reachedStage) break;

    // When starting below Dream Land's underside ceiling, also allow jumping/drifting
    // outward around the corner (-targetLr) before turning around with Falcon Dive
    // inward (targetLr).
    if (y0 <= HULL_MEDIUM.ceilY && !(reachedLedge && reachedStage)) {
      const clearLr: 1 | -1 = targetLr === 1 ? -1 : 1;
      const clearStart: FalconState =
        jumpsRemaining === 1
          ? {
              x: x0,
              y: y0,
              vx: clearLr * STICK_TOWARD * attrs.JUMPAERIAL_VEL_X,
              vy:
                (80 * attrs.JUMP_HEIGHT_MUL + attrs.JUMP_HEIGHT_BASE) *
                attrs.JUMPAERIAL_HEIGHT,
            }
          : { x: x0, y: y0, vx: vx0, vy: vy0 };
      record(falconDelayThenDive(clearStart, targetLr, attrs, clearLr));
      if (reachedLedge && reachedStage) break;
    }

    // (b) Aerial Falcon Punch (0 deg or +30 deg upward, available at both j=1 and j=0 --
    // `ftcaptainspecialn.c` has no jump requirement) -> fall, then Falcon Dive.
    for (const punchDelay of FALCON_PUNCH_DELAYS) {
      if (reachedLedge && reachedStage) break;
      const beforePunch = falconFreefall(
        afterJump,
        punchDelay,
        targetLr,
        attrs,
      );
      if (beforePunch.died) continue;
      if (beforePunch.outcome) {
        record({
          ledge:
            beforePunch.outcome === "ledge" || beforePunch.outcome === "both",
          stage:
            beforePunch.outcome === "stage" || beforePunch.outcome === "both",
        });
        continue;
      }
      for (const angle of FALCON_PUNCH_ANGLES) {
        if (reachedLedge && reachedStage) break;
        const punch = falconSimulatePunch(
          beforePunch.end,
          targetLr,
          attrs,
          angle,
        );
        if (punch.died) continue;
        if (punch.landed) {
          record({ ledge: true, stage: true });
          continue;
        }
        record(falconDelayThenDive(punch.end, targetLr, attrs));
      }
    }
  }
  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

// ---------------------------------------------------------------------------
// Kirby — Final Cutter, 0 or 1 jumps (`ftkirbyspecialhi.c`, `229_KirbyMain.c`,
// `ftkirby.h`, `1418_FTKirbyAnimFinalCutter.c`).
//
// `SpecialAirHi` (0x102) runs 59 frames (`t = 0..58`) of `joint1` (TransN)
// root-motion Y with `TopN.scale = 0.8` (`ftkirbyspecialhi.c:170`): 22 frames
// of pause, a +1,680-unit vertical rise peaking at frame 40, and a -1,680-unit
// descent ending at `-150.8502` units/frame. On frame 59 `ProcUpdate` switches
// to `SpecialAirHiFall` (0x103), which preserves frame 58's `-150.8502`
// downward velocity with no gravity (`ftkirbyspecialhi.c:184-196, 298-312`).
// X carries over unchanged and evolves via `clampAirVelXStickRange` with
// `FINALCUTTER_AIR_ACCEL_MUL = 0.5`.
//
// Because Final Cutter halves horizontal acceleration and ends in a fast
// `-150.85`/frame meteor fall, `kirbyRecoveryOutcomes` searches both plain
// freefall (no Up-B) and activation delays `0..MAX_DELAY_FRAMES` before Final
// Cutter so Kirby can either drift freely or wait to apex before rising.
// ---------------------------------------------------------------------------

const KIRBY = {
  GRAVITY: 2.4,
  TVEL_BASE: 48.0,
  AIR_ACCEL: 0.04,
  AIR_SPEED_MAX_X: 28.0,
  AIR_FRICTION: 0.5,
  CLIFFCATCH_X: 250.0,
  CLIFFCATCH_Y: 400.0,
  // `ftcommonjumpaerial.c:10,228`: Kirby has `jumps_max = 6` (`229_KirbyMain.c:500`),
  // so `jumpsRemaining === 1` is `jumps_used === 5` (`JumpAerialF5`), which uses
  // `dFTKirbyJumpAerialFVelocities[3] = 40.0F` (not the `jumps_used == 1` formula
  // `(80 * 0.6 + 30) * 0.8 = 62.4` used only for Kirby's first midair jump).
  LAST_JUMP_VEL_Y: 40.0,
  JUMPAERIAL_VEL_X: 0.45,
  FINALCUTTER_AIR_ACCEL_MUL: 0.5,
  MAX_DELAY_FRAMES: 200,
  PRE_JUMP_DELAY_STEP: 10,
};

/**
 * Root-motion Y curve for Kirby's aerial Final Cutter (`SpecialAirHi`, 0x102),
 * 59 frames, decoded directly from `1418_FTKirbyAnimFinalCutter.c`
 * (`dFTKirbyAnimFinalCutter_joint1` TransN `FT_ANIM_TRAY`, `ftanim.c` value
 * scale `1/4`, rate scale `1/32`, and `ftkirbyspecialhi.c:170` temporarily
 * setting `TopN.scale = 0.8` before `ftPhysicsApplyAirVelTransNYZ`, identical
 * US/JP).
 *
 * Frame 59 transitions into `SpecialAirHiFall` (0x103) in
 * `ftKirbySpecialHiProcUpdate` before `ProcPhysics` runs, preserving frame 58's
 * `-150.8502` downward velocity with no gravity (`ftkirbyspecialhi.c:184-196,
 * 298-312`). Verified to <= 0.0003 units against real replays.
 */
const KIRBY_FINAL_CUTTER_DY: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 30, 90,
  125.9025, 135.6175, 142.1975, 145.6425, 145.9525, 143.1275, 137.1675,
  128.0725, 115.8425, 100.4775, 80.7026, 60.5, 43.1356, 28.6093, 16.9213,
  8.0714, 2.0598, -0.6437, -3.7062, -9.4313, -17.8187, -28.8688, -42.5812,
  -58.9562, -77.9938, -94.0346, -104.5956, -114.0947, -122.5316, -129.9065,
  -136.2194, -141.4702, -145.6589, -148.7856, -150.8502,
];

/** Constant downward velocity preserved during `SpecialAirHiFall` (0x103). */
const KIRBY_FINAL_CUTTER_FALL_VY =
  KIRBY_FINAL_CUTTER_DY[KIRBY_FINAL_CUTTER_DY.length - 1]!;

function kirbyStickX(
  x: number,
  vx: number,
  targetLr: 1 | -1,
  aimX: number | null,
): number {
  if (aimX === null) return targetLr * STICK_TOWARD;
  // Exact stopping position under AIR_FRICTION = 0.5: x + vx * |vx| / (2 * 0.5).
  const diff = aimX - (x + vx * Math.abs(vx));
  if (Math.abs(diff) <= 16) return 0;
  return diff > 0 ? STICK_TOWARD : -STICK_TOWARD;
}

function kirbySimulateFinalCutterAndBeyond(
  x0: number,
  y0: number,
  vx0: number,
  targetLr: 1 | -1,
  aimX: number | null = null,
): Outcome {
  let x = x0;
  let y = y0;
  let vx = vx0;
  const cutterAccel = KIRBY.AIR_ACCEL * KIRBY.FINALCUTTER_AIR_ACCEL_MUL;

  for (const dy of KIRBY_FINAL_CUTTER_DY) {
    const prevX = x;
    const prevY = y;
    vx = clampAirVelXStickRange(
      vx,
      kirbyStickX(x, vx, targetLr, aimX),
      cutterAccel,
      KIRBY.AIR_SPEED_MAX_X,
      KIRBY.AIR_FRICTION,
    );
    x += vx;
    y += dy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      KIRBY.CLIFFCATCH_X,
      KIRBY.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }

  // SpecialAirHiFall (0x103): `ftKirbySpecialAirHiFallSetStatus` saves frame 58's
  // downward `vel_air.y` (`-150.8502`) and `ftKirbySpecialAirHiFallProcPhysics`
  // applies horizontal drift only (no gravity), so Kirby falls at constant speed
  // until landing, grabbing ledge, or passing the bottom blast zone.
  for (let i = 0; i < 1000; i++) {
    const prevX = x;
    const prevY = y;
    vx = clampAirVelXStickRange(
      vx,
      kirbyStickX(x, vx, targetLr, aimX),
      cutterAccel,
      KIRBY.AIR_SPEED_MAX_X,
      KIRBY.AIR_FRICTION,
    );
    x += vx;
    y += KIRBY_FINAL_CUTTER_FALL_VY;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      KIRBY.CLIFFCATCH_X,
      KIRBY.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return null;
}

function kirbySimulateFreefall(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  targetLr: 1 | -1,
  aimX: number | null = null,
): Outcome {
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let i = 0; i < 1000; i++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, KIRBY.GRAVITY, KIRBY.TVEL_BASE);
    vx = clampAirVelXStickRange(
      vx,
      kirbyStickX(x, vx, targetLr, aimX),
      KIRBY.AIR_ACCEL,
      KIRBY.AIR_SPEED_MAX_X,
      KIRBY.AIR_FRICTION,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      KIRBY.CLIFFCATCH_X,
      KIRBY.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return null;
}

function kirbyDelayThenFinalCutter(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  targetLr: 1 | -1,
  aimX: number | null,
  record: (outcome: Outcome) => void,
  isDone: () => boolean,
): void {
  // (a) Plain freefall without Final Cutter (preserves full air_accel and -48 tvel
  // instead of Final Cutter's 0.5x accel and -150.85/frame meteor fall).
  record(kirbySimulateFreefall(x0, y0, vx0, vy0, targetLr, aimX));
  if (isDone()) return;

  // (b) Search activation delay 0..MAX_DELAY_FRAMES before Final Cutter: delaying in
  // freefall trades vertical height for inward horizontal drift at full air_accel,
  // while waiting to apex maximizes height when vy > 0.
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let delay = 0; delay <= KIRBY.MAX_DELAY_FRAMES; delay++) {
    if (isDone()) return;
    record(kirbySimulateFinalCutterAndBeyond(x, y, vx, targetLr, aimX));
    if (isDone()) return;
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, KIRBY.GRAVITY, KIRBY.TVEL_BASE);
    vx = clampAirVelXStickRange(
      vx,
      kirbyStickX(x, vx, targetLr, aimX),
      KIRBY.AIR_ACCEL,
      KIRBY.AIR_SPEED_MAX_X,
      KIRBY.AIR_FRICTION,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      KIRBY.CLIFFCATCH_X,
      KIRBY.CLIFFCATCH_Y,
    );
    if (outcome) {
      record(outcome);
      return;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return;
  }
}

function kirbySearchDirection(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
  targetLr: 1 | -1,
  aimX: number | null,
  record: (outcome: Outcome) => void,
  isDone: () => boolean,
): void {
  if (jumpsRemaining !== 1) {
    kirbyDelayThenFinalCutter(x0, y0, vx0, vy0, targetLr, aimX, record, isDone);
    return;
  }

  // With 1 jump left, Kirby can also ride existing upward velocity / high-altitude
  // freefall drift before spending JumpAerialF5 (40.0 vy). Always test the exact
  // apex frame when rising (vy0 > 0) alongside the coarse pre-jump sweep.
  const apexFrame = vy0 > 0 ? Math.round(vy0 / KIRBY.GRAVITY) : -1;
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let pre = 0; pre <= KIRBY.MAX_DELAY_FRAMES; pre++) {
    if (isDone()) break;
    if (pre % KIRBY.PRE_JUMP_DELAY_STEP === 0 || pre === apexFrame) {
      const jumpStickX =
        aimX === null
          ? targetLr * STICK_TOWARD
          : Math.max(
              -STICK_TOWARD,
              Math.min(STICK_TOWARD, Math.round((aimX - x) / 10)),
            );
      kirbyDelayThenFinalCutter(
        x,
        y,
        jumpStickX * KIRBY.JUMPAERIAL_VEL_X,
        KIRBY.LAST_JUMP_VEL_Y,
        targetLr,
        aimX,
        record,
        isDone,
      );
      if (isDone()) break;
    }
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, KIRBY.GRAVITY, KIRBY.TVEL_BASE);
    vx = clampAirVelXStickRange(
      vx,
      kirbyStickX(x, vx, targetLr, aimX),
      KIRBY.AIR_ACCEL,
      KIRBY.AIR_SPEED_MAX_X,
      KIRBY.AIR_FRICTION,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      KIRBY.CLIFFCATCH_X,
      KIRBY.CLIFFCATCH_Y,
    );
    if (outcome) {
      record(outcome);
      break;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_PUFFBALL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) break;
  }
}

function kirbyRecoveryOutcomes(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
): RecoveryOutcomes {
  let reachedLedge = false;
  let reachedStage = false;
  const record = (outcome: Outcome): void => {
    if (outcome === "ledge" || outcome === "both") reachedLedge = true;
    if (outcome === "stage" || outcome === "both") reachedStage = true;
  };
  const isDone = (): boolean => reachedLedge && reachedStage;

  for (const targetLr of [1, -1] as const) {
    if (isDone()) break;
    kirbySearchDirection(
      x0,
      y0,
      vx0,
      vy0,
      jumpsRemaining,
      targetLr,
      null,
      record,
      isDone,
    );
  }

  // If full inward stick found neither stage nor ledge, also try steering legally
  // (`stickX in [-80, 80]`) toward a point just outside the cliff wall (`±(LEDGE_R_X + 120)`,
  // well inside CLIFFCATCH_X = 250): near-vertical recoveries from deep below the lip can
  // overshoot horizontally past the ledge window when full inward stick is held for Final
  // Cutter's entire 59-frame duration.
  if (!reachedStage && !reachedLedge) {
    for (const targetLr of [1, -1] as const) {
      if (reachedStage || reachedLedge) break;
      const aimX =
        targetLr === -1
          ? LEDGE_R_X + KIRBY.CLIFFCATCH_X * 0.5
          : LEDGE_L_X - KIRBY.CLIFFCATCH_X * 0.5;
      kirbySearchDirection(
        x0,
        y0,
        vx0,
        vy0,
        jumpsRemaining,
        targetLr,
        aimX,
        record,
        () => reachedStage || reachedLedge,
      );
    }
  }

  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

// ---------------------------------------------------------------------------
// Mario & Luigi — Super Jump Punch (SpecialAirHi) + Tornado (SpecialAirLw),
// 0 or 1 jumps (ssb-decomp-re: ftmariospecialhi.c, ftmariospeciallw.c,
// ftmario.h, 203_MarioMain.c, 221_LuigiMain.c, 202_MarioMainMotion.c,
// 220_LuigiMainMotion.c, 637_FTMarioAnimSuperJumpPunchAir.c,
// 639_FTMarioAnimMarioTornadoAir.c).
//
// Both brothers share `ftmario/` status callbacks and the same animation files
// (`637_FTMarioAnimSuperJumpPunchAir.c`, `639_FTMarioAnimMarioTornadoAir.c`),
// with `dLuigiMain_translate_scales[1]` (TransN) = (1, 1, 1).
//
// Region differences (verified against all `#if defined(REGION_JP)` blocks):
// - Both Mario and Luigi have `size = 1.12` (US) vs `1.0` (JP), which scales
//   `TopN.scale` and therefore scales `TransN` root motion during Super Jump
//   Punch by 1.12x in US.
// - Luigi also has `air_speed_max_x = 22.5` (US) vs `26.0` (JP).
//
// Tornado (`SpecialAirLw`) caveat: SSB64 allows one rising B-mash Tornado per
// airtime (`passive_vars.mario.is_expend_tornado`, reset on ground contact in
// `mpcommon.c` and set TRUE at frame 42 of `SpecialAirLw`). Because `StateFrame`
// does not expose `is_expend_tornado`, `classify()` soundly assumes Tornado is
// still available (never emitting a false "dead" or false ledge-only verdict).
// ---------------------------------------------------------------------------

interface MarioBrosAttr {
  readonly SIZE: number;
  readonly GRAVITY: number;
  readonly TVEL_BASE: number;
  readonly TVEL_FAST: number;
  readonly AIR_ACCEL: number;
  readonly AIR_SPEED_MAX_X: number;
  readonly AIR_FRICTION: number;
  readonly CLIFFCATCH_X: number;
  readonly CLIFFCATCH_Y: number;
  readonly JUMP_HEIGHT_MUL: number;
  readonly JUMP_HEIGHT_BASE: number;
  readonly JUMPAERIAL_HEIGHT: number;
  readonly JUMPAERIAL_VEL_X: number;
  readonly HULL: DreamLandEcbHull;
  /** Pre-launch windup frames with `flag1 == 0` (`gravity = 0.5`): 5 for Mario
   * (`WaitAsync(6)` sets `flag1 = 1` on frame 5, giving a 1-frame zero-delta
   * step before frame 6 launches), 6 for Luigi (`WaitAsync(2) + Wait(1) +
   * Wait(4)` sets `flag1 = 1` on frame 6). */
  readonly SJP_WINDUP_FRAMES: number;
}

const MARIO: MarioBrosAttr = {
  SIZE: 1.12,
  GRAVITY: 2.4,
  TVEL_BASE: 44.0,
  TVEL_FAST: 70.0,
  AIR_ACCEL: 0.025,
  AIR_SPEED_MAX_X: 30.0,
  AIR_FRICTION: 0.2,
  CLIFFCATCH_X: 400.0,
  CLIFFCATCH_Y: 360.0,
  JUMP_HEIGHT_MUL: 0.7,
  JUMP_HEIGHT_BASE: 26.0,
  JUMPAERIAL_HEIGHT: 0.9,
  JUMPAERIAL_VEL_X: 0.35,
  HULL: HULL_MARIO,
  SJP_WINDUP_FRAMES: 5,
};

const MARIO_JP: MarioBrosAttr = {
  ...MARIO,
  SIZE: 1.0,
};

const LUIGI: MarioBrosAttr = {
  SIZE: 1.12,
  GRAVITY: 2.1,
  TVEL_BASE: 42.0,
  TVEL_FAST: 67.5,
  AIR_ACCEL: 0.025,
  AIR_SPEED_MAX_X: 22.5,
  AIR_FRICTION: 0.15,
  CLIFFCATCH_X: 400.0,
  CLIFFCATCH_Y: 360.0,
  JUMP_HEIGHT_MUL: 0.7,
  JUMP_HEIGHT_BASE: 30.0,
  JUMPAERIAL_HEIGHT: 0.9,
  JUMPAERIAL_VEL_X: 0.35,
  HULL: HULL_LUIGI,
  SJP_WINDUP_FRAMES: 6,
};

const LUIGI_JP: MarioBrosAttr = {
  ...LUIGI,
  SIZE: 1.0,
  AIR_SPEED_MAX_X: 26.0,
};

// Shared Mario/Luigi Super Jump Punch & Tornado constants (`ftmario.h`,
// `ftmariospecialhi.c`, `ftmariospeciallw.c`, `639_FTMarioAnimMarioTornadoAir.c`).
const MARIO_SJP_AIR_DRIFT = 0.6;
const MARIO_SJP_WINDUP_GRAVITY = 0.5;
const MARIO_TORNADO_VEL_X_AIR = 0.03;
const MARIO_TORNADO_VEL_X_CLAMP = 17.0;
const MARIO_TORNADO_VEL_Y_BASE = 15.0;
const MARIO_TORNADO_VEL_Y_TAP = 22.0;
const MARIO_TORNADO_VEL_Y_CLAMP = 40.0;
const MARIO_TORNADO_MASH_END_FRAME = 42; // `flag3 = 0, flag1 = 1` at frame 42
const MARIO_TORNADO_TOTAL_FRAMES = 82; // `639_FTMarioAnimMarioTornadoAir.c` -> Fall at frame 82
const MARIO_MAX_DELAY_FRAMES = 240;
const MARIO_FAST_DELAY_STEP = 10;
const MARIO_MAX_PRE_TORNADO_DELAY = 120;

/**
 * Unscaled (`size = 1.0`) aerial Super Jump Punch `TransN` (`joint1`) per-frame
 * vertical deltas multiplied by `0.95` (`ftmariospecialhi.c:83-85`), 33 frames
 * (`t = 6..38`, animation steps `6->7` through `38->39` of
 * `637_FTMarioAnimSuperJumpPunchAir.c`). Multiply by `attr.SIZE` (`1.12` US /
 * `1.0` JP). Verified to `<= 0.0005` units against US and JP Mario/Luigi replays.
 */
const MARIO_SJP_DY_BASE: readonly number[] = [
  183.1564, 168.8893, 155.088, 141.7526, 128.883, 116.4793, 104.5415, 93.0695,
  82.0634, 71.5232, 61.4488, 51.8403, 42.6976, 34.0208, 25.8099, 18.0649,
  10.7857, 3.9723, -2.3751, -8.2568, -13.6725, -18.6224, -23.1064, -27.1245,
  -30.6768, -33.7632, -36.3838, -38.5385, -40.2273, -41.4503, -42.2074,
  -42.4987, -42.324,
];

/**
 * Unscaled (`size = 1.0`) aerial Super Jump Punch `TransN` (`joint1`) per-frame
 * forward (`TRAZ`) deltas multiplied by `0.95` (`637_FTMarioAnimSuperJumpPunchAir.c`),
 * 33 frames (`t = 6..38`). Mapped into `(vx, vy)` with `fp->lr` and `TransN.rotate.z`
 * by `ftPhysicsGetAirVelTransN` (`ftphysics.c:393-414`).
 */
const MARIO_SJP_DZ_BASE: readonly number[] = [
  59.0293, 55.3252, 51.8225, 48.5212, 45.4212, 42.5226, 39.8254, 37.3295,
  35.035, 32.9419, 31.0501, 29.3597, 27.8707, 26.583, 25.0907, 23.3165, 21.6273,
  20.0234, 18.5046, 17.0709, 15.7224, 14.459, 13.2808, 12.1877, 11.1798, 10.257,
  9.4194, 8.667, 7.9996, 7.4175, 6.9205, 6.5086, 6.1819,
];

interface MarioSjpAngleSpec {
  readonly cos: number;
  readonly sin: number;
  readonly peakDyPosLr: number;
  readonly peakDyNegLr: number;
  readonly maxAbsDxPosLr: number;
  readonly maxAbsDxNegLr: number;
  readonly exitFallSpeedPosLr: number;
  readonly exitFallSpeedNegLr: number;
}

function makeMarioSjpAngle(deg: number): MarioSjpAngleSpec {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let yPos = 0;
  let yNeg = 0;
  let xPos = 0;
  let xNeg = 0;
  let peakDyPosLr = 0;
  let peakDyNegLr = 0;
  let maxAbsDxPosLr = 0;
  let maxAbsDxNegLr = 0;
  let lastVyPos = 0;
  let lastVyNeg = 0;
  for (let t = 0; t < MARIO_SJP_DY_BASE.length; t++) {
    const dy = MARIO_SJP_DY_BASE[t]!;
    const dz = MARIO_SJP_DZ_BASE[t]!;
    const vyPos = dz * sin + dy * cos;
    const vyNeg = -dz * sin + dy * cos;
    xPos += dz * cos - dy * sin;
    yPos += vyPos;
    xNeg += -dz * cos - dy * sin;
    yNeg += vyNeg;
    lastVyPos = vyPos;
    lastVyNeg = vyNeg;
    if (yPos > peakDyPosLr) peakDyPosLr = yPos;
    if (yNeg > peakDyNegLr) peakDyNegLr = yNeg;
    if (Math.abs(xPos) > maxAbsDxPosLr) maxAbsDxPosLr = Math.abs(xPos);
    if (Math.abs(xNeg) > maxAbsDxNegLr) maxAbsDxNegLr = Math.abs(xNeg);
  }
  return {
    cos,
    sin,
    peakDyPosLr: peakDyPosLr + 1.0,
    peakDyNegLr: peakDyNegLr + 1.0,
    maxAbsDxPosLr: maxAbsDxPosLr + 1.0,
    maxAbsDxNegLr: maxAbsDxNegLr + 1.0,
    exitFallSpeedPosLr: -lastVyPos,
    exitFallSpeedNegLr: -lastVyNeg,
  };
}

/**
 * Legal `TransN.rotate.z` steering angles during `SpecialAirHi`
 * (`ftmariospecialhi.c:31-47`): `rot_z = -((stick_x - ±50) * 0.6 deg)` spans
 * `[-18 deg, +18 deg]` in exact 0.6 deg steps (61 discrete N64 stick values).
 * The fast pass tries 5 spanning angles to prove `reaches-stage` quickly; any
 * `dead` or `dead-if-ledge-occupied` candidate re-runs with all 61 exact angles.
 */
const MARIO_SJP_ROT_Z_FAST: readonly MarioSjpAngleSpec[] = [
  -18, -9, 0, 9, 18,
].map(makeMarioSjpAngle);
const MARIO_SJP_ROT_Z_EXACT: readonly MarioSjpAngleSpec[] = Array.from(
  { length: 61 },
  (_, i) => makeMarioSjpAngle((i - 30) * 0.6),
);

// Exact unscaled SJP bounds derived directly from all 61 `MARIO_SJP_ROT_Z_EXACT`
// entries (both facings), so no prune constant can ever under-bound the tables.
const MARIO_SJP_MAX_CLIMB_UNSCALED = Math.max(
  ...MARIO_SJP_ROT_Z_EXACT.map((s) => Math.max(s.peakDyPosLr, s.peakDyNegLr)),
);
const MARIO_SJP_MAX_ABS_DX_UNSCALED = Math.max(
  ...MARIO_SJP_ROT_Z_EXACT.map((s) =>
    Math.max(s.maxAbsDxPosLr, s.maxAbsDxNegLr),
  ),
);
const MARIO_SJP_MIN_EXIT_FALL_SPEED_UNSCALED = Math.min(
  ...MARIO_SJP_ROT_Z_EXACT.map((s) =>
    Math.min(s.exitFallSpeedPosLr, s.exitFallSpeedNegLr),
  ),
);

function marioComputeOpenAirTornadoRise(
  gravity: number,
  tvelBase: number,
): { netRise: number; peakRise: number } {
  let y = 0.0;
  let peak = 0.0;
  let vy = MARIO_TORNADO_VEL_Y_BASE - MARIO_TORNADO_VEL_Y_TAP; // -7.0
  for (let k = 0; k < MARIO_TORNADO_TOTAL_FRAMES; k++) {
    const tapB =
      (k <= 38 && (k & 1) === 0) || k === MARIO_TORNADO_MASH_END_FRAME - 1;
    if (tapB) {
      vy = Math.min(MARIO_TORNADO_VEL_Y_CLAMP, vy + MARIO_TORNADO_VEL_Y_TAP);
    }
    vy = applyGravity(vy, gravity, tvelBase);
    y += vy;
    if (y > peak) peak = y;
  }
  return { netRise: y, peakRise: peak };
}

function marioComputeJumpPeakRise(attrs: MarioBrosAttr): number {
  let y = 0.0;
  let vy = marioJumpVy(attrs);
  while (vy > 0.0) {
    vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
    if (vy > 0.0) y += vy;
  }
  return y + 1.0;
}

const MARIO_TORNADO_RISE = marioComputeOpenAirTornadoRise(
  MARIO.GRAVITY,
  MARIO.TVEL_BASE,
);
const LUIGI_TORNADO_RISE = marioComputeOpenAirTornadoRise(
  LUIGI.GRAVITY,
  LUIGI.TVEL_BASE,
);
const MARIO_JUMP_PEAK_RISE = marioComputeJumpPeakRise(MARIO);
const LUIGI_JUMP_PEAK_RISE = marioComputeJumpPeakRise(LUIGI);

/**
 * Derived Mario/Luigi pruning upper bounds exported for unit-test invariant
 * assertions against direct simulator sweeps.
 */
export const MARIO_LUIGI_PRUNE_BOUNDS = {
  sjpMaxClimbUnscaled: MARIO_SJP_MAX_CLIMB_UNSCALED,
  sjpMaxAbsDxUnscaled: MARIO_SJP_MAX_ABS_DX_UNSCALED,
  sjpMinExitFallSpeedUnscaled: MARIO_SJP_MIN_EXIT_FALL_SPEED_UNSCALED,
  marioTornadoNetRise: MARIO_TORNADO_RISE.netRise,
  marioTornadoPeakRise: MARIO_TORNADO_RISE.peakRise + 1.0,
  luigiTornadoNetRise: LUIGI_TORNADO_RISE.netRise,
  luigiTornadoPeakRise: LUIGI_TORNADO_RISE.peakRise + 1.0,
  marioJumpPeakRise: MARIO_JUMP_PEAK_RISE,
  luigiJumpPeakRise: LUIGI_JUMP_PEAK_RISE,
} as const;

function marioTornadoMaxRise(attrs: MarioBrosAttr): number {
  return attrs.GRAVITY === MARIO.GRAVITY
    ? MARIO_LUIGI_PRUNE_BOUNDS.marioTornadoPeakRise
    : MARIO_LUIGI_PRUNE_BOUNDS.luigiTornadoPeakRise;
}

function marioJumpMaxRise(attrs: MarioBrosAttr): number {
  return attrs.GRAVITY === MARIO.GRAVITY
    ? MARIO_LUIGI_PRUNE_BOUNDS.marioJumpPeakRise
    : MARIO_LUIGI_PRUNE_BOUNDS.luigiJumpPeakRise;
}

function marioStepFreefallVx(
  vx: number,
  stickX: number,
  attrs: MarioBrosAttr,
): number {
  if (Math.abs(vx) > attrs.AIR_SPEED_MAX_X) {
    vx += vx >= 0 ? -1.0 : 1.0;
    if (Math.abs(vx) < attrs.AIR_SPEED_MAX_X) {
      vx = Math.sign(vx) * attrs.AIR_SPEED_MAX_X;
    }
    return vx;
  }
  return clampAirVelXStickRange(
    vx,
    stickX,
    attrs.AIR_ACCEL,
    attrs.AIR_SPEED_MAX_X,
    attrs.AIR_FRICTION,
  );
}

function marioSimulateSjp(
  x0: number,
  y0: number,
  vx0: number,
  targetLr: 1 | -1,
  attrs: MarioBrosAttr,
  angles: readonly MarioSjpAngleSpec[],
  record: (outcome: Outcome) => void,
  isDone: () => boolean,
  isLedgeReached: () => boolean,
): void {
  // Exact prune: windup only falls (`wvy < 0`), so if even `y0 + maxClimb`
  // cannot reach the required vertical threshold (`0` once ledge is already
  // known reachable, `-CLIFFCATCH_Y` otherwise), no steering angle can help.
  const maxClimb = MARIO_SJP_MAX_CLIMB_UNSCALED * attrs.SIZE;
  if (y0 + maxClimb < (isLedgeReached() ? 0 : -attrs.CLIFFCATCH_Y)) {
    return;
  }

  // Windup (`flag1 == 0`, 5 frames for Mario / 6 for Luigi): independent of rotZ.
  let wx = x0;
  let wy = y0;
  let wvx = vx0 / 1.5;
  let wvy = 0.0;
  for (let k = 0; k < attrs.SJP_WINDUP_FRAMES; k++) {
    const prevX = wx;
    const prevY = wy;
    wvy = applyGravity(wvy, MARIO_SJP_WINDUP_GRAVITY, attrs.TVEL_BASE);
    if (Math.abs(wvx) > attrs.AIR_SPEED_MAX_X) {
      wvx += wvx >= 0 ? -1.0 : 1.0;
      if (Math.abs(wvx) < attrs.AIR_SPEED_MAX_X) {
        wvx = Math.sign(wvx) * attrs.AIR_SPEED_MAX_X;
      }
    } else {
      wvx = applyFriction(wvx, attrs.AIR_FRICTION);
    }
    wx += wvx;
    wy += wvy;
    const coll = resolveDreamLandUndersideCollision(
      prevX,
      prevY,
      wx,
      wy,
      attrs.HULL,
    );
    if (coll.collided) {
      wx = coll.x;
      wy = coll.y;
    }
    if (wy < DEATH_Y) return;
  }

  const initialTargetY = isLedgeReached() ? 0 : -attrs.CLIFFCATCH_Y;
  if (wy + maxClimb < initialTargetY) {
    return;
  }

  // Exact symmetric X-reach prune derived from `MARIO_SJP_MAX_ABS_DX_UNSCALED`
  // and `MARIO_SJP_MIN_EXIT_FALL_SPEED_UNSCALED` across all 61 angles.
  const fallSpecialCap = attrs.AIR_SPEED_MAX_X * MARIO_SJP_AIR_DRIFT;
  const minExitFallSpeed = MARIO_SJP_MIN_EXIT_FALL_SPEED_UNSCALED * attrs.SIZE;
  const maxFallSpecialFrames = Math.ceil(
    (wy + maxClimb - initialTargetY) / minExitFallSpeed,
  );
  const maxSjpDx =
    MARIO_SJP_MAX_ABS_DX_UNSCALED * attrs.SIZE +
    maxFallSpecialFrames * fallSpecialCap +
    50.0;
  const initialTargetX = isLedgeReached()
    ? LEDGE_R_X
    : LEDGE_R_X + attrs.CLIFFCATCH_X;
  if (Math.abs(wx) - maxSjpDx > initialTargetX) {
    return;
  }

  const size = attrs.SIZE;
  const lrSize = targetLr * size;
  const absWx = Math.abs(wx);

  for (let a = 0; a < angles.length; a++) {
    if (isDone()) return;
    const stageOnly = isLedgeReached();
    const targetY = stageOnly ? 0 : -attrs.CLIFFCATCH_Y;
    const targetX = stageOnly ? LEDGE_R_X : LEDGE_R_X + attrs.CLIFFCATCH_X;
    const spec = angles[a]!;
    const peakDy = targetLr === 1 ? spec.peakDyPosLr : spec.peakDyNegLr;
    const maxY = wy + peakDy * size;
    if (maxY < targetY) continue;
    const maxDx = targetLr === 1 ? spec.maxAbsDxPosLr : spec.maxAbsDxNegLr;
    const exitFall =
      (targetLr === 1 ? spec.exitFallSpeedPosLr : spec.exitFallSpeedNegLr) *
      size;
    const angleFallFrames = Math.ceil((maxY - targetY) / exitFall);
    if (
      absWx - (maxDx * size + angleFallFrames * fallSpecialCap + 50.0) >
      targetX
    ) {
      continue;
    }
    const cosR = spec.cos;
    const sinR = spec.sin;
    let x = wx;
    let y = wy;
    let vx = 0;
    let vy = 0;
    let resolved = false;

    for (let t = 0; t < MARIO_SJP_DY_BASE.length; t++) {
      const prevX = x;
      const prevY = y;
      const rawDy = MARIO_SJP_DY_BASE[t]! * size;
      const rawDz = MARIO_SJP_DZ_BASE[t]! * lrSize;
      vx = rawDz * cosR - rawDy * sinR;
      vy = rawDz * sinR + rawDy * cosR;
      x += vx;
      y += vy;
      if (prevY < 0) {
        const coll = resolveDreamLandUndersideCollision(
          prevX,
          prevY,
          x,
          y,
          attrs.HULL,
        );
        if (coll.collided) {
          x = coll.x;
          y = coll.y;
        }
      }
      const outcome = outcomeThisFrame(
        prevX,
        prevY,
        x,
        y,
        attrs.CLIFFCATCH_X,
        attrs.CLIFFCATCH_Y,
      );
      if (outcome) {
        record(outcome);
        resolved = true;
        break;
      }
      if (prevY >= 0) {
        const coll = resolveDreamLandUndersideCollision(
          prevX,
          prevY,
          x,
          y,
          attrs.HULL,
        );
        if (coll.collided) {
          x = coll.x;
          y = coll.y;
        }
      }
      if (y < DEATH_Y) {
        resolved = true;
        break;
      }
    }
    if (resolved || isDone()) continue;

    // FallSpecial (`ftmariospecialhi.c:14`, `ftcommonfallspecial.c`):
    // `is_fall_accelerate == FALSE` -> terminal velocity is `TVEL_FAST`,
    // `drift = AIR_SPEED_MAX_X * 0.6`, initial `vx` clamped immediately.
    const endStageOnly = isLedgeReached();
    const endTargetY = endStageOnly ? 0 : -attrs.CLIFFCATCH_Y;
    const endTargetX = endStageOnly
      ? LEDGE_R_X
      : LEDGE_R_X + attrs.CLIFFCATCH_X;
    if (vy <= 0) {
      if (y < endTargetY) continue;
      const remFallFrames = Math.ceil((y - endTargetY) / Math.max(-vy, 1.0));
      if (Math.abs(x) - remFallFrames * fallSpecialCap > endTargetX) {
        continue;
      }
    }
    vx = clampMagnitude(vx, fallSpecialCap);
    for (let f = 0; f < MAX_HELPLESS_FRAMES; f++) {
      if (vy <= 0 && y < endTargetY) break;
      const prevX = x;
      const prevY = y;
      vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_FAST);
      vx = clampAirVelXStickRange(
        vx,
        targetLr * STICK_TOWARD,
        attrs.AIR_ACCEL,
        fallSpecialCap,
        attrs.AIR_FRICTION,
      );
      x += vx;
      y += vy;
      if (prevY < 0) {
        const coll = resolveDreamLandUndersideCollision(
          prevX,
          prevY,
          x,
          y,
          attrs.HULL,
        );
        if (coll.collided) {
          x = coll.x;
          y = coll.y;
        }
      }
      const outcome = outcomeThisFrame(
        prevX,
        prevY,
        x,
        y,
        attrs.CLIFFCATCH_X,
        attrs.CLIFFCATCH_Y,
      );
      if (outcome) {
        record(outcome);
        break;
      }
      if (prevY >= 0) {
        const coll = resolveDreamLandUndersideCollision(
          prevX,
          prevY,
          x,
          y,
          attrs.HULL,
        );
        if (coll.collided) {
          x = coll.x;
          y = coll.y;
        }
      }
      if (y < DEATH_Y) break;
    }
  }
}

function marioSimulateFreefall(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  targetLr: 1 | -1,
  attrs: MarioBrosAttr,
): Outcome {
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let i = 0; i < MAX_HELPLESS_FRAMES; i++) {
    if (vy <= 0 && y < -attrs.CLIFFCATCH_Y) return null;
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
    vx = marioStepFreefallVx(vx, targetLr * STICK_TOWARD, attrs);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attrs.HULL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      attrs.CLIFFCATCH_X,
      attrs.CLIFFCATCH_Y,
    );
    if (outcome) return outcome;
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attrs.HULL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return null;
  }
  return null;
}

function marioDelayThenSjp(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  targetLr: 1 | -1,
  attrs: MarioBrosAttr,
  angles: readonly MarioSjpAngleSpec[],
  record: (outcome: Outcome) => void,
  isDone: () => boolean,
  isLedgeReached: () => boolean,
  driftLr: 1 | 0 | -1 = targetLr,
): void {
  if (isDone()) return;
  if (driftLr === targetLr) {
    record(marioSimulateFreefall(x0, y0, vx0, vy0, targetLr, attrs));
    if (isDone()) return;
  }

  const maxSjpClimb = MARIO_SJP_MAX_CLIMB_UNSCALED * attrs.SIZE;
  const fallSpecialCap = attrs.AIR_SPEED_MAX_X * MARIO_SJP_AIR_DRIFT;
  const minExitFallSpeed = MARIO_SJP_MIN_EXIT_FALL_SPEED_UNSCALED * attrs.SIZE;
  const maxSjpReachAtZeroY =
    MARIO_SJP_MAX_ABS_DX_UNSCALED * attrs.SIZE +
    Math.ceil((maxSjpClimb + attrs.CLIFFCATCH_Y) / minExitFallSpeed) *
      fallSpecialCap +
    50.0;
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let delay = 0; delay <= MARIO_MAX_DELAY_FRAMES; delay++) {
    if (isDone()) return;
    if (
      vy <= 0 &&
      y + maxSjpClimb < (isLedgeReached() ? 0 : -attrs.CLIFFCATCH_Y)
    ) {
      return;
    }
    marioSimulateSjp(
      x,
      y,
      vx,
      targetLr,
      attrs,
      angles,
      record,
      isDone,
      isLedgeReached,
    );
    if (isDone()) return;

    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
    vx = marioStepFreefallVx(vx, driftLr * STICK_TOWARD, attrs);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attrs.HULL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const fallOutcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      attrs.CLIFFCATCH_X,
      attrs.CLIFFCATCH_Y,
    );
    if (fallOutcome) {
      record(fallOutcome);
      return;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attrs.HULL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return;
    // Exact prune: if already outside the stage on the `driftLr` side, moving
    // strictly further outward (`vx * driftLr >= 0`), and too far for SJP from
    // any future (even further outward) delay frame to reach back, stop early.
    if (
      driftLr === targetLr &&
      vx * driftLr >= 0 &&
      y <= 0 &&
      vy <= 0 &&
      x * driftLr > LEDGE_R_X + attrs.CLIFFCATCH_X + maxSjpReachAtZeroY
    ) {
      return;
    }
  }
}

/**
 * Simulates one charged aerial Mario/Luigi Tornado (`SpecialAirLw`, 82 frames,
 * `ftmariospeciallw.c`, `639_FTMarioAnimMarioTornadoAir.c`) at SSB64's exact
 * hardware-maximum 30 Hz B-mash cadence (tapping B every 2 frames: `k = 0, 2,
 * ..., 38`, plus `k = 41` — the final `flag3 = 1` frame — for maximum exit `vy`).
 * `driftLr` may be `+1`, `-1`, or `0` (neutral stick keeps `vx` clamped without
 * horizontal acceleration, per `ftPhysicsClampAirVelXStickRange(fp, 0, ...)`).
 * `ftMarioSpecialAirLwProcMap` calls `mpCommonProcFighterLanding` (floor landing
 * only, no cliff catch during Tornado).
 */
function marioSimulateTornado(
  x0: number,
  y0: number,
  vx0: number,
  driftLr: 1 | 0 | -1,
  attrs: MarioBrosAttr,
): {
  landed: boolean;
  died: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
} {
  let x = x0;
  let y = y0;
  let vx = clampMagnitude(vx0, MARIO_TORNADO_VEL_X_CLAMP);
  let vy = MARIO_TORNADO_VEL_Y_BASE - MARIO_TORNADO_VEL_Y_TAP; // -7.0
  let friction = 0.0;
  const stickX = driftLr * STICK_TOWARD;

  for (let k = 0; k < MARIO_TORNADO_TOTAL_FRAMES; k++) {
    const prevX = x;
    const prevY = y;
    const tapB =
      (k <= 38 && (k & 1) === 0) || k === MARIO_TORNADO_MASH_END_FRAME - 1;
    if (tapB) {
      vy = Math.min(MARIO_TORNADO_VEL_Y_CLAMP, vy + MARIO_TORNADO_VEL_Y_TAP);
    }
    vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
    if (k >= MARIO_TORNADO_MASH_END_FRAME) {
      friction -= 2.0;
    }
    const clamp = Math.max(0.0, MARIO_TORNADO_VEL_X_CLAMP + friction);
    vx = clampMagnitude(vx + stickX * MARIO_TORNADO_VEL_X_AIR, clamp);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attrs.HULL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (checkLandsOnMainFloor(prevX, prevY, x, y)) {
      return { landed: true, died: false, x, y, vx, vy };
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        attrs.HULL,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) {
      return { landed: false, died: true, x, y, vx, vy };
    }
  }
  return { landed: false, died: false, x, y, vx, vy };
}

function marioJumpVy(attrs: MarioBrosAttr): number {
  return (
    (80 * attrs.JUMP_HEIGHT_MUL + attrs.JUMP_HEIGHT_BASE) *
    attrs.JUMPAERIAL_HEIGHT
  );
}

function marioRecoveryOutcomes(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
  attrs: MarioBrosAttr,
): RecoveryOutcomes {
  let reachedLedge = false;
  let reachedStage = false;
  const record = (outcome: Outcome): void => {
    if (outcome === "ledge" || outcome === "both") reachedLedge = true;
    if (outcome === "stage" || outcome === "both") reachedStage = true;
  };
  const isDone = (): boolean => reachedLedge && reachedStage;
  const isLedgeReached = (): boolean => reachedLedge;
  const jumpVy = marioJumpVy(attrs);
  const tornadoMaxRise = marioTornadoMaxRise(attrs);
  const jumpMaxRise = marioJumpMaxRise(attrs);
  const sjpMaxClimb = MARIO_SJP_MAX_CLIMB_UNSCALED * attrs.SIZE;

  const primaryLr: 1 | -1 = x0 <= 0 ? 1 : -1;
  const secondaryLr: 1 | -1 = primaryLr === 1 ? -1 : 1;
  const canCrossUnderStage = y0 < 0 && Math.abs(vx0) > 60 && x0 * vx0 < 0;
  const targetLrs: readonly (1 | -1)[] =
    Math.abs(x0) > LEDGE_R_X + 600 && !canCrossUnderStage
      ? [primaryLr]
      : [primaryLr, secondaryLr];

  const runPass = (
    angles: readonly MarioSjpAngleSpec[],
    preJumpStep: number,
    preTornadoStep: number,
    postJumpTornadoStep: number,
    exact: boolean,
  ): void => {
    const postJumpMaxDelay = exact ? 120 : 60;
    for (const targetLr of targetLrs) {
      if (isDone()) break;
      const clearLr: 1 | -1 = targetLr === 1 ? -1 : 1;

      // (1) No-jump path: freefall / delay -> Super Jump Punch (also tried at j=1
      // so j=1 is guaranteed >= j=0 even when incoming vx0/vy0 exceed jump velocity).
      marioDelayThenSjp(
        x0,
        y0,
        vx0,
        vy0,
        targetLr,
        attrs,
        angles,
        record,
        isDone,
        isLedgeReached,
      );
      if (isDone()) break;

      if (exact && y0 <= 0) {
        marioDelayThenSjp(
          x0,
          y0,
          vx0,
          vy0,
          targetLr,
          attrs,
          angles,
          record,
          isDone,
          isLedgeReached,
          0,
        );
        if (isDone()) break;
      }

      if (y0 <= attrs.HULL.ceilY || (exact && y0 <= 0)) {
        marioDelayThenSjp(
          x0,
          y0,
          vx0,
          vy0,
          targetLr,
          attrs,
          angles,
          record,
          isDone,
          isLedgeReached,
          clearLr,
        );
        if (isDone()) break;
      }

      // (2) Double-jump -> delay -> Super Jump Punch (with optional pre-jump delay
      // to preserve rising vy0 / fast inward vx0, plus neutral and overhang-clear).
      if (jumpsRemaining === 1) {
        const apexFrame = vy0 > 0 ? Math.round(vy0 / attrs.GRAVITY) : -1;
        let x = x0;
        let y = y0;
        let vx = vx0;
        let vy = vy0;
        for (let pre = 0; pre <= MARIO_MAX_PRE_TORNADO_DELAY; pre++) {
          if (isDone()) break;
          if (pre % preJumpStep === 0 || pre === apexFrame) {
            marioDelayThenSjp(
              x,
              y,
              targetLr * STICK_TOWARD * attrs.JUMPAERIAL_VEL_X,
              jumpVy,
              targetLr,
              attrs,
              angles,
              record,
              isDone,
              isLedgeReached,
            );
            if (isDone()) break;
            if (exact && y <= 0) {
              marioDelayThenSjp(
                x,
                y,
                0,
                jumpVy,
                targetLr,
                attrs,
                angles,
                record,
                isDone,
                isLedgeReached,
                0,
              );
              if (isDone()) break;
            }
            if (y <= attrs.HULL.ceilY || (exact && y <= 0)) {
              marioDelayThenSjp(
                x,
                y,
                clearLr * STICK_TOWARD * attrs.JUMPAERIAL_VEL_X,
                jumpVy,
                targetLr,
                attrs,
                angles,
                record,
                isDone,
                isLedgeReached,
                clearLr,
              );
              if (isDone()) break;
            }
          }
          const prevX = x;
          const prevY = y;
          vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
          vx = marioStepFreefallVx(vx, targetLr * STICK_TOWARD, attrs);
          x += vx;
          y += vy;
          if (prevY < 0) {
            const coll = resolveDreamLandUndersideCollision(
              prevX,
              prevY,
              x,
              y,
              attrs.HULL,
            );
            if (coll.collided) {
              x = coll.x;
              y = coll.y;
            }
          }
          const fallOutcome = outcomeThisFrame(
            prevX,
            prevY,
            x,
            y,
            attrs.CLIFFCATCH_X,
            attrs.CLIFFCATCH_Y,
          );
          if (fallOutcome) {
            record(fallOutcome);
            break;
          }
          if (prevY >= 0) {
            const coll = resolveDreamLandUndersideCollision(
              prevX,
              prevY,
              x,
              y,
              attrs.HULL,
            );
            if (coll.collided) {
              x = coll.x;
              y = coll.y;
            }
          }
          if (y < DEATH_Y) break;
          // Once falling above stage floor with inward vx not exceeding
          // double-jump horizontal launch speed, delaying further before jumping
          // is dominated by jumping earlier and delaying afterward.
          if (
            vy <= 0 &&
            vx * targetLr <= STICK_TOWARD * attrs.JUMPAERIAL_VEL_X &&
            y > (exact ? 0 : attrs.HULL.ceilY)
          ) {
            break;
          }
        }
        if (isDone()) break;
      }

      // (3) Tornado -> (optional Jump if j=1) -> delay -> Super Jump Punch.
      // Searches pre-Tornado freefall delay (preserving rising vy0 / faster air drift
      // before Tornado's 17 -> 0 horizontal clamp), including neutral-stick Tornado
      // in Pass 2 so characters outside the lip can rise cleanly without clipping under.
      {
        const apexFrame = vy0 > 0 ? Math.round(vy0 / attrs.GRAVITY) : -1;
        const maxRemainingRise =
          tornadoMaxRise +
          (jumpsRemaining === 1 ? jumpMaxRise : 0.0) +
          sjpMaxClimb;
        let x = x0;
        let y = y0;
        let vx = vx0;
        let vy = vy0;
        for (let pre = 0; pre <= MARIO_MAX_PRE_TORNADO_DELAY; pre++) {
          if (isDone()) break;
          if (
            vy <= 0 &&
            y + maxRemainingRise < (isLedgeReached() ? 0 : -attrs.CLIFFCATCH_Y)
          ) {
            break;
          }
          if (pre % preTornadoStep === 0 || pre === apexFrame) {
            const driftDirs: readonly (1 | 0 | -1)[] = exact
              ? y <= 0
                ? [targetLr, 0, clearLr]
                : [targetLr, 0]
              : y <= attrs.HULL.ceilY
                ? [targetLr, clearLr]
                : [targetLr];
            for (const dLr of driftDirs) {
              if (isDone()) break;
              const torn = marioSimulateTornado(x, y, vx, dLr, attrs);
              if (torn.landed) {
                record("both");
                break;
              }
              if (torn.died) continue;
              if (jumpsRemaining === 1) {
                marioDelayThenSjp(
                  torn.x,
                  torn.y,
                  targetLr * STICK_TOWARD * attrs.JUMPAERIAL_VEL_X,
                  jumpVy,
                  targetLr,
                  attrs,
                  angles,
                  record,
                  isDone,
                  isLedgeReached,
                );
                if (isDone()) break;
                if (exact && torn.y <= 0) {
                  marioDelayThenSjp(
                    torn.x,
                    torn.y,
                    0,
                    jumpVy,
                    targetLr,
                    attrs,
                    angles,
                    record,
                    isDone,
                    isLedgeReached,
                    0,
                  );
                  if (isDone()) break;
                }
                if (torn.y <= attrs.HULL.ceilY || (exact && torn.y <= 0)) {
                  marioDelayThenSjp(
                    torn.x,
                    torn.y,
                    clearLr * STICK_TOWARD * attrs.JUMPAERIAL_VEL_X,
                    jumpVy,
                    targetLr,
                    attrs,
                    angles,
                    record,
                    isDone,
                    isLedgeReached,
                    clearLr,
                  );
                  if (isDone()) break;
                }
              }
              marioDelayThenSjp(
                torn.x,
                torn.y,
                torn.vx,
                torn.vy,
                targetLr,
                attrs,
                angles,
                record,
                isDone,
                isLedgeReached,
              );
              if (
                exact &&
                !isDone() &&
                torn.y <= 0 &&
                Math.abs(torn.x) <= LEDGE_R_X + 800
              ) {
                marioDelayThenSjp(
                  torn.x,
                  torn.y,
                  torn.vx,
                  torn.vy,
                  targetLr,
                  attrs,
                  angles,
                  record,
                  isDone,
                  isLedgeReached,
                  0,
                );
                if (!isDone()) {
                  marioDelayThenSjp(
                    torn.x,
                    torn.y,
                    torn.vx,
                    torn.vy,
                    targetLr,
                    attrs,
                    angles,
                    record,
                    isDone,
                    isLedgeReached,
                    clearLr,
                  );
                }
              }
            }
            if (isDone()) break;
          }
          const prevX = x;
          const prevY = y;
          vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
          vx = marioStepFreefallVx(vx, targetLr * STICK_TOWARD, attrs);
          x += vx;
          y += vy;
          if (prevY < 0) {
            const coll = resolveDreamLandUndersideCollision(
              prevX,
              prevY,
              x,
              y,
              attrs.HULL,
            );
            if (coll.collided) {
              x = coll.x;
              y = coll.y;
            }
          }
          const fallOutcome = outcomeThisFrame(
            prevX,
            prevY,
            x,
            y,
            attrs.CLIFFCATCH_X,
            attrs.CLIFFCATCH_Y,
          );
          if (fallOutcome) {
            record(fallOutcome);
            break;
          }
          if (prevY >= 0) {
            const coll = resolveDreamLandUndersideCollision(
              prevX,
              prevY,
              x,
              y,
              attrs.HULL,
            );
            if (coll.collided) {
              x = coll.x;
              y = coll.y;
            }
          }
          if (y < DEATH_Y) break;
        }
        if (isDone()) break;
      }

      // (4) At j=1: Double-jump FIRST -> (delay up to post-jump apex + drift) ->
      // Tornado -> delay -> Super Jump Punch. Essential when starting deep near
      // DEATH_Y (where Tornado's 40-frame endlag would kill before finishing) or
      // under the stage ceiling.
      if (jumpsRemaining === 1) {
        const jumpApex = Math.round(jumpVy / attrs.GRAVITY);
        const maxRemainingRiseAfterJump = tornadoMaxRise + sjpMaxClimb;
        const startLrs: readonly (1 | 0 | -1)[] = exact
          ? y0 <= 0
            ? [targetLr, 0, clearLr]
            : [targetLr]
          : y0 <= attrs.HULL.ceilY
            ? [targetLr, clearLr]
            : [targetLr];
        for (const jLr of startLrs) {
          if (isDone()) break;
          let x = x0;
          let y = y0;
          let vx = jLr * STICK_TOWARD * attrs.JUMPAERIAL_VEL_X;
          let vy = jumpVy;
          for (let d = 0; d <= postJumpMaxDelay; d++) {
            if (isDone()) break;
            if (
              vy <= 0 &&
              y + maxRemainingRiseAfterJump <
                (isLedgeReached() ? 0 : -attrs.CLIFFCATCH_Y)
            ) {
              break;
            }
            if (d % postJumpTornadoStep === 0 || d === jumpApex) {
              const tornDirs: readonly (1 | 0 | -1)[] = exact
                ? y <= 0
                  ? [targetLr, 0, clearLr]
                  : [targetLr, 0]
                : [targetLr];
              for (const tLr of tornDirs) {
                if (isDone()) break;
                const torn = marioSimulateTornado(x, y, vx, tLr, attrs);
                if (torn.landed) {
                  record("both");
                  break;
                }
                if (!torn.died) {
                  marioDelayThenSjp(
                    torn.x,
                    torn.y,
                    torn.vx,
                    torn.vy,
                    targetLr,
                    attrs,
                    angles,
                    record,
                    isDone,
                    isLedgeReached,
                  );
                }
              }
              if (isDone()) break;
            }
            const prevX = x;
            const prevY = y;
            vy = applyGravity(vy, attrs.GRAVITY, attrs.TVEL_BASE);
            vx = marioStepFreefallVx(vx, jLr * STICK_TOWARD, attrs);
            x += vx;
            y += vy;
            if (prevY < 0) {
              const coll = resolveDreamLandUndersideCollision(
                prevX,
                prevY,
                x,
                y,
                attrs.HULL,
              );
              if (coll.collided) {
                x = coll.x;
                y = coll.y;
              }
            }
            const fallOutcome = outcomeThisFrame(
              prevX,
              prevY,
              x,
              y,
              attrs.CLIFFCATCH_X,
              attrs.CLIFFCATCH_Y,
            );
            if (fallOutcome) {
              record(fallOutcome);
              break;
            }
            if (prevY >= 0) {
              const coll = resolveDreamLandUndersideCollision(
                prevX,
                prevY,
                x,
                y,
                attrs.HULL,
              );
              if (coll.collided) {
                x = coll.x;
                y = coll.y;
              }
            }
            if (y < DEATH_Y) break;
          }
        }
      }
    }
  };

  // Pass 1 (fast): 5 spanning SJP angles and 10-frame pre-delay strides resolve
  // clear `reaches-stage` states in sub-millisecond time.
  runPass(
    MARIO_SJP_ROT_Z_FAST,
    MARIO_FAST_DELAY_STEP,
    MARIO_FAST_DELAY_STEP,
    MARIO_FAST_DELAY_STEP,
    false,
  );
  // Pass 2 (exact): before emitting `dead` or `dead-if-ledge-occupied`, refine
  // over all 61 discrete 0.6 deg SJP angles, 1-frame delay strides, and neutral /
  // outward Tornado & under-lip drift branches.
  if (!reachedStage) {
    runPass(MARIO_SJP_ROT_Z_EXACT, 1, 1, 1, true);
  }

  return { canReachLedge: reachedLedge, canReachStage: reachedStage };
}

// ---------------------------------------------------------------------------
// Ness (US 0x0b / JP 0x25): root-motion JumpAerialF/B + PK Thunder 1 -> 2
// ---------------------------------------------------------------------------
// Every physics constant comes directly from ssb-decomp-re (`239_NessMain.c`,
// `ftness.h`, `ftnessspecialhi.c`, `ftcommonjumpaerial.c`, `wpnesspkthunder.c`,
// `wpvars.h`, `1676_FTNessAnimJumpAerialF.c`, `1677_FTNessAnimJumpAerialB.c`).
// All recovery physics attributes are identical between US and JP except
// `FTNESS_PKTHUNDER_END_DELAY` (30 US / 20 JP frames after a missed PKT1
// despawns before `SpecialAirHiEnd`).
const NESS = {
  GRAVITY: 2.7,
  TVEL_BASE: 55.0,
  AIR_ACCEL: 0.04,
  AIR_SPEED_MAX_X: 28.0,
  AIR_FRICTION: 0.4,
  CLIFFCATCH_X: 280.0,
  CLIFFCATCH_Y: 420.0,
  JUMPAERIAL_VEL_X: 0.35,
  PKT_START_FRAMES: 23,
  PKT_GRAVITY_DELAY: 25,
  PKT_GRAVITY: 0.5,
  PKT_JIBAKU_DELAY: 30,
  PKT_END_DELAY_US: 30,
  PKT_END_DELAY_JP: 20,
  PKT_COLLIDE_X: 250.0,
  PKT_COLLIDE_Y: 370.0,
  PKT_CENTER_OFFSET_Y: 150.0,
  PKT_SPAWN_OFFSET_Y: 236.25, // joint 12 (head): (150 + 75) * size(1.05)
  PKT1_VEL: 60.0,
  PKT1_LIFETIME: 160, // `WPPKTHUNDER_LIFETIME` (`wpvars.h:58`)
  PKT1_ANGLE_STEP: (6.0 * Math.PI) / 180.0,
  PKT1_ANGLE_SMALL: (45.0 * Math.PI) / 180.0,
  PKT1_ANGLE_DIV: 7.5,
  PKT2_VEL: 200.0,
  PKT2_DECEL: 43.0 / 7.0,
  PKT2_FRAMES: 28,
  PKT2_HALT_ANGLE: (155.0 * Math.PI) / 180.0,
  PKT2_REBOUND_VEL_MAG: 0.5,
  PKT2_END_FRAMES: 30,
  PKT2_BOUND_FRAMES: 28,
  PKT2_FALLSPECIAL_DRIFT: 0.6,
  PKT2_MAX_TRAVEL: 3110.0, // sum_{k=1..28} (200 - k * 43/7) = 3108
} as const;

const NESS_MAX_DELAY_FRAMES = 180;
const NESS_FAST_DELAY_STEP = 4;
const NESS_MAX_PRE_JUMP_DELAY = 120;
const NESS_FAST_PRE_JUMP_STEP = 10;

// Dream Land pass-through platforms (`stageGeometry.ts`) for PKT1 descending
// floor collision (`wpMapProcAllCheckCollEnd` -> `mpProcessCheckTestFloorCollisionAdjNew`).
const DREAM_LAND_PKT1_PLATFORMS: readonly {
  readonly leftX: number;
  readonly rightX: number;
  readonly y: number;
}[] = [
  { leftX: -1841, rightX: -951, y: 904 },
  { leftX: 951, rightX: 1892, y: 907 },
  { leftX: -570, rightX: 570, y: 1542 },
];

/** Whether the stage of the current classify() call has those platforms. */
let nessPkt1Platforms = true;

/**
 * Exact discrete minimum chord-length lower bound `NESS_SCHUR_MIN_DIST_SQ[h]`
 * for `h <= 60` (`h * 6 deg <= 360 deg`) and exact global minimum vertical
 * displacement `NESS_PKT1_MIN_DY[h]` over ALL legal `|dphi_i| <= 6 deg/f` PKT1
 * steering sequences starting at heading `+90 deg`.
 *
 * Elementary proof of the chord-length lower bound for ALL `1 <= h <= 60`
 * (covering both `h <= 30` and `31 <= h <= 60`, beyond classical Schur's `<= pi`
 * hypothesis):
 *   Let `P_h = sum_{j=1..h} v * (cos(phi_j), sin(phi_j))` be any sequence with
 *   unwrapped headings satisfying `|phi_{j+1} - phi_j| <= alpha = 6 deg`, and
 *   let `m = (h + 1) / 2`. Define the midpoint heading `phi_bar = phi_m` (odd `h`)
 *   or `phi_bar = (phi_{h/2} + phi_{h/2+1}) / 2` (even `h`). By the triangle
 *   inequality, `|phi_j - phi_bar| <= |j - m| * alpha <= ((h - 1) / 2) * alpha < pi`
 *   for every `j = 1..h` whenever `h * alpha <= 2*pi` (`h <= 60`, max `177 deg`).
 *   Since `cos` is even and strictly decreasing on `[0, pi]`, projecting `P_h`
 *   onto the unit vector `(cos(phi_bar), sin(phi_bar))` gives:
 *     `||P_h|| >= sum_{j=1..h} v * cos(phi_j - phi_bar)`
 *              `>= sum_{j=1..h} v * cos((j - m) * alpha)`
 *              `= v * sin(h * alpha / 2) / sin(alpha / 2) = ||P_h^{arc}||`.
 *   Equality holds for the constant `+-6 deg/f` circular arc. Subtracting 1.0
 *   absorbs IEEE-754 rounding.
 *
 * Also precomputes `NESS_PKT1_CEIL_MIN_DY[i]` and `NESS_PKT1_CEIL_MAX_DX[i]`
 * (`i = 1..15`) for mathematically sound flat-ceiling survival pruning.
 */
const NESS_SCHUR_MIN_DIST_SQ = new Float64Array(61);
const NESS_PKT1_MIN_DY = new Float64Array(NESS.PKT1_LIFETIME + 1);
const NESS_PKT1_CEIL_MIN_DY = new Float64Array(16);
const NESS_PKT1_CEIL_MAX_DX = new Float64Array(16);
{
  let px = 0.0;
  let py = 0.0;
  let phi = Math.PI / 2.0;
  for (let h = 1; h <= 60; h++) {
    phi += NESS.PKT1_ANGLE_STEP;
    px += Math.cos(phi) * NESS.PKT1_VEL;
    py += Math.sin(phi) * NESS.PKT1_VEL;
    const d = Math.max(0.0, Math.hypot(px, py) - 1.0);
    NESS_SCHUR_MIN_DIST_SQ[h] = d * d;
    if (h <= 30) {
      NESS_PKT1_MIN_DY[h] = py - 1.0;
    }
    if (h <= 15) {
      NESS_PKT1_CEIL_MIN_DY[h] = py - 1.0;
      NESS_PKT1_CEIL_MAX_DX[h] = Math.abs(px) + 1.0;
    }
  }
  for (let h = 31; h <= NESS.PKT1_LIFETIME; h++) {
    NESS_PKT1_MIN_DY[h] = NESS_PKT1_MIN_DY[30]! - (h - 30) * NESS.PKT1_VEL;
  }
}

// Exact collision-free Jibaku step speeds, cumulative distances, and remaining
// travel distance for frames `k = 0..28`, plus exact max post-Jibaku rise
// across `SpecialAirHiEnd` (30f) + `FallSpecial` from vertical launch (+90 deg).
const NESS_PKT2_SPEED = new Float64Array(NESS.PKT2_FRAMES + 1);
const NESS_PKT2_DIST = new Float64Array(NESS.PKT2_FRAMES + 1);
const NESS_PKT2_REM_TRAVEL = new Float64Array(NESS.PKT2_FRAMES + 1);
{
  NESS_PKT2_SPEED[0] = NESS.PKT2_VEL;
  NESS_PKT2_DIST[0] = 0.0;
  let spd = NESS.PKT2_VEL;
  let dist = 0.0;
  for (let k = 1; k <= NESS.PKT2_FRAMES; k++) {
    spd -= NESS.PKT2_DECEL;
    dist += spd;
    NESS_PKT2_SPEED[k] = spd;
    NESS_PKT2_DIST[k] = dist;
  }
  for (let k = 0; k <= NESS.PKT2_FRAMES; k++) {
    NESS_PKT2_REM_TRAVEL[k] = dist - NESS_PKT2_DIST[k]!;
  }
}

const NESS_PKT2_MAX_POST_RISE = (() => {
  let vy = NESS_PKT2_SPEED[NESS.PKT2_FRAMES]!; // 28.0
  let dy = 0.0;
  let peak = 0.0;
  for (let e = 0; e < NESS.PKT2_END_FRAMES; e++) {
    vy = applyGravity(vy, NESS.PKT_GRAVITY, NESS.TVEL_BASE);
    dy += vy;
    if (dy > peak) peak = dy;
  }
  while (vy > 0.0) {
    vy = applyGravity(vy, NESS.GRAVITY, NESS.TVEL_BASE);
    dy += vy;
    if (dy > peak) peak = dy;
  }
  return Math.ceil(peak) + 5.0; // 638.0 (exact 632.5 + safety margin)
})();

const NESS_PKT2_HALT_COS = Math.cos(NESS.PKT2_HALT_ANGLE); // ~ -0.906308
const NESS_PKT2_HALT_COS_ABS = -NESS_PKT2_HALT_COS; // ~ +0.906308
const NESS_UB_MAX_BISECT_DEPTH = 6; // 1 deg / 64 = 0.015625 deg (<= 0.85 u spread)

// Exact 4 corner angles of Ness's PKT1 self-hit box `[-250, 250] x [-370, 370]`,
// plus the corresponding offset `(-r*cos, -r*sin)` of each box corner relative
// to `(cx, cy)` when evaluating the convex-polygon gate over an angle cell.
const NESS_SELF_HIT_CORNERS: readonly {
  readonly rad: number;
  readonly dx: number;
  readonly dy: number;
}[] = [
  {
    rad: Math.atan2(NESS.PKT_COLLIDE_Y, NESS.PKT_COLLIDE_X),
    dx: -NESS.PKT_COLLIDE_X,
    dy: -NESS.PKT_COLLIDE_Y,
  },
  {
    rad: Math.atan2(NESS.PKT_COLLIDE_Y, -NESS.PKT_COLLIDE_X),
    dx: NESS.PKT_COLLIDE_X,
    dy: -NESS.PKT_COLLIDE_Y,
  },
  {
    rad: Math.atan2(-NESS.PKT_COLLIDE_Y, -NESS.PKT_COLLIDE_X),
    dx: NESS.PKT_COLLIDE_X,
    dy: NESS.PKT_COLLIDE_Y,
  },
  {
    rad: Math.atan2(-NESS.PKT_COLLIDE_Y, NESS.PKT_COLLIDE_X),
    dx: -NESS.PKT_COLLIDE_X,
    dy: NESS.PKT_COLLIDE_Y,
  },
];

function nessSelfHitRMax(cos: number, sin: number): number {
  const rx =
    Math.abs(cos) > 1e-6 ? NESS.PKT_COLLIDE_X / Math.abs(cos) : Infinity;
  const ry =
    Math.abs(sin) > 1e-6 ? NESS.PKT_COLLIDE_Y / Math.abs(sin) : Infinity;
  return Math.min(rx, ry);
}

interface NessUbEndpoint {
  readonly rad: number;
  readonly cos: number;
  readonly sin: number;
  readonly rMax: number;
  readonly jibakuEndDx: number;
  readonly jibakuEndDy: number;
  readonly jibakuEndMinDx: number;
  readonly jibakuEndMaxDx: number;
  readonly endVy: number;
  readonly peakDyThroughFall: number;
}

const NESS_UB_ENDPOINTS: readonly NessUbEndpoint[] = Array.from(
  { length: 361 },
  (_, i) => {
    const rad = ((i - 180) * Math.PI) / 180.0;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const lr: 1 | -1 = cos >= 0 ? 1 : -1;
    const jibakuAngle = Math.atan2(sin, lr * cos);
    let vx = Math.cos(jibakuAngle) * NESS.PKT2_VEL * lr;
    let vy = Math.sin(jibakuAngle) * NESS.PKT2_VEL;
    let dx = 0.0;
    let dy = 0.0;
    let minDx = 0.0;
    let maxDx = 0.0;
    let peakDy = 0.0;
    for (let k = 0; k < NESS.PKT2_FRAMES; k++) {
      const prevVx = vx;
      const prevVy = vy;
      vx -= NESS.PKT2_DECEL * Math.cos(jibakuAngle) * lr;
      vy -= NESS.PKT2_DECEL * Math.sin(jibakuAngle);
      if (Math.abs(vx) > Math.abs(prevVx)) vx = prevVx;
      if (Math.abs(vy) > Math.abs(prevVy)) vy = prevVy;
      dx += vx;
      dy += vy;
      if (dx < minDx) minDx = dx;
      if (dx > maxDx) maxDx = dx;
      if (dy > peakDy) peakDy = dy;
    }
    for (let e = 0; e < NESS.PKT2_END_FRAMES; e++) {
      vy = applyGravity(vy, NESS.PKT_GRAVITY, NESS.TVEL_BASE);
      if (Math.abs(vx) > NESS.AIR_SPEED_MAX_X) {
        vx += vx >= 0 ? -1.0 : 1.0;
        if (Math.abs(vx) < NESS.AIR_SPEED_MAX_X) {
          vx = Math.sign(vx) * NESS.AIR_SPEED_MAX_X;
        }
      } else {
        vx = applyFriction(vx, NESS.AIR_FRICTION);
      }
      dx += vx;
      dy += vy;
      if (dx < minDx) minDx = dx;
      if (dx > maxDx) maxDx = dx;
      if (dy > peakDy) peakDy = dy;
    }
    const jibakuEndDx = dx;
    const jibakuEndDy = dy;
    const endVy = vy;
    let dyToTvel = 0.0;
    let fvy = vy;
    while (fvy > -NESS.TVEL_BASE) {
      fvy = applyGravity(fvy, NESS.GRAVITY, NESS.TVEL_BASE);
      dyToTvel += fvy;
      if (jibakuEndDy + dyToTvel > peakDy) peakDy = jibakuEndDy + dyToTvel;
    }
    return {
      rad,
      cos,
      sin,
      rMax: nessSelfHitRMax(cos, sin),
      jibakuEndDx,
      jibakuEndDy,
      jibakuEndMinDx: minDx,
      jibakuEndMaxDx: maxDx,
      endVy,
      peakDyThroughFall: peakDy,
    };
  },
);

/**
 * 360 contiguous 1-degree launch-angle intervals `[t0, t1]` partitioning
 * `[-pi, +pi]` for the conservative Tier 2A PKT2 interval branch-and-bound.
 * Because `0, +-90, +-180 deg` are cell endpoints, `cos(theta)` and `sin(theta)`
 * are strictly monotone on every cell, so every collision-free Jibaku + End +
 * FallSpecial coordinate interval is exact from the two cell endpoints.
 */
const NESS_UB_CELLS: readonly {
  readonly t0: number;
  readonly t1: number;
  readonly cos0: number;
  readonly sin0: number;
  readonly rMax0: number;
  readonly cos1: number;
  readonly sin1: number;
  readonly rMax1: number;
  readonly cornerRad: number;
  readonly cornerDx: number;
  readonly cornerDy: number;
  readonly hasCorner: boolean;
  readonly jibakuEndMinDx: number;
  readonly jibakuEndMaxDx: number;
  readonly jibakuEndMinX: number;
  readonly jibakuEndMaxX: number;
  readonly jibakuEndMaxY: number;
  readonly peakDyThroughFall: number;
  readonly maxSin: number;
  readonly tToTvelMax: number;
  readonly dyToTvelMax: number;
}[] = Array.from({ length: 360 }, (_, i) => {
  const a0 = NESS_UB_ENDPOINTS[i]!;
  const a1 = NESS_UB_ENDPOINTS[i + 1]!;
  const corner = NESS_SELF_HIT_CORNERS.find(
    (c) => c.rad >= a0.rad && c.rad <= a1.rad,
  );
  const maxEndVy = Math.max(a0.endVy, a1.endVy);
  let tToTvelMax = 0;
  let dyToTvelMax = 0.0;
  let fvy = maxEndVy;
  while (fvy > -NESS.TVEL_BASE) {
    fvy = applyGravity(fvy, NESS.GRAVITY, NESS.TVEL_BASE);
    dyToTvelMax += fvy;
    tToTvelMax++;
  }
  return {
    t0: a0.rad,
    t1: a1.rad,
    cos0: a0.cos,
    sin0: a0.sin,
    rMax0: a0.rMax,
    cos1: a1.cos,
    sin1: a1.sin,
    rMax1: a1.rMax,
    cornerRad: corner ? corner.rad : 0.0,
    cornerDx: corner ? corner.dx : 0.0,
    cornerDy: corner ? corner.dy : 0.0,
    hasCorner: corner !== undefined,
    jibakuEndMinDx: Math.min(a0.jibakuEndMinDx, a1.jibakuEndMinDx),
    jibakuEndMaxDx: Math.max(a0.jibakuEndMaxDx, a1.jibakuEndMaxDx),
    jibakuEndMinX: Math.min(a0.jibakuEndDx, a1.jibakuEndDx),
    jibakuEndMaxX: Math.max(a0.jibakuEndDx, a1.jibakuEndDx),
    jibakuEndMaxY: Math.max(a0.jibakuEndDy, a1.jibakuEndDy),
    peakDyThroughFall: Math.max(a0.peakDyThroughFall, a1.peakDyThroughFall),
    maxSin: Math.max(a0.sin, a1.sin),
    tToTvelMax,
    dyToTvelMax,
  };
});

const NESS_REACH_DY_MIN = -6000;
const NESS_REACH_DY_MAX = 4000;
const NESS_REACH_DY_STEP = 25;
const NESS_REACH_DY_LEN =
  Math.floor((NESS_REACH_DY_MAX - NESS_REACH_DY_MIN) / NESS_REACH_DY_STEP) + 1;

/**
 * Exact coupled open-air horizontal reach (`Jibaku + End + FallSpecial`) over
 * ALL 360 continuous 1-degree angle cells as a function of required vertical
 * climb `deltaY = targetY - yLaunch`. Monotonically non-increasing in `deltaY`;
 * lookups round `deltaY` DOWN to the nearest 25-unit grid point so the returned
 * bound is always a strict upper bound for every continuous angle `[-pi, +pi]`.
 */
const NESS_PKT2_OPEN_AIR_REACH_BY_DY = new Float64Array(NESS_REACH_DY_LEN);
{
  const fallSpecialCap = NESS.AIR_SPEED_MAX_X * NESS.PKT2_FALLSPECIAL_DRIFT;
  for (let idx = 0; idx < NESS_REACH_DY_LEN; idx++) {
    const dyReq = NESS_REACH_DY_MIN + idx * NESS_REACH_DY_STEP;
    let best = 0.0;
    for (let c = 0; c < NESS_UB_CELLS.length; c++) {
      const cell = NESS_UB_CELLS[c]!;
      if (cell.peakDyThroughFall < dyReq) continue;
      const yAtTvel = cell.jibakuEndMaxY + cell.dyToTvelMax;
      const remF =
        yAtTvel >= dyReq
          ? cell.tToTvelMax + Math.ceil((yAtTvel - dyReq) / NESS.TVEL_BASE) + 1
          : cell.tToTvelMax + 1;
      const reach =
        Math.max(-cell.jibakuEndMinX, cell.jibakuEndMaxX) +
        remF * fallSpecialCap +
        5.0;
      if (reach > best) best = reach;
    }
    NESS_PKT2_OPEN_AIR_REACH_BY_DY[idx] = best;
  }
}

function nessMaxPkt2OpenAirHorizReach(
  yLaunch: number,
  targetY: number,
): number {
  const dyReq = targetY - yLaunch;
  if (dyReq >= NESS_REACH_DY_MAX) return 0.0;
  if (dyReq <= NESS_REACH_DY_MIN) {
    const extraFrames = Math.ceil((NESS_REACH_DY_MIN - dyReq) / NESS.TVEL_BASE);
    return (
      NESS_PKT2_OPEN_AIR_REACH_BY_DY[0]! +
      extraFrames * (NESS.AIR_SPEED_MAX_X * NESS.PKT2_FALLSPECIAL_DRIFT)
    );
  }
  // Floor to lower dyReq bucket (monotonically larger reach -> strictly conservative).
  const idx = Math.floor((dyReq - NESS_REACH_DY_MIN) / NESS_REACH_DY_STEP);
  return NESS_PKT2_OPEN_AIR_REACH_BY_DY[idx]!;
}

/**
 * Decoded `joint1` (`TransN`) per-frame vertical (`TRAY`) deltas scaled by
 * `attr->size = 1.05` for `JumpAerialF` (`1676_FTNessAnimJumpAerialF.c`, 74
 * steps `0->1`..`73->74`, preceded by 1 zero-delta entry frame `k = 0`).
 * Peaks at +1,510.74 on step 61 and exits into `FallAerial` at `vy = -26.0812`.
 */
const NESS_DJ_F_DY: readonly number[] = [
  10.6425, 11.7281, 12.6364, 13.3672, 13.9207, 14.2969, 14.4957, 15.1414,
  16.4008, 17.7332, 19.1383, 20.6163, 22.1672, 23.7909, 25.4875, 27.2569,
  29.0992, 31.0144, 33.0024, 35.0632, 37.1969, 39.4034, 41.6828, 44.0351,
  46.4602, 48.9582, 51.529, 54.1726, 54.2166, 51.6498, 49.1392, 46.6846,
  44.2862, 41.944, 39.6579, 37.4279, 35.2541, 33.1364, 31.0748, 29.0694,
  27.1202, 25.227, 23.3901, 21.6092, 19.8845, 18.2159, 16.6035, 15.0472,
  13.5471, 12.1031, 10.7152, 9.3835, 8.1079, 6.8884, 5.7251, 4.618, 3.5669,
  2.5721, 1.6333, 0.7507, 0.0518, -0.9008, -2.4532, -4.6055, -7.3577, -10.7097,
  -14.6615, -19.2133, -21.6932, -21.9188, -22.4703, -23.348, -24.5516, -26.0812,
];

/**
 * Decoded `joint1` (`TransN`) per-frame forward (`TRAZ`) deltas scaled by
 * `attr->size = 1.05` for `JumpAerialF` (`1676_FTNessAnimJumpAerialF.c`).
 * Added to `jumpaerial.vel_x` with sign `fp->lr` by `ftNessJumpAerialProcPhysics`.
 */
const NESS_DJ_F_DZ: readonly number[] = [
  2.1189, 5.7187, 8.4599, 10.3423, 11.3661, 11.5313, 10.8377, 10.1406, 10.1498,
  10.3652, 10.7866, 11.4141, 12.2478, 13.2875, 14.5334, 14.379, 12.7475,
  11.2068, 9.7568, 8.3976, 7.1292, 5.9515, 4.8645, 3.8684, 2.963, 2.1483,
  1.4244, 0.7913, 0.2489, -0.2027, -0.5636, -0.8337, -1.013, -1.1016, -1.2217,
  -1.4362, -1.6542, -1.8757, -2.1006, -2.3291, -2.5609, -2.7963, -3.0351,
  -3.2774, -3.5232, -3.7724, -4.0252, -4.2813, -4.541, -4.8041, -5.0708,
  -5.3408, -5.6144, -5.8914, -6.1719, -6.4559, -6.7433, -7.0342, -7.3286,
  -7.6265, -8.3642, -9.382, -10.1639, -10.7097, -11.0195, -11.0933, -10.9311,
  -10.5328, -9.8986, -9.0283, -7.922, -6.5797, -5.0014, -3.187,
];

/**
 * Decoded `joint1` (`TransN`) per-frame vertical (`TRAY`) deltas scaled by
 * `attr->size = 1.05` for `JumpAerialB` (`1677_FTNessAnimJumpAerialB.c`).
 * Peaks at +1,486.54 on step 60 and exits into `FallAerial` at `vy = -23.6906`.
 */
const NESS_DJ_B_DY: readonly number[] = [
  -0.472, 1.1734, 2.7652, 4.3035, 5.7883, 7.2196, 8.5973, 9.9215, 11.1922,
  12.4094, 13.5731, 14.6832, 15.7398, 16.7429, 18.9345, 22.2288, 25.3408,
  28.2706, 31.0181, 33.5833, 35.9663, 38.167, 40.1854, 42.0215, 43.6754, 45.147,
  46.4364, 46.7075, 46.1608, 45.7322, 45.4219, 45.2297, 45.1557, 45.1998,
  45.3622, 45.6428, 46.0415, 46.5584, 45.1357, 41.7776, 38.5438, 35.4343,
  32.4491, 29.5883, 26.8517, 24.2395, 21.7516, 19.3881, 17.1488, 15.0339,
  13.0433, 11.1771, 9.4351, 7.8175, 6.3242, 4.9552, 3.7106, 2.5902, 1.5942,
  0.7225, -1.0926, -3.6612, -5.8206, -7.571, -8.9122, -9.8443, -10.3672,
  -10.481, -13.2356, -18.0094, -21.4418, -23.5328, -24.2824, -23.6906,
];

/**
 * Decoded `joint1` (`TransN`) per-frame forward (`TRAZ`) deltas scaled by
 * `attr->size = 1.05` for `JumpAerialB` (`1677_FTNessAnimJumpAerialB.c`).
 */
const NESS_DJ_B_DZ: readonly number[] = [
  5.0025, 4.3866, 3.4907, 2.3148, 0.859, -0.8768, -2.8926, -5.1882, -7.7639,
  -10.6195, -15.9947, -22.4816, -27.1367, -29.9602, -30.9519, -30.1119,
  -27.4402, -22.9367, -16.6016, -8.4346, -1.5725, 2.4013, 5.8316, 8.7184,
  11.0615, 12.8612, 14.1172, 14.8297, 14.9987, 14.624, 13.7059, 12.2441,
  10.2388, 7.69, 5.9182, 5.3115, 4.7432, 4.2134, 3.7221, 3.2693, 2.8549, 2.4789,
  2.1415, 1.8425, 1.582, 1.3599, 1.1763, 1.0312, 0.9245, 0.8563, 0.8266, 0.8353,
  0.8825, 0.9682, 1.0923, 1.2549, 1.4559, 1.6954, 1.9734, 2.2899, 2.7156,
  3.1624, 3.5152, 3.7741, 3.9389, 4.0098, 3.9867, 3.8696, 3.6586, 3.3535,
  2.9545, 2.4615, 1.8746, 1.1937,
];

/**
 * Fast-pass PKT1 steering templates `[straight0, turn1, straight2]` used only
 * in Tier 1 to quickly construct a `reaches-stage` witness (never used alone to
 * emit `dead` or `dead-if-ledge-occupied`).
 */
const NESS_PKT1_FAST_TEMPLATES: readonly (readonly [number, number, number])[] =
  [
    [0, 32, 0],
    [0, 36, 0],
    [0, 38, 2],
    [0, 38, 4],
    [0, 38, 6],
    [0, 38, 8],
    [0, 38, 11],
    [0, 36, 13],
    [0, 36, 15],
    [0, 34, 17],
    [0, 30, 14],
    [4, 34, 8],
  ];

const NESS_PKT1_FAST_SECONDARY: readonly (readonly [number, number, number])[] =
  [
    [0, 36, 0],
    [0, 38, 6],
    [0, 38, 11],
    [0, 36, 15],
    [4, 34, 8],
  ];

/**
 * Dense physically-legal PKT1 steering grid (`s0 in {0, 6}`, `t1 in {26, 30,
 * 34, 38, 42}`, `s2 in {0, 6, 12, 18, 24}`) evaluated with no angle/frame
 * deduplication in Tier 2B whenever Tier 1A+1B did not prove `reaches-stage`
 * and Tier 2A did not prove `dead` or `dead-if-ledge-occupied`.
 * Soundness of `dead` and `dead-if-ledge-occupied` never depends on this grid
 * (only on Tier 2A's exact upper bound).
 */
const NESS_PKT1_DENSE_TEMPLATES: readonly (readonly [
  number,
  number,
  number,
])[] = (() => {
  const out: (readonly [number, number, number])[] = [];
  for (const s0 of [0, 6]) {
    for (let t1 = 26; t1 <= 42; t1 += 4) {
      for (let s2 = 0; s2 <= 24; s2 += 6) {
        out.push([s0, t1, s2]);
      }
    }
  }
  return out;
})();

// Reused scratch buffers for Ness's deterministic Start + Hold trajectory
// covering the full `WPPKTHUNDER_LIFETIME = 160` frames.
const nessHoldX = new Float64Array(
  NESS.PKT_START_FRAMES + NESS.PKT1_LIFETIME + 2,
);
const nessHoldY = new Float64Array(
  NESS.PKT_START_FRAMES + NESS.PKT1_LIFETIME + 2,
);
const nessHoldVx = new Float64Array(
  NESS.PKT_START_FRAMES + NESS.PKT1_LIFETIME + 2,
);
const nessHoldVy = new Float64Array(
  NESS.PKT_START_FRAMES + NESS.PKT1_LIFETIME + 2,
);

function nessStepAirVx(vx: number, stickX: number): number {
  if (Math.abs(vx) > NESS.AIR_SPEED_MAX_X) {
    vx += vx >= 0 ? -1.0 : 1.0;
    if (Math.abs(vx) < NESS.AIR_SPEED_MAX_X) {
      vx = Math.sign(vx) * NESS.AIR_SPEED_MAX_X;
    }
    return vx;
  }
  return clampAirVelXStickRange(
    vx,
    stickX,
    NESS.AIR_ACCEL,
    NESS.AIR_SPEED_MAX_X,
    NESS.AIR_FRICTION,
  );
}

function nessStepFrictionOnlyVx(vx: number): number {
  if (Math.abs(vx) > NESS.AIR_SPEED_MAX_X) {
    vx += vx >= 0 ? -1.0 : 1.0;
    if (Math.abs(vx) < NESS.AIR_SPEED_MAX_X) {
      vx = Math.sign(vx) * NESS.AIR_SPEED_MAX_X;
    }
    return vx;
  }
  return applyFriction(vx, NESS.AIR_FRICTION);
}

/**
 * Checks whether PK Thunder 1's head (`map_coll = { top: 100, center: 0,
 * bottom: -100, width: 100 }`, `239_NessMain.c:91`) collides with Dream Land's
 * main floor, pass-through platforms (descending), cliff walls (including the
 * `0 <= y < 100` diamond lip beside the cliff), or underside ceiling
 * (`wpNessPKThunderHeadProcMap` -> `wpMapTestAllCheckCollEnd`). Omega stages
 * pass `platforms = false`.
 */
export function nessPkt1HitsDreamLand(
  prevX: number,
  prevY: number,
  px: number,
  py: number,
  platforms = true,
): boolean {
  // Descending across Dream Land's main floor (`bottom = -100` -> plane `y = 100`).
  if (prevY >= 100.0 && py < 100.0) {
    const t = (100.0 - prevY) / (py - prevY);
    const crossX = prevX + t * (px - prevX);
    if (Math.abs(crossX) <= LEDGE_R_X) return true;
  }
  // Descending across Dream Land's three pass-through platforms (`bottom = -100`).
  if (platforms && py < prevY) {
    for (let i = 0; i < DREAM_LAND_PKT1_PLATFORMS.length; i++) {
      const plat = DREAM_LAND_PKT1_PLATFORMS[i]!;
      const planeY = plat.y + 100.0;
      if (prevY >= planeY && py < planeY) {
        const t = (planeY - prevY) / (py - prevY);
        const crossX = prevX + t * (px - prevX);
        if (crossX >= plat.leftX && crossX <= plat.rightX) return true;
      }
    }
  }
  // Lower diamond vertices extend down to `py - 100` when `0 <= py < 100`,
  // intersecting the stage floor/lip over `|x| <= LEDGE_R_X + (100 - py)`.
  if (py >= 0.0 && py < 100.0 && Math.abs(px) < LEDGE_R_X + (100.0 - py)) {
    return true;
  }
  if (py < 0.0 || prevY < 0.0) {
    if (isInsideDreamLandEcbHull(px, py, HULL_NESS_PKT1)) return true;
    if (
      resolveDreamLandUndersideCollision(prevX, prevY, px, py, HULL_NESS_PKT1)
        .collided
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Sound necessary condition for PKT1 to survive launch under Dream Land's flat
 * underside ceiling (`y = -1072`, PKT1 top `+100` -> ceiling plane `-1172`).
 * On frames `i = 1..15`, every legal `|dphi| <= 6 deg/f` sequence satisfies
 * `py(i) >= spawnY + NESS_PKT1_CEIL_MIN_DY[i]` and
 * `|px(i) - spawnX| <= NESS_PKT1_CEIL_MAX_DX[i]`.
 */
function nessPkt1GuaranteedHitsFlatCeiling(
  spawnX: number,
  spawnY: number,
): boolean {
  if (spawnY > HULL_NESS_PKT1.ceilY) {
    // Only consider spawns strictly below the ceiling (above it, PKT1 is not underneath).
    return false;
  }
  for (let i = 1; i <= 15; i++) {
    const minPy = spawnY + NESS_PKT1_CEIL_MIN_DY[i]!;
    if (minPy > HULL_NESS_PKT1.ceilY) {
      const maxAbsX = Math.abs(spawnX) + NESS_PKT1_CEIL_MAX_DX[i]!;
      if (maxAbsX < DREAM_LAND_HULL_BOTTOM_HALF_X) {
        return true;
      }
    }
  }
  return false;
}

function nessSimulateFallSpecial(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  targetLr: 1 | -1,
  currentLr: 1 | -1,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
): void {
  const cap = NESS.AIR_SPEED_MAX_X * NESS.PKT2_FALLSPECIAL_DRIFT; // 16.8
  let x = x0;
  let y = y0;
  let vx = clampMagnitude(vx0, cap);
  let vy = vy0;
  if (vy <= 0) {
    if (y < -NESS.CLIFFCATCH_Y) return;
    const remFrames = Math.ceil(
      (y + NESS.CLIFFCATCH_Y) / Math.max(-vy, NESS.GRAVITY),
    );
    if (Math.abs(x) - remFrames * cap > LEDGE_R_X + NESS.CLIFFCATCH_X) {
      return;
    }
  }
  for (let f = 0; f < MAX_HELPLESS_FRAMES; f++) {
    if (vy <= 0 && y < -NESS.CLIFFCATCH_Y) return;
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, NESS.GRAVITY, NESS.TVEL_BASE);
    vx = clampAirVelXStickRange(
      vx,
      targetLr * STICK_TOWARD,
      NESS.AIR_ACCEL,
      cap,
      NESS.AIR_FRICTION,
    );
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      NESS.CLIFFCATCH_X,
      NESS.CLIFFCATCH_Y,
    );
    if (outcome) {
      record(outcome, facingTowardStage(x, currentLr));
      return;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return;
  }
}

function nessSimulateSpecialAirHiEnd(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  targetLr: 1 | -1,
  currentLr: 1 | -1,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
): void {
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let e = 0; e < NESS.PKT2_END_FRAMES; e++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, NESS.PKT_GRAVITY, NESS.TVEL_BASE);
    vx = nessStepFrictionOnlyVx(vx);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      NESS.CLIFFCATCH_X,
      NESS.CLIFFCATCH_Y,
    );
    if (outcome) {
      record(outcome, facingTowardStage(x, currentLr));
      return;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return;
  }

  nessSimulateFallSpecial(x, y, vx, vy, targetLr, currentLr, record);
}

function nessSimulateFreefall(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  targetLr: 1 | -1,
  facingDirection: 1 | -1,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
): void {
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let i = 0; i < MAX_HELPLESS_FRAMES; i++) {
    if (vy <= 0 && y < -NESS.CLIFFCATCH_Y) return;
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, NESS.GRAVITY, NESS.TVEL_BASE);
    vx = nessStepAirVx(vx, targetLr * STICK_TOWARD);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      NESS.CLIFFCATCH_X,
      NESS.CLIFFCATCH_Y,
    );
    if (outcome) {
      record(outcome, facingTowardStage(x, facingDirection));
      return;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return;
  }
}

/**
 * Simulates PK Thunder 2 (`SpecialAirHiJibaku`, `0x0ec`, 28 frames) ->
 * `SpecialAirHiEnd` (`0x0ea`, 30 frames) -> `FallSpecial` (`0x3a`), including
 * exact wall-slide (`ftNessSpecialHiCollideWallPhysics`, `ftnessspecialhi.c:472-501`),
 * >155 deg `SpecialAirHiBound` (`0x0eb`, 28 frames), and exact post-Jibaku /
 * post-Bound facing direction (`fp->lr`) for ledge-grab checks.
 */
function nessSimulatePkt2(
  x0: number,
  y0: number,
  launchAngle: number,
  targetLr: 1 | -1,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
): void {
  const cosA = Math.cos(launchAngle);
  const sinA = Math.sin(launchAngle);
  const lr: 1 | -1 = cosA >= 0 ? 1 : -1;
  let jibakuAngle = Math.atan2(sinA, lr * cosA);
  let vx = Math.cos(jibakuAngle) * NESS.PKT2_VEL * lr;
  let vy = Math.sin(jibakuAngle) * NESS.PKT2_VEL;
  let x = x0;
  let y = y0;

  for (let k = 0; k < NESS.PKT2_FRAMES; k++) {
    const prevX = x;
    const prevY = y;
    const prevVx = vx;
    const prevVy = vy;
    vx -= NESS.PKT2_DECEL * Math.cos(jibakuAngle) * lr;
    vy -= NESS.PKT2_DECEL * Math.sin(jibakuAngle);
    if (Math.abs(vx) > Math.abs(prevVx)) vx = prevVx;
    if (Math.abs(vy) > Math.abs(prevVy)) vy = prevVy;
    x += vx;
    y += vy;

    let hitColl: UndersideCollisionResult | null = null;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
        hitColl = coll;
      }
    }

    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      NESS.CLIFFCATCH_X,
      NESS.CLIFFCATCH_Y,
    );
    if (outcome) {
      record(outcome, facingTowardStage(x, lr));
      return;
    }

    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
        hitColl = coll;
      }
    }

    if (hitColl !== null) {
      const spd = Math.hypot(vx, vy);
      if (spd > 1e-6) {
        const dotN = (vx * hitColl.nx + vy * hitColl.ny) / spd;
        const angleDiff = Math.acos(Math.max(-1, Math.min(1, dotN)));
        if (angleDiff > NESS.PKT2_HALT_ANGLE) {
          // `ftNessSpecialAirHiJibakuBoundSetStatus` (`ftnessspecialhi.c:825-841`):
          // reflect velocity across hit normal, scale by 0.5, clamp |vx| <= 28,
          // and set `fp->lr = (vel_air.x < 0) ? +1 : -1` (faces the struck wall).
          const vn = vx * hitColl.nx + vy * hitColl.ny;
          vx = clampMagnitude(
            (vx - 2.0 * vn * hitColl.nx) * NESS.PKT2_REBOUND_VEL_MAG,
            NESS.AIR_SPEED_MAX_X,
          );
          vy = (vy - 2.0 * vn * hitColl.ny) * NESS.PKT2_REBOUND_VEL_MAG;
          const boundLr: 1 | -1 = vx < 0.0 ? 1 : -1;
          for (let b = 0; b < NESS.PKT2_BOUND_FRAMES; b++) {
            const bPrevX = x;
            const bPrevY = y;
            vy = applyGravity(vy, NESS.GRAVITY, NESS.TVEL_BASE);
            vx = nessStepFrictionOnlyVx(vx);
            x += vx;
            y += vy;
            if (bPrevY < 0) {
              const bColl = resolveDreamLandUndersideCollision(
                bPrevX,
                bPrevY,
                x,
                y,
                HULL_NESS,
              );
              if (bColl.collided) {
                x = bColl.x;
                y = bColl.y;
              }
            }
            const bOutcome = outcomeThisFrame(
              bPrevX,
              bPrevY,
              x,
              y,
              NESS.CLIFFCATCH_X,
              NESS.CLIFFCATCH_Y,
            );
            if (bOutcome) {
              record(bOutcome, facingTowardStage(x, boundLr));
              return;
            }
            if (bPrevY >= 0) {
              const bColl = resolveDreamLandUndersideCollision(
                bPrevX,
                bPrevY,
                x,
                y,
                HULL_NESS,
              );
              if (bColl.collided) {
                x = bColl.x;
                y = bColl.y;
              }
            }
            if (y < DEATH_Y) return;
          }
          nessSimulateFallSpecial(x, y, vx, vy, targetLr, boundLr, record);
          return;
        }
        if (hitColl.kind === "wall") {
          // Exact `ftNessSpecialHiCollideWallPhysics` (`ftnessspecialhi.c:472-501`).
          const twoPi = 2.0 * Math.PI;
          const halfPi = Math.PI / 2.0;
          let angleOld = lr === 1 ? jibakuAngle : Math.PI - jibakuAngle;
          if (angleOld > twoPi) angleOld -= twoPi;
          let angleNew = Math.atan2(hitColl.ny, hitColl.nx);
          if (angleNew > twoPi) angleNew -= twoPi;
          if (hitColl.nx < 0) {
            angleNew =
              angleOld + Math.PI < angleNew
                ? angleNew + halfPi
                : angleNew - halfPi;
          } else {
            angleNew =
              angleNew + Math.PI < angleOld
                ? angleNew + halfPi
                : angleNew - halfPi;
          }
          const rot = angleNew - jibakuAngle * lr;
          const cr = Math.cos(rot);
          const sr = Math.sin(rot);
          const nvx = vx * cr - vy * sr;
          const nvy = vx * sr + vy * cr;
          vx = nvx;
          vy = nvy;
          jibakuAngle = Math.atan2(vy, vx * lr);
        }
      }
    }
    if (y < DEATH_Y) return;
  }

  nessSimulateSpecialAirHiEnd(x, y, vx, vy, targetLr, lr, record);
}

/**
 * Fills `nessHoldX/Y/Vx/Vy` for `Start` (23f) + `Hold` (up to `WPPKTHUNDER_LIFETIME = 160`f),
 * records any direct Start/Hold stage/ledge contact, and returns the last alive step `maxK`.
 */
function nessPopulateHoldTrajectory(
  x0: number,
  y0: number,
  vx0: number,
  facingDirection: 1 | -1,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
  isDone: () => boolean,
): number {
  const maxSteps = NESS.PKT_START_FRAMES + NESS.PKT1_LIFETIME;
  let x = x0;
  let y = y0;
  let vx = vx0 / 2.0;
  let vy = 0.0;
  let gravDelay = NESS.PKT_GRAVITY_DELAY;
  let maxK = 0;

  nessHoldX[0] = x;
  nessHoldY[0] = y;
  nessHoldVx[0] = vx;
  nessHoldVy[0] = vy;
  for (let k = 1; k <= maxSteps; k++) {
    const prevX = x;
    const prevY = y;
    if (gravDelay > 0) {
      gravDelay--;
    } else {
      vy = applyGravity(vy, NESS.PKT_GRAVITY, NESS.TVEL_BASE);
    }
    vx = nessStepFrictionOnlyVx(vx);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      NESS.CLIFFCATCH_X,
      NESS.CLIFFCATCH_Y,
    );
    if (outcome) {
      record(outcome, facingTowardStage(x, facingDirection));
      if (isDone()) return k;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) break;
    nessHoldX[k] = x;
    nessHoldY[k] = y;
    nessHoldVx[k] = vx;
    nessHoldVy[k] = vy;
    maxK = k;
  }
  return maxK;
}

/**
 * Evaluates a missed-PKT1 exit (`SpecialAirHiHold` waits `max(pkjibaku_delay,
 * hitFrame + endDelay)` frames, then `SpecialAirHiEnd` (30f) -> `FallSpecial`).
 */
function nessSimulateMissedPkt1(
  maxK: number,
  hitH: number,
  endDelay: number,
  targetLr: 1 | -1,
  facingDirection: 1 | -1,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
): void {
  const endHoldH = Math.max(NESS.PKT_JIBAKU_DELAY, hitH + endDelay);
  const k = NESS.PKT_START_FRAMES + endHoldH;
  if (k > maxK) return;
  nessSimulateSpecialAirHiEnd(
    nessHoldX[k]!,
    nessHoldY[k]!,
    nessHoldVx[k]!,
    nessHoldVy[k]!,
    targetLr,
    facingDirection,
    record,
  );
}

type NessSearchMode = "fast" | "fast-fine" | "dense" | "upper-bound";

/**
 * Constructive PKT1 -> PKT2 simulation using physically legal 6 deg/f stick
 * steering templates (`fast` / `fast-fine` for Tier 1 quick witness, `dense`
 * with both loop orientations and no angle/frame deduplication for Tier 2B).
 */
function nessSimulatePkt1Constructive(
  x0: number,
  y0: number,
  vx0: number,
  targetLr: 1 | -1,
  facingDirection: 1 | -1,
  endDelay: number,
  mode: "fast" | "fast-fine" | "dense",
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
  isDone: () => boolean,
  isLedgeReached: () => boolean,
): void {
  if (isDone()) return;
  const stageOnly = isLedgeReached();
  const targetY = stageOnly ? 0.0 : -NESS.CLIFFCATCH_Y;
  const targetX = stageOnly ? LEDGE_R_X : LEDGE_R_X + NESS.CLIFFCATCH_X;
  const safeTargetX = Math.max(targetX, HULL_NESS.maxHalfX + 5.0);
  if (y0 + NESS.PKT2_MAX_TRAVEL + NESS_PKT2_MAX_POST_RISE < targetY) return;

  const openAirMarginX = LEDGE_R_X + NESS.CLIFFCATCH_X + 50.0;
  const vInit = Math.abs(vx0) * 0.5;
  const holdDecaySteps = Math.ceil(vInit / NESS.AIR_FRICTION);
  const maxHoldDx = 0.5 * vInit * (holdDecaySteps + 1) + 2.0;
  if (Math.abs(x0) - maxHoldDx > openAirMarginX) {
    const maxReachInit = nessMaxPkt2OpenAirHorizReach(y0, targetY);
    if (Math.abs(x0) - maxHoldDx - maxReachInit > safeTargetX) {
      return;
    }
  }

  const maxK = nessPopulateHoldTrajectory(
    x0,
    y0,
    vx0,
    facingDirection,
    record,
    isDone,
  );
  if (isDone()) return;

  const minHitK = NESS.PKT_START_FRAMES + NESS.PKT_JIBAKU_DELAY;
  if (maxK < minHitK) return;

  const hitYMin = nessHoldY[minHitK]!;
  if (hitYMin + NESS.PKT2_MAX_TRAVEL + NESS_PKT2_MAX_POST_RISE < targetY)
    return;

  const spawnX = nessHoldX[NESS.PKT_START_FRAMES]!;
  const spawnY = nessHoldY[NESS.PKT_START_FRAMES]! + NESS.PKT_SPAWN_OFFSET_Y;
  // Mathematically proven flat-ceiling death: skip all PKT1 steering templates
  // (still evaluate missed-PKT1 exit into FallSpecial).
  if (nessPkt1GuaranteedHitsFlatCeiling(spawnX, spawnY)) {
    nessSimulateMissedPkt1(
      maxK,
      1,
      endDelay,
      targetLr,
      facingDirection,
      record,
    );
    return;
  }
  const nxLo = Math.min(nessHoldX[minHitK]!, nessHoldX[maxK]!);
  const nxHi = Math.max(nessHoldX[minHitK]!, nessHoldX[maxK]!);
  if (nxLo > openAirMarginX || nxHi < -openAirMarginX) {
    const maxReachAll = nessMaxPkt2OpenAirHorizReach(hitYMin, targetY);
    if (nxLo > openAirMarginX && nxLo - maxReachAll > safeTargetX) return;
    if (nxHi < -openAirMarginX && nxHi + maxReachAll < -safeTargetX) return;
  }

  // If PKT1 crashes on frame 0 (e.g., spawned inside stage), Ness still gets
  // missed-PKT1 `END_DELAY -> End -> FallSpecial`.
  let sawMissedPkt1 = false;
  const maxH = maxK - NESS.PKT_START_FRAMES;
  const triedFastBuckets = mode === "fast" ? new Set<number>() : null;

  const runTemplate = (
    turnDir: 1 | -1,
    s0: number,
    t1: number,
    s2: number,
  ): void => {
    if (isDone()) return;
    let px = spawnX;
    let py = spawnY;
    if (nessPkt1HitsDreamLand(px, py, px, py, nessPkt1Platforms)) {
      if (!sawMissedPkt1) {
        sawMissedPkt1 = true;
        nessSimulateMissedPkt1(
          maxK,
          0,
          endDelay,
          targetLr,
          facingDirection,
          record,
        );
      }
      return;
    }
    let phi = Math.PI / 2.0;
    const phase1End = s0 + t1;
    const phase2End = phase1End + s2;
    const phase3End = phase2End + 20;
    const loopMaxH = mode === "dense" ? Math.min(maxH, phase3End + 40) : maxH;

    for (let h = 1; h <= loopMaxH; h++) {
      const k = NESS.PKT_START_FRAMES + h;
      const nx = nessHoldX[k]!;
      const ny = nessHoldY[k]! + NESS.PKT_CENTER_OFFSET_Y;
      let dphi: number;
      if (h <= s0) {
        dphi = 0.0;
      } else if (h <= phase1End) {
        dphi = turnDir * NESS.PKT1_ANGLE_STEP;
      } else if (h <= phase2End) {
        dphi = 0.0;
      } else if (h <= phase3End) {
        dphi = turnDir * NESS.PKT1_ANGLE_STEP;
      } else {
        const want = Math.atan2(ny - py, nx - px);
        let diff = want - phi;
        while (diff > Math.PI) diff -= 2.0 * Math.PI;
        while (diff < -Math.PI) diff += 2.0 * Math.PI;
        if (Math.abs(diff) >= NESS.PKT1_ANGLE_SMALL) {
          dphi = diff > 0 ? NESS.PKT1_ANGLE_STEP : -NESS.PKT1_ANGLE_STEP;
        } else {
          dphi = diff / NESS.PKT1_ANGLE_DIV;
        }
      }
      phi += dphi;
      const prevPx = px;
      const prevPy = py;
      px += Math.cos(phi) * NESS.PKT1_VEL;
      py += Math.sin(phi) * NESS.PKT1_VEL;

      if (nessPkt1HitsDreamLand(prevPx, prevPy, px, py, nessPkt1Platforms)) {
        if (!sawMissedPkt1) {
          sawMissedPkt1 = true;
          nessSimulateMissedPkt1(
            maxK,
            h,
            endDelay,
            targetLr,
            facingDirection,
            record,
          );
        }
        return;
      }

      if (
        h >= NESS.PKT_JIBAKU_DELAY &&
        Math.abs(nx - px) < NESS.PKT_COLLIDE_X &&
        Math.abs(ny - py) < NESS.PKT_COLLIDE_Y
      ) {
        const launchAngle = Math.atan2(ny - py, nx - px);
        if (triedFastBuckets !== null) {
          const angBucket = Math.round((launchAngle * 180) / Math.PI / 6);
          const kBucket = Math.floor(h / 4);
          const key = (kBucket << 8) | (angBucket & 0xff);
          if (triedFastBuckets.has(key)) return;
          triedFastBuckets.add(key);
        }
        nessSimulatePkt2(
          nessHoldX[k]!,
          nessHoldY[k]!,
          launchAngle,
          targetLr,
          record,
        );
        return;
      }
    }
  };

  const otherDir: 1 | -1 = targetLr === 1 ? -1 : 1;
  if (mode !== "dense") {
    for (let i = 0; i < NESS_PKT1_FAST_TEMPLATES.length; i++) {
      const [s0, t1, s2] = NESS_PKT1_FAST_TEMPLATES[i]!;
      runTemplate(targetLr, s0, t1, s2);
      if (isDone()) return;
    }
    if (
      mode === "fast-fine" ||
      Math.abs(spawnX) < LEDGE_R_X + 600.0 ||
      vx0 * targetLr > 20.0 ||
      spawnY <= HULL_NESS.ceilY + 400.0
    ) {
      for (let i = 0; i < NESS_PKT1_FAST_SECONDARY.length; i++) {
        const [s0, t1, s2] = NESS_PKT1_FAST_SECONDARY[i]!;
        runTemplate(otherDir, s0, t1, s2);
        if (isDone()) return;
      }
    }
  } else {
    const dirs: readonly (1 | -1)[] =
      Math.abs(spawnX) <= LEDGE_R_X + 1200.0 ||
      spawnY <= HULL_NESS.ceilY + 600.0
        ? [targetLr, otherDir]
        : [targetLr];
    for (const dir of dirs) {
      for (let i = 0; i < NESS_PKT1_DENSE_TEMPLATES.length; i++) {
        const [s0, t1, s2] = NESS_PKT1_DENSE_TEMPLATES[i]!;
        runTemplate(dir, s0, t1, s2);
        if (isDone()) return;
      }
    }
  }
}

function nessIntervalStepOutcomes(
  pxMin: number,
  pxMax: number,
  pyMin: number,
  pyMax: number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  needLedge: boolean,
): { stage: boolean; ledge: boolean } {
  const sxMin = pxMin < xMin ? pxMin : xMin;
  const sxMax = pxMax > xMax ? pxMax : xMax;
  const stage =
    sxMax >= LEDGE_L_X &&
    sxMin <= LEDGE_R_X &&
    ((pyMax > 0.0 && yMax > 0.0) ||
      (pyMax >= 0.0 && yMin <= 0.0 && yMin < pyMax));
  if (stage) return { stage: true, ledge: true };
  if (!needLedge) return { stage: false, ledge: false };
  const ledge =
    pyMax >= -NESS.CLIFFCATCH_Y &&
    yMin <= -NESS.CLIFFCATCH_Y &&
    yMin < pyMax &&
    ((sxMax >= LEDGE_L_X - NESS.CLIFFCATCH_X &&
      sxMin <= LEDGE_L_X + CORNER_WINDOW - NESS.CLIFFCATCH_X) ||
      (sxMax >= LEDGE_R_X - CORNER_WINDOW + NESS.CLIFFCATCH_X &&
        sxMin <= LEDGE_R_X + NESS.CLIFFCATCH_X));
  return { stage: false, ledge };
}

/**
 * Conservatively propagates an interval box `(x, y, vx, vy)` through
 * `SpecialAirHiEnd` (optional) -> `FallSpecial` (or `Bound` -> `FallSpecial`),
 * applying sound hull-collision widening whenever the box touches `HULL_NESS`.
 */
function nessIntervalPropagatePostJibaku(
  xMin0: number,
  xMax0: number,
  yMin0: number,
  yMax0: number,
  vxMin0: number,
  vxMax0: number,
  vyMin0: number,
  vyMax0: number,
  phaseFrames: number,
  phaseGravity: number,
  needLedge: boolean,
): { stage: boolean; ledge: boolean } {
  let xMin = xMin0;
  let xMax = xMax0;
  let yMin = yMin0;
  let yMax = yMax0;
  let vxMin = vxMin0;
  let vxMax = vxMax0;
  let vyMin = vyMin0;
  let vyMax = vyMax0;
  let stage = false;
  let ledge = false;

  for (let e = 0; e < phaseFrames; e++) {
    const pxMin = xMin;
    const pxMax = xMax;
    const pyMin = yMin;
    const pyMax = yMax;
    vyMin = applyGravity(vyMin, phaseGravity, NESS.TVEL_BASE);
    vyMax = applyGravity(vyMax, phaseGravity, NESS.TVEL_BASE);
    vxMin = nessStepFrictionOnlyVx(vxMin);
    vxMax = nessStepFrictionOnlyVx(vxMax);
    xMin += vxMin;
    xMax += vxMax;
    yMin += vyMin;
    yMax += vyMax;
    const sxMin = pxMin < xMin ? pxMin : xMin;
    const sxMax = pxMax > xMax ? pxMax : xMax;
    const syMin = pyMin < yMin ? pyMin : yMin;
    const syMax = pyMax > yMax ? pyMax : yMax;
    if (
      syMin < 0.0 &&
      syMax > HULL_NESS.ceilY &&
      sxMin < HULL_NESS.maxHalfX &&
      sxMax > -HULL_NESS.maxHalfX
    ) {
      if (xMax > 0.0) {
        xMax = Math.max(xMax, HULL_NESS.maxHalfX + HULL_SURFACE_EPS);
      }
      if (xMin < 0.0) {
        xMin = Math.min(xMin, -(HULL_NESS.maxHalfX + HULL_SURFACE_EPS));
      }
      if (syMin <= HULL_NESS.ceilY + 50.0) {
        yMin = Math.min(yMin, HULL_NESS.ceilY - HULL_SURFACE_EPS);
      }
    }
    const out = nessIntervalStepOutcomes(
      pxMin,
      pxMax,
      pyMin,
      pyMax,
      xMin,
      xMax,
      yMin,
      yMax,
      needLedge && !ledge,
    );
    if (out.stage) return { stage: true, ledge: true };
    if (out.ledge) ledge = true;
    if (yMax < DEATH_Y) return { stage, ledge };
  }

  const cap = NESS.AIR_SPEED_MAX_X * NESS.PKT2_FALLSPECIAL_DRIFT;
  const minTargetY = needLedge && !ledge ? -NESS.CLIFFCATCH_Y : 0.0;
  for (let f = 0; f < MAX_HELPLESS_FRAMES; f++) {
    if (vyMax <= 0.0 && yMax < minTargetY) break;
    const pxMin = xMin;
    const pxMax = xMax;
    const pyMin = yMin;
    const pyMax = yMax;
    vyMin = applyGravity(vyMin, NESS.GRAVITY, NESS.TVEL_BASE);
    vyMax = applyGravity(vyMax, NESS.GRAVITY, NESS.TVEL_BASE);
    // Sound interval over ALL legal FallSpecial horizontal stick inputs in [-80, +80].
    vxMin = clampAirVelXStickRange(
      vxMin,
      -STICK_TOWARD,
      NESS.AIR_ACCEL,
      cap,
      NESS.AIR_FRICTION,
    );
    vxMax = clampAirVelXStickRange(
      vxMax,
      STICK_TOWARD,
      NESS.AIR_ACCEL,
      cap,
      NESS.AIR_FRICTION,
    );
    xMin += vxMin;
    xMax += vxMax;
    yMin += vyMin;
    yMax += vyMax;
    const sxMin = pxMin < xMin ? pxMin : xMin;
    const sxMax = pxMax > xMax ? pxMax : xMax;
    const syMin = pyMin < yMin ? pyMin : yMin;
    const syMax = pyMax > yMax ? pyMax : yMax;
    if (
      syMin < 0.0 &&
      syMax > HULL_NESS.ceilY &&
      sxMin < HULL_NESS.maxHalfX &&
      sxMax > -HULL_NESS.maxHalfX
    ) {
      if (xMax > 0.0) {
        xMax = Math.max(xMax, HULL_NESS.maxHalfX + HULL_SURFACE_EPS);
      }
      if (xMin < 0.0) {
        xMin = Math.min(xMin, -(HULL_NESS.maxHalfX + HULL_SURFACE_EPS));
      }
      if (syMin <= HULL_NESS.ceilY + 50.0) {
        yMin = Math.min(yMin, HULL_NESS.ceilY - HULL_SURFACE_EPS);
      }
    }
    const out = nessIntervalStepOutcomes(
      pxMin,
      pxMax,
      pyMin,
      pyMax,
      xMin,
      xMax,
      yMin,
      yMax,
      needLedge && !ledge,
    );
    if (out.stage) {
      stage = true;
      ledge = true;
      break;
    }
    if (out.ledge) ledge = true;
    if (yMax < DEATH_Y) break;
  }
  return { stage, ledge };
}

function nessAnglePassesExactGate(
  cx: number,
  cy: number,
  cos: number,
  sin: number,
  rMax: number,
  minDy: number,
  checkSchur: boolean,
  schurSq: number,
): boolean {
  const endX = cx - rMax * cos;
  const endY = cy - rMax * sin;
  if (cy < minDy && endY < minDy) return false;
  if (checkSchur) {
    const d0Sq = cx * cx + cy * cy;
    const d1Sq = endX * endX + endY * endY;
    if (d0Sq < schurSq && d1Sq < schurSq) return false;
  }
  return true;
}

/**
 * Evaluates a continuous launch-angle interval `[t0, t1]` (contained in a single
 * 1-degree quadrant cell so `cos` and `sin` are strictly monotone) using:
 *   1. Exact convex-polygon gate (`minDy` and `schurSq`) over the entire wedge
 *      inside Ness's 250x370 self-hit box.
 *   2. Exact collision-free Jibaku + End + FallSpecial interval arithmetic.
 *   3. Adaptive bisection up to depth 6 (`0.015625 deg`, <= 0.85 u endpoint spread)
 *      when an interval overlaps stage/ledge or Dream Land's underside hull, with
 *      exact ceiling/wall `Bound` interval proof and conservative fallback at max
 *      depth.
 *
 * Guarantees zero missed angles across all continuous `theta in [-pi, pi]`.
 */
function nessEvalUbAngleCell(
  nx: number,
  ny: number,
  cx: number,
  cy: number,
  minDy: number,
  checkSchur: boolean,
  schurSq: number,
  t0: number,
  t1: number,
  cos0: number,
  sin0: number,
  rMax0: number,
  cos1: number,
  sin1: number,
  rMax1: number,
  hasCorner: boolean,
  cornerRad: number,
  cornerDx: number,
  cornerDy: number,
  targetLr: 1 | -1,
  depth: number,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
  isDone: () => boolean,
  isLedgeReached: () => boolean,
): void {
  if (isDone()) return;

  // 1. Exact convex-polygon gate over all `theta in [t0, t1]` and `r in [0, rMax(theta)]`.
  const v1x = cx - rMax0 * cos0;
  const v1y = cy - rMax0 * sin0;
  const v2x = cx - rMax1 * cos1;
  const v2y = cy - rMax1 * sin1;
  let maxVertY = cy;
  if (v1y > maxVertY) maxVertY = v1y;
  if (v2y > maxVertY) maxVertY = v2y;
  const cornerInCell = hasCorner && cornerRad >= t0 && cornerRad <= t1;
  const vcx = cx + cornerDx;
  const vcy = cy + cornerDy;
  if (cornerInCell && vcy > maxVertY) maxVertY = vcy;
  if (maxVertY < minDy) return;

  if (checkSchur) {
    let maxD2 = cx * cx + cy * cy;
    const d1 = v1x * v1x + v1y * v1y;
    const d2 = v2x * v2x + v2y * v2y;
    if (d1 > maxD2) maxD2 = d1;
    if (d2 > maxD2) maxD2 = d2;
    if (cornerInCell) {
      const dc = vcx * vcx + vcy * vcy;
      if (dc > maxD2) maxD2 = dc;
    }
    if (maxD2 < schurSq) return;
  }

  // 2. Exact collision-free Jibaku interval envelope across frames `k = 1..28`.
  const cosMin = cos0 < cos1 ? cos0 : cos1;
  const cosMax = cos0 > cos1 ? cos0 : cos1;
  const sinMin = sin0 < sin1 ? sin0 : sin1;
  const sinMax = sin0 > sin1 ? sin0 : sin1;

  const needLedge = !isLedgeReached();
  let pxMin = nx;
  let pxMax = nx;
  let pyMin = ny;
  let pyMax = ny;
  let cellStage = false;
  let cellLedge = false;
  let hitHull = false;
  let hullK = 0;
  let hullPxMin = nx;
  let hullPxMax = nx;
  let hullPyMin = ny;
  let hullPyMax = ny;
  let hullXMin = nx;
  let hullXMax = nx;
  let hullYMin = ny;
  let hullYMax = ny;

  for (let k = 1; k <= NESS.PKT2_FRAMES; k++) {
    const dist = NESS_PKT2_DIST[k]!;
    const xMin = nx + dist * cosMin;
    const xMax = nx + dist * cosMax;
    const yMin = ny + dist * sinMin;
    const yMax = ny + dist * sinMax;
    const sxMin = pxMin < xMin ? pxMin : xMin;
    const sxMax = pxMax > xMax ? pxMax : xMax;
    const syMin = pyMin < yMin ? pyMin : yMin;
    const syMax = pyMax > yMax ? pyMax : yMax;

    if (
      syMin < 0.0 &&
      syMax > HULL_NESS.ceilY &&
      sxMin < HULL_NESS.maxHalfX &&
      sxMax > -HULL_NESS.maxHalfX
    ) {
      hitHull = true;
      hullK = k;
      hullPxMin = pxMin;
      hullPxMax = pxMax;
      hullPyMin = pyMin;
      hullPyMax = pyMax;
      hullXMin = xMin;
      hullXMax = xMax;
      hullYMin = yMin;
      hullYMax = yMax;
      break;
    }

    const out = nessIntervalStepOutcomes(
      pxMin,
      pxMax,
      pyMin,
      pyMax,
      xMin,
      xMax,
      yMin,
      yMax,
      needLedge && !cellLedge,
    );
    if (out.stage) {
      cellStage = true;
      cellLedge = true;
      break;
    }
    if (out.ledge) cellLedge = true;
    if (yMax < DEATH_Y) break;

    pxMin = xMin;
    pxMax = xMax;
    pyMin = yMin;
    pyMax = yMax;
  }

  // 3. If no Jibaku hull collision and not already proven stage-overlapping,
  // propagate the exact End (30f) + FallSpecial interval box.
  if (!hitHull && !cellStage && pyMax >= DEATH_Y) {
    const endSpd = NESS_PKT2_SPEED[NESS.PKT2_FRAMES]!;
    const post = nessIntervalPropagatePostJibaku(
      pxMin,
      pxMax,
      pyMin,
      pyMax,
      endSpd * cosMin,
      endSpd * cosMax,
      endSpd * sinMin,
      endSpd * sinMax,
      NESS.PKT2_END_FRAMES,
      NESS.PKT_GRAVITY,
      needLedge && !cellLedge,
    );
    if (post.stage) cellStage = true;
    if (post.ledge) cellLedge = true;
  }

  // 4. If Jibaku overlapped Dream Land's underside hull, check exact vertical
  // reachability and (at max depth) exact ceiling/wall Bound intervals.
  let hullStage = false;
  let hullLedge = false;
  let hullNeedsBisect = false;
  if (hitHull) {
    const maxPossibleY =
      hullYMax + NESS_PKT2_REM_TRAVEL[hullK]! + NESS_PKT2_MAX_POST_RISE;
    const tgtY = isLedgeReached() ? 0.0 : -NESS.CLIFFCATCH_Y;
    if (maxPossibleY >= tgtY) {
      if (depth < NESS_UB_MAX_BISECT_DEPTH) {
        hullNeedsBisect = true;
      } else {
        // Depth 6 (`0.015625 deg`): check exact guaranteed ceiling/wall Bound first.
        const sxMin = hullPxMin < hullXMin ? hullPxMin : hullXMin;
        const sxMax = hullPxMax > hullXMax ? hullPxMax : hullXMax;
        const syMin = hullPyMin < hullYMin ? hullPyMin : hullYMin;
        const syMax = hullPyMax > hullYMax ? hullPyMax : hullYMax;
        const guaranteedCeilBound =
          hullPyMax <= HULL_NESS.ceilY &&
          hullYMin > HULL_NESS.ceilY &&
          sxMin > -DREAM_LAND_HULL_BOTTOM_HALF_X + 1.0 &&
          sxMax < DREAM_LAND_HULL_BOTTOM_HALF_X - 1.0 &&
          sinMin > NESS_PKT2_HALT_COS_ABS;
        if (!guaranteedCeilBound) {
          let provedWallBound = false;
          for (let ei = 0; ei < HULL_NESS.edges.length; ei++) {
            const e = HULL_NESS.edges[ei]!;
            if (e.kind !== "wall") continue;
            if (e.side === 1 && sxMin <= 0.0) continue;
            if (e.side === -1 && sxMax >= 0.0) continue;
            if (syMin <= e.by + 1.0 || syMax >= e.ay - 1.0) continue;
            const prevD0 =
              (e.gnx >= 0 ? hullPxMin : hullPxMax) * e.gnx +
              (e.gny >= 0 ? hullPyMin : hullPyMax) * e.gny -
              (e.ax * e.gnx + e.ay * e.gny);
            const currD1 =
              (e.gnx >= 0 ? hullXMax : hullXMin) * e.gnx +
              (e.gny >= 0 ? hullYMax : hullYMin) * e.gny -
              (e.ax * e.gnx + e.ay * e.gny);
            if (prevD0 <= 0.0 || currD1 >= 0.0) continue;
            const dot0 = cos0 * e.nx + sin0 * e.ny;
            const dot1 = cos1 * e.nx + sin1 * e.ny;
            if (dot0 < NESS_PKT2_HALT_COS && dot1 < NESS_PKT2_HALT_COS) {
              // Every `theta in [t0, t1]` Bounds off wall edge `e` on frame `hullK`.
              provedWallBound = true;
              const spd = NESS_PKT2_SPEED[hullK]!;
              const vx0 = spd * cos0;
              const vy0 = spd * sin0;
              const vx1 = spd * cos1;
              const vy1 = spd * sin1;
              const vn0 = vx0 * e.nx + vy0 * e.ny;
              const vn1 = vx1 * e.nx + vy1 * e.ny;
              const rvx0 = clampMagnitude(
                (vx0 - 2.0 * vn0 * e.nx) * NESS.PKT2_REBOUND_VEL_MAG,
                NESS.AIR_SPEED_MAX_X,
              );
              const rvy0 = (vy0 - 2.0 * vn0 * e.ny) * NESS.PKT2_REBOUND_VEL_MAG;
              const rvx1 = clampMagnitude(
                (vx1 - 2.0 * vn1 * e.nx) * NESS.PKT2_REBOUND_VEL_MAG,
                NESS.AIR_SPEED_MAX_X,
              );
              const rvy1 = (vy1 - 2.0 * vn1 * e.ny) * NESS.PKT2_REBOUND_VEL_MAG;
              const wx0 =
                e.side *
                (dreamLandEcbHalfWidthAtY(hullYMin, HULL_NESS) +
                  HULL_SURFACE_EPS);
              const wx1 =
                e.side *
                (dreamLandEcbHalfWidthAtY(hullYMax, HULL_NESS) +
                  HULL_SURFACE_EPS);
              const post = nessIntervalPropagatePostJibaku(
                Math.min(wx0, wx1) - 1.0,
                Math.max(wx0, wx1) + 1.0,
                hullYMin,
                hullYMax,
                Math.min(rvx0, rvx1) - 0.5,
                Math.max(rvx0, rvx1) + 0.5,
                Math.min(rvy0, rvy1) - 0.5,
                Math.max(rvy0, rvy1) + 0.5,
                NESS.PKT2_BOUND_FRAMES,
                NESS.GRAVITY,
                !isLedgeReached() && !cellLedge,
              );
              if (post.stage) hullStage = true;
              if (post.ledge) hullLedge = true;
              break;
            }
          }
          if (!provedWallBound) {
            if (maxPossibleY >= 0.0) {
              hullStage = true;
              hullLedge = true;
            } else if (maxPossibleY >= -NESS.CLIFFCATCH_Y) {
              hullLedge = true;
            }
          }
        }
      }
    }
  }

  const anyStage = cellStage || hullStage;
  const anyLedge = cellLedge || hullLedge;
  const needsWork =
    anyStage || hullNeedsBisect || (anyLedge && !isLedgeReached());
  if (!needsWork) return;

  // Fast witness short-circuit: test midpoint `tm` against exact gate + exact PKT2.
  const tm = 0.5 * (t0 + t1);
  const cosm = Math.cos(tm);
  const sinm = Math.sin(tm);
  const rMaxm = nessSelfHitRMax(cosm, sinm);
  if (
    nessAnglePassesExactGate(
      cx,
      cy,
      cosm,
      sinm,
      rMaxm,
      minDy,
      checkSchur,
      schurSq,
    )
  ) {
    nessSimulatePkt2(nx, ny, tm, targetLr, record);
    if (isDone()) return;
  }

  // Re-check whether remaining uncertainty still matters after testing `tm`.
  if (!anyStage && !hullNeedsBisect && isLedgeReached()) return;

  if (depth < NESS_UB_MAX_BISECT_DEPTH) {
    nessEvalUbAngleCell(
      nx,
      ny,
      cx,
      cy,
      minDy,
      checkSchur,
      schurSq,
      t0,
      tm,
      cos0,
      sin0,
      rMax0,
      cosm,
      sinm,
      rMaxm,
      cornerInCell,
      cornerRad,
      cornerDx,
      cornerDy,
      targetLr,
      depth + 1,
      record,
      isDone,
      isLedgeReached,
    );
    if (isDone()) return;
    nessEvalUbAngleCell(
      nx,
      ny,
      cx,
      cy,
      minDy,
      checkSchur,
      schurSq,
      tm,
      t1,
      cosm,
      sinm,
      rMaxm,
      cos1,
      sin1,
      rMax1,
      cornerInCell,
      cornerRad,
      cornerDx,
      cornerDy,
      targetLr,
      depth + 1,
      record,
      isDone,
      isLedgeReached,
    );
    return;
  }

  // At max depth (`0.015625 deg`), conservatively record any unresolved overlap.
  if (anyStage) {
    record("stage", true);
  } else if (anyLedge) {
    record("ledge", true);
  }
}

/**
 * Conservative continuous-angle PKT1 -> PKT2 evaluator (Tier 2A). Instead of
 * restricting PKT1 to specific steering templates or sampled launch angles,
 * partitions `[-pi, +pi]` into 360 1-degree intervals and runs adaptive
 * interval branch-and-bound (`nessEvalUbAngleCell`) at every Hold frame
 * `h in [30..160]` that passes the proven kinematic necessary conditions
 * (flat-ceiling survival, midpoint-projection chord lower bound for `h <= 60`,
 * and exact `NESS_PKT1_MIN_DY[h]`), plus missed-PKT1 `END_DELAY -> End -> FallSpecial`.
 */
function nessSimulatePkt1UpperBound(
  x0: number,
  y0: number,
  vx0: number,
  targetLr: 1 | -1,
  facingDirection: 1 | -1,
  endDelay: number,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
  isDone: () => boolean,
  isLedgeReached: () => boolean,
): void {
  if (isDone()) return;
  const initStageOnly = isLedgeReached();
  const initTargetY = initStageOnly ? 0.0 : -NESS.CLIFFCATCH_Y;
  const initTargetX = initStageOnly ? LEDGE_R_X : LEDGE_R_X + NESS.CLIFFCATCH_X;
  if (y0 + NESS.PKT2_MAX_TRAVEL + NESS_PKT2_MAX_POST_RISE < initTargetY) return;

  // Exact O(1) pre-Hold open-air horizontal prune (vx decays monotonically from vx0/2 at 0.2/f).
  const openAirMarginX = LEDGE_R_X + NESS.CLIFFCATCH_X + 50.0;
  const safeInitTargetX = Math.max(initTargetX, HULL_NESS.maxHalfX + 5.0);
  const vInit = Math.abs(vx0) * 0.5;
  const holdDecaySteps = Math.ceil(vInit / NESS.AIR_FRICTION);
  const maxHoldDx = 0.5 * vInit * (holdDecaySteps + 1) + 2.0;
  if (Math.abs(x0) - maxHoldDx > openAirMarginX) {
    const maxReachInit = nessMaxPkt2OpenAirHorizReach(y0, initTargetY);
    if (Math.abs(x0) - maxHoldDx - maxReachInit > safeInitTargetX) {
      return;
    }
  }

  const maxK = nessPopulateHoldTrajectory(
    x0,
    y0,
    vx0,
    facingDirection,
    record,
    isDone,
  );
  if (isDone()) return;

  // Missed-PKT1 earliest possible exit (`hitH = 0` gives earliest FallSpecial)
  // in both FallSpecial drift directions.
  nessSimulateMissedPkt1(maxK, 0, endDelay, targetLr, facingDirection, record);
  if (isDone()) return;
  nessSimulateMissedPkt1(
    maxK,
    0,
    endDelay,
    targetLr === 1 ? -1 : 1,
    facingDirection,
    record,
  );
  if (isDone()) return;

  const minHitK = NESS.PKT_START_FRAMES + NESS.PKT_JIBAKU_DELAY;
  if (maxK < minHitK) return;

  const hitYMin = nessHoldY[minHitK]!;
  const afterStageOnly = isLedgeReached();
  const afterTargetY = afterStageOnly ? 0.0 : -NESS.CLIFFCATCH_Y;
  const afterTargetX = afterStageOnly
    ? LEDGE_R_X
    : LEDGE_R_X + NESS.CLIFFCATCH_X;
  const safeAfterTargetX = Math.max(afterTargetX, HULL_NESS.maxHalfX + 5.0);
  if (hitYMin + NESS.PKT2_MAX_TRAVEL + NESS_PKT2_MAX_POST_RISE < afterTargetY) {
    return;
  }

  const spawnX = nessHoldX[NESS.PKT_START_FRAMES]!;
  const spawnY = nessHoldY[NESS.PKT_START_FRAMES]! + NESS.PKT_SPAWN_OFFSET_Y;

  // Mathematically proven flat-ceiling death: if even the tightest ±6 deg/f arc
  // cannot clear Dream Land's flat underside ceiling on frames 1..15, no PKT2 exists.
  if (nessPkt1GuaranteedHitsFlatCeiling(spawnX, spawnY)) return;

  // Exact O(1) Hold-range open-air horizontal prune (nessHoldX is monotone in k).
  const nxLo = Math.min(nessHoldX[minHitK]!, nessHoldX[maxK]!);
  const nxHi = Math.max(nessHoldX[minHitK]!, nessHoldX[maxK]!);
  if (nxLo > openAirMarginX || nxHi < -openAirMarginX) {
    const maxReachAll = nessMaxPkt2OpenAirHorizReach(hitYMin, afterTargetY);
    if (nxLo > openAirMarginX && nxLo - maxReachAll > safeAfterTargetX) {
      return;
    }
    if (nxHi < -openAirMarginX && nxHi + maxReachAll < -safeAfterTargetX) {
      return;
    }
  }

  const fallSpecialCap = NESS.AIR_SPEED_MAX_X * NESS.PKT2_FALLSPECIAL_DRIFT;
  const maxH = maxK - NESS.PKT_START_FRAMES;
  for (let h = NESS.PKT_JIBAKU_DELAY; h <= maxH; h++) {
    if (isDone()) return;
    const k = NESS.PKT_START_FRAMES + h;
    const nx = nessHoldX[k]!;
    const ny = nessHoldY[k]!;

    const stageOnly = isLedgeReached();
    const targetY = stageOnly ? 0.0 : -NESS.CLIFFCATCH_Y;
    const targetX = stageOnly ? LEDGE_R_X : LEDGE_R_X + NESS.CLIFFCATCH_X;
    const safeTargetX = Math.max(targetX, HULL_NESS.maxHalfX + 5.0);

    if (ny + NESS.PKT2_MAX_TRAVEL + NESS_PKT2_MAX_POST_RISE < targetY) break;

    const cx = nx - spawnX;
    const cy = ny + NESS.PKT_CENTER_OFFSET_Y - spawnY;
    const minDy = NESS_PKT1_MIN_DY[h]!;
    if (cy + NESS.PKT_COLLIDE_Y < minDy) continue;

    const checkSchur = h <= 60;
    const schurSq = checkSchur ? NESS_SCHUR_MIN_DIST_SQ[h]! : 0.0;
    if (checkSchur) {
      const maxDx = Math.abs(cx) + NESS.PKT_COLLIDE_X;
      const maxDy = Math.abs(cy) + NESS.PKT_COLLIDE_Y;
      if (maxDx * maxDx + maxDy * maxDy < schurSq) continue;
    }

    // Exact open-air coupled distance prune from `(nx, ny)` to Dream Land's target box.
    const farRight = nx > openAirMarginX;
    const farLeft = nx < -openAirMarginX;
    if (farRight || farLeft) {
      const maxReach = nessMaxPkt2OpenAirHorizReach(ny, targetY);
      if (farRight && nx - maxReach > safeTargetX) {
        continue;
      }
      if (farLeft && nx + maxReach < -safeTargetX) {
        continue;
      }
    }

    for (let c = 0; c < NESS_UB_CELLS.length; c++) {
      if (isDone()) return;
      const cell = NESS_UB_CELLS[c]!;
      const cellStageOnly = isLedgeReached();
      const cellTargetY = cellStageOnly ? 0.0 : -NESS.CLIFFCATCH_Y;
      const cellTargetX = cellStageOnly
        ? LEDGE_R_X
        : LEDGE_R_X + NESS.CLIFFCATCH_X;

      // Exact O(1) open-air interval prune over the entire 1-degree cell when
      // Jibaku + End stay strictly outside Dream Land's hull and ledge box.
      if (farRight && nx + cell.jibakuEndMinDx > openAirMarginX) {
        if (ny + cell.peakDyThroughFall < cellTargetY) continue;
        const yAtTvel = ny + cell.jibakuEndMaxY + cell.dyToTvelMax;
        const remF =
          yAtTvel >= cellTargetY
            ? cell.tToTvelMax +
              Math.ceil((yAtTvel - cellTargetY) / NESS.TVEL_BASE) +
              1
            : cell.tToTvelMax + 1;
        if (
          nx + cell.jibakuEndMinX - remF * fallSpecialCap >
          cellTargetX + 5.0
        ) {
          continue;
        }
      } else if (farLeft && nx + cell.jibakuEndMaxDx < -openAirMarginX) {
        if (ny + cell.peakDyThroughFall < cellTargetY) continue;
        const yAtTvel = ny + cell.jibakuEndMaxY + cell.dyToTvelMax;
        const remF =
          yAtTvel >= cellTargetY
            ? cell.tToTvelMax +
              Math.ceil((yAtTvel - cellTargetY) / NESS.TVEL_BASE) +
              1
            : cell.tToTvelMax + 1;
        if (
          nx + cell.jibakuEndMaxX + remF * fallSpecialCap <
          -(cellTargetX + 5.0)
        ) {
          continue;
        }
      } else if (
        ny +
          Math.max(0.0, NESS.PKT2_MAX_TRAVEL * cell.maxSin) +
          NESS_PKT2_MAX_POST_RISE <
        cellTargetY
      ) {
        continue;
      }

      nessEvalUbAngleCell(
        nx,
        ny,
        cx,
        cy,
        minDy,
        checkSchur,
        schurSq,
        cell.t0,
        cell.t1,
        cell.cos0,
        cell.sin0,
        cell.rMax0,
        cell.cos1,
        cell.sin1,
        cell.rMax1,
        cell.hasCorner,
        cell.cornerRad,
        cell.cornerDx,
        cell.cornerDy,
        targetLr,
        0,
        record,
        isDone,
        isLedgeReached,
      );
    }

    // Open-air dominance: once `h >= 60`, horizontal velocity has decayed to 0,
    // `nx` is far outside Dream Land's underside (`|nx| > LEDGE_R_X + 1200`),
    // and `minDy` no longer restricts any angle (`cy - PKT_COLLIDE_Y >= minDy`),
    // every later Hold frame `h' > h` has identical `nx` and strictly lower `ny`,
    // which is strictly dominated by launching at `h`.
    if (
      h >= 60 &&
      nessHoldVx[k] === 0.0 &&
      Math.abs(nx) > LEDGE_R_X + 1200.0 &&
      cy - NESS.PKT_COLLIDE_Y >= minDy
    ) {
      break;
    }
  }
}

function nessDelayThenPkt(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  targetLr: 1 | -1,
  facingDirection: 1 | -1,
  endDelay: number,
  mode: NessSearchMode,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
  isDone: () => boolean,
  isLedgeReached: () => boolean,
  driftLr: 1 | 0 | -1 = targetLr,
): void {
  if (isDone()) return;
  if (driftLr === targetLr) {
    nessSimulateFreefall(x0, y0, vx0, vy0, targetLr, facingDirection, record);
    if (isDone()) return;
    if (mode === "upper-bound") {
      nessSimulateFreefall(
        x0,
        y0,
        vx0,
        vy0,
        targetLr === 1 ? -1 : 1,
        facingDirection,
        record,
      );
      if (isDone()) return;
    }
  }

  const openAirMarginX = LEDGE_R_X + NESS.CLIFFCATCH_X + 50.0;
  const apexFrame = vy0 > 0 ? Math.round(vy0 / NESS.GRAVITY) : -1;
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let delay = 0; delay <= NESS_MAX_DELAY_FRAMES; delay++) {
    if (isDone()) return;
    const stageOnly = isLedgeReached();
    const minTargetY = stageOnly ? 0.0 : -NESS.CLIFFCATCH_Y;
    if (
      vy <= 0 &&
      y + NESS.PKT2_MAX_TRAVEL + NESS_PKT2_MAX_POST_RISE < minTargetY
    ) {
      return;
    }
    // Exact open-air exit when falling without inward velocity or inward drift.
    if (vy <= 0 && Math.abs(x) > openAirMarginX) {
      const towardSign: 1 | -1 = x > 0 ? -1 : 1;
      if (vx * towardSign <= 0.0 && driftLr * towardSign <= 0) {
        const safeTargetX = Math.max(
          stageOnly ? LEDGE_R_X : LEDGE_R_X + NESS.CLIFFCATCH_X,
          HULL_NESS.maxHalfX + 5.0,
        );
        if (
          Math.abs(x) - nessMaxPkt2OpenAirHorizReach(y, minTargetY) >
          safeTargetX
        ) {
          return;
        }
      }
    }

    let shouldEval = delay > 0 || driftLr === targetLr;
    if (shouldEval && mode === "fast") {
      const nearCeil =
        y <= HULL_NESS.ceilY + 100 &&
        y >= HULL_NESS.ceilY - 1200 &&
        Math.abs(x) < LEDGE_R_X + 400;
      const step = nearCeil ? 2 : NESS_FAST_DELAY_STEP;
      shouldEval = delay % step === 0 || delay === apexFrame;
    } else if (shouldEval && mode === "dense") {
      shouldEval = delay % 2 === 0 || delay === apexFrame;
    }

    if (shouldEval) {
      if (mode === "upper-bound") {
        nessSimulatePkt1UpperBound(
          x,
          y,
          vx,
          targetLr,
          facingDirection,
          endDelay,
          record,
          isDone,
          isLedgeReached,
        );
      } else {
        nessSimulatePkt1Constructive(
          x,
          y,
          vx,
          targetLr,
          facingDirection,
          endDelay,
          mode,
          record,
          isDone,
          isLedgeReached,
        );
      }
      if (isDone()) return;
    }

    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, NESS.GRAVITY, NESS.TVEL_BASE);
    vx = nessStepAirVx(vx, driftLr * STICK_TOWARD);
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const fallOutcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      NESS.CLIFFCATCH_X,
      NESS.CLIFFCATCH_Y,
    );
    if (fallOutcome) {
      record(fallOutcome, facingTowardStage(x, facingDirection));
      return;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return;
  }
}

/**
 * Simulates Ness's 75-frame root-motion double jump (`JumpAerialF` or
 * `JumpAerialB`, `ftcommonjumpaerial.c:73-91`), evaluating both plain DJ ->
 * `FallAerial` and mid-DJ / post-DJ PK Thunder 1 -> 2 interrupts.
 * When `forceForward` is true and `driftLr !== facingDirection`, starts frame 0
 * at `stick_x * lr = -10` (`FTCOMMON_JUMPAERIAL_F_OR_B_RANGE`, `ftcommon.h:60`)
 * to trigger the taller `JumpAerialF` curve while still drifting toward `driftLr`
 * at full stick from frame 1 onward.
 */
function nessSimulateDoubleJump(
  x0: number,
  y0: number,
  facingDirection: 1 | -1,
  driftLr: 1 | 0 | -1,
  targetLr: 1 | -1,
  endDelay: number,
  mode: NessSearchMode,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
  isDone: () => boolean,
  isLedgeReached: () => boolean,
  forceForward = false,
): void {
  if (isDone()) return;
  const stageOnlyInit = isLedgeReached();
  const minTargetY = stageOnlyInit ? 0.0 : -NESS.CLIFFCATCH_Y;
  const targetXInit = stageOnlyInit ? LEDGE_R_X : LEDGE_R_X + NESS.CLIFFCATCH_X;
  const safeTargetXInit = Math.max(targetXInit, HULL_NESS.maxHalfX + 5.0);
  const maxDjPeakY = y0 + 1515.0;
  if (
    maxDjPeakY + NESS.PKT2_MAX_TRAVEL + NESS_PKT2_MAX_POST_RISE <
    minTargetY
  ) {
    return;
  }
  const openAirMarginX = LEDGE_R_X + NESS.CLIFFCATCH_X + 50.0;
  if (Math.abs(x0) > openAirMarginX) {
    const towardSign: 1 | -1 = x0 > 0 ? -1 : 1;
    const djMaxToward =
      driftLr === towardSign ? 2350.0 : driftLr === 0 ? 350.0 : 200.0;
    const djEndToward =
      driftLr === towardSign ? 2350.0 : driftLr === 0 ? 350.0 : -1500.0;
    const minFallY = Math.max(
      DEATH_Y,
      minTargetY - NESS.PKT2_MAX_TRAVEL - NESS_PKT2_MAX_POST_RISE,
    );
    // Case A: interrupt during DJ (`|vx| <= 43` -> `maxHoldDx <= 1150`, `y <= y0 + 1515`).
    let bestReach =
      djMaxToward +
      1150.0 +
      nessMaxPkt2OpenAirHorizReach(maxDjPeakY, minTargetY);
    // Case B: finish DJ (`y <= y0 + 1350`, `vy = -26`) then delay `d` frames in FallAerial.
    let fy = y0 + 1350.0;
    let fvy = -26.0;
    for (let d = 0; d <= NESS_MAX_DELAY_FRAMES; d++) {
      if (fy < minFallY) break;
      const r =
        djEndToward +
        d * NESS.AIR_SPEED_MAX_X +
        500.0 +
        nessMaxPkt2OpenAirHorizReach(fy, minTargetY);
      if (r > bestReach) bestReach = r;
      fvy = applyGravity(fvy, NESS.GRAVITY, NESS.TVEL_BASE);
      fy += fvy;
    }
    if (Math.abs(x0) - bestReach > safeTargetXInit) {
      return;
    }
  }

  const isForward =
    forceForward || driftLr === 0 || driftLr === facingDirection;
  const dyCurve = isForward ? NESS_DJ_F_DY : NESS_DJ_B_DY;
  const dzCurve = isForward ? NESS_DJ_F_DZ : NESS_DJ_B_DZ;
  const stickX = driftLr * STICK_TOWARD;
  const initStickX =
    forceForward && driftLr !== 0 && driftLr !== facingDirection
      ? driftLr * 10
      : stickX;

  let x = x0;
  let y = y0;
  // Frame 0 (`k = 0`): TransN delta is (0, 0), `vel_x` steps via DecMax/Stick/Friction.
  let velX = nessStepAirVx(initStickX * NESS.JUMPAERIAL_VEL_X, initStickX);
  let vx = velX;
  let vy = 0.0;
  x += vx;
  const coll0 = resolveDreamLandUndersideCollision(x0, y0, x, y, HULL_NESS);
  if (coll0.collided) {
    x = coll0.x;
    y = coll0.y;
  }
  const out0 = outcomeThisFrame(
    x0,
    y0,
    x,
    y,
    NESS.CLIFFCATCH_X,
    NESS.CLIFFCATCH_Y,
  );
  if (out0) {
    record(out0, facingTowardStage(x, facingDirection));
    if (isDone()) return;
  }
  if (y < DEATH_Y) return;

  if (mode !== "fast") {
    if (mode === "upper-bound") {
      nessSimulatePkt1UpperBound(
        x,
        y,
        vx,
        targetLr,
        facingDirection,
        endDelay,
        record,
        isDone,
        isLedgeReached,
      );
    } else {
      nessSimulatePkt1Constructive(
        x,
        y,
        vx,
        targetLr,
        facingDirection,
        endDelay,
        mode,
        record,
        isDone,
        isLedgeReached,
      );
    }
    if (isDone()) return;
  }

  // Frames `k = 1..74` (`dyCurve[0..73]`, `dzCurve[0..73]`).
  for (let i = 0; i < dyCurve.length; i++) {
    const prevX = x;
    const prevY = y;
    const dy = dyCurve[i]!;
    const dz = dzCurve[i]! * facingDirection;
    velX = nessStepAirVx(velX, stickX);
    vx = velX + dz;
    vy = dy;
    x += vx;
    y += vy;
    if (prevY < 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      NESS.CLIFFCATCH_X,
      NESS.CLIFFCATCH_Y,
    );
    if (outcome) {
      record(outcome, facingTowardStage(x, facingDirection));
      if (isDone()) return;
    }
    if (prevY >= 0) {
      const coll = resolveDreamLandUndersideCollision(
        prevX,
        prevY,
        x,
        y,
        HULL_NESS,
      );
      if (coll.collided) {
        x = coll.x;
        y = coll.y;
      }
    }
    if (y < DEATH_Y) return;

    const k = i + 1;
    const checkInterrupt =
      mode === "upper-bound" ||
      mode === "fast-fine" ||
      (mode === "dense" && k % 4 === 0) ||
      k === 15 ||
      k === 30 ||
      k === 45 ||
      k === 55 ||
      k === 61 ||
      k === 68;
    if (checkInterrupt) {
      if (mode === "upper-bound") {
        nessSimulatePkt1UpperBound(
          x,
          y,
          vx,
          targetLr,
          facingDirection,
          endDelay,
          record,
          isDone,
          isLedgeReached,
        );
      } else {
        nessSimulatePkt1Constructive(
          x,
          y,
          vx,
          targetLr,
          facingDirection,
          endDelay,
          mode,
          record,
          isDone,
          isLedgeReached,
        );
      }
      if (isDone()) return;
    }
  }

  // Frame 75: enters `FallAerial` with settled `(vx, vy)` -> freefall or delay -> PKT1.
  nessDelayThenPkt(
    x,
    y,
    vx,
    vy,
    targetLr,
    facingDirection,
    endDelay,
    mode,
    record,
    isDone,
    isLedgeReached,
  );
  if (isDone() || mode !== "upper-bound") return;
  nessDelayThenPkt(
    x,
    y,
    vx,
    vy,
    targetLr,
    facingDirection,
    endDelay,
    mode,
    record,
    isDone,
    isLedgeReached,
    0,
  );
  if (isDone()) return;
  nessDelayThenPkt(
    x,
    y,
    vx,
    vy,
    targetLr,
    facingDirection,
    endDelay,
    mode,
    record,
    isDone,
    isLedgeReached,
    targetLr === 1 ? -1 : 1,
  );
}

function nessRunSearchPass(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
  facingDirection: 1 | -1,
  endDelay: number,
  mode: NessSearchMode,
  record: (outcome: Outcome, ledgeLegal: boolean) => void,
  isDone: () => boolean,
  isLedgeReached: () => boolean,
): void {
  const primaryLr: 1 | -1 = x0 < 0 ? 1 : x0 > 0 ? -1 : facingDirection;
  const secondaryLr: 1 | -1 = primaryLr === 1 ? -1 : 1;
  const canCrossUnderStage = y0 < 0 && Math.abs(vx0) > 60 && x0 * vx0 < 0;
  // In `"upper-bound"` mode, every drift branch already enumerates all three
  // cardinal directions `[primaryLr, 0, secondaryLr]`, `FallSpecial` interval
  // arithmetic covers all stick inputs in `[-80, +80]`, and freefall/missed-PKT1
  // check both directions — so a single outer pass covers both stage sides.
  const targetLrs: readonly (1 | -1)[] =
    mode === "upper-bound"
      ? [primaryLr]
      : Math.abs(x0) > LEDGE_R_X + 600 && !canCrossUnderStage
        ? [primaryLr]
        : [primaryLr, secondaryLr];

  for (const targetLr of targetLrs) {
    if (isDone()) break;
    const clearLr: 1 | -1 = targetLr === 1 ? -1 : 1;

    // (1) No-jump path: freefall / delay -> PK Thunder 1 -> 2 (also tried at j=1
    // so j=1 is guaranteed >= j=0).
    const noJumpDrifts: readonly (1 | 0 | -1)[] =
      mode === "upper-bound"
        ? [targetLr, 0, clearLr]
        : y0 < 0 && Math.abs(x0) <= LEDGE_R_X + 400
          ? [targetLr, clearLr]
          : [targetLr];
    for (const driftLr of noJumpDrifts) {
      nessDelayThenPkt(
        x0,
        y0,
        vx0,
        vy0,
        targetLr,
        facingDirection,
        endDelay,
        mode,
        record,
        isDone,
        isLedgeReached,
        driftLr,
      );
      if (isDone()) break;
    }
    if (isDone()) break;

    // (2) Double jump (`JumpAerialF`/`B`) with optional pre-jump delay and
    // underside overhang-clear, plus mid-DJ / post-DJ PK Thunder 1 -> 2.
    if (jumpsRemaining === 1) {
      const apexFrame = vy0 > 0 ? Math.round(vy0 / NESS.GRAVITY) : -1;
      const preDrifts: readonly (1 | 0 | -1)[] =
        mode === "upper-bound" ? [targetLr, 0, clearLr] : [targetLr];
      for (const preDrift of preDrifts) {
        if (isDone()) break;
        let x = x0;
        let y = y0;
        let vx = vx0;
        let vy = vy0;
        for (let pre = 0; pre <= NESS_MAX_PRE_JUMP_DELAY; pre++) {
          if (isDone()) break;
          const minTargetY = isLedgeReached() ? 0.0 : -NESS.CLIFFCATCH_Y;
          if (
            vy <= 0 &&
            y + 1515.0 + NESS.PKT2_MAX_TRAVEL + NESS_PKT2_MAX_POST_RISE <
              minTargetY
          ) {
            break;
          }
          const shouldJump =
            (pre > 0 || preDrift === targetLr) &&
            (mode === "upper-bound" ||
              mode === "fast-fine" ||
              (mode === "dense" && pre % 4 === 0) ||
              pre % NESS_FAST_PRE_JUMP_STEP === 0 ||
              pre === apexFrame);
          if (shouldJump) {
            nessSimulateDoubleJump(
              x,
              y,
              facingDirection,
              targetLr,
              targetLr,
              endDelay,
              mode,
              record,
              isDone,
              isLedgeReached,
            );
            if (isDone()) break;
            // Neutral-threshold (`stick_x * lr = -10`, `ftcommon.h:60`) JumpAerialF
            // when facing away from `targetLr` (peaks ~24 units higher than JumpAerialB).
            if (mode !== "fast" && targetLr !== facingDirection) {
              nessSimulateDoubleJump(
                x,
                y,
                facingDirection,
                targetLr,
                targetLr,
                endDelay,
                mode,
                record,
                isDone,
                isLedgeReached,
                true,
              );
              if (isDone()) break;
            }
            if (mode === "upper-bound") {
              nessSimulateDoubleJump(
                x,
                y,
                facingDirection,
                0,
                targetLr,
                endDelay,
                mode,
                record,
                isDone,
                isLedgeReached,
              );
              if (isDone()) break;
              nessSimulateDoubleJump(
                x,
                y,
                facingDirection,
                clearLr,
                targetLr,
                endDelay,
                mode,
                record,
                isDone,
                isLedgeReached,
              );
              if (isDone()) break;
              if (clearLr !== facingDirection) {
                nessSimulateDoubleJump(
                  x,
                  y,
                  facingDirection,
                  clearLr,
                  targetLr,
                  endDelay,
                  mode,
                  record,
                  isDone,
                  isLedgeReached,
                  true,
                );
                if (isDone()) break;
              }
            } else if (y < 0 && Math.abs(x) <= LEDGE_R_X + 400) {
              nessSimulateDoubleJump(
                x,
                y,
                facingDirection,
                clearLr,
                targetLr,
                endDelay,
                mode,
                record,
                isDone,
                isLedgeReached,
              );
              if (isDone()) break;
            }
          }
          const prevX = x;
          const prevY = y;
          vy = applyGravity(vy, NESS.GRAVITY, NESS.TVEL_BASE);
          vx = nessStepAirVx(vx, preDrift * STICK_TOWARD);
          x += vx;
          y += vy;
          if (prevY < 0) {
            const coll = resolveDreamLandUndersideCollision(
              prevX,
              prevY,
              x,
              y,
              HULL_NESS,
            );
            if (coll.collided) {
              x = coll.x;
              y = coll.y;
            }
          }
          const fallOutcome = outcomeThisFrame(
            prevX,
            prevY,
            x,
            y,
            NESS.CLIFFCATCH_X,
            NESS.CLIFFCATCH_Y,
          );
          if (fallOutcome) {
            record(fallOutcome, facingTowardStage(x, facingDirection));
            break;
          }
          if (prevY >= 0) {
            const coll = resolveDreamLandUndersideCollision(
              prevX,
              prevY,
              x,
              y,
              HULL_NESS,
            );
            if (coll.collided) {
              x = coll.x;
              y = coll.y;
            }
          }
          if (y < DEATH_Y) break;
          if (
            mode !== "upper-bound" &&
            vy <= 0 &&
            vx * targetLr <= STICK_TOWARD * NESS.JUMPAERIAL_VEL_X &&
            (y > 0 || Math.abs(x) > LEDGE_R_X + 400)
          ) {
            break;
          }
        }
      }
    }
  }
}

function nessRecoveryVerdict(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  jumpsRemaining: number,
  facingDirection: 1 | -1,
  isJp: boolean,
): RecoveryVerdict {
  const endDelay = isJp ? NESS.PKT_END_DELAY_JP : NESS.PKT_END_DELAY_US;

  // Tier 1A: Fast constructive witness search (coarse delay/DJ-interrupt stride).
  // Proves clear `reaches-stage` states in <1 ms; never emits `dead` or
  // `dead-if-ledge-occupied` on its own.
  let cStage = false;
  let cLedgeLegal = false;
  const recordConstructive = (outcome: Outcome, ledgeLegal: boolean): void => {
    if (outcome === "stage" || outcome === "both") cStage = true;
    if ((outcome === "ledge" || outcome === "both") && ledgeLegal) {
      cLedgeLegal = true;
    }
  };
  const isConstructiveLedge = (): boolean => cLedgeLegal;
  nessRunSearchPass(
    x0,
    y0,
    vx0,
    vy0,
    jumpsRemaining,
    facingDirection,
    endDelay,
    "fast",
    recordConstructive,
    () => cStage,
    isConstructiveLedge,
  );
  if (cStage) return "reaches-stage";

  // Tier 1B: 1-frame timing refinement with the fast templates (no bucket dedupe)
  // rescues timing-sensitive stage recoveries (e.g. exact delay frames) in a few ms
  // before running the heavier upper-bound and dense-template passes.
  nessRunSearchPass(
    x0,
    y0,
    vx0,
    vy0,
    jumpsRemaining,
    facingDirection,
    endDelay,
    "fast-fine",
    recordConstructive,
    () => cStage,
    isConstructiveLedge,
  );
  if (cStage) return "reaches-stage";

  // Tier 2A: Sound upper-bound proof (1-frame delay, 1-frame pre-jump, all 75
  // DJ-interrupt frames, full 160-frame Hold, 1-degree launch sweep gated only
  // by mathematically proven Schur / minY / flat-ceiling necessary conditions).
  let ubStage = false;
  let ubLedgeAny = false;
  const recordUb = (outcome: Outcome): void => {
    if (outcome === "stage" || outcome === "both") ubStage = true;
    if (outcome === "ledge" || outcome === "both") ubLedgeAny = true;
  };
  nessRunSearchPass(
    x0,
    y0,
    vx0,
    vy0,
    jumpsRemaining,
    facingDirection,
    endDelay,
    "upper-bound",
    recordUb,
    () => ubStage,
    () => ubLedgeAny,
  );

  // Mathematically proven impossible to reach either stage or ledge.
  if (!ubStage && !ubLedgeAny) return "dead";
  // Stage mathematically proven impossible, and Tier 1 already witnessed a
  // legal-facing ledge grab.
  if (!ubStage && cLedgeLegal) return "dead-if-ledge-occupied";

  // Tier 2B: Dense 1-frame constructive search with both loop orientations and
  // no angle/frame deduplication. Resolves borderline recoveries with real
  // stick paths; falls back to `not-implemented` if neither witnessed nor proved.
  nessRunSearchPass(
    x0,
    y0,
    vx0,
    vy0,
    jumpsRemaining,
    facingDirection,
    endDelay,
    "dense",
    recordConstructive,
    () => cStage || (!ubStage && cLedgeLegal),
    isConstructiveLedge,
  );

  if (cStage) return "reaches-stage";
  if (!ubStage && cLedgeLegal) return "dead-if-ledge-occupied";
  return "not-implemented";
}

// ---------------------------------------------------------------------------
// Character dispatch (NA/US character IDs, plus their JP region-variant IDs -- see below)
// ---------------------------------------------------------------------------

const CHAR_MARIO = 0x00;
const CHAR_FOX = 0x01;
const CHAR_DONKEY_KONG = 0x02;
const CHAR_SAMUS = 0x03;
const CHAR_LUIGI = 0x04;
const CHAR_LINK = 0x05;
const CHAR_YOSHI = 0x06;
const CHAR_FALCON = 0x07;
const CHAR_KIRBY = 0x08;
const CHAR_PIKACHU = 0x09;
const CHAR_JIGGLYPUFF = 0x0a;
const CHAR_NESS = 0x0b;

/**
 * JP region-variant IDs for the supported characters (per rmgr-ts's CharacterId table).
 */
const CHAR_MARIO_JP = 0x2a;
const CHAR_LUIGI_JP = 0x2b;
const CHAR_FALCON_JP = 0x28;
const CHAR_KIRBY_JP = 0x30;
const CHAR_FOX_JP = 0x29;
const CHAR_DONKEY_KONG_JP = 0x2c;
const CHAR_SAMUS_JP = 0x24;
const CHAR_LINK_JP = 0x27;
const CHAR_YOSHI_JP = 0x31;
const CHAR_PIKACHU_JP = 0x32;
const CHAR_JIGGLYPUFF_JP = 0x2e;
const CHAR_NESS_JP = 0x25;

export const SUPPORTED_CHARACTERS = new Set([
  CHAR_MARIO,
  CHAR_FOX,
  CHAR_DONKEY_KONG,
  CHAR_SAMUS,
  CHAR_LUIGI,
  CHAR_LINK,
  CHAR_YOSHI,
  CHAR_PIKACHU,
  CHAR_JIGGLYPUFF,
  CHAR_FALCON,
  CHAR_KIRBY,
  CHAR_NESS,
  // JP variants -- Fox, Samus, Pikachu, Jigglypuff, and Ness are region-independent for
  // recovery physics; Kirby's only region-gated field is cosmetic model size (SpecialAirHi
  // overrides scale to 0.8 in both regions). Mario, Luigi, DK, Link, Falcon, and Yoshi have
  // real recovery-relevant physics differences and dispatch to region-specific attrs objects.
  CHAR_MARIO_JP,
  CHAR_FOX_JP,
  CHAR_DONKEY_KONG_JP,
  CHAR_SAMUS_JP,
  CHAR_LUIGI_JP,
  CHAR_LINK_JP,
  CHAR_YOSHI_JP,
  CHAR_PIKACHU_JP,
  CHAR_JIGGLYPUFF_JP,
  CHAR_FALCON_JP,
  CHAR_KIRBY_JP,
  CHAR_NESS_JP,
]);

export const ACTION_STATE_JUMP_AERIAL_F = 0x018;
export const ACTION_STATE_JUMP_AERIAL_B = 0x019;
export const ACTION_STATE_PIKACHU_SPECIAL_AIR_HI = 0x0ec;
export const ACTION_STATE_PIKACHU_SPECIAL_AIR_HI_END = 0x0ed;

// Per-character committed aerial Up-B states (identical in US and JP per
// ssb-decomp-re `src/ft/ftchar/` and `@hopskipnfall/rmgr` lookups). Once a fighter
// enters any of these states, Up-B has already launched/committed (`ProcInterrupt`
// is NULL or steering-only, `jumps_used = jumps_max`, transitions directly into
// `FallSpecial`), so simulating a fresh jump + delay + Up-B from scratch is
// physically impossible. Pre-launch windup/charge states (Pikachu 0x0eb
// SpecialAirHiStart, Fox 0x0e4 SpecialAirHiStart / 0x0e6 SpecialAirHiHold) are
// left ungated, as are Yoshi (0x0df Egg Throw) and Jigglypuff (0x0e9 Sing)
// which are not recovery Up-Bs. For Ness, SpecialAirHiStart (0x0e8) and
// SpecialAirHiHold (0x0e9) are also committed because `ProcInterrupt` is NULL
// (locking out double jump), `0x0e9` overwrites `jumps_used = jumps_max`, and
// PKT1's in-flight position/elapsed startup frames are unobservable in StateFrame.
export const ACTION_STATE_MARIO_SPECIAL_HI = 0x0e1;
export const ACTION_STATE_MARIO_SPECIAL_AIR_HI = 0x0e2;
export const ACTION_STATE_MARIO_SPECIAL_AIR_LW = 0x0e4;
export const ACTION_STATE_FOX_SPECIAL_AIR_HI = 0x0e8;
export const ACTION_STATE_FOX_SPECIAL_AIR_HI_END = 0x0ea;
export const ACTION_STATE_FOX_SPECIAL_AIR_HI_BOUND = 0x0eb;
export const ACTION_STATE_DK_SPECIAL_AIR_HI = 0x0e7;
export const ACTION_STATE_SAMUS_SPECIAL_AIR_HI = 0x0e4;
export const ACTION_STATE_LINK_SPECIAL_AIR_HI = 0x0e4;
export const ACTION_STATE_FALCON_SPECIAL_AIR_HI = 0x0ee;
export const ACTION_STATE_KIRBY_SPECIAL_AIR_HI = 0x102;
export const ACTION_STATE_KIRBY_SPECIAL_AIR_HI_FALL = 0x103;
export const ACTION_STATE_NESS_SPECIAL_AIR_HI_START = 0x0e8;
export const ACTION_STATE_NESS_SPECIAL_AIR_HI_HOLD = 0x0e9;
export const ACTION_STATE_NESS_SPECIAL_AIR_HI_END = 0x0ea;
export const ACTION_STATE_NESS_SPECIAL_AIR_HI_BOUND = 0x0eb;
export const ACTION_STATE_NESS_SPECIAL_AIR_HI_JIBAKU = 0x0ec;

/**
 * Returns true if `actionStateId` is a committed aerial Up-B state for
 * `characterId` (US or JP) where the fighter can no longer jump, delay, or
 * initiate a fresh recovery Up-B.
 */
export function isCommittedSpecialAirHiState(
  characterId: number,
  actionStateId: number,
): boolean {
  switch (characterId) {
    case CHAR_MARIO:
    case CHAR_MARIO_JP:
    case CHAR_LUIGI:
    case CHAR_LUIGI_JP:
      // Grounded Super Jump Punch (`0x0e1`) stays in `0x0e1` after leaving the
      // stage floor (`ftmariospecialhi.c`), with identical committed Up-B
      // transition into `FallSpecial`.
      return (
        actionStateId === ACTION_STATE_MARIO_SPECIAL_HI ||
        actionStateId === ACTION_STATE_MARIO_SPECIAL_AIR_HI
      );
    case CHAR_PIKACHU:
    case CHAR_PIKACHU_JP:
      return (
        actionStateId === ACTION_STATE_PIKACHU_SPECIAL_AIR_HI ||
        actionStateId === ACTION_STATE_PIKACHU_SPECIAL_AIR_HI_END
      );
    case CHAR_FOX:
    case CHAR_FOX_JP:
      return (
        actionStateId === ACTION_STATE_FOX_SPECIAL_AIR_HI ||
        actionStateId === ACTION_STATE_FOX_SPECIAL_AIR_HI_END ||
        actionStateId === ACTION_STATE_FOX_SPECIAL_AIR_HI_BOUND
      );
    case CHAR_DONKEY_KONG:
    case CHAR_DONKEY_KONG_JP:
      return actionStateId === ACTION_STATE_DK_SPECIAL_AIR_HI;
    case CHAR_SAMUS:
    case CHAR_SAMUS_JP:
      return actionStateId === ACTION_STATE_SAMUS_SPECIAL_AIR_HI;
    case CHAR_LINK:
    case CHAR_LINK_JP:
      return actionStateId === ACTION_STATE_LINK_SPECIAL_AIR_HI;
    case CHAR_FALCON:
    case CHAR_FALCON_JP:
      return actionStateId === ACTION_STATE_FALCON_SPECIAL_AIR_HI;
    case CHAR_KIRBY:
    case CHAR_KIRBY_JP:
      return (
        actionStateId === ACTION_STATE_KIRBY_SPECIAL_AIR_HI ||
        actionStateId === ACTION_STATE_KIRBY_SPECIAL_AIR_HI_FALL
      );
    case CHAR_NESS:
    case CHAR_NESS_JP:
      return (
        actionStateId === ACTION_STATE_NESS_SPECIAL_AIR_HI_START ||
        actionStateId === ACTION_STATE_NESS_SPECIAL_AIR_HI_HOLD ||
        actionStateId === ACTION_STATE_NESS_SPECIAL_AIR_HI_END ||
        actionStateId === ACTION_STATE_NESS_SPECIAL_AIR_HI_BOUND ||
        actionStateId === ACTION_STATE_NESS_SPECIAL_AIR_HI_JIBAKU
      );
    default:
      return false;
  }
}

/**
 * Returns true if `actionStateId` is a committed aerial Down-B state where the
 * fighter cannot interrupt into jump, Up-B, or a fresh Down-B until the move
 * ends (`ProcInterrupt = NULL`). Currently covers Mario and Luigi's aerial
 * Tornado (`SpecialAirLw`, `0x0e4`, 82 frames in `ftmariospeciallw.c`).
 */
export function isCommittedSpecialAirLwState(
  characterId: number,
  actionStateId: number,
): boolean {
  switch (characterId) {
    case CHAR_MARIO:
    case CHAR_MARIO_JP:
    case CHAR_LUIGI:
    case CHAR_LUIGI_JP:
      return actionStateId === ACTION_STATE_MARIO_SPECIAL_AIR_LW;
    default:
      return false;
  }
}

// Fast dead-rejection for Pikachu (a precomputed offline boundary table) was removed
// 2026-09-25: it was built against the pre-relaxation physics (see checkLandsOnMainFloor's own
// doc comment) and started producing false "dead" rejections once that relaxed. See
// classify()'s CHAR_PIKACHU case for the current (always-run-the-real-search) behavior.

function classifyImpl(
  characterId: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  jumpsRemaining: number,
  actionStateId: number,
  facingDirection: 1 | -1,
  platforms: boolean,
): RecoveryVerdict | null {
  if (
    isCommittedSpecialAirHiState(characterId, actionStateId) ||
    isCommittedSpecialAirLwState(characterId, actionStateId)
  ) {
    return null;
  }

  switch (characterId) {
    case CHAR_MARIO:
    case CHAR_MARIO_JP:
      // Super Jump Punch turns Mario around via `ftParamSetStickLR` when `flag2`
      // fires (`ftmariospecialhi.c:50-62`), so recovery is facing-independent.
      if (jumpsRemaining > 1) return null;
      return toRecoveryVerdict(
        marioRecoveryOutcomes(
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          characterId === CHAR_MARIO_JP ? MARIO_JP : MARIO,
        ),
      );
    case CHAR_LUIGI:
    case CHAR_LUIGI_JP:
      // Super Jump Punch turns Luigi around via `ftParamSetStickLR` when `flag2`
      // fires (`ftmariospecialhi.c:50-62`), so recovery is facing-independent.
      if (jumpsRemaining > 1) return null;
      return toRecoveryVerdict(
        marioRecoveryOutcomes(
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          characterId === CHAR_LUIGI_JP ? LUIGI_JP : LUIGI,
        ),
      );
    case CHAR_LINK:
    case CHAR_LINK_JP: {
      if (jumpsRemaining > 1) return null;
      const verdict = toRecoveryVerdict(
        linkRecoveryOutcomes(
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          characterId === CHAR_LINK_JP ? LINK_JP : LINK,
        ),
      );
      // Link CAN technically turn around via neutral-B, but it's so slow (and his recovery
      // already so weak) that it's never actually useful -- treated as if he can't. Vanilla SSB64
      // characters can't grab the ledge facing away from the stage at all, so facing away
      // downgrades a ledge-only verdict to dead; reaching the stage outright doesn't require any
      // particular facing (no ledge grab involved), so that's untouched either way.
      if (
        !facingTowardStage(x, facingDirection) &&
        verdict === "dead-if-ledge-occupied"
      ) {
        return "dead";
      }
      return verdict;
    }
    case CHAR_PIKACHU:
    case CHAR_PIKACHU_JP:
      // Quick Attack's aim is a free choice, independent of the character's current facing --
      // Pikachu can turn around with it. Facing direction never changes the result.
      if (jumpsRemaining > 1) return null;
      // No fast-dead-rejection table anymore - see the removed fastRejectPikachuDead's git history
      // (deleted 2026-09-25): it was precomputed offline against the pre-relaxation physics (see
      // checkLandsOnMainFloor's own doc comment), and Quick Attack's own thrust can now cover far
      // more ground than that table assumed, making its "beyond this |x|, always dead" premise
      // false. A regenerated table could restore this optimization.
      return toRecoveryVerdict(
        pikachuRecoveryOutcomes(x, y, vx, vy, jumpsRemaining),
      );
    case CHAR_SAMUS:
    case CHAR_SAMUS_JP: {
      if (jumpsRemaining > 1) return null;
      const verdict = toRecoveryVerdict(
        samusRecoveryOutcomes(x, y, vx, vy, jumpsRemaining),
      );
      // Samus CAN turn around using Charge Shot, but modeling that combined maneuver isn't worth
      // it right now -- not-implemented while facing away, except a verdict that's already dead
      // facing the (more favorable) stage-facing direction can't somehow become survivable facing
      // the wrong way, so that stays dead rather than becoming a false "we don't know."
      if (!facingTowardStage(x, facingDirection) && verdict !== "dead") {
        return "not-implemented";
      }
      return verdict;
    }
    case CHAR_DONKEY_KONG:
    case CHAR_DONKEY_KONG_JP: {
      if (jumpsRemaining > 1) return null;
      const verdict = toRecoveryVerdict(
        dkRecoveryOutcomes(
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          characterId === CHAR_DONKEY_KONG_JP
            ? DK_JP_SPINNINGKONG_AIR_VEL_Y
            : DK.SPINNINGKONG_AIR_VEL_Y,
        ),
      );
      // DK can't use up-B (Spinning Kong) to turn around, but CAN turn around with neutral-B --
      // same "not worth modeling this combined maneuver right now" treatment as Samus.
      if (!facingTowardStage(x, facingDirection) && verdict !== "dead") {
        return "not-implemented";
      }
      return verdict;
    }
    case CHAR_FOX:
    case CHAR_FOX_JP:
      // Firefox's dash direction is a free choice, independent of facing, same as Pikachu's Quick
      // Attack -- Fox can turn around with it. Facing direction never changes the result.
      if (jumpsRemaining > 1) return null;
      return toRecoveryVerdict(
        foxRecoveryOutcomes(x, y, vx, vy, jumpsRemaining),
      );
    case CHAR_YOSHI:
    case CHAR_YOSHI_JP:
      // Yoshi's second jump is root-motion driven (ftPhysicsGetAirVelTransN), not the
      // closed-form jump formula every other character uses - jumpsRemaining === 1 is modeled
      // via the decomp-decoded 70-frame animation curve instead (YOSHI_DOUBLE_JUMP_DY_CURVE),
      // see noUpBRecoveryOutcomes. The real gate is the ACTION STATE, not the jump count: refuse
      // to classify while still inside the root-motion ramp itself (actionStateId at
      // JumpAerialF/JumpAerialB, 0x018/0x019), regardless of jumpsRemaining, since the recorded
      // vy may still be an unsettled animation-driven transient - only trustworthy once settled
      // into ordinary Fall/FallAerial physics. Jigglypuff is unaffected (separate, formula-based
      // jump function) and still supports 0/1 below. Facing direction never changes the result
      // for either -- both can turn around using their double jump itself.
      if (
        actionStateId === ACTION_STATE_JUMP_AERIAL_F ||
        actionStateId === ACTION_STATE_JUMP_AERIAL_B
      )
        return null;
      if (jumpsRemaining > 1) return null;
      return toRecoveryVerdict(
        noUpBRecoveryOutcomes(
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          characterId === CHAR_YOSHI_JP ? YOSHI_ATTR_JP : YOSHI_ATTR,
        ),
      );
    case CHAR_JIGGLYPUFF:
    case CHAR_JIGGLYPUFF_JP:
      if (jumpsRemaining > 1) return null;
      return toRecoveryVerdict(
        noUpBRecoveryOutcomes(x, y, vx, vy, jumpsRemaining, JIGGLYPUFF_ATTR),
      );
    case CHAR_FALCON:
    case CHAR_FALCON_JP: {
      // Delay + jump search, plus 0/+30 deg aerial Falcon Punch -> Dive (available at both
      // j=1 and j=0), using the decomp-decoded 1661_FTCaptainAnimFalconDiveEnd2.c joint1
      // (TransN) curve. Facing-independent -- confirmed against source.
      if (jumpsRemaining > 1) return null;
      const outcomes = falconRecoveryOutcomes(
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
        characterId === CHAR_FALCON_JP ? FALCON_JP : FALCON,
      );
      // Keep dead classification gated until underside cliff-wall collision lands for
      // Captain Falcon (without it, cliff wall-riding recoveries clip into Dream Land
      // and look dead).
      if (!outcomes.canReachStage && !outcomes.canReachLedge) {
        return "not-implemented";
      }
      return toRecoveryVerdict(outcomes);
    }
    case CHAR_KIRBY:
    case CHAR_KIRBY_JP: {
      // Delay search + plain freefall using the decomp-decoded 1418_FTKirbyAnimFinalCutter.c
      // joint1 (TransN) curve and constant-velocity SpecialAirHiFall.
      if (jumpsRemaining > 1) return null;
      const verdict = toRecoveryVerdict(
        kirbyRecoveryOutcomes(x, y, vx, vy, jumpsRemaining),
      );
      // JumpAerialF5 turns Kirby around (`ftcommonjumpaerial.c:244-250`), so j=1 is
      // facing-independent. At j=0, Final Cutter cannot turn Kirby around
      // (`ftcommonspecialair.c:161-188`) and its TransN track is purely vertical (TRAX/TRAZ=0),
      // so reaching the stage floor or being dead is facing-independent, whereas grabbing the
      // ledge while facing away would require a Neutral-B turnaround (not modeled, same as
      // Samus and DK).
      if (
        jumpsRemaining === 0 &&
        !facingTowardStage(x, facingDirection) &&
        verdict === "dead-if-ledge-occupied"
      ) {
        return "not-implemented";
      }
      return verdict;
    }
    case CHAR_NESS:
    case CHAR_NESS_JP:
      // Like Yoshi, Ness's double jump (`JumpAerialF`/`JumpAerialB`, 0x018/0x019)
      // is TransN root-motion driven (`ftNessJumpAerialProcPhysics`), so gate
      // mid-double-jump frames where StateFrame velocity is transient.
      if (
        actionStateId === ACTION_STATE_JUMP_AERIAL_F ||
        actionStateId === ACTION_STATE_JUMP_AERIAL_B
      ) {
        return null;
      }
      if (jumpsRemaining > 1) return null;
      nessPkt1Platforms = platforms;
      return nessRecoveryVerdict(
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
        facingDirection,
        characterId === CHAR_NESS_JP,
      );
    default:
      return null;
  }
}

/**
 * Per-call profiling record for a single `classify()` invocation -- character, every input, the
 * result, and how long the call took. Populated only while `startClassifyProfiling()` is active;
 * see that function's own doc comment for why this exists and how to use it.
 */
export interface ClassifyCallRecord {
  characterId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  jumpsRemaining: number;
  actionStateId: number;
  facingDirection: 1 | -1;
  verdict: RecoveryVerdict | null;
  durationMs: number;
}

let classifyProfilingLog: ClassifyCallRecord[] | null = null;

/**
 * Starts recording every `classify()` call (inputs, result, wall-clock duration) into an
 * in-memory log, for profiling where the recovery classifier's latency actually goes across a
 * real corpus -- see scripts/classifyLatencyProfile.mts, which drives this. A thin wrapper around
 * classifyImpl (the actual physics dispatch, unchanged) so normal production use (profiling never
 * started) pays only one extra `if` per call -- negligible next to the search costs being
 * measured (Pikachu's nested search alone has been measured up to ~2s for a single call).
 */
export function startClassifyProfiling(): void {
  classifyProfilingLog = [];
}

/** Stops recording and returns everything collected since the last `startClassifyProfiling()`. */
export function stopClassifyProfiling(): ClassifyCallRecord[] {
  const log = classifyProfilingLog ?? [];
  classifyProfilingLog = null;
  return log;
}

export function classify(
  characterId: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  jumpsRemaining: number,
  actionStateId: number,
  facingDirection: 1 | -1,
  /** False on stages without Dream Land's platforms (omega stages). */
  platforms = true,
): RecoveryVerdict | null {
  if (classifyProfilingLog === null) {
    return classifyImpl(
      characterId,
      x,
      y,
      vx,
      vy,
      jumpsRemaining,
      actionStateId,
      facingDirection,
      platforms,
    );
  }
  const start = performance.now();
  const verdict = classifyImpl(
    characterId,
    x,
    y,
    vx,
    vy,
    jumpsRemaining,
    actionStateId,
    facingDirection,
    platforms,
  );
  const durationMs = performance.now() - start;
  classifyProfilingLog.push({
    characterId,
    x,
    y,
    vx,
    vy,
    jumpsRemaining,
    actionStateId,
    facingDirection,
    verdict,
    durationMs,
  });
  return verdict;
}

export const CHARACTER_NAME: Record<number, string> = {
  [CHAR_MARIO]: "Mario",
  [CHAR_FOX]: "Fox",
  [CHAR_DONKEY_KONG]: "Donkey Kong",
  [CHAR_SAMUS]: "Samus",
  [CHAR_LUIGI]: "Luigi",
  [CHAR_LINK]: "Link",
  [CHAR_YOSHI]: "Yoshi",
  [CHAR_FALCON]: "Captain Falcon",
  [CHAR_KIRBY]: "Kirby",
  [CHAR_PIKACHU]: "Pikachu",
  [CHAR_JIGGLYPUFF]: "Jigglypuff",
  [CHAR_NESS]: "Ness",
  [CHAR_MARIO_JP]: "Mario (JP)",
  [CHAR_FOX_JP]: "Fox (JP)",
  [CHAR_DONKEY_KONG_JP]: "Donkey Kong (JP)",
  [CHAR_SAMUS_JP]: "Samus (JP)",
  [CHAR_LUIGI_JP]: "Luigi (JP)",
  [CHAR_LINK_JP]: "Link (JP)",
  [CHAR_YOSHI_JP]: "Yoshi (JP)",
  [CHAR_FALCON_JP]: "Captain Falcon (JP)",
  [CHAR_KIRBY_JP]: "Kirby (JP)",
  [CHAR_PIKACHU_JP]: "Pikachu (JP)",
  [CHAR_JIGGLYPUFF_JP]: "Jigglypuff (JP)",
  [CHAR_NESS_JP]: "Ness (JP)",
};
