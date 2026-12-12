import { GoodName } from "@hopskipnfall/rmgr";
import { describe, it, expect } from "vitest";
import {
  isLedgeState,
  type Frame,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";
import {
  computeLedgeTrapEvents,
  computeLedgeTrapStats,
  buildRecoveryMap,
} from "./ledgeTrap.js";
import { DREAM_LAND_STAGE_ID } from "./stageGeometry.js";
import { computeNeutralHitEvents } from "./neutralHits.js";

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
      playerNames: ["kusora", "nue", "", ""],
      slotType: ["human", "human", "empty", "empty"],
    },
    matchSettings: {
      stageId: DREAM_LAND_STAGE_ID,
      gameType: 2,
      stockCountSetting: 3,
      timeLimitMinutes: 100,
      damageRatio: 100,
      itemFrequency: 0,
      teamsEnabled: false,
      handicapMode: "off",
      characterId: [41, 39, 0, 0],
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
      placements: [2, 1, -1, -1],
    },
  };
}

function makeFrame(
  frameNumber: number,
  p0: {
    state: number;
    x: number;
    y: number;
    dmg?: number;
    stocks?: number;
    grounded?: boolean;
    hitstun?: number;
    comboHit?: number;
  },
  p1: {
    state: number;
    x: number;
    y: number;
    dmg?: number;
    stocks?: number;
    grounded?: boolean;
    hitstun?: number;
    comboHit?: number;
  },
): Frame {
  return {
    frame: frameNumber,
    ports: [
      {
        input: {
          frame: frameNumber,
          port: 0 as PortIndex,
          buttons: 0,
          stickX: 0,
          stickY: 0,
        },
        state: {
          frame: frameNumber,
          port: 0 as PortIndex,
          characterId: 41,
          actionStateId: p0.state,
          positionX: p0.x,
          positionY: p0.y,
          facingDirection: 1,
          velocityX: 0,
          velocityY: 0,
          damagePercent: p0.dmg ?? 0,
          stocksRemaining: p0.stocks ?? 4,
          jumpsRemaining: 0,
          grounded: p0.grounded ?? false,
          hurtboxState: 0,
          hitstunCounter: p0.hitstun ?? 0,
          actionFrameCounter: 0,
          comboHitCount: p0.comboHit ?? 0,
        },
      },
      {
        input: {
          frame: frameNumber,
          port: 1 as PortIndex,
          buttons: 0,
          stickX: 0,
          stickY: 0,
        },
        state: {
          frame: frameNumber,
          port: 1 as PortIndex,
          characterId: 39,
          actionStateId: p1.state,
          positionX: p1.x,
          positionY: p1.y,
          facingDirection: -1,
          velocityX: 0,
          velocityY: 0,
          damagePercent: p1.dmg ?? 0,
          stocksRemaining: p1.stocks ?? 4,
          jumpsRemaining: 0,
          grounded: p1.grounded ?? true,
          hurtboxState: 0,
          hitstunCounter: p1.hitstun ?? 0,
          actionFrameCounter: 0,
          comboHitCount: p1.comboHit ?? 0,
        },
      },
    ] as unknown as Frame["ports"],
  };
}

describe("Ledge Trap & Getup analysis", () => {
  it("recognizes all ledge action states (0x54..0x63)", () => {
    for (let st = 0x54; st <= 0x63; st++) {
      expect(isLedgeState(st)).toBe(true);
    }
  });

  it("detects failed ledge getup when grabbed out of slow ledge roll and thrown offstage", () => {
    const frames: Frame[] = [];

    // F0: Port 0 grabs ledge at 126% damage (CliffCatch)
    frames.push(
      makeFrame(
        0,
        { state: 0x54, x: -2400, y: -450, dmg: 126 },
        { state: 0x9a, x: -2000, y: 0 },
      ),
    );
    // F1..F5: CliffWait
    for (let f = 1; f <= 5; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x55, x: -2378, y: -450, dmg: 126 },
          { state: 0x0a, x: -2000, y: 0 },
        ),
      );
    }
    // F6..F15: CliffSlow (0x59)
    for (let f = 6; f <= 15; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x59, x: -2378, y: -400, dmg: 126 },
          { state: 0x0a, x: -2000, y: 0 },
        ),
      );
    }
    // F16..F25: CliffEscapeSlow1 (0x62)
    for (let f = 16; f <= 25; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x62, x: -2378, y: -200, dmg: 126 },
          { state: 0x0a, x: -2000, y: 0 },
        ),
      );
    }
    // F26..F35: CliffEscapeSlow2 (0x63) grounded on stage
    for (let f = 26; f <= 35; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x63, x: -1600, y: 0, dmg: 126, grounded: true },
          { state: 0xa6, x: -1300, y: 0 },
        ),
      );
    }
    // F36..F45: Port 1 grabs Port 0 (0xab CapturePull, 0xac CaptureWait)
    for (let f = 36; f <= 45; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0xac, x: -1600, y: 0, dmg: 126, grounded: true },
          { state: 0xa8, x: -1300, y: 0 },
        ),
      );
    }
    // F46: Port 1 throws Port 0 offstage into DamageFly (0x34) at x = -2500
    frames.push(
      makeFrame(
        46,
        { state: 0x34, x: -2500, y: 400, dmg: 135, hitstun: 50 },
        { state: 0xa9, x: -1600, y: 0 },
      ),
    );

    const replay = makeMockReplay(frames);
    const events = computeLedgeTrapEvents(replay);

    expect(events.length).toBe(2);
    expect(events[0]?.kind).toBe("ledge-getup-entered");
    expect(events[0]?.damageAtEntry).toBe(126);
    expect(events[0]?.isUnder100).toBe(false);

    expect(events[1]?.kind).toBe("ledge-getup-failure");
    expect(events[1]?.frame).toBe(46);
    expect(events[1]?.isUnder100).toBe(false);

    // Verify neutral hits ignores this grab during the ledge trap
    const neutralEvents = computeNeutralHitEvents(replay);
    expect(neutralEvents.length).toBe(0);

    // Check stats aggregation
    const p0Stats = computeLedgeTrapStats(events, 0);
    expect(p0Stats.ledgeGetupSituations).toBe(1);
    expect(p0Stats.ledgeGetupSuccesses).toBe(0);
    expect(p0Stats.ledgeGetupOver100Situations).toBe(1);
    expect(p0Stats.ledgeGetupOver100Successes).toBe(0);
    expect(p0Stats.ledgeGetupUnder100Situations).toBe(0);

    const p1Stats = computeLedgeTrapStats(events, 1);
    expect(p1Stats.ledgeTrapSituations).toBe(1);
    expect(p1Stats.ledgeTrapSuccesses).toBe(1);
    expect(p1Stats.ledgeTrapOver100Situations).toBe(1);
    expect(p1Stats.ledgeTrapOver100Successes).toBe(1);
  });

  it("detects successful ledge getup when remaining grounded and safe for 30 frames after exiting ledge animation", () => {
    const frames: Frame[] = [];

    // F0: Port 1 grabs ledge at 45% damage (<100%)
    frames.push(
      makeFrame(
        0,
        { state: 0x0a, x: 0, y: 0 },
        { state: 0x54, x: 2400, y: -450, dmg: 45 },
      ),
    );
    // F1..F5: CliffQuick (0x56)
    for (let f = 1; f <= 5; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x0a, x: 0, y: 0 },
          { state: 0x56, x: 2350, y: -300, dmg: 45 },
        ),
      );
    }
    // F6..F10: CliffClimbQuick2 (0x57)
    for (let f = 6; f <= 10; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x0a, x: 0, y: 0 },
          { state: 0x57, x: 2200, y: 0, dmg: 45, grounded: true },
        ),
      );
    }
    // F11..F40: Stand / Wait on stage (0x0a) grounded and safe for 30 frames
    for (let f = 11; f <= 40; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x0a, x: 0, y: 0 },
          { state: 0x0a, x: 2000, y: 0, dmg: 45, grounded: true },
        ),
      );
    }

    const replay = makeMockReplay(frames);
    const events = computeLedgeTrapEvents(replay);

    expect(events.length).toBe(2);
    expect(events[0]?.kind).toBe("ledge-getup-entered");
    expect(events[0]?.isUnder100).toBe(true);
    expect(events[0]?.damageAtEntry).toBe(45);

    expect(events[1]?.kind).toBe("ledge-getup-success");
    expect(events[1]?.isUnder100).toBe(true);

    const p1Stats = computeLedgeTrapStats(events, 1);
    expect(p1Stats.ledgeGetupSituations).toBe(1);
    expect(p1Stats.ledgeGetupSuccesses).toBe(1);
    expect(p1Stats.ledgeGetupUnder100Situations).toBe(1);
    expect(p1Stats.ledgeGetupUnder100Successes).toBe(1);
  });

  it("correctly classifies ledge getup onto platform with shield and attack as success", () => {
    const frames: Frame[] = [];

    // F0: Port 1 grabs ledge at 104% (CliffWait)
    frames.push(
      makeFrame(
        0,
        { state: 0x0a, x: -1800, y: 0, dmg: 156 },
        { state: 0x55, x: -2378, y: -450, dmg: 104 },
      ),
    );
    // F1..F20: Drop and jump aerial toward platform
    for (let f = 1; f <= 20; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x0a, x: -1800, y: 0, dmg: 156 },
          { state: 0xd2, x: -2378 + f * 50, y: -450 + f * 60, dmg: 104 },
        ),
      );
    }
    // F21..F25: Land on platform (y = 904) in LandingLight (0x1f)
    for (let f = 21; f <= 25; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0xcc, x: -1400, y: 0, dmg: 156 },
          { state: 0x1f, x: -1275, y: 904, dmg: 104, grounded: true },
        ),
      );
    }
    // F26..F30: Shield on platform
    for (let f = 26; f <= 30; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0xcc, x: -1400, y: 0, dmg: 156 },
          { state: 0x99, x: -1275, y: 904, dmg: 104, grounded: true },
        ),
      );
    }
    // F31..F60: Platform drop through (0x22 Pass) and remain safe on stage for 30+ frames
    for (let f = 31; f <= 60; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0xcc, x: -1400, y: 0, dmg: 156 },
          { state: 0x22, x: -1275, y: 904 - (f - 30) * 15, dmg: 104 },
        ),
      );
    }

    const replay = makeMockReplay(frames);
    const events = computeLedgeTrapEvents(replay);

    expect(events.length).toBe(2);
    expect(events[0]?.kind).toBe("ledge-getup-entered");
    expect(events[0]?.ledgePort).toBe(1);
    expect(events[1]?.kind).toBe("ledge-getup-success");
    expect(events[1]?.ledgePort).toBe(1);
  });

  it("detects successful ledge getup when ledge-hopping with aerial counter-attack onto stage", () => {
    const frames: Frame[] = [];

    // F0: Port 0 grabs ledge at 80% (CliffWait)
    frames.push(
      makeFrame(
        0,
        { state: 0x55, x: -2378, y: -450, dmg: 80 },
        { state: 0x0a, x: -1800, y: 0, dmg: 50 },
      ),
    );
    // F1..F10: Ledge hop aerial (Fall 0x1a -> JumpAerial 0x18 -> Fair 0xd2)
    for (let f = 1; f <= 10; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0xd2, x: -2000 + f * 50, y: 100, dmg: 80 },
          { state: 0x0a, x: -1600, y: 0, dmg: 50 },
        ),
      );
    }
    // F11: Attack lands on opponent (Port 1 enters hitstun 0x33, dmg 50 -> 64)
    frames.push(
      makeFrame(
        11,
        { state: 0xd2, x: -1500, y: 80, dmg: 80 },
        { state: 0x33, x: -1300, y: 50, dmg: 64, hitstun: 30 },
      ),
    );

    const replay = makeMockReplay(frames);
    const events = computeLedgeTrapEvents(replay);

    expect(events.length).toBe(2);
    expect(events[0]?.kind).toBe("ledge-getup-entered");
    expect(events[1]?.kind).toBe("ledge-getup-success");
    expect(events[1]?.frame).toBe(11);
  });

  it("does not start a recovery situation in buildRecoveryMap while the launched player is in continuous hitstun", () => {
    const frames: Frame[] = [];

    // F0-F20: Port 0 launched offstage in hitstun (x = 3500, hitstun = 30), Port 1 chases offstage (x = 3200, hitstun = 0)
    for (let f = 0; f <= 20; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x33, x: 3500, y: -200, hitstun: 30 - f, dmg: 80 },
          { state: 0xd2, x: 3200, y: 100, hitstun: 0, dmg: 20 },
        ),
      );
    }
    // F21: Port 0 dies (DeadD 0x000)
    frames.push(
      makeFrame(
        21,
        { state: 0x00, x: 3500, y: -3000, hitstun: 0, stocks: 3 },
        { state: 0x1a, x: 3000, y: -500, hitstun: 0, stocks: 4 },
      ),
    );

    const replay = makeMockReplay(frames);
    const recoveryMap = buildRecoveryMap(replay);

    // Should NEVER have been marked as in recovery since hitstun never ended
    for (let f = 0; f <= 21; f++) {
      expect(recoveryMap[f]).toBeNull();
    }
  });

  it("resolves ledge-getup-failure when spiked straight down below the cliff (y < -1400 inside |x| <= 2916)", () => {
    const frames: Frame[] = [];
    // F0-F4: Port 0 grabs and hangs on the left ledge
    frames.push(
      makeFrame(
        0,
        { state: 0x54, x: -2400, y: -450, dmg: 70 },
        { state: 0x0a, x: -2000, y: 0, dmg: 20 },
      ),
    );
    for (let f = 1; f <= 4; f++) {
      frames.push(
        makeFrame(
          f,
          { state: 0x55, x: -2378, y: -450, dmg: 70 },
          { state: 0x0a, x: -2000, y: 0, dmg: 20 },
        ),
      );
    }
    // F5-F6: Port 0 drops and gets spiked straight down inside |x| <= 2916 past y < -1400
    frames.push(
      makeFrame(
        5,
        { state: 0x34, x: -2500, y: -900, dmg: 86, hitstun: 30 },
        { state: 0xd5, x: -2200, y: 100, dmg: 20, grounded: false },
      ),
    );
    frames.push(
      makeFrame(
        6,
        { state: 0x34, x: -2500, y: -1500, dmg: 86, hitstun: 29 },
        { state: 0xd5, x: -2200, y: 50, dmg: 20, grounded: false },
      ),
    );

    const events = computeLedgeTrapEvents(makeMockReplay(frames));
    expect(events).toHaveLength(2);
    expect(events[0]?.kind).toBe("ledge-getup-entered");
    expect(events[1]).toMatchObject({
      kind: "ledge-getup-failure",
      frame: 6,
      ledgePort: 0,
      trapPort: 1,
    });
  });

  it("tracks under-stage recoveries in buildRecoveryMap so a ledge-hogging defender does not open a false ledge-trap", () => {
    const frames: Frame[] = [
      // F0: Port 1 is in hitstun directly underneath Dream Land (|x| <= 2318, y < -1072)
      makeFrame(
        0,
        { state: 0x0a, x: -2000, y: 0, grounded: true },
        { state: 0x34, x: -1200, y: -1500, hitstun: 5, grounded: false },
      ),
      // F1: Port 1 exits hitstun underneath Dream Land (recovery active); Port 0 grabs ledge to hog
      makeFrame(
        1,
        { state: 0x54, x: -2378, y: -330, grounded: false },
        { state: 0x39, x: -1200, y: -1550, hitstun: 0, grounded: false },
      ),
      // F2: Port 0 holds ledge while Port 1 is still recovering underneath
      makeFrame(
        2,
        { state: 0x55, x: -2378, y: -330, grounded: false },
        { state: 0x39, x: -1000, y: -1600, hitstun: 0, grounded: false },
      ),
    ];

    const replay = makeMockReplay(frames);
    const recoveryMap = buildRecoveryMap(replay);
    expect(recoveryMap[1]).toBe(1);
    expect(recoveryMap[2]).toBe(1);
    // Because Port 1 is actively recovering underneath, Port 0 grabbing ledge is an edge-guard hog, not a ledge-trap
    expect(computeLedgeTrapEvents(replay)).toHaveLength(0);
  });

  it("ignores voluntary offstage chases in buildRecoveryMap so an edge-guarder hopping offstage does not suppress a ledge-trap", () => {
    const frames: Frame[] = [
      // F0: Both grounded on stage
      makeFrame(
        0,
        { state: 0x0a, x: 1800, y: 0, grounded: true },
        { state: 0x0a, x: 2000, y: 0, grounded: true },
      ),
      // F1: Port 1 voluntarily jumps offstage (no prior hitstun/capture) while Port 0 grabs the ledge
      makeFrame(
        1,
        { state: 0x54, x: 2378, y: -330, grounded: false },
        { state: 0xd3, x: 3300, y: 300, grounded: false },
      ),
      // F2: Port 1 still voluntarily offstage, Port 0 hangs on ledge
      makeFrame(
        2,
        { state: 0x55, x: 2378, y: -330, grounded: false },
        { state: 0x1a, x: 3200, y: 200, grounded: false },
      ),
    ];

    const replay = makeMockReplay(frames);
    const recoveryMap = buildRecoveryMap(replay);
    expect(recoveryMap[1]).toBeNull();
    expect(recoveryMap[2]).toBeNull();

    const events = computeLedgeTrapEvents(replay);
    expect(events[0]).toMatchObject({
      kind: "ledge-getup-entered",
      frame: 1,
      ledgePort: 0,
      trapPort: 1,
    });
  });

  it("clears buildRecoveryMap immediately on Dead* states even before stocksRemaining decrements", () => {
    const frames: Frame[] = [
      // F0: Port 1 in hitstun offstage
      makeFrame(
        0,
        { state: 0x0a, x: 1800, y: 0, grounded: true, stocks: 4 },
        {
          state: 0x33,
          x: 3200,
          y: 100,
          hitstun: 5,
          grounded: false,
          stocks: 4,
        },
      ),
      // F1: Port 1 exits hitstun offstage -> recovery active
      makeFrame(
        1,
        { state: 0x0a, x: 1800, y: 0, grounded: true, stocks: 4 },
        { state: 0x39, x: 3400, y: 0, hitstun: 0, grounded: false, stocks: 4 },
      ),
      // F2: Port 1 enters DeadU (0x002) while stocksRemaining is still 4 (Star KO animation lag)
      makeFrame(
        2,
        { state: 0x0a, x: 1800, y: 0, grounded: true, stocks: 4 },
        {
          state: 0x02,
          x: 3400,
          y: 1000,
          hitstun: 0,
          grounded: false,
          stocks: 4,
        },
      ),
      // F3: Port 1 still in DeadU with stocksRemaining still 4
      makeFrame(
        3,
        { state: 0x0a, x: 1800, y: 0, grounded: true, stocks: 4 },
        {
          state: 0x02,
          x: 3400,
          y: 1200,
          hitstun: 0,
          grounded: false,
          stocks: 4,
        },
      ),
    ];

    const recoveryMap = buildRecoveryMap(makeMockReplay(frames));
    expect(recoveryMap[0]).toBeNull();
    expect(recoveryMap[1]).toBe(1);
    // Resolution frame F2 is inclusive, matching buildLedgeMap; F3 onward is clear.
    expect(recoveryMap[2]).toBe(1);
    expect(recoveryMap[3]).toBeNull();
  });
});
