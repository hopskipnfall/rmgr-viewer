import { GoodName } from "@hopskipnfall/rmgr";
import { describe, it, expect } from "vitest";
import type { Frame, PortIndex, Replay } from "@hopskipnfall/rmgr";
import {
  computeEdgeGuardEvents,
  computeEdgeGuardStats,
  isOutsideDiagonalZone,
  isOutsideZone,
  recoveryZoneBoundary,
  type EdgeGuardEvent,
} from "./edgeGuard.js";
import { DREAM_LAND_STAGE_ID } from "./stageGeometry.js";

function makeMockReplay(frames: Frame[]): Replay {
  return {
    header: {
      version: 5,
      fileId: null,
      familyVersion: 0,
      gameFamily: "smash64",
      goodName: GoodName.SuperSmashBros_U,
      clientName: "",
      recorderSchemaVersion: 1,
      recordedAtEpochMillis: 1724300000000,
      uncompressedLength: 0,
      compressedLength: 0,
    },
    matchStart: {
      playerNames: ["nue", "Kurabba", "", ""],
      slotType: ["human", "human", "empty", "empty"],
    },
    matchSettings: {
      stageId: DREAM_LAND_STAGE_ID,
      gameType: 2,
      stockCountSetting: 4,
      timeLimitMinutes: 100,
      damageRatio: 100,
      itemFrequency: 0,
      teamsEnabled: false,
      handicapMode: "off",
      characterId: [9, 8, 0, 0], // Pikachu, Kirby
      costumeId: [0, 0, 0, 0],
      teamColor: [0, 0, 0, 0],
      portTeam: [0, 1, 0, 0],
      portHandicap: [0, 0, 0, 0],
      portCpuLevel: [0, 0, 0, 0],
    },
    frames,
    matchEnd: {
      finalFrame: frames.at(-1)?.frame ?? 0,
      endReason: "normal",
    },
    matchResult: {
      placements: [1, 2, -1, -1],
    },
  };
}

interface PortState {
  state: number;
  x: number;
  y: number;
  dmg?: number;
  stocks?: number;
  grounded?: boolean;
  hitstun?: number;
  jumps?: number;
}

function makeFrame(frameNumber: number, p0: PortState, p1: PortState): Frame {
  const post = (port: PortIndex, characterId: number, p: PortState) => ({
    input: {
      frame: frameNumber,
      port,
      buttons: 0,
      stickX: 0,
      stickY: 0,
    },
    state: {
      frame: frameNumber,
      port,
      characterId,
      actionStateId: p.state,
      positionX: p.x,
      positionY: p.y,
      facingDirection: 1 as const,
      velocityX: 0,
      velocityY: 0,
      damagePercent: p.dmg ?? 0,
      stocksRemaining: p.stocks ?? 3,
      jumpsRemaining: p.jumps ?? 0,
      grounded: p.grounded ?? false,
      hurtboxState: 0,
      hitstunCounter: p.hitstun ?? 0,
      actionFrameCounter: 0,
      comboHitCount: 0,
    },
  });

  return {
    frame: frameNumber,
    ports: [
      post(0 as PortIndex, 9, p0),
      post(1 as PortIndex, 8, p1),
    ] as unknown as Frame["ports"],
  };
}

// Comfortably outside isOutsideZone()'s Dream Land boundary at y=1000 (see
// edgeGuard.ts) - the edge-guarder (port 0) stays put on stage the whole
// time at (0, 0), grounded, never in hitstun.
const OFFSTAGE_X = 5000;
const ONSTAGE = { state: 0x0e, x: 0, y: 0, grounded: true, hitstun: 0 };

describe("computeEdgeGuardEvents", () => {
  it("does not resolve recovery-success while the recovering player is grabbed right after landing, even if the grab+throw ends in death", () => {
    // Real bug report: 260823171117-Wario-Player-30.rmgr, frame 9123 -- Wario lands, is
    // immediately grabbed, back-thrown, and killed, but the situation had already resolved
    // "recovery-success" (via the grounded-safety-clock) before the death registered, because
    // grab/throw action states aren't hitstun and the clock kept running straight through them.
    const frames: Frame[] = [];

    // f0-f9: port 1 falling offstage, actionable, un-grounded - situation opens.
    for (let f = 0; f <= 9; f++) {
      frames.push(
        makeFrame(f, ONSTAGE, {
          state: 0x39,
          x: OFFSTAGE_X - f * 50,
          y: 1000 - f * 20,
          grounded: false,
          hitstun: 0,
        }),
      );
    }
    // f10: lands, grounded and actionable - hasTouchedGround latches true, streak starts.
    frames.push(
      makeFrame(10, ONSTAGE, {
        state: 0x0e,
        x: 1400,
        y: 0,
        grounded: true,
        hitstun: 0,
      }),
    );
    // f11: grabbed (CaptureWait) almost immediately after landing - well under the 30-frame
    // safety window. Under the bug, the streak (still only 1 frame in) wouldn't yet have
    // resolved success on its own here, so this alone doesn't reproduce it -- the bug needs the
    // grab+throw sequence itself to run long enough for the streak to keep silently climbing
    // through it. f11-f40: held in the grab (30 frames - long enough that, if grab/throw were
    // wrongly treated as "safe" like the pre-fix code did, the streak would hit 30 and resolve
    // success right in the middle of the grab).
    for (let f = 11; f <= 40; f++) {
      frames.push(
        makeFrame(f, ONSTAGE, {
          state: 0x0ac,
          x: 1400,
          y: 0,
          grounded: false,
          hitstun: 0,
        }),
      );
    }
    // f41: thrown (DamageThrown).
    frames.push(
      makeFrame(41, ONSTAGE, {
        state: 0x0ba,
        x: 1400,
        y: 0,
        grounded: false,
        hitstun: 0,
      }),
    );
    // f42: dies (stock lost) - the real, final resolution.
    frames.push(
      makeFrame(42, ONSTAGE, {
        state: 0x00,
        x: OFFSTAGE_X,
        y: -4000,
        grounded: false,
        hitstun: 0,
        stocks: 2,
      }),
    );

    const replay = makeMockReplay(frames);
    const events = computeEdgeGuardEvents(replay);

    // Exactly one situation, resolved by the actual death - no spurious "recovery-success" from
    // the 0.5s clock running through the grab/throw sequence.
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      kind: "situation-entered",
      frameIndex: 0,
      recoveringPort: 1,
      edgeGuardingPort: 0,
    });
    expect(events[1]).toMatchObject({
      kind: "recovery-failure",
      frameIndex: 42,
      recoveringPort: 1,
      edgeGuardingPort: 0,
    });
  });

  it("keeps a recovery situation open through a hit that lands right after a landing, instead of resolving it early", () => {
    const frames: Frame[] = [];

    // f0-f9: port 1 falling offstage, actionable, un-grounded - situation opens.
    for (let f = 0; f <= 9; f++) {
      frames.push(
        makeFrame(f, ONSTAGE, {
          state: 0x39,
          x: OFFSTAGE_X - f * 50,
          y: 1000 - f * 20,
          grounded: false,
          hitstun: 0,
        }),
      );
    }

    // f10: port 1 lands on a platform, actionable - hasTouchedGround should
    // latch true here.
    frames.push(
      makeFrame(10, ONSTAGE, {
        state: 0x0e,
        x: 1400,
        y: 907,
        grounded: true,
        hitstun: 0,
        dmg: 90,
      }),
    );

    // f11: immediately hit again - launched back offstage, damage jumps,
    // large hitstun. This is the exact real-replay scenario (see the
    // 260828205834-nue-Kurabba-6.rmgr bug report): landing on the side
    // platform, then getting hit before 0.5s of safety has passed.
    frames.push(
      makeFrame(11, ONSTAGE, {
        state: 0x37,
        x: 1350,
        y: 950,
        grounded: false,
        hitstun: 40,
        dmg: 100,
      }),
    );

    // f12-f51: hitstun counting down to 0, still airborne, drifting back
    // offstage - never actually safe again.
    for (let f = 12; f <= 51; f++) {
      const hitstun = Math.max(0, 40 - (f - 11));
      frames.push(
        makeFrame(f, ONSTAGE, {
          state: hitstun > 0 ? 0x37 : 0x39,
          x: OFFSTAGE_X - (f - 12) * 60,
          y: 900 - (f - 12) * 40,
          grounded: false,
          hitstun,
          dmg: 100,
        }),
      );
    }

    // f52: dies (stock lost) - the real, final resolution.
    frames.push(
      makeFrame(52, ONSTAGE, {
        state: 0x00,
        x: OFFSTAGE_X - 2500,
        y: -4000,
        grounded: false,
        hitstun: 0,
        dmg: 100,
        stocks: 2,
      }),
    );

    const replay = makeMockReplay(frames);
    const events = computeEdgeGuardEvents(replay);

    // Exactly one situation, resolved by the actual death - no spurious
    // "recovery-success" from the 0.5s clock resuming mid-flight after the
    // post-landing hit's hitstun happened to run out.
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      kind: "situation-entered",
      frameIndex: 0,
      recoveringPort: 1,
      edgeGuardingPort: 0,
    });
    expect(events[1]).toMatchObject({
      kind: "recovery-failure",
      frameIndex: 52,
      recoveringPort: 1,
      edgeGuardingPort: 0,
    });
  });

  it("still resolves recovery-success normally when the player lands and stays safe for 0.5s", () => {
    const frames: Frame[] = [];

    for (let f = 0; f <= 9; f++) {
      frames.push(
        makeFrame(f, ONSTAGE, {
          state: 0x39,
          x: OFFSTAGE_X - f * 50,
          y: 1000 - f * 20,
          grounded: false,
          hitstun: 0,
        }),
      );
    }

    // Lands at f10 and stays grounded, un-hit, for 30+ frames - a clean
    // recovery with no interrupting hit.
    for (let f = 10; f <= 45; f++) {
      frames.push(
        makeFrame(f, ONSTAGE, {
          state: 0x0e,
          x: 1400,
          y: 907,
          grounded: true,
          hitstun: 0,
        }),
      );
    }

    const replay = makeMockReplay(frames);
    const events = computeEdgeGuardEvents(replay);

    expect(events).toHaveLength(2);
    expect(events[0]?.kind).toBe("situation-entered");
    expect(events[1]?.kind).toBe("recovery-success");
    // Resolves once safeFrameStreak reaches RECOVERY_GROUNDED_FRAMES (30) -
    // the landing frame itself (f10) already counts as streak 1, so the
    // 30th counted frame is f10 + 29 = f39.
    expect(events[1]?.frameIndex).toBe(39);
  });

  it("treats below-stage positions under the hull and deep below the cliff as outside the zone without flagging ledge hangs", () => {
    // Directly underneath Dream Land's solid underside hull (|x| <= 2318, y < -1072)
    expect(isOutsideZone(0, -1100)).toBe(true);
    expect(isOutsideZone(-2000, -1200)).toBe(true);
    // Deep below the cliff wall (2318 < |x| <= 2916, y < -1400)
    expect(isOutsideZone(-2691, -1990)).toBe(true);
    expect(isOutsideZone(2571, -1418)).toBe(true);
    // Normal ledge hangs (Pikachu at -328, DK at -948) and routine fast-fall ledge drops
    expect(isOutsideZone(-2375, -328)).toBe(false);
    expect(isOutsideZone(-2318, -948)).toBe(false);
    expect(isOutsideZone(-2439, -1078)).toBe(false);
    // Normal onstage position
    expect(isOutsideZone(0, 0)).toBe(false);
  });

  it("opens on the player tumbling deep below stage rather than inverting roles onto a chasing edge-guarder", () => {
    // Mirrors 260828205834-nue-Kurabba-11.rmgr f832..f862: P0 is knocked straight down
    // inside |x| <= 2916 while P1 jumps offstage to chase with Dair past x = -2916.
    const frames: Frame[] = [
      // f0: both grounded onstage (clears initial danger state)
      makeFrame(0, ONSTAGE, { ...ONSTAGE, x: -500 }),
      // f1: P0 hit into hitstun off the left lip
      makeFrame(
        1,
        { state: 0x34, x: -2571, y: -200, hitstun: 10 },
        { ...ONSTAGE, x: -1800, jumps: 5 },
      ),
      // f2: P0 exits hitstun in Tumble deep below the cliff (y < -1400), P1 chases high
      makeFrame(
        2,
        { state: 0x39, x: -2571, y: -1450, hitstun: 0, jumps: 1 },
        { state: 0xd5, x: -2600, y: 400, hitstun: 0, jumps: 5 },
      ),
      // f3: P1 crosses past x = -2916 while P0 is still falling at (-2691, -1990)
      makeFrame(
        3,
        { state: 0x39, x: -2691, y: -1990, hitstun: 0, jumps: 1 },
        { state: 0xd5, x: -2954, y: 140, hitstun: 0, jumps: 5 },
      ),
      // f4: P0 dies
      makeFrame(
        4,
        { state: 0x00, x: -2691, y: -3600, stocks: 2 },
        { state: 0x1a, x: -2500, y: 200, jumps: 5 },
      ),
    ];

    const events = computeEdgeGuardEvents(makeMockReplay(frames));
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      kind: "situation-entered",
      frameIndex: 2,
      recoveringPort: 0,
      edgeGuardingPort: 1,
    });
    expect(events[1]).toMatchObject({
      kind: "recovery-failure",
      frameIndex: 4,
      recoveringPort: 0,
      edgeGuardingPort: 1,
    });
  });

  it("does not open a phantom edge-guard when a player voluntarily jumps offstage at normal altitude", () => {
    // Mirrors 260828205834-nue-Kurabba-1.rmgr f918 and Kurabba-12.rmgr f4336:
    // P0 voluntarily jumps past |x| > 2916 at high Y without ever being hit, then returns.
    const frames: Frame[] = [
      makeFrame(0, ONSTAGE, { ...ONSTAGE, x: 500 }),
      makeFrame(
        1,
        { state: 0x16, x: -3065, y: 981, jumps: 1 },
        { ...ONSTAGE, x: -1900 },
      ),
      makeFrame(
        2,
        { state: 0xd1, x: -3400, y: 600, jumps: 1 },
        { state: 0x54, x: -2375, y: -328, jumps: 1 },
      ),
      makeFrame(3, ONSTAGE, { ...ONSTAGE, x: -1500 }),
    ];

    const events = computeEdgeGuardEvents(makeMockReplay(frames));
    expect(events).toHaveLength(0);
  });

  it("still opens a recovery situation when a player voluntarily goes deep below the stage and must recover", () => {
    // Mirrors 260828205834-nue-Kurabba-1.rmgr f2058: P0 went deep chasing offstage
    // without taking a hit, dropped below -1400 with 0 jumps, and died.
    const frames: Frame[] = [
      makeFrame(0, ONSTAGE, { ...ONSTAGE, x: 500 }),
      makeFrame(
        1,
        { state: 0xeb, x: 3306, y: -1470, jumps: 0 },
        { ...ONSTAGE, x: 2000 },
      ),
      makeFrame(
        2,
        { state: 0x00, x: 3306, y: -3600, jumps: 0, stocks: 2 },
        { ...ONSTAGE, x: 2000 },
      ),
    ];

    const events = computeEdgeGuardEvents(makeMockReplay(frames));
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      kind: "situation-entered",
      frameIndex: 1,
      recoveringPort: 0,
      edgeGuardingPort: 1,
    });
    expect(events[1]).toMatchObject({
      kind: "recovery-failure",
      frameIndex: 2,
      recoveringPort: 0,
      edgeGuardingPort: 1,
    });
  });

  it("does not open a situation on frame 0 when a player starts voluntarily airborne offstage without hitstun or a forced-recovery state", () => {
    // Verifies inDanger starts false (no test-fixture leak into production code):
    // a high-altitude Fall (0x1a) at frame 0 without prior hitstun/Tumble does not open.
    const frames: Frame[] = [
      makeFrame(
        0,
        { state: 0x1a, x: -3500, y: 500, jumps: 1 },
        { ...ONSTAGE, x: 0 },
      ),
      makeFrame(1, ONSTAGE, { ...ONSTAGE, x: 0 }),
    ];
    expect(computeEdgeGuardEvents(makeMockReplay(frames))).toHaveLength(0);
  });

  it("distinguishes isOutsideDiagonalZone from below-stage space and exposes the full polygon via recoveryZoneBoundary", () => {
    expect(isOutsideDiagonalZone(3000, 0)).toBe(true);
    expect(isOutsideDiagonalZone(0, -1500)).toBe(false);
    expect(isOutsideDiagonalZone(2500, -1500)).toBe(false);

    expect(recoveryZoneBoundary(DREAM_LAND_STAGE_ID)).toEqual({
      xAtLow: 2916,
      yLow: 58,
      xAtHigh: 3570,
      yHigh: 4158,
      xLedgeHalf: 2318,
      yBottom: -1072,
      yCliffBottom: -1400,
    });
    expect(recoveryZoneBoundary(undefined)).toBeNull();
  });
});

describe("computeEdgeGuardStats", () => {
  const PORT_RECOVERING = 1 as PortIndex;
  const PORT_GUARDING = 0 as PortIndex;

  // Two situations: one at enteredFrameIndex=10 (resolves success at 20), one at
  // enteredFrameIndex=100 (resolves failure at 110).
  const events: EdgeGuardEvent[] = [
    {
      frame: 10,
      frameIndex: 10,
      kind: "situation-entered",
      recoveringPort: PORT_RECOVERING,
      edgeGuardingPort: PORT_GUARDING,
    },
    {
      frame: 20,
      frameIndex: 20,
      kind: "recovery-success",
      recoveringPort: PORT_RECOVERING,
      edgeGuardingPort: PORT_GUARDING,
    },
    {
      frame: 100,
      frameIndex: 100,
      kind: "situation-entered",
      recoveringPort: PORT_RECOVERING,
      edgeGuardingPort: PORT_GUARDING,
    },
    {
      frame: 110,
      frameIndex: 110,
      kind: "recovery-failure",
      recoveringPort: PORT_RECOVERING,
      edgeGuardingPort: PORT_GUARDING,
    },
  ];

  it("counts both situations when nothing is excluded", () => {
    const stats = computeEdgeGuardStats(events, PORT_RECOVERING);
    expect(stats.recoverySituations).toBe(2);
    expect(stats.recoverySuccesses).toBe(1);
  });

  it("drops an excluded situation from both the numerator and denominator, not just the numerator", () => {
    // Exclude the first situation (the successful one) -- its success must NOT still be counted,
    // and the situation itself must not still inflate the denominator.
    const excluded = new Set([10]);

    const stats = computeEdgeGuardStats(events, PORT_RECOVERING, excluded);
    expect(stats.recoverySituations).toBe(1);
    expect(stats.recoverySuccesses).toBe(0);
  });

  it("excluding the second situation doesn't affect the first", () => {
    const excluded = new Set([100]);

    const stats = computeEdgeGuardStats(events, PORT_RECOVERING, excluded);
    expect(stats.recoverySituations).toBe(1);
    expect(stats.recoverySuccesses).toBe(1);
  });
});
