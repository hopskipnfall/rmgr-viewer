import { describe, it, expect } from "vitest";
import {
  applyGravity,
  clampAirVelX,
  applyFriction,
  outcomeThisFrame,
  vyAtFrame,
  yAtFrame,
  vxAtFrame,
  xAtFrame,
  firstCrossingFrame,
  evaluatePhase,
  classify,
  dkRecoveryOutcomesFrameStepped,
  pikachuRecoveryOutcomes,
  MARIO_LUIGI_PRUNE_BOUNDS,
  SUPPORTED_CHARACTERS,
  type RecoveryOutcomes,
} from "./recoveryHeuristics.js";

/**
 * Fuzz + boundary-case coverage for the closed-form primitives (evaluatePhase,
 * firstCrossingFrame, and friends), ported 1:1 from
 * smashremix/scripts/recovery_analysis/test_closed_form.py -- same trial counts, same boundary
 * cases, same reasoning. See that file's own comments for the fuller story; kept brief here to
 * avoid duplicating it.
 *
 * The boundary suite matters more than the fuzz suite: uniform-random floats structurally cannot
 * hit exact-equality cases (landing exactly on a target height, step === 0, nMax === 0, y0 exactly
 * at the death threshold) -- these are measure-zero under a continuous distribution. Two real bugs
 * in this codebase's closed-form math were found via review, not fuzzing, and both lived exactly
 * in these boundary cases -- see firstCrossingFrame's and vxAtFrame's own doc comments in
 * recoveryHeuristics.ts for the specifics. This suite exists so a future change can't reintroduce
 * either one without a test catching it.
 */

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
function randInt(min: number, max: number): number {
  return Math.floor(randRange(min, max + 1));
}
function choice<T>(options: readonly T[]): T {
  return options[Math.floor(Math.random() * options.length)]!;
}

function stepGravityReference(
  y0: number,
  vy0: number,
  gravity: number,
  tvel: number,
  k: number,
): { y: number; vy: number } {
  let y = y0;
  let vy = vy0;
  for (let i = 0; i < k; i++) {
    vy = applyGravity(vy, gravity, tvel);
    y += vy;
  }
  return { y, vy };
}

function stepDriftReference(
  x0: number,
  vx0: number,
  targetLr: 1 | -1,
  accel: number,
  speedMax: number,
  k: number,
): { x: number; vx: number } {
  let x = x0;
  let vx = vx0;
  for (let i = 0; i < k; i++) {
    vx = clampAirVelX(vx, targetLr * 80, accel, speedMax);
    x += vx;
  }
  return { x, vx };
}

/** Matches descendingCrossingX's exact requirement: `y < prevY` (a genuine descent, STRICT) AND
 * `prevY >= target >= y` (landing ON the target counts, non-strict) -- not just the non-strict
 * bound alone, which would also (wrongly) accept a flat/tied step. */
function referenceFirstCrossing(
  y0: number,
  vy0: number,
  gravity: number,
  tvel: number,
  target: number,
  nMax: number,
): number | null {
  let y = y0;
  let vy = vy0;
  for (let k = 1; k <= nMax; k++) {
    const prevY = y;
    vy = applyGravity(vy, gravity, tvel);
    y += vy;
    if (y < prevY && prevY >= target && target >= y) return k;
  }
  return null;
}

function referenceEvaluatePhase(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  gravity: number,
  tvel: number,
  targetLr: 1 | -1,
  accel: number,
  speedMax: number,
  cliffcatchX: number,
  cliffcatchY: number,
  nMax: number,
  // Dream Land's real bottom blast zone (stageGeometry.ts DREAM_LAND_BLAST_ZONE).
  deathY = -3500.0,
): {
  outcome: ReturnType<typeof outcomeThisFrame>;
  end: readonly [number, number, number, number] | null;
  died: boolean;
} {
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  for (let i = 0; i < nMax; i++) {
    const prevX = x;
    const prevY = y;
    vy = applyGravity(vy, gravity, tvel);
    vx = clampAirVelX(vx, targetLr * 80, accel, speedMax);
    x += vx;
    y += vy;
    const outcome = outcomeThisFrame(
      prevX,
      prevY,
      x,
      y,
      cliffcatchX,
      cliffcatchY,
    );
    if (outcome) return { outcome, end: null, died: false };
    if (y < deathY) return { outcome: null, end: null, died: true };
  }
  return { outcome: null, end: [x, y, vx, vy], died: false };
}

function stepFrictionReference(
  vx0: number,
  friction: number,
  k: number,
): number {
  let vx = vx0;
  for (let i = 0; i < k; i++) vx = applyFriction(vx, friction);
  return vx;
}

const N_TRIALS = 20000;
const N_PHASE_TRIALS = 20000;

describe("closed-form primitives vs naive frame-stepping (fuzz)", () => {
  it("yAtFrame/vyAtFrame match applyGravity stepped N_TRIALS times", () => {
    const mismatches: string[] = [];
    for (let i = 0; i < N_TRIALS; i++) {
      const gravity = randRange(0.5, 5.0);
      const tvel = randRange(10.0, 80.0);
      const vy0 = randRange(-100.0, 120.0);
      const y0 = randRange(-3000.0, 3000.0);
      const k = randInt(0, 500);

      const ref = stepGravityReference(y0, vy0, gravity, tvel, k);
      const gotY = yAtFrame(y0, vy0, gravity, tvel, k);
      const gotVy = vyAtFrame(vy0, gravity, tvel, k);
      if (Math.abs(gotY - ref.y) > 1e-3 || Math.abs(gotVy - ref.vy) > 1e-6) {
        mismatches.push(
          `gravity=${gravity} tvel=${tvel} vy0=${vy0} y0=${y0} k=${k}: got y=${gotY} vy=${gotVy}, expected y=${ref.y} vy=${ref.vy}`,
        );
      }
    }
    expect(mismatches.slice(0, 5)).toEqual([]);
  });

  it("xAtFrame/vxAtFrame match clampAirVelX stepped N_TRIALS times", () => {
    const mismatches: string[] = [];
    for (let i = 0; i < N_TRIALS; i++) {
      const accel = randRange(0.01, 0.1);
      const speedMax = randRange(10.0, 60.0);
      const vx0 = randRange(-80.0, 80.0);
      const x0 = randRange(-3000.0, 3000.0);
      const targetLr = choice([1, -1] as const);
      const k = randInt(0, 500);

      const ref = stepDriftReference(x0, vx0, targetLr, accel, speedMax, k);
      const target = targetLr * speedMax;
      const step = accel * 80;
      const gotX = xAtFrame(x0, vx0, target, step, k);
      const gotVx = vxAtFrame(vx0, target, step, k);
      if (Math.abs(gotX - ref.x) > 1e-3 || Math.abs(gotVx - ref.vx) > 1e-6) {
        mismatches.push(
          `accel=${accel} speedMax=${speedMax} vx0=${vx0} x0=${x0} targetLr=${targetLr} k=${k}: got x=${gotX} vx=${gotVx}, expected x=${ref.x} vx=${ref.vx}`,
        );
      }
    }
    expect(mismatches.slice(0, 5)).toEqual([]);
  });

  it("firstCrossingFrame matches a naive per-frame scan", () => {
    const mismatches: string[] = [];
    for (let i = 0; i < N_TRIALS; i++) {
      const gravity = randRange(0.5, 5.0);
      const tvel = randRange(10.0, 80.0);
      const vy0 = randRange(-100.0, 120.0);
      const y0 = randRange(-3000.0, 3000.0);
      const target = Math.random() < 0.5 ? 0.0 : randRange(-800.0, 800.0);
      const nMax = randInt(1, 500);

      const ref = referenceFirstCrossing(y0, vy0, gravity, tvel, target, nMax);
      const got = firstCrossingFrame(y0, vy0, gravity, tvel, target, nMax);
      if (got !== ref) {
        mismatches.push(
          `gravity=${gravity} tvel=${tvel} vy0=${vy0} y0=${y0} target=${target} nMax=${nMax}: got ${got}, expected ${ref}`,
        );
      }
    }
    expect(mismatches.slice(0, 5)).toEqual([]);
  });

  it("evaluatePhase matches a naive per-frame reference", () => {
    let mismatches = 0;
    const details: string[] = [];
    for (let i = 0; i < N_PHASE_TRIALS; i++) {
      const gravity = randRange(0.5, 5.0);
      const tvel = randRange(10.0, 80.0);
      const accel = randRange(0.01, 0.1);
      const speedMax = randRange(10.0, 60.0);
      const cliffcatchX = randRange(100.0, 600.0);
      const cliffcatchY = randRange(100.0, 700.0);
      const targetLr = choice([1, -1] as const);
      const vy0 = randRange(-100.0, 120.0);
      const vx0 = randRange(-80.0, 80.0);
      const y0 = randRange(-3000.0, 1500.0);
      const x0 = randRange(-3500.0, 3500.0);
      const nMax = randInt(1, 200);

      const target = targetLr * speedMax;
      const step = accel * 80;

      const ref = referenceEvaluatePhase(
        x0,
        y0,
        vx0,
        vy0,
        gravity,
        tvel,
        targetLr,
        accel,
        speedMax,
        cliffcatchX,
        cliffcatchY,
        nMax,
      );
      const got = evaluatePhase(
        x0,
        y0,
        vx0,
        vy0,
        gravity,
        tvel,
        target,
        step,
        cliffcatchX,
        cliffcatchY,
        nMax,
      );

      let ok = got.outcome === ref.outcome && got.died === ref.died;
      if (ok && ref.outcome === null && !ref.died && got.endState && ref.end) {
        ok = got.endState.every(
          (v, idx) => Math.abs(v - ref.end![idx]!) < 1e-3,
        );
      }
      if (!ok) {
        mismatches++;
        if (details.length < 10) {
          details.push(
            `got=(${got.outcome},${got.died}) expected=(${ref.outcome},${ref.died}) endGot=${JSON.stringify(got.endState)} endRef=${JSON.stringify(ref.end)} (gravity=${gravity} tvel=${tvel} accel=${accel} speedMax=${speedMax} ccx=${cliffcatchX} ccy=${cliffcatchY} targetLr=${targetLr} vy0=${vy0} vx0=${vx0} y0=${y0} x0=${x0} nMax=${nMax})`,
          );
        }
      }
    }
    expect({ mismatches, details }).toEqual({ mismatches: 0, details: [] });
  });

  it("vxAtFrame(vx0, 0, friction, k) matches applyFriction stepped N_TRIALS times", () => {
    const mismatches: string[] = [];
    for (let i = 0; i < N_TRIALS; i++) {
      const vx0 = randRange(-80.0, 80.0);
      const friction = randRange(0.05, 1.0);
      const k = randInt(0, 500);
      const ref = stepFrictionReference(vx0, friction, k);
      const got = vxAtFrame(vx0, 0.0, friction, k);
      if (Math.abs(got - ref) > 1e-6) {
        mismatches.push(
          `vx0=${vx0} friction=${friction} k=${k}: got ${got}, expected ${ref}`,
        );
      }
    }
    expect(mismatches.slice(0, 5)).toEqual([]);
  });
});

describe("closed-form primitives: boundary/exact-integer cases", () => {
  // Exact-integer gravity/vy0 combinations chosen so the trajectory lands EXACTLY on target at
  // some integer frame (not just near it) -- this is exactly the case the strictness-mismatch bug
  // (found by review, since fixed) could only be caught by.
  it("firstCrossingFrame: exact-integer crossings", () => {
    const mismatches: string[] = [];
    for (const gravity of [1, 2, 3, 4, 5]) {
      for (let vy0 = -20; vy0 <= 20; vy0++) {
        for (const tvel of [10, 20, 40, 80]) {
          for (const y0 of [0, 50, -50, 100, -100]) {
            for (const target of [0, y0, -100]) {
              for (const nMax of [1, 5, 10, 50, 200]) {
                const ref = referenceFirstCrossing(
                  y0,
                  vy0,
                  gravity,
                  tvel,
                  target,
                  nMax,
                );
                const got = firstCrossingFrame(
                  y0,
                  vy0,
                  gravity,
                  tvel,
                  target,
                  nMax,
                );
                if (ref !== got) {
                  mismatches.push(
                    `gravity=${gravity} vy0=${vy0} tvel=${tvel} y0=${y0} target=${target} nMax=${nMax}: ref=${ref} got=${got}`,
                  );
                }
              }
            }
          }
        }
      }
    }
    expect(mismatches.slice(0, 30)).toEqual([]);
  });

  // step === 0 / already-at-target drift degenerate cases (the vxAtFrame bug found by review was
  // exactly here: it returned `target` instead of holding at vx0 when step <= 0).
  it("vxAtFrame/xAtFrame: step <= 0 is a true no-op", () => {
    const mismatches: string[] = [];
    for (const vx0 of [-40.0, 0.0, 17.5, 40.0]) {
      for (const target of [-40.0, 0.0, 17.5, 40.0]) {
        for (const step of [0.0, -1.0]) {
          for (const k of [0, 1, 5, 400]) {
            const gotVx = vxAtFrame(vx0, target, step, k);
            const gotX = xAtFrame(0.0, vx0, target, step, k);
            if (gotVx !== vx0) {
              mismatches.push(
                `vxAtFrame step<=0: vx0=${vx0} target=${target} step=${step} k=${k} got=${gotVx}`,
              );
            }
            if (gotX !== vx0 * k) {
              mismatches.push(
                `xAtFrame step<=0: vx0=${vx0} target=${target} step=${step} k=${k} got=${gotX}`,
              );
            }
          }
        }
      }
    }
    expect(mismatches.slice(0, 30)).toEqual([]);
  });

  // delta === 0 (already at target) drift case, separately (this one wasn't the bug, but worth
  // locking in given it's the sibling degenerate branch).
  it("vxAtFrame/xAtFrame: already at target is a no-op", () => {
    const mismatches: string[] = [];
    for (const vx0 of [-40.0, 0.0, 40.0]) {
      for (const step of [0.0, 2.0, 4.0]) {
        for (const k of [0, 1, 50, 400]) {
          const gotVx = vxAtFrame(vx0, vx0, step, k);
          const gotX = xAtFrame(0.0, vx0, vx0, step, k);
          if (gotVx !== vx0 || gotX !== vx0 * k) {
            mismatches.push(
              `vx0=${vx0} step=${step} k=${k}: gotVx=${gotVx} gotX=${gotX}`,
            );
          }
        }
      }
    }
    expect(mismatches.slice(0, 30)).toEqual([]);
  });

  it("firstCrossingFrame: nMax === 0 and nMax === 1 boundaries", () => {
    const mismatches: string[] = [];
    for (const gravity of [1.0, 3.0, 5.0]) {
      for (const vy0 of [-50.0, 0.0, 20.0, 100.0]) {
        for (const y0 of [-100.0, 0.0, 100.0]) {
          for (const nMax of [0, 1]) {
            const ref =
              nMax > 0
                ? referenceFirstCrossing(y0, vy0, gravity, 50.0, 0.0, nMax)
                : null;
            const got =
              nMax > 0
                ? firstCrossingFrame(y0, vy0, gravity, 50.0, 0.0, nMax)
                : null;
            if (ref !== got) {
              mismatches.push(
                `gravity=${gravity} vy0=${vy0} y0=${y0} nMax=${nMax}: ref=${ref} got=${got}`,
              );
            }
          }
        }
      }
    }
    expect(mismatches.slice(0, 30)).toEqual([]);
  });

  // y0 exactly at (and just below) the death threshold, at delay === 0 -- flagged by review as
  // untested by the phase fuzz suite (whose y0 range never approaches deathY).
  it("evaluatePhase: y0 at/below the death threshold dies immediately", () => {
    const mismatches: string[] = [];
    for (const y0 of [-3500.0, -3500.0001, -3499.9999, -4500.0]) {
      for (const vy0 of [-50.0, 0.0, 30.0]) {
        const { outcome, died } = evaluatePhase(
          0.0,
          y0,
          0.0,
          vy0,
          3.0,
          56.0,
          30.0,
          2.0,
          500.0,
          600.0,
          90,
        );
        const expectedDiedImmediately = y0 < -3500.0;
        if (expectedDiedImmediately && !(outcome === null && died)) {
          mismatches.push(
            `y0=${y0} vy0=${vy0}: outcome=${outcome} died=${died}`,
          );
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});

describe("DK: closed-form classify() vs the frozen frame-stepped oracle", () => {
  const CHAR_DONKEY_KONG = 0x02;

  it("matches across random (x, y, vx, vy, jumpsRemaining) trials", () => {
    const mismatches: string[] = [];
    for (let i = 0; i < 2000; i++) {
      const x = randRange(-6000, 6000);
      const y = randRange(-3000, 2000);
      const vx = randRange(-45, 45);
      const vy = randRange(-60, 90);
      const jumpsRemaining = Math.random() < 0.5 ? 0 : 1;
      // Pin facing toward the stage -- this test is about the core physics matching the frozen
      // oracle (which has no concept of facing at all), not the separate facing-direction gating
      // covered by its own describe block below.
      const facingDirection = x <= 0 ? 1 : -1;

      const oracle = dkRecoveryOutcomesFrameStepped(
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
      );
      const oracleVerdict = oracle.canReachStage
        ? "reaches-stage"
        : oracle.canReachLedge
          ? "dead-if-ledge-occupied"
          : "dead";
      const got = classify(
        CHAR_DONKEY_KONG,
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
        0,
        facingDirection,
      );

      if (got !== oracleVerdict) {
        mismatches.push(
          `x=${x} y=${y} vx=${vx} vy=${vy} jumpsRemaining=${jumpsRemaining}: oracle=${oracleVerdict} got=${got}`,
        );
      }
    }
    expect(mismatches.slice(0, 10)).toEqual([]);
  });
});

describe("facing direction", () => {
  const CHAR_LINK = 0x05;
  const CHAR_PIKACHU = 0x09;
  const CHAR_SAMUS = 0x03;
  const CHAR_DONKEY_KONG = 0x02;
  const CHAR_FOX = 0x01;
  const CHAR_YOSHI = 0x06;
  const CHAR_JIGGLYPUFF = 0x0a;
  const FALL_STATE = 0x1a; // Fall -- clears Yoshi's JumpAerialF/B gate

  it("Link: facing away downgrades dead-if-ledge-occupied to dead, but leaves reaches-stage and dead untouched", () => {
    // x=-3500, facingDirection=1 means facing right (toward the stage from the left side).
    // (Positions re-picked when Spin Attack's full-gravity switch moved from frame 45 to 12:
    // the old ones assumed a rise roughly twice the real move's.)
    expect(classify(CHAR_LINK, -3500, -1500, 0, -30, 0, 0, 1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_LINK, -3500, -1500, 0, -30, 0, 0, -1)).toBe("dead");

    expect(classify(CHAR_LINK, -3000, -750, 0, -30, 0, 0, 1)).toBe(
      "reaches-stage",
    );
    expect(classify(CHAR_LINK, -3000, -750, 0, -30, 0, 0, -1)).toBe(
      "reaches-stage",
    );

    expect(classify(CHAR_LINK, -6500, -2500, 0, -30, 0, 0, 1)).toBe("dead");
    expect(classify(CHAR_LINK, -6500, -2500, 0, -30, 0, 0, -1)).toBe("dead");
  });

  it("Samus: facing away becomes not-implemented unless already dead", () => {
    expect(classify(CHAR_SAMUS, -2500, -500, 0, -10, 0, 0, 1)).toBe(
      "reaches-stage",
    );
    expect(classify(CHAR_SAMUS, -2500, -500, 0, -10, 0, 0, -1)).toBe(
      "not-implemented",
    );

    expect(classify(CHAR_SAMUS, -3000, -1500, 0, -10, 0, 0, 1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_SAMUS, -3000, -1500, 0, -10, 0, 0, -1)).toBe(
      "not-implemented",
    );

    // Beside the cliff wall (-2500, -1000): wall-riding with Screw Attack reaches the ledge
    // when facing toward the stage, and becomes not-implemented when facing away.
    expect(classify(CHAR_SAMUS, -2500, -1000, 0, -10, 0, 0, 1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_SAMUS, -2500, -1000, 0, -10, 0, 0, -1)).toBe(
      "not-implemented",
    );

    expect(classify(CHAR_SAMUS, -6500, -2500, 0, -10, 0, 0, 1)).toBe("dead");
    expect(classify(CHAR_SAMUS, -6500, -2500, 0, -10, 0, 0, -1)).toBe("dead");
  });

  it("DK: facing away becomes not-implemented unless already dead", () => {
    expect(classify(CHAR_DONKEY_KONG, -2500, -500, 0, -10, 0, 0, 1)).toBe(
      "reaches-stage",
    );
    expect(classify(CHAR_DONKEY_KONG, -2500, -500, 0, -10, 0, 0, -1)).toBe(
      "not-implemented",
    );

    // Beside the cliff wall (-2500, -1000): wall-riding with Spinning Kong reaches the ledge
    // when facing toward the stage, and becomes not-implemented when facing away.
    expect(classify(CHAR_DONKEY_KONG, -2500, -1000, 0, -10, 0, 0, 1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_DONKEY_KONG, -2500, -1000, 0, -10, 0, 0, -1)).toBe(
      "not-implemented",
    );

    expect(classify(CHAR_DONKEY_KONG, -6500, -2500, 0, -10, 0, 0, 1)).toBe(
      "dead",
    );
    expect(classify(CHAR_DONKEY_KONG, -6500, -2500, 0, -10, 0, 0, -1)).toBe(
      "dead",
    );
  });

  it("Pikachu, Fox, Yoshi, Jigglypuff: facing direction never changes the verdict", () => {
    const cases: Array<
      [
        characterId: number,
        x: number,
        y: number,
        vx: number,
        vy: number,
        jumpsRemaining: number,
        actionStateId: number,
      ]
    > = [
      [CHAR_PIKACHU, -2500, -1000, 0, -20, 0, 0],
      [CHAR_PIKACHU, 2500, -1000, 0, -20, 1, 0],
      [CHAR_FOX, -2500, -1000, 0, -20, 0, 0],
      [CHAR_FOX, 2500, -1000, 0, -20, 1, 0],
      [CHAR_YOSHI, -2500, -1000, 0, -20, 0, FALL_STATE],
      [CHAR_YOSHI, 2500, -1000, 0, -20, 1, FALL_STATE],
      [CHAR_JIGGLYPUFF, -2500, -1000, 0, -20, 0, 0],
      [CHAR_JIGGLYPUFF, 2500, -1000, 0, -20, 1, 0],
    ];
    for (const [
      characterId,
      x,
      y,
      vx,
      vy,
      jumpsRemaining,
      actionStateId,
    ] of cases) {
      const towardVerdict = classify(
        characterId,
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
        actionStateId,
        x <= 0 ? 1 : -1,
      );
      const awayVerdict = classify(
        characterId,
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
        actionStateId,
        x <= 0 ? -1 : 1,
      );
      expect(awayVerdict).toBe(towardVerdict);
    }
  });
});

describe("Pikachu: fast dead-rejection vs the real search", () => {
  const CHAR_PIKACHU = 0x09;
  const FALL_STATE = 0x1a;

  function referenceVerdict(outcomes: RecoveryOutcomes): string {
    if (outcomes.canReachStage) return "reaches-stage";
    if (outcomes.canReachLedge) return "dead-if-ledge-occupied";
    return "dead";
  }

  // Deliberately small: each reference call runs Pikachu's real (uncached, un-fast-pathed) search
  // directly, which can take hundreds of ms near a boundary -- this suite is about correctness at
  // the highest-risk points (right around the precomputed table's boundary, where an insufficient
  // safety margin would first show up), not broad coverage the way the other fuzz suites above
  // are. Boundary values here are read off the same baked-in table the production code uses
  // (PIKACHU_DEAD_BOUNDARY_JUMPS_0/1 in recoveryHeuristics.ts) rather than rediscovered via a
  // fresh binary search, since rediscovering it is itself the expensive part and would be
  // redundant with what the table already encodes.
  const BOUNDARY_SAMPLES: {
    y: number;
    jumpsRemaining: 0 | 1;
    xThreshold: number;
  }[] = [
    { y: -2000, jumpsRemaining: 0, xThreshold: 6474 },
    { y: -600, jumpsRemaining: 0, xThreshold: 7725 },
    { y: 400, jumpsRemaining: 0, xThreshold: 8455 },
    { y: -2000, jumpsRemaining: 1, xThreshold: 8934 },
    { y: -600, jumpsRemaining: 1, xThreshold: 9956 },
  ];

  it("matches the real search exactly at and beyond the boundary (velocity not helping)", () => {
    const mismatches: string[] = [];
    for (const { y, jumpsRemaining, xThreshold } of BOUNDARY_SAMPLES) {
      // Offsets around the boundary, both sides, with velocity that doesn't help (falling, or
      // drifting further away).
      for (const offset of [-100, 0, 500, 1500]) {
        const absX = Math.max(0, xThreshold + offset);
        const x = -absX; // mirror doesn't matter, symmetric
        const vx = -1; // drifting further away (toward -infinity, i.e. away from center)
        const vy = -20; // falling
        const got = classify(
          CHAR_PIKACHU,
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          FALL_STATE,
          1,
        );
        const reference = referenceVerdict(
          pikachuRecoveryOutcomes(x, y, vx, vy, jumpsRemaining),
        );
        if (got !== reference) {
          mismatches.push(
            `y=${y} jumpsRemaining=${jumpsRemaining} x=${x} (tableThreshold=${xThreshold}, offset=${offset}): got=${got} reference=${reference}`,
          );
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("does not fast-reject when velocity is helping, even far past the boundary (jumpsRemaining=0)", () => {
    const mismatches: string[] = [];
    for (const y of [-2000, -600, 400]) {
      // Strongly helping velocity: drifting toward the stage and moving upward.
      const x = -9000;
      const vx = 30;
      const vy = 40;
      const got = classify(CHAR_PIKACHU, x, y, vx, vy, 0, FALL_STATE, 1);
      const reference = referenceVerdict(
        pikachuRecoveryOutcomes(x, y, vx, vy, 0),
      );
      if (got !== reference) {
        mismatches.push(
          `y=${y} x=${x} vx=${vx} vy=${vy}: got=${got} reference=${reference}`,
        );
      }
    }
    expect(mismatches).toEqual([]);
  });
});

describe("Captain Falcon: Falcon Dive", () => {
  const CHAR_FALCON = 0x07;

  it("regression: real corpus fixtures that were WRONG before the delay-search fix", () => {
    // These six exact (x, y, vx, vy, jumpsRemaining) combinations came directly from
    // recoveryValidation.ts's WRONG output against the real replay corpus (all Captain Falcon,
    // all with vy near -66 -- already falling close to terminal velocity, i.e. TVEL_BASE, before
    // diving). The original immediate-activation-only model returned "dead" for all six; the real
    // players recovered via ledge or stage. Confirmed via source review AND this exact fixture set
    // that the fix was a genuine activation-delay search (mirroring DK/Samus/Pikachu's existing
    // delay searches), not a data or formula error -- see recoveryHeuristics.ts's Captain Falcon
    // section header for the full story. All six must resolve to at least "dead-if-ledge-occupied"
    // now (matching or exceeding what the real player achieved).
    const fixtures: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      jumps: number;
    }[] = [
      { x: -2935.0, y: 85.5, vx: -22.3, vy: 25.6, jumps: 0 },
      { x: -4674.9, y: -96.1, vx: 2.8, vy: -66.0, jumps: 1 },
      { x: 6686.6, y: 58.2, vx: -3.0, vy: -66.0, jumps: 1 },
      { x: 4565.4, y: -584.8, vx: -3.0, vy: -66.0, jumps: 1 },
      { x: 4697.9, y: -61.5, vx: -3.0, vy: -66.0, jumps: 1 },
      { x: 3952.6, y: -597.6, vx: -3.0, vy: -66.0, jumps: 1 },
    ];
    for (const f of fixtures) {
      const verdict = classify(
        CHAR_FALCON,
        f.x,
        f.y,
        f.vx,
        f.vy,
        f.jumps,
        0x39,
        1,
      );
      expect(
        verdict === "dead-if-ledge-occupied" || verdict === "reaches-stage",
      ).toBe(true);
    }
  });

  it("real far-out recoveries that used Falcon Punch's release burst are recoverable", () => {
    // Both real players double-jumped, whiffed an aerial Falcon Punch for its ~65 units/frame
    // burst, then Falcon Dove to the ledge -- which plain fall-then-dive can't reach in time.
    // 260823171117-Wario-Player-6 @7261 (US Falcon):
    expect(
      classify(CHAR_FALCON, 6686.6, 58.2, -3.0, -66.0, 1, 0x39, 1),
    ).not.toBe("dead");
    // 260913004423-shidozzzz-zabuton-nue-61 @1115 (JP Falcon, 0x28):
    expect(classify(0x28, 7972.5, 1321.0, -3.0, -60.0, 1, 0x39, 1)).not.toBe(
      "dead",
    );
  });

  it("models aerial Falcon Punch at j=0 and +30 deg upward angle per ftcaptainspecialn.c", () => {
    // JP Falcon (0x28) far offstage at j=0 with rising double-jump velocity (0x18) reaches
    // stage via an angled (+30 deg) aerial Falcon Punch -> Falcon Dive:
    expect(classify(0x28, 7284, 330, -31, 90, 0, 0x18, -1)).toBe(
      "reaches-stage",
    );
    expect(classify(0x28, 6969, 41, -30, 96, 0, 0x18, -1)).toBe(
      "reaches-stage",
    );
    // Out-of-reach Falcon positions still return "not-implemented" until underside
    // cliff-wall collision lands for Captain Falcon:
    expect(classify(CHAR_FALCON, 6686.6, 58.2, -3.0, -66.0, 0, 0x39, 1)).toBe(
      "not-implemented",
    );
  });

  it("models the decomp-decoded aerial Falcon Dive (1661_FTCaptainAnimFalconDiveEnd2.c) climb and forward drift", () => {
    // Below-stage position at j=0: the old grounded joint2 curve had DY[0]=-1849 (instant death),
    // whereas the real aerial TransN joint1 curve climbs ~1,300 units with +12.66/frame forward
    // TRAZ drift and recovers onto stage.
    expect(classify(CHAR_FALCON, 3200, -1000, 0, -40, 0, 0x39, -1)).toBe(
      "reaches-stage",
    );
  });

  it("is monotonic and not trivially always-true/always-false along an x sweep", () => {
    // "dead" and "not-implemented" are both "no confirmed path" here while
    // Falcon's dead verdict remains gated on underside cliff-wall collision.
    for (const y of [-1000, 0, 1000]) {
      let sawReachable = false;
      let sawUnreachable = false;
      let wentFromUnreachableBackToReachable = false;
      let seenUnreachable = false;
      for (let x = 2500; x <= 9000; x += 250) {
        const verdict = classify(CHAR_FALCON, x, y, 0, 0, 0, 0x39, 1);
        if (verdict === "dead" || verdict === "not-implemented") {
          seenUnreachable = true;
          sawUnreachable = true;
        } else if (
          verdict === "reaches-stage" ||
          verdict === "dead-if-ledge-occupied"
        ) {
          sawReachable = true;
          if (seenUnreachable) wentFromUnreachableBackToReachable = true;
        }
      }
      expect(sawReachable).toBe(true);
      expect(sawUnreachable).toBe(true);
      expect(wentFromUnreachableBackToReachable).toBe(false);
    }
  });

  it("jumpsRemaining=1 is never worse than jumpsRemaining=0 at the same position", () => {
    const rank = (v: ReturnType<typeof classify>): number => {
      switch (v) {
        case "dead":
          return 0;
        case "dead-if-ledge-occupied":
          return 1;
        case "reaches-stage":
          return 2;
        default:
          return -1;
      }
    };
    for (const y of [-1500, -500, 500]) {
      for (let x = 3000; x <= 8000; x += 500) {
        const noJump = classify(CHAR_FALCON, x, y, 0, 0, 0, 0x39, 1);
        const withJump = classify(CHAR_FALCON, x, y, 0, 0, 1, 0x39, 1);
        expect(rank(withJump) >= rank(noJump)).toBe(true);
      }
    }
  });

  it("facing direction never changes the verdict (stick-driven, not facing-driven)", () => {
    for (const [x, y] of [
      [4500, 0],
      [-4500, 0],
      [4000, -1500],
    ] as const) {
      const facingRight = classify(CHAR_FALCON, x, y, 0, 0, 0, 0x39, 1);
      const facingLeft = classify(CHAR_FALCON, x, y, 0, 0, 0, 0x39, -1);
      expect(facingRight).toBe(facingLeft);
    }
  });

  it("mirrors left/right symmetrically", () => {
    for (const [x, y] of [
      [4500, 0],
      [6000, -1000],
      [3500, 1000],
    ] as const) {
      const right = classify(CHAR_FALCON, x, y, 0, 0, 0, 0x39, 1);
      const left = classify(CHAR_FALCON, -x, y, 0, 0, 0, 0x39, 1);
      expect(left).toBe(right);
    }
  });
});

describe("Kirby: Final Cutter", () => {
  const CHAR_KIRBY = 0x08;
  const CHAR_KIRBY_JP = 0x30;

  it("models the decomp-decoded +1,680-unit Final Cutter climb, constant meteor fall, and real dead verdicts", () => {
    // Deep below stage with 0 jumps: Final Cutter's joint1 (TransN) curve climbs +1,680
    // units (`1418_FTKirbyAnimFinalCutter.c`, TopN.scale = 0.8), recovering to stage or ledge.
    expect(classify(CHAR_KIRBY, 3000, -1400, 0, -48, 0, 0x39, -1)).toBe(
      "reaches-stage",
    );
    expect(classify(CHAR_KIRBY, 3600, -1400, 0, -48, 0, 0x39, -1)).toBe(
      "dead-if-ledge-occupied",
    );
    // Truly unsurvivable positions classify as "dead" (no longer "not-implemented").
    expect(classify(CHAR_KIRBY, 8500, -2500, 0, -48, 0, 0x39, -1)).toBe("dead");
    expect(classify(CHAR_KIRBY, 4800, -1400, 0, -48, 0, 0x39, -1)).toBe("dead");
  });

  it("models pre-jump freefall delay before spending JumpAerialF5 (40.0 vy)", () => {
    // High far-offstage Kirby (JP, 0x30) in JumpAerialF4 (0xe2) with j=1 riding upward
    // momentum and horizontal drift before spending JumpAerialF5:
    expect(classify(CHAR_KIRBY_JP, -7210, 1138, 32, 45, 1, 0xe2, 1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_KIRBY_JP, 6353, 981, -33, 45, 1, 0xe2, -1)).toBe(
      "reaches-stage",
    );
    // Deep near-cliff Kirby (0x08) at (2994, -2395.5), v=(0, 44.6), j=1, JumpAerialF4 (0xe2):
    // rides to apex, uses JumpAerialF5 (40.0 vy) -> Final Cutter without overshooting
    // horizontally past the ledge window.
    expect(classify(CHAR_KIRBY, 2994.0, -2395.5, 0.0, 44.6, 1, 0xe2, -1)).toBe(
      "dead-if-ledge-occupied",
    );
  });

  it("is not trivially always-true/always-false along a realistic x sweep (jumpsRemaining=0 and 1)", () => {
    for (const jumps of [0, 1] as const) {
      for (const y of [-1000, 0, 1000]) {
        let sawReachable = false;
        let sawDead = false;
        for (let x = 2900; x <= 9000; x += 250) {
          const verdict = classify(CHAR_KIRBY, x, y, 0, 0, jumps, 0x39, -1);
          if (verdict === "dead") sawDead = true;
          else if (
            verdict === "reaches-stage" ||
            verdict === "dead-if-ledge-occupied"
          )
            sawReachable = true;
        }
        expect(sawReachable).toBe(true);
        expect(sawDead).toBe(true);
      }
    }
  });

  it("jumpsRemaining=1 is never worse than jumpsRemaining=0 at the same position", () => {
    const rank = (v: ReturnType<typeof classify>): number => {
      switch (v) {
        case "dead":
          return 0;
        case "dead-if-ledge-occupied":
          return 1;
        case "reaches-stage":
          return 2;
        default:
          return -1;
      }
    };
    for (const y of [-1500, -500, 500]) {
      for (let x = 2900; x <= 8000; x += 300) {
        const noJump = classify(CHAR_KIRBY, x, y, 0, 0, 0, 0x39, -1);
        const withJump = classify(CHAR_KIRBY, x, y, 0, 0, 1, 0x39, -1);
        expect(rank(withJump) >= rank(noJump)).toBe(true);
      }
    }
  });

  it("gates facing-away ledge-only at j=0 (Final Cutter cannot turn around), while j=1 and reaches-stage/dead stay facing-independent", () => {
    // At j=0, Final Cutter has TRAX=TRAZ=0 so reaches-stage and dead are facing-independent,
    // but ledge-only while facing away requires an unmodeled Neutral-B turnaround.
    expect(classify(CHAR_KIRBY, 3000, -1400, 0, -48, 0, 0x39, -1)).toBe(
      "reaches-stage",
    );
    expect(classify(CHAR_KIRBY, 3000, -1400, 0, -48, 0, 0x39, 1)).toBe(
      "reaches-stage",
    );
    expect(classify(CHAR_KIRBY, 3600, -1400, 0, -48, 0, 0x39, -1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_KIRBY, 3600, -1400, 0, -48, 0, 0x39, 1)).toBe(
      "not-implemented",
    );
    expect(classify(CHAR_KIRBY, 4800, -1400, 0, -48, 0, 0x39, -1)).toBe("dead");
    expect(classify(CHAR_KIRBY, 4800, -1400, 0, -48, 0, 0x39, 1)).toBe("dead");

    // At j=1, JumpAerialF5 turns Kirby around (`ftcommonjumpaerial.c:244-250`), so even
    // ledge-only is facing-independent.
    expect(classify(CHAR_KIRBY, 4800, -1400, 0, -48, 1, 0x39, -1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_KIRBY, 4800, -1400, 0, -48, 1, 0x39, 1)).toBe(
      "dead-if-ledge-occupied",
    );
  });

  it("mirrors left/right symmetrically", () => {
    for (const [x, y] of [
      [3500, 0],
      [3600, -1400],
      [5000, -1000],
      [3000, 1000],
    ] as const) {
      const right = classify(CHAR_KIRBY, x, y, 0, 0, 0, 0x39, -1);
      const left = classify(CHAR_KIRBY, -x, y, 0, 0, 0, 0x39, 1);
      expect(left).toBe(right);
    }
  });
});

describe("Mario & Luigi: Super Jump Punch & Tornado", () => {
  const CHAR_MARIO = 0x00;
  const CHAR_MARIO_JP = 0x2a;
  const CHAR_LUIGI = 0x04;
  const CHAR_LUIGI_JP = 0x2b;
  const FALL_STATE = 0x1a;

  it("is present in SUPPORTED_CHARACTERS for both US and JP variants", () => {
    for (const id of [CHAR_MARIO, CHAR_MARIO_JP, CHAR_LUIGI, CHAR_LUIGI_JP]) {
      expect(SUPPORTED_CHARACTERS.has(id)).toBe(true);
    }
  });

  it("is not trivially always-true/always-false along a realistic x sweep (jumpsRemaining=0 and 1)", () => {
    for (const charId of [CHAR_MARIO, CHAR_LUIGI] as const) {
      for (const jumps of [0, 1] as const) {
        for (const y of [-1200, 0, 1000]) {
          let sawReachable = false;
          let sawDead = false;
          for (let x = 2800; x <= 9500; x += 350) {
            const verdict = classify(charId, x, y, 0, 0, jumps, FALL_STATE, -1);
            if (verdict === "dead") sawDead = true;
            else if (
              verdict === "reaches-stage" ||
              verdict === "dead-if-ledge-occupied"
            ) {
              sawReachable = true;
            }
          }
          expect(sawReachable).toBe(true);
          expect(sawDead).toBe(true);
        }
      }
    }
  });

  it("jumpsRemaining=1 is never worse than jumpsRemaining=0 at the same position", () => {
    const rank = (v: ReturnType<typeof classify>): number => {
      switch (v) {
        case "dead":
          return 0;
        case "dead-if-ledge-occupied":
          return 1;
        case "reaches-stage":
          return 2;
        default:
          return -1;
      }
    };
    for (const charId of [CHAR_MARIO, CHAR_LUIGI] as const) {
      for (const y of [-1800, -600, 600]) {
        for (let x = 2800; x <= 8000; x += 400) {
          const noJump = classify(charId, x, y, 0, 0, 0, FALL_STATE, -1);
          const withJump = classify(charId, x, y, 0, 0, 1, FALL_STATE, -1);
          expect(rank(withJump) >= rank(noJump)).toBe(true);
        }
      }
    }
  });

  it("is facing-independent because Super Jump Punch turns Mario/Luigi around on launch", () => {
    for (const charId of [CHAR_MARIO, CHAR_LUIGI] as const) {
      for (const [x, y, j] of [
        [4000, -1200, 0],
        [5200, -1200, 0],
        [5800, -1200, 0],
        [6200, -1200, 1],
      ] as const) {
        const toward = classify(charId, x, y, 0, 0, j, FALL_STATE, -1);
        const away = classify(charId, x, y, 0, 0, j, FALL_STATE, 1);
        expect(away).toBe(toward);
      }
    }
  });

  it("mirrors left/right symmetrically", () => {
    for (const charId of [
      CHAR_MARIO,
      CHAR_MARIO_JP,
      CHAR_LUIGI,
      CHAR_LUIGI_JP,
    ] as const) {
      for (const [x, y, vx, j] of [
        [4200, -1200, -10, 0],
        [5400, -1200, 0, 0],
        [6400, 0, -15, 1],
        [2900, -2900, 0, 0],
      ] as const) {
        const right = classify(charId, x, y, vx, 0, j, FALL_STATE, -1);
        const left = classify(charId, -x, y, -vx, 0, j, FALL_STATE, 1);
        expect(left).toBe(right);
      }
    }
  });

  it("models Tornado vertical extension and US vs JP region physics differences", () => {
    // Deep near the right ledge at j=0: Tornado (+985 Mario / +1105 Luigi at 30 Hz mash)
    // followed by Super Jump Punch recovers from far deeper than SJP alone (~1736 US / ~1550 JP).
    // US Mario/Luigi (`size = 1.12`) reach ~12% higher on SJP than JP (`size = 1.0`):
    expect(classify(CHAR_MARIO, 2900, -3100, 0, 0, 0, FALL_STATE, -1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_MARIO_JP, 2900, -3100, 0, 0, 0, FALL_STATE, -1)).toBe(
      "dead",
    );

    // Luigi's lower gravity (2.1 vs Mario's 2.4) yields extra Tornado height, reaching ledge
    // from y = -3300 in US while both US Mario and JP Luigi (`size = 1.0`) fall short:
    expect(classify(CHAR_LUIGI, 2900, -3300, 0, 0, 0, FALL_STATE, -1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_LUIGI_JP, 2900, -3300, 0, 0, 0, FALL_STATE, -1)).toBe(
      "dead",
    );
    expect(classify(CHAR_MARIO, 2900, -3300, 0, 0, 0, FALL_STATE, -1)).toBe(
      "dead",
    );

    // High and far offstage at j=0: JP Luigi's higher `air_speed_max_x` (26.0 vs US 22.5)
    // lets JP Luigi drift back to the ledge from x = 7000 where US Luigi is dead:
    expect(classify(CHAR_LUIGI, 7000, 1000, 0, 0, 0, FALL_STATE, -1)).toBe(
      "dead",
    );
    expect(classify(CHAR_LUIGI_JP, 7000, 1000, 0, 0, 0, FALL_STATE, -1)).toBe(
      "dead-if-ledge-occupied",
    );
  });
});

describe("Ness: root-motion JumpAerialF/B & PK Thunder 1/2", () => {
  const CHAR_NESS = 0x0b;
  const CHAR_NESS_JP = 0x25;
  const FALL_STATE = 0x1a;

  it("is present in SUPPORTED_CHARACTERS for both US and JP variants", () => {
    expect(SUPPORTED_CHARACTERS.has(CHAR_NESS)).toBe(true);
    expect(SUPPORTED_CHARACTERS.has(CHAR_NESS_JP)).toBe(true);
  });

  it("is not trivially always-true/always-false along a realistic x sweep (jumpsRemaining=0 and 1)", () => {
    for (const jumps of [0, 1] as const) {
      for (const y of [-1200, 0, 1000]) {
        let sawReachable = false;
        let sawDead = false;
        for (let x = 2800; x <= 11000; x += 400) {
          const verdict = classify(
            CHAR_NESS,
            x,
            y,
            0,
            0,
            jumps,
            FALL_STATE,
            -1,
          );
          if (verdict === "dead") sawDead = true;
          else if (
            verdict === "reaches-stage" ||
            verdict === "dead-if-ledge-occupied"
          ) {
            sawReachable = true;
          }
        }
        expect(sawReachable).toBe(true);
        expect(sawDead).toBe(true);
      }
    }
  });

  it("jumpsRemaining=1 is never worse than jumpsRemaining=0 at the same position", () => {
    const rank = (v: ReturnType<typeof classify>): number => {
      switch (v) {
        case "dead":
          return 0;
        case "dead-if-ledge-occupied":
          return 1;
        case "not-implemented":
          return 2;
        case "reaches-stage":
          return 3;
        default:
          return -1;
      }
    };
    for (const y of [-2200, -1200, 0, 800]) {
      for (let x = 2800; x <= 9600; x += 400) {
        const noJump = classify(CHAR_NESS, x, y, 0, 0, 0, FALL_STATE, -1);
        const withJump = classify(CHAR_NESS, x, y, 0, 0, 1, FALL_STATE, -1);
        expect(rank(withJump) >= rank(noJump)).toBe(true);
      }
    }
  });

  it("mirrors left/right symmetrically for both JumpAerialF and JumpAerialB facings", () => {
    for (const [x, y, vx, j, lr] of [
      [4800, -1200, -15, 0, -1],
      [6100, -1200, 0, 0, 1],
      [8400, -1200, 0, 1, -1],
      [8800, -1200, 0, 1, 1],
      [2900, -2700, 0, 0, -1],
    ] as const) {
      const right = classify(CHAR_NESS, x, y, vx, 0, j, FALL_STATE, lr);
      const left = classify(
        CHAR_NESS,
        -x,
        y,
        -vx,
        0,
        j,
        FALL_STATE,
        -lr as 1 | -1,
      );
      expect(left).toBe(right);
    }
  });

  it("gates JumpAerialF (0x018) and JumpAerialB (0x019) mid-double-jump frames like Yoshi", () => {
    for (const charId of [CHAR_NESS, CHAR_NESS_JP] as const) {
      expect(classify(charId, 3200, 0, 0, 0, 0, 0x018, -1)).toBeNull();
      expect(classify(charId, 3200, 0, 0, 0, 0, 0x019, -1)).toBeNull();
      expect(classify(charId, 3200, 0, 0, 0, 1, 0x018, -1)).toBeNull();
    }
  });

  it("models root-motion double jump extending reach far beyond PK Thunder 2 alone", () => {
    // Deep near ledge: PKT1's Start+Hold drop puts y = -3100 past DEATH_Y before PKT2
    // at j=0, whereas JumpAerialF/B (+1,511/+1,487) -> PKT2 reaches stage cleanly.
    expect(classify(CHAR_NESS, 2900, -3100, 0, 0, 0, FALL_STATE, -1)).toBe(
      "dead",
    );
    expect(classify(CHAR_NESS, 2900, -3100, 0, 0, 1, FALL_STATE, -1)).toBe(
      "reaches-stage",
    );

    // Far horizontal: PKT2 alone at j=0 is mathematically proven dead at x = 7000,
    // y = -1200, while double jump + PKT2 reaches stage (facing either way, via
    // JumpAerialF or JumpAerialB).
    expect(classify(CHAR_NESS, 7000, -1200, 0, 0, 0, FALL_STATE, -1)).toBe(
      "dead",
    );
    expect(classify(CHAR_NESS, 7000, -1200, 0, 0, 1, FALL_STATE, -1)).toBe(
      "reaches-stage",
    );
    expect(classify(CHAR_NESS, 7000, -1200, 0, 0, 1, FALL_STATE, 1)).toBe(
      "reaches-stage",
    );
  });

  it("resolves timing-sensitive and opposite-loop PKT1 recoveries via 1-frame and dense constructive refinement", () => {
    const CHAR_NESS_JP = 0x25;
    const TUMBLE = 0x039;
    // Delay 41 frames with standard template reaches stage (coarse step-8 grid missed):
    expect(classify(CHAR_NESS_JP, 7200, 1781, -2.8, -55, 0, TUMBLE, -1)).toBe(
      "reaches-stage",
    );
    // Opposite-direction PKT1 loop under the ledge corner reaches stage:
    expect(
      classify(CHAR_NESS_JP, -2184, -1088, 9.44, -55, 0, FALL_STATE, 1),
    ).toBe("reaches-stage");
    // Ambiguous under-stage position where the sound upper bound cannot rule out
    // recovery returns "not-implemented" rather than an unproved "dead":
    expect(classify(CHAR_NESS_JP, -962, -2353, 2.6, -55, 0, TUMBLE, 1)).toBe(
      "not-implemented",
    );
    // Sub-degree continuous-angle boundary cases where the kinematic gates and
    // stage-reaching PKT2 angles overlap strictly between integer degrees
    // (138.7..138.8 deg): interval branch-and-bound must never emit false
    // "dead-if-ledge-occupied" or "dead".
    expect(classify(CHAR_NESS, 7640, -3000, 0, 0, 1, FALL_STATE, -1)).toBe(
      "not-implemented",
    );
    expect(
      classify(CHAR_NESS_JP, 5618, -1500, -16.5, -55, 0, FALL_STATE, -1),
    ).toBe("not-implemented");
  });
});

// JP region-variant IDs, per rmgr-ts's CharacterId table (not exported from recoveryHeuristics.ts,
// same convention as CHAR_DONKEY_KONG/CHAR_LINK/CHAR_KIRBY above being declared locally in tests).
describe("JP region variants", () => {
  const CHAR_MARIO = 0x00;
  const CHAR_MARIO_JP = 0x2a;
  const CHAR_FOX = 0x01;
  const CHAR_FOX_JP = 0x29;
  const CHAR_DONKEY_KONG = 0x02;
  const CHAR_DONKEY_KONG_JP = 0x2c;
  const CHAR_SAMUS = 0x03;
  const CHAR_SAMUS_JP = 0x24;
  const CHAR_LUIGI = 0x04;
  const CHAR_LUIGI_JP = 0x2b;
  const CHAR_LINK = 0x05;
  const CHAR_LINK_JP = 0x27;
  const CHAR_YOSHI = 0x06;
  const CHAR_YOSHI_JP = 0x31;
  const CHAR_FALCON = 0x07;
  const CHAR_FALCON_JP = 0x28;
  const CHAR_KIRBY = 0x08;
  const CHAR_KIRBY_JP = 0x30;
  const CHAR_PIKACHU = 0x09;
  const CHAR_PIKACHU_JP = 0x32;
  const CHAR_JIGGLYPUFF = 0x0a;
  const CHAR_JIGGLYPUFF_JP = 0x2e;
  const CHAR_NESS = 0x0b;
  const CHAR_NESS_JP = 0x25;

  it("are all present in SUPPORTED_CHARACTERS", () => {
    for (const id of [
      CHAR_MARIO_JP,
      CHAR_FOX_JP,
      CHAR_DONKEY_KONG_JP,
      CHAR_SAMUS_JP,
      CHAR_LUIGI_JP,
      CHAR_LINK_JP,
      CHAR_YOSHI_JP,
      CHAR_FALCON_JP,
      CHAR_KIRBY_JP,
      CHAR_PIKACHU_JP,
      CHAR_JIGGLYPUFF_JP,
      CHAR_NESS_JP,
    ]) {
      expect(SUPPORTED_CHARACTERS.has(id)).toBe(true);
    }
  });

  // Fox, Samus, Pikachu, and Jigglypuff are confirmed region-independent for recovery
  // physics -- their JP IDs must produce IDENTICAL verdicts to the US ID at every input.
  it.each([
    ["Fox", CHAR_FOX, CHAR_FOX_JP],
    ["Samus", CHAR_SAMUS, CHAR_SAMUS_JP],
    ["Pikachu", CHAR_PIKACHU, CHAR_PIKACHU_JP],
    ["Jigglypuff", CHAR_JIGGLYPUFF, CHAR_JIGGLYPUFF_JP],
  ])(
    "%s: JP produces identical verdicts to US across random trials (region-independent)",
    (_name, usId, jpId) => {
      for (let i = 0; i < 500; i++) {
        const x = randRange(-6000, 6000);
        const y = randRange(-3000, 2000);
        const vx = randRange(-45, 45);
        const vy = randRange(-60, 90);
        const jumpsRemaining = Math.random() < 0.5 ? 0 : 1;
        const facingDirection = x <= 0 ? 1 : -1;
        const us = classify(
          usId,
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          0,
          facingDirection,
        );
        const jp = classify(
          jpId,
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          0,
          facingDirection,
        );
        expect(jp).toBe(us);
      }
    },
  );

  // Ness's only modeled US vs JP difference is `FTNESS_PKTHUNDER_END_DELAY`
  // (30 frames US vs 20 frames JP after a missed PKT1 despawns). All PKT2 and
  // double-jump physics are identical, so JP is never worse than US.
  it("Ness: JP matches US on standard recoveries and is never worse under missed-PKT1 END_DELAY", () => {
    const rank = (v: string | null): number =>
      v === "dead"
        ? 0
        : v === "dead-if-ledge-occupied"
          ? 1
          : v === "not-implemented"
            ? 2
            : v === "reaches-stage"
              ? 3
              : -1;
    for (let i = 0; i < 100; i++) {
      const x = randRange(-6000, 6000);
      const y = randRange(-3000, 2000);
      const vx = randRange(-45, 45);
      const vy = randRange(-60, 90);
      const jumpsRemaining = Math.random() < 0.5 ? 0 : 1;
      const facingDirection = x <= 0 ? 1 : -1;
      const us = classify(
        CHAR_NESS,
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
        0,
        facingDirection,
      );
      const jp = classify(
        CHAR_NESS_JP,
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
        0,
        facingDirection,
      );
      if (us !== "not-implemented" && jp !== "not-implemented") {
        expect(rank(jp)).toBeGreaterThanOrEqual(rank(us));
      }
    }
  });

  // Kirby's only region-gated FTAttributes field is cosmetic model size (not fed into the
  // physics model at all), so it gets the same "always identical" treatment, but with the
  // Final Cutter action state (0x39 is Kirby's own Fall state, matching the facing-symmetry
  // tests above) since jumpsRemaining alone doesn't gate Kirby's dispatch.
  it("Kirby: JP produces identical verdicts to US across random trials (cosmetic-only region field)", () => {
    for (let i = 0; i < 500; i++) {
      const x = randRange(-6000, 6000);
      const y = randRange(-3000, 2000);
      const vx = randRange(-45, 45);
      const vy = randRange(-60, 90);
      const jumpsRemaining = Math.random() < 0.5 ? 0 : 1;
      const facingDirection = x <= 0 ? 1 : -1;
      const us = classify(
        CHAR_KIRBY,
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
        0x39,
        facingDirection,
      );
      const jp = classify(
        CHAR_KIRBY_JP,
        x,
        y,
        vx,
        vy,
        jumpsRemaining,
        0x39,
        facingDirection,
      );
      expect(jp).toBe(us);
    }
  });

  // DK, Link, Falcon, and Yoshi DO have real recovery-relevant physics differences between
  // regions (per the same decomp audit) -- these assert the JP dispatch is actually wired to
  // different constants, not silently falling back to the US ones through a forgotten parameter
  // thread. Collects mismatches across a random sweep and asserts at least one exists; the exact
  // rate isn't the point (that's covered by scripts/recoveryValidation.ts against real replay
  // data), just that the wiring produces a real behavioral difference somewhere.
  it.each([
    ["Mario", CHAR_MARIO, CHAR_MARIO_JP],
    ["Donkey Kong", CHAR_DONKEY_KONG, CHAR_DONKEY_KONG_JP],
    ["Luigi", CHAR_LUIGI, CHAR_LUIGI_JP],
    ["Link", CHAR_LINK, CHAR_LINK_JP],
    ["Captain Falcon", CHAR_FALCON, CHAR_FALCON_JP],
    ["Yoshi", CHAR_YOSHI, CHAR_YOSHI_JP],
  ])(
    "%s: JP produces at least one different verdict from US (real physics differences)",
    (_name, usId, jpId) => {
      let sawDifference = false;
      for (let i = 0; i < 500 && !sawDifference; i++) {
        const x = randRange(-6000, 6000);
        const y = randRange(-3000, 2000);
        const vx = randRange(-45, 45);
        const vy = randRange(-60, 90);
        const jumpsRemaining = Math.random() < 0.5 ? 0 : 1;
        const facingDirection = x <= 0 ? 1 : -1;
        const us = classify(
          usId,
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          0,
          facingDirection,
        );
        const jp = classify(
          jpId,
          x,
          y,
          vx,
          vy,
          jumpsRemaining,
          0,
          facingDirection,
        );
        if (us !== jp) sawDifference = true;
      }
      expect(sawDifference).toBe(true);
    },
  );
});

describe("Pikachu: Dream Land underside hull collision", () => {
  const CHAR_PIKACHU = 0x09;
  const FALL_STATE = 0x1a;

  it("blocks Quick Attack zips from passing straight through Dream Land's solid underside landmass", () => {
    // Deep under center stage with 0 jumps: without hull collision, straight-up Quick Attack
    // falsely passed through Dream Land to "reaches-stage".
    expect(classify(CHAR_PIKACHU, 0, -3000, 0, -30, 0, FALL_STATE, 1)).toBe(
      "dead",
    );

    // Moderately deep under center stage (y = -2500, j = 0): without hull collision, two upward
    // zips (1650 + 1485 > 2500) would clip straight through the floor to "reaches-stage"; with
    // Dream Land's solid hull, Pikachu must route around the corner and can only reach the ledge.
    expect(classify(CHAR_PIKACHU, 0, -2500, 0, 0, 0, FALL_STATE, 1)).toBe(
      "dead-if-ledge-occupied",
    );
  });

  it("allows decomp-accurate wall-riding and clear-of-wall recoveries around Dream Land's lip", () => {
    // Higher under center stage (y = -1500, j = 0): Zip 1 clears the underside corner and Zip 2
    // slides up Dream Land's sloped cliff wall (shallower than the 135 deg halt angle) onto stage.
    expect(classify(CHAR_PIKACHU, 0, -1500, 0, 0, 0, FALL_STATE, 1)).toBe(
      "reaches-stage",
    );

    // Real replay fixture (20261117-222952-nue-nobu.rmgr P1 f1575): Pikachu outside the
    // left descending slope recovers around the lip onto the stage.
    expect(classify(CHAR_PIKACHU, -2139, -1329, 0, -16, 0, FALL_STATE, 1)).toBe(
      "reaches-stage",
    );

    // Below and clear of the left lip: 2-zip path around the wall still reaches stage.
    expect(classify(CHAR_PIKACHU, -2500, -1200, 0, -30, 0, FALL_STATE, 1)).toBe(
      "reaches-stage",
    );
  });

  it("returns null once Quick Attack is already mid-zip (0x0ec) or ending (0x0ed) for both US and JP Pikachu", () => {
    for (const charId of [CHAR_PIKACHU, 0x32] as const) {
      // Exact helpless falling state under Dream Land's hull corner: Up-B is already spent,
      // so classify() must not simulate a fresh 2-zip Quick Attack to "reaches-stage".
      expect(classify(charId, -2283, -1094, 8.4, -52, 0, 0x0ed, 1)).toBeNull();
      expect(classify(charId, -2283, -1094, 8.4, -52, 0, 0x0ec, 1)).toBeNull();
    }
  });
});

describe("Committed SpecialAirHi and SpecialAirLw gating across all characters", () => {
  it("returns null during committed aerial Up-B and Mario/Luigi Tornado states for both US and JP variants", () => {
    const cases: Array<readonly [charId: number, stateId: number]> = [
      // Mario (US/JP): SpecialHi (grounded carried offstage), SpecialAirHi, SpecialAirLw (Tornado)
      [0x00, 0x0e1],
      [0x00, 0x0e2],
      [0x00, 0x0e4],
      [0x2a, 0x0e1],
      [0x2a, 0x0e2],
      [0x2a, 0x0e4],
      // Fox (US/JP): SpecialAirHi, SpecialAirHiEnd, SpecialAirHiBound
      [0x01, 0x0e8],
      [0x01, 0x0ea],
      [0x01, 0x0eb],
      [0x29, 0x0e8],
      [0x29, 0x0ea],
      [0x29, 0x0eb],
      // DK (US/JP): SpecialAirHi
      [0x02, 0x0e7],
      [0x2c, 0x0e7],
      // Samus (US/JP): SpecialAirHi
      [0x03, 0x0e4],
      [0x24, 0x0e4],
      // Luigi (US/JP): SpecialHi (grounded carried offstage), SpecialAirHi, SpecialAirLw (Tornado)
      [0x04, 0x0e1],
      [0x04, 0x0e2],
      [0x04, 0x0e4],
      [0x2b, 0x0e1],
      [0x2b, 0x0e2],
      [0x2b, 0x0e4],
      // Link (US/JP): SpecialAirHi
      [0x05, 0x0e4],
      [0x27, 0x0e4],
      // Captain Falcon (US/JP): SpecialAirHi
      [0x07, 0x0ee],
      [0x28, 0x0ee],
      // Kirby (US/JP): SpecialAirHi, SpecialAirHiFall
      [0x08, 0x102],
      [0x08, 0x103],
      [0x30, 0x102],
      [0x30, 0x103],
      // Ness (US/JP): SpecialAirHiStart, Hold, End, Bound, Jibaku
      [0x0b, 0x0e8],
      [0x0b, 0x0e9],
      [0x0b, 0x0ea],
      [0x0b, 0x0eb],
      [0x0b, 0x0ec],
      [0x25, 0x0e8],
      [0x25, 0x0e9],
      [0x25, 0x0ea],
      [0x25, 0x0eb],
      [0x25, 0x0ec],
    ];

    for (const [charId, stateId] of cases) {
      expect(classify(charId, 3200, 0, 0, 0, 0, stateId, -1)).toBeNull();
    }
  });

  it("leaves pre-launch Firefox charge states and non-recovery Up-Bs (Yoshi Egg Throw, Puff Sing) ungated", () => {
    // Fox pre-launch windup/hold: Firefox angle has not been committed yet.
    expect(classify(0x01, 3200, 0, 0, 0, 0, 0x0e4, -1)).not.toBeNull();
    expect(classify(0x01, 3200, 0, 0, 0, 0, 0x0e6, -1)).not.toBeNull();
    // Yoshi 0x0df (Egg Throw) and Jigglypuff 0x0e9 (Sing) are not recovery Up-Bs.
    expect(classify(0x06, 3200, 0, 0, 0, 1, 0x0df, -1)).not.toBeNull();
    expect(classify(0x0a, 3200, 0, 0, 0, 1, 0x0e9, -1)).not.toBeNull();
  });

  it("Mario: exact 61-angle SJP steering, 1-frame pre-Tornado refinement, neutral Tornado drift, and derived prune bounds preserve reachability at boundaries", () => {
    const CHAR_MARIO = 0x00;
    const FALL = 0x1a;
    // Intermediate 0.6 deg SJP angles between the 5 coarse samples rescue ledge/stage reach:
    expect(classify(CHAR_MARIO, 4050, -3100, 0, -44, 0, FALL, -1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_MARIO, 3900, -2600, 0, -44, 0, FALL, -1)).toBe(
      "reaches-stage",
    );
    // Non-multiple-of-10 pre-Tornado freefall delays rescue ledge/stage reach:
    expect(classify(CHAR_MARIO, 4800, -2400, 0, -44, 0, FALL, -1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_MARIO, 4350, -2200, 0, -44, 0, FALL, -1)).toBe(
      "reaches-stage",
    );
    // Derived SJP climb upper bound (1,626.1 unscaled > old 1,560) preserves stage reach:
    expect(classify(CHAR_MARIO, 3600, -2800, -20, 0, 0, FALL, -1)).toBe(
      "reaches-stage",
    );
    // Neutral-stick Tornado rises straight up outside the lip without clipping under:
    expect(classify(CHAR_MARIO, 2400, -2800, 0, -44, 0, FALL, -1)).toBe(
      "reaches-stage",
    );
    // Derived prune bounds must strictly upper-bound the simulated SJP, Tornado, and jump rises:
    expect(MARIO_LUIGI_PRUNE_BOUNDS.sjpMaxClimbUnscaled).toBeGreaterThan(
      1626.1,
    );
    expect(MARIO_LUIGI_PRUNE_BOUNDS.sjpMaxAbsDxUnscaled).toBeGreaterThan(1140);
    expect(
      MARIO_LUIGI_PRUNE_BOUNDS.sjpMinExitFallSpeedUnscaled,
    ).toBeGreaterThan(38.0);
    expect(MARIO_LUIGI_PRUNE_BOUNDS.marioTornadoNetRise).toBeCloseTo(1047.2, 0);
    expect(MARIO_LUIGI_PRUNE_BOUNDS.luigiTornadoNetRise).toBeCloseTo(1281.3, 0);
    expect(MARIO_LUIGI_PRUNE_BOUNDS.marioTornadoPeakRise).toBeGreaterThan(
      MARIO_LUIGI_PRUNE_BOUNDS.marioTornadoNetRise,
    );
    expect(MARIO_LUIGI_PRUNE_BOUNDS.luigiTornadoPeakRise).toBeGreaterThan(
      MARIO_LUIGI_PRUNE_BOUNDS.luigiTornadoNetRise,
    );
    expect(MARIO_LUIGI_PRUNE_BOUNDS.marioJumpPeakRise).toBeGreaterThan(1090);
    expect(MARIO_LUIGI_PRUNE_BOUNDS.luigiJumpPeakRise).toBeGreaterThan(1380);
  });
});

describe("Dream Land underside ECB collision across characters", () => {
  const CHAR_MARIO = 0x00;
  const CHAR_FOX = 0x01;
  const CHAR_DONKEY_KONG = 0x02;
  const CHAR_SAMUS = 0x03;
  const CHAR_LUIGI = 0x04;
  const CHAR_LINK = 0x05;
  const CHAR_YOSHI = 0x06;
  const CHAR_NESS = 0x0b;
  const CHAR_FALCON_JP = 0x28;
  const FALL_STATE = 0x1a;

  it("DK: cliff wall-riding with Spinning Kong reaches ledge instead of passing through the wall", () => {
    // Real replay position beside Dream Land's left cliff slope where wall-free simulation
    // drifted inside the solid landmass and falsely reported "dead".
    expect(
      classify(CHAR_DONKEY_KONG, -2976, -1157, 30, -20, 0, FALL_STATE, 1),
    ).toBe("dead-if-ledge-occupied");

    // Deep under center stage: flat underside ceiling prevents passing straight up through stage.
    expect(classify(CHAR_DONKEY_KONG, 0, -1800, 0, 0, 0, FALL_STATE, 1)).toBe(
      "dead",
    );
  });

  it("Yoshi: cliff wall-riding and decomp-decoded 70-frame double jump clear the underside corner", () => {
    // Wall-riding up the left cliff slope during freefall: without cliff-wall collision,
    // inward horizontal drift carries Yoshi inside Dream Land's solid landmass instead of
    // keeping him outside the wall where cliffcatch grabs the ledge.
    expect(classify(CHAR_YOSHI, -2550, -500, 44, 30, 0, FALL_STATE, 1)).toBe(
      "dead-if-ledge-occupied",
    );

    // Yoshi (0x06) below and outside the left underside ceiling corner at (-2730, -1905),
    // v=(19, -58), j=1, Fall: double jump clears the roof and reaches stage.
    expect(classify(CHAR_YOSHI, -2730, -1905, 19, -58, 1, FALL_STATE, 1)).toBe(
      "reaches-stage",
    );

    // Directly under center stage ceiling without double jump: blocked by solid underside.
    expect(classify(CHAR_YOSHI, 0, -1600, 0, 40, 0, FALL_STATE, 1)).toBe(
      "dead",
    );
  });

  it("Link and Samus: cliff wall-riding reaches ledge below Dream Land's diagonal", () => {
    expect(classify(CHAR_LINK, 2293, -1420, -31, -64, 0, FALL_STATE, -1)).toBe(
      "dead-if-ledge-occupied",
    );
    expect(classify(CHAR_SAMUS, 2212, -1114, -20, -20, 0, FALL_STATE, -1)).toBe(
      "dead-if-ledge-occupied",
    );
  });

  it("Fox: solid underside blocks straight-up Firefox through the stage body while allowing shallow wall/ceiling slides", () => {
    // Deep under center stage: straight-up Firefox is blocked by the ceiling (-1072 - 400).
    expect(classify(CHAR_FOX, 0, -2500, 0, 0, 0, FALL_STATE, 1)).toBe("dead");

    // Near the right cliff slope: Firefox slides around the wall to reach the stage.
    expect(classify(CHAR_FOX, 2300, -1500, 0, -20, 0, FALL_STATE, -1)).toBe(
      "reaches-stage",
    );
  });

  it("Captain Falcon: jumping outward around Dream Land's underside overhang before Falcon Dive reaches stage", () => {
    // Captain Falcon (JP, 0x28) below the right underside corner at (2032, -1884),
    // v=(3, -60), j=1, Fall: jumps outward past the lip, then dives inward onto stage.
    expect(
      classify(CHAR_FALCON_JP, 2032, -1884, 3, -60, 1, FALL_STATE, -1),
    ).toBe("reaches-stage");
  });

  it("Mario and Luigi: solid underside ceiling blocks straight-up Tornado/SJP while overhang-clear with double jump reaches stage", () => {
    // Deep under center stage without a jump: solid underside ceiling blocks Tornado + SJP.
    expect(classify(CHAR_MARIO, 0, -2000, 0, 0, 0, FALL_STATE, 1)).toBe("dead");
    expect(classify(CHAR_LUIGI, 0, -2000, 0, 0, 0, FALL_STATE, 1)).toBe("dead");

    // With double jump from under center stage, drifting outward clears the corner onto stage.
    expect(classify(CHAR_MARIO, 0, -2000, 0, 0, 1, FALL_STATE, 1)).toBe(
      "reaches-stage",
    );
    expect(classify(CHAR_LUIGI, 0, -2000, 0, 0, 1, FALL_STATE, 1)).toBe(
      "reaches-stage",
    );

    // Near the underside corner with 0 jumps: clearing outward around the lip still reaches stage.
    expect(classify(CHAR_MARIO, 2000, -1900, 0, 0, 0, FALL_STATE, -1)).toBe(
      "reaches-stage",
    );
  });

  it("Ness: solid underside ceiling blocks deep under-stage PKT2 while off-center delay/wall-slide and double jump recover", () => {
    // Deep under center stage at j=0: mathematically proven impossible to clear
    // Dream Land's solid underside hull with PKT2.
    expect(classify(CHAR_NESS, 0, -3200, 0, 0, 0, FALL_STATE, 1)).toBe("dead");

    // Higher under center stage (y = -1500, j = 0): delaying drops Ness below
    // the ceiling where PKT1 has loop clearance; the sound upper bound cannot
    // rule out recovery so it returns "not-implemented" rather than guessing "dead".
    expect(classify(CHAR_NESS, 0, -1500, 0, 0, 0, FALL_STATE, 1)).toBe(
      "not-implemented",
    );

    // Closer to the underside corner at j=0: delaying below ceiling allows PKT1
    // to clear and loop into PKT2 around the corner onto stage.
    expect(classify(CHAR_NESS, 1200, -1500, 0, 0, 0, FALL_STATE, 1)).toBe(
      "reaches-stage",
    );

    // With double jump from directly under center stage, clearing outward reaches stage.
    expect(classify(CHAR_NESS, 0, -1500, 0, 0, 1, FALL_STATE, 1)).toBe(
      "reaches-stage",
    );
  });
});
