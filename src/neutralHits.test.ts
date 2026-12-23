import { GoodName } from "@hopskipnfall/rmgr";
import { describe, it, expect } from "vitest";
import {
  classifyNeutralOpening,
  computeNeutralHitEvents,
  isActionableState,
  isAttackActionState,
  isJumpActionState,
  type NeutralHitEvent,
} from "./neutralHits.js";
import {
  ActionStateId,
  CharacterId,
  type Replay,
  type Frame,
  type PortIndex,
} from "@hopskipnfall/rmgr";
import { DREAM_LAND_STAGE_ID } from "./stageGeometry.js";

function makeMockReplayWithAction(options: {
  victimActionsBeforeHit: number[];
  victimAirborne?: boolean;
  hitType?: "attack" | "grab";
}): Replay {
  const frames: Frame[] = [];
  const port0 = 0 as PortIndex;
  const port1 = 1 as PortIndex;
  const {
    victimActionsBeforeHit,
    victimAirborne = false,
    hitType = "attack",
  } = options;

  const totalFramesBefore = victimActionsBeforeHit.length;
  // Build frames
  for (let f = 0; f < totalFramesBefore + 5; f++) {
    const isHit = f === totalFramesBefore;
    const isAfterHit = f > totalFramesBefore;
    const actionState =
      f < totalFramesBefore
        ? victimActionsBeforeHit[f]!
        : isHit || isAfterHit
          ? hitType === "grab"
            ? 0x0ac // CaptureWait
            : 0x028 // DamageMid1
          : 0x00a;

    frames.push({
      frame: f,
      ports: {
        [port0]: {
          input: {
            stickX: 0,
            stickY: 0,
            buttonA: false,
            buttonB: false,
            buttonZ: false,
            buttonL: false,
            buttonR: false,
            buttonCUp: false,
            buttonCDown: false,
            buttonCLeft: false,
            buttonCRight: false,
            buttonStart: false,
          },
          state: {
            characterId: 0,
            actionStateId: isHit ? (hitType === "grab" ? 0x0a6 : 0x0c0) : 0x00a,
            actionFrameCounter: f,
            positionX: 1000,
            positionY: 0,
            positionZ: 0,
            velocityX: 0,
            velocityY: 0,
            velocityZ: 0,
            damagePercent: 0,
            stocksRemaining: 4,
            shieldSize: 50,
            hitstunCounter: 0,
            comboHitCount: 0,
            facingDirection: 1,
          },
        },
        [port1]: {
          input: {
            stickX: 0,
            stickY: 0,
            buttonA: false,
            buttonB: false,
            buttonZ: false,
            buttonL: false,
            buttonR: false,
            buttonCUp: false,
            buttonCDown: false,
            buttonCLeft: false,
            buttonCRight: false,
            buttonStart: false,
          },
          state: {
            characterId: 1,
            actionStateId: actionState,
            actionFrameCounter: f,
            positionX: 1100,
            positionY: victimAirborne ? 500 : 0,
            positionZ: 0,
            velocityX: 0,
            velocityY: 0,
            velocityZ: 0,
            damagePercent: isHit || isAfterHit ? 10 : 0,
            stocksRemaining: 4,
            shieldSize: 50,
            hitstunCounter: isHit || isAfterHit ? 20 : 0,
            comboHitCount: isHit || isAfterHit ? 1 : 0,
            facingDirection: -1,
          },
        },
      },
    });
  }

  return {
    matchSettings: { stageId: DREAM_LAND_STAGE_ID },
    header: {
      gameMode: 0,
      stageId: DREAM_LAND_STAGE_ID,
      isTeams: false,
      itemSpawnRate: 0,
      randomSeed: 0,
    },
    gameStart: {
      stageId: DREAM_LAND_STAGE_ID,
      isTeams: false,
      itemSpawnRate: 0,
      randomSeed: 0,
      ports: [{ characterId: 0 }, { characterId: 1 }],
    },
    metadata: {
      date: "2026-08-26",
      stage: "Dream Land",
      durationFrames: frames.length,
      durationSeconds: frames.length / 60,
      players: [
        { port: port0, character: "Mario" },
        { port: port1, character: "Fox" },
      ],
    },
    frames,
  } as unknown as Replay;
}

describe("classifyNeutralOpening", () => {
  it("classifies missed Z-cancel when victim is hit while in LandingAirX", () => {
    // 5 frames of Idle (0x00a), then 2 frames of LandingAirX (0x0db), then hit on frame 7
    const replay = makeMockReplayWithAction({
      victimActionsBeforeHit: [0x00a, 0x00a, 0x00a, 0x00a, 0x00a, 0x0db, 0x0db],
    });
    const result = classifyNeutralOpening(
      replay,
      7,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(result.reason).toBe("missed-z-cancel");
  });

  it("classifies whiff punish during attack recovery and stops lookback once victim returns to idle", () => {
    // Fox USmash first active is afc=5; hit during recovery (10 frames of USmash) -> whiff-punish
    const whiffDuringRecovery = new Array(10).fill(0x0cf);
    const r1 = classifyNeutralOpening(
      makeMockReplayWithAction({ victimActionsBeforeHit: whiffDuringRecovery }),
      10,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(r1.reason).toBe("whiff-punish");
    expect(r1.victimMove).toBe("usmash");

    // 5 frames of USmash (0x0cf), then 10 frames of Idle (0x00a) -> victim was already actionable again
    const returnedToIdle = [
      0x0cf, 0x0cf, 0x0cf, 0x0cf, 0x0cf, 0x00a, 0x00a, 0x00a, 0x00a, 0x00a,
      0x00a, 0x00a, 0x00a, 0x00a, 0x00a,
    ];
    const r2 = classifyNeutralOpening(
      makeMockReplayWithAction({ victimActionsBeforeHit: returnedToIdle }),
      15,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(r2.reason).toBe("standing-hit");
  });

  it("classifies jump interception when victim jumped within 30 frames without attacking", () => {
    // JumpSquat (0x014), JumpF (0x016) x 8 frames, then hit on frame 9 (airborne)
    const actions = [
      0x014, 0x014, 0x016, 0x016, 0x016, 0x016, 0x016, 0x016, 0x016,
    ];
    const replay = makeMockReplayWithAction({
      victimActionsBeforeHit: actions,
      victimAirborne: true,
    });
    const result = classifyNeutralOpening(
      replay,
      9,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(result.reason).toBe("jump-punish");
  });

  it("classifies standing hit when victim was hit while grounded in neutral", () => {
    // 10 frames of Idle (0x00a), then hit on frame 10
    const actions = new Array(10).fill(0x00a);
    const replay = makeMockReplayWithAction({
      victimActionsBeforeHit: actions,
      victimAirborne: false,
    });
    const result = classifyNeutralOpening(
      replay,
      10,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(result.reason).toBe("standing-hit");
  });

  it("prioritizes landing lag over jump for empty landing", () => {
    // JumpF (0x016) x 5 frames, then LandingLight (0x01f) on frame 6, then hit on frame 7
    const actions = [0x016, 0x016, 0x016, 0x016, 0x016, 0x01f];
    const replay = makeMockReplayWithAction({
      victimActionsBeforeHit: actions,
    });
    const result = classifyNeutralOpening(
      replay,
      6,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(result.reason).toBe("landing-lag");
  });

  it("attributes a Z-canceled whiffed aerial hit during LandingLight to whiff-punish, but stops once victim walks/shields", () => {
    // Airborne Bair (0x0d3) x 5, LandingLight (0x01f) x 3, then hit during Z-cancel landing lag
    const hitInLandingLag = [
      0x0d3, 0x0d3, 0x0d3, 0x0d3, 0x0d3, 0x01f, 0x01f, 0x01f,
    ];
    const r1 = classifyNeutralOpening(
      makeMockReplayWithAction({ victimActionsBeforeHit: hitInLandingLag }),
      hitInLandingLag.length,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(r1.reason).toBe("whiff-punish");
    expect(r1.victimMove).toBe("bair");

    // Same Bair -> LandingLight -> Shield -> ShieldOff -> hit must be shield-punish, NOT whiff-punish (bair)
    const afterShielding = [
      0x0d3,
      0x0d3,
      0x0d3,
      0x0d3,
      0x0d3,
      0x01f,
      0x01f,
      0x01f,
      ActionStateId.Shield,
      ActionStateId.Shield,
      ActionStateId.Shield,
      ActionStateId.ShieldOff,
    ];
    const r2 = classifyNeutralOpening(
      makeMockReplayWithAction({ victimActionsBeforeHit: afterShielding }),
      afterShielding.length,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(r2.reason).toBe("shield-punish");
  });

  it("classifies unsafe shield pressure when victim attacked into attacker's shield", () => {
    const frames: Frame[] = [];
    const port0 = 0 as PortIndex;
    const port1 = 1 as PortIndex;
    for (let f = 0; f < 25; f++) {
      const isVictimAttacking = f >= 5 && f <= 10;
      const isAttackerShielding = f >= 7 && f <= 12;
      const isHit = f === 15;

      frames.push({
        frame: f,
        ports: {
          [port0]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 0,
              actionStateId: isHit
                ? 0x0c0
                : isAttackerShielding
                  ? 0x09b
                  : 0x00a, // 0x09b = ShieldStun
              actionFrameCounter: f,
              positionX: 1000,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: 0,
              comboHitCount: 0,
              facingDirection: 1,
            },
          },
          [port1]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 1,
              actionStateId: isHit ? 0x028 : isVictimAttacking ? 0x0d1 : 0x00a, // 0x0d1 = Nair
              actionFrameCounter: f,
              positionX: 1050,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: isHit ? 10 : 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: isHit ? 20 : 0,
              comboHitCount: isHit ? 1 : 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      matchSettings: { stageId: DREAM_LAND_STAGE_ID },
      header: {
        gameMode: 0,
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
      },
      gameStart: {
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
        ports: [{ characterId: 0 }, { characterId: 1 }],
      },
      metadata: {
        date: "2026-08-26",
        stage: "Dream Land",
        durationFrames: frames.length,
        durationSeconds: frames.length / 60,
        players: [
          { port: port0, character: "Mario" },
          { port: port1, character: "Fox" },
        ],
      },
      frames,
    } as unknown as Replay;

    const result = classifyNeutralOpening(replay, 15, port1, port0);
    expect(result.reason).toBe("shield-pressure");
  });

  it("does not classify as shield pressure if attacker shielded without shield stun", () => {
    const frames: Frame[] = [];
    const port0 = 0 as PortIndex;
    const port1 = 1 as PortIndex;
    for (let f = 0; f < 25; f++) {
      const isVictimAttacking = f >= 5 && f <= 10;
      const isAttackerShielding = f >= 7 && f <= 12;
      const isHit = f === 15;

      frames.push({
        frame: f,
        ports: {
          [port0]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 0,
              actionStateId: isHit
                ? 0x0c0
                : isAttackerShielding
                  ? 0x099 // 0x099 = Normal Shield (NOT ShieldStun)
                  : 0x00a,
              actionFrameCounter: f,
              positionX: 1000,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: 0,
              comboHitCount: 0,
              facingDirection: 1,
            },
          },
          [port1]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 1,
              actionStateId: isHit ? 0x028 : isVictimAttacking ? 0x0d1 : 0x00a, // 0x0d1 = Nair
              actionFrameCounter: f,
              positionX: 1050,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: isHit ? 10 : 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: isHit ? 20 : 0,
              comboHitCount: isHit ? 1 : 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      matchSettings: { stageId: DREAM_LAND_STAGE_ID },
      header: {
        gameMode: 0,
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
      },
      gameStart: {
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
        ports: [{ characterId: 0 }, { characterId: 1 }],
      },
      metadata: {
        date: "2026-08-26",
        stage: "Dream Land",
        durationFrames: frames.length,
        durationSeconds: frames.length / 60,
        players: [
          { port: port0, character: "Mario" },
          { port: port1, character: "Fox" },
        ],
      },
      frames,
    } as unknown as Replay;

    const result = classifyNeutralOpening(replay, 15, port1, port0);
    expect(result.reason).not.toBe("shield-pressure");
  });

  it("computes neutral hit events with classified reasons", () => {
    const actions = new Array(10).fill(0x00a);
    const replay = makeMockReplayWithAction({
      victimActionsBeforeHit: actions,
    });
    const events: NeutralHitEvent[] = computeNeutralHitEvents(replay);

    expect(events.length).toBeGreaterThan(0);
    expect(events[0]?.attackerPort).toBe(0);
    expect(events[0]?.victimPort).toBe(1);
    expect(events[0]?.reason).toBe("standing-hit");
  });

  it("classifies grabs as neutral openings with reasons", () => {
    // 10 frames of Idle (0x00a), then grabbed on frame 10
    const actions = new Array(10).fill(0x00a);
    const replay = makeMockReplayWithAction({
      victimActionsBeforeHit: actions,
      hitType: "grab",
    });
    const events: NeutralHitEvent[] = computeNeutralHitEvents(replay);

    expect(events.length).toBe(1);
    expect(events[0]?.attackerPort).toBe(0);
    expect(events[0]?.victimPort).toBe(1);
    expect(events[0]?.hitType).toBe("grab");
    expect(events[0]?.reason).toBe("standing-hit");
  });

  it("consolidates multi-hit follow-up hits within 60F into a single neutral interaction", () => {
    // Port 0 hits Port 1 at frame 10. Hitstun ends at frame 25.
    // Port 0 hits Port 1 again at frame 45 (only 20 actionable frames later, < 60F).
    // Both are idle for 70 frames after.
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    for (let f = 0; f < 130; f++) {
      const isHit1 = f >= 10 && f < 25;
      const isHit2 = f >= 45 && f < 60;
      const inHit = isHit1 || isHit2;

      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 0,
              actionStateId: 0x00a,
              actionFrameCounter: f,
              positionX: 1000,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: 0,
              comboHitCount: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 1,
              actionStateId: inHit ? 0x028 : 0x00a,
              actionFrameCounter: f,
              positionX: 1200,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: f >= 45 ? 24 : f >= 10 ? 12 : 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: inHit ? 10 : 0,
              comboHitCount: inHit ? 1 : 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      matchSettings: { stageId: DREAM_LAND_STAGE_ID },
      header: {
        gameMode: 0,
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
      },
      gameStart: {
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
        ports: [{ characterId: 0 }, { characterId: 1 }],
      },
      metadata: {
        date: "2026-08-26",
        stage: "Dream Land",
        durationFrames: frames.length,
        durationSeconds: frames.length / 60,
        players: [
          { port: p0, character: "Pikachu" },
          { port: p1, character: "Fox" },
        ],
      },
      frames,
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);

    // Exactly 1 neutral opening event, at frame 10, with totalHitsLanded = 2
    expect(events.length).toBe(1);
    expect(events[0]?.frame).toBe(10);
    expect(events[0]?.attackerPort).toBe(p0);
    expect(events[0]?.victimPort).toBe(p1);
    expect(events[0]?.totalHitsLanded).toBe(2);
    expect(events[0]?.totalDamageDealt).toBe(24);
    expect(events[0]?.outcome).toBe("reset");
  });

  it("resets neutral and starts a second opening when > 60 actionable frames pass", () => {
    // Port 0 hits Port 1 at frame 10. Hitstun ends at frame 20.
    // 70 frames of mutual idle pass (frame 20 to 90).
    // Port 0 hits Port 1 again at frame 90.
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    for (let f = 0; f < 170; f++) {
      const isHit1 = f >= 10 && f < 20;
      const isHit2 = f >= 90 && f < 100;
      const inHit = isHit1 || isHit2;

      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 0,
              actionStateId: 0x00a,
              actionFrameCounter: f,
              positionX: 1000,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: 0,
              comboHitCount: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 1,
              actionStateId: inHit ? 0x028 : 0x00a,
              actionFrameCounter: f,
              positionX: 1200,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: f >= 90 ? 25 : f >= 10 ? 12 : 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: inHit ? 10 : 0,
              comboHitCount: inHit ? 1 : 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      matchSettings: { stageId: DREAM_LAND_STAGE_ID },
      header: {
        gameMode: 0,
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
      },
      gameStart: {
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
        ports: [{ characterId: 0 }, { characterId: 1 }],
      },
      metadata: {
        date: "2026-08-26",
        stage: "Dream Land",
        durationFrames: frames.length,
        durationSeconds: frames.length / 60,
        players: [
          { port: p0, character: "Pikachu" },
          { port: p1, character: "Fox" },
        ],
      },
      frames,
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);

    // Two distinct neutral openings
    expect(events.length).toBe(2);
    expect(events[0]?.frame).toBe(10);
    expect(events[0]?.totalHitsLanded).toBe(1);
    expect(events[1]?.frame).toBe(90);
    expect(events[1]?.totalHitsLanded).toBe(1);
  });

  it("marks interaction as converted to KO when victim loses stock", () => {
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    for (let f = 0; f < 50; f++) {
      const isHit = f >= 10 && f < 30;
      const isDead = f >= 30;

      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 0,
              actionStateId: 0x00a,
              actionFrameCounter: f,
              positionX: 1000,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: 0,
              comboHitCount: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 1,
              actionStateId: isDead ? 0x000 : isHit ? 0x028 : 0x00a,
              actionFrameCounter: f,
              positionX: isDead ? 8000 : 1200,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: isHit ? 50 : 0,
              stocksRemaining: isDead ? 3 : 4,
              shieldSize: 50,
              hitstunCounter: isHit ? 10 : 0,
              comboHitCount: isHit ? (f === 10 ? 1 : 2) : 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      matchSettings: { stageId: DREAM_LAND_STAGE_ID },
      header: {
        gameMode: 0,
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
      },
      gameStart: {
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
        ports: [{ characterId: 0 }, { characterId: 1 }],
      },
      metadata: {
        date: "2026-08-26",
        stage: "Dream Land",
        durationFrames: frames.length,
        durationSeconds: frames.length / 60,
        players: [
          { port: p0, character: "Pikachu" },
          { port: p1, character: "Fox" },
        ],
      },
      frames,
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);

    expect(events.length).toBe(1);
    expect(events[0]?.convertedToKill).toBe(true);
    expect(events[0]?.outcome).toBe("ko");
    expect(events[0]?.winnerPort).toBe(p0);
  });

  it("handles Harold vs George pattern: Jump Punish (233F) + follow-up (275F) into Edge Guard and Ledge Trap", () => {
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    // Simulate 200 to 450 frames
    // Frame 233: Jump Punish
    // Frame 275: Follow-up hit
    // Frame 320: Offstage (Danger zone) -> Edge Guard
    // Frame 370: Ledge catch -> Ledge Trap
    // Frame 410: Land on platform, 60 actionable frames pass
    for (let f = 0; f < 500; f++) {
      const isHit1 = f >= 233 && f < 255;
      const isHit2 = f >= 275 && f < 295;
      const inHit = isHit1 || isHit2;
      const isFlyingOffstage = f >= 295 && f < 320;
      const isOffstage = f >= 320 && f < 370;
      const isOnLedge = f >= 370 && f < 410;

      let p1State = 0x00a;
      if (inHit) p1State = 0x028;
      else if (isFlyingOffstage || isOffstage)
        p1State = 0x01a; // Fall
      else if (isOnLedge) p1State = 0x055; // CliffWait

      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: {
              frame: f,
              port: p0,
              buttons: 0,
              stickX: 0,
              stickY: 0,
            },
            state: {
              frame: f,
              port: p0,
              characterId: 0,
              actionStateId: 0x00a,
              actionFrameCounter: f,
              positionX: 1000,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: {
              frame: f,
              port: p1,
              buttons: 0,
              stickX: 0,
              stickY: 0,
            },
            state: {
              frame: f,
              port: p1,
              characterId: 1,
              actionStateId: p1State,
              actionFrameCounter: f,
              positionX: isOffstage ? 3600 : isFlyingOffstage ? 2400 : 1200,
              positionY: isOffstage || isFlyingOffstage ? 500 : 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: f >= 275 ? 34 : f >= 233 ? 18 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: !isOffstage && !isFlyingOffstage && !isOnLedge,
              hurtboxState: 0,
              hitstunCounter: inHit ? 15 : 0,
              comboHitCount: inHit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      header: {
        version: 5,
        gameFamily: "smash64",
        goodName: GoodName.SuperSmashBros_U,
        recorderSchemaVersion: 1,
        recordedAtEpochMillis: 1724300000000,
        uncompressedLength: 0,
        compressedLength: 0,
      },
      matchStart: {
        playerNames: ["Harold", "George", "", ""],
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
        characterId: [0, 1, 0, 0],
        costumeId: [0, 0, 0, 0],
        teamColor: [0, 0, 0, 0],
        portTeam: [0, 1, 0, 0],
        portHandicap: [0, 0, 0, 0],
        portCpuLevel: [0, 0, 0, 0],
      },
      frames,
      matchEnd: { finalFrame: frames.length - 1, endReason: "normal" },
      matchResult: { placements: [0, -1, -1, -1] },
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);

    expect(events.length).toBe(1);
    const ev = events[0]!;
    expect(ev.frame).toBe(233);
    expect(ev.attackerPort).toBe(p0);
    expect(ev.victimPort).toBe(p1);
    expect(ev.totalHitsLanded).toBe(2);
    expect(ev.totalDamageDealt).toBe(34);
    expect(ev.convertedToEdgeGuard).toBe(true);
    expect(ev.convertedToLedgeTrap).toBe(true);
    expect(ev.outcome).toBe("reset");
    // Both hits landed before any situation conversion (the offstage window starts at f320, well
    // after this pattern's last hit at f275-295) -- so the split attributes both to the opening,
    // none to the ledge-trap phase.
    expect(ev.preSituationHits).toBe(2);
    expect(ev.situationHits).toBe(0);
  });

  it("splits hits landed before vs during the ledge-trap phase -- real bug report (2026-09-11): a combined '3 hits' badge next to 'Jump Punish' wrongly implied all 3 hits happened during the initial punish", () => {
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    // Frame 233: Jump Punish (1 hit). Frame 280: offstage -> Edge Guard (only a 25-frame gap
    // since the last hit, well under the 60-frame neutral-reset timeout -- matches the cadence
    // the "Harold vs George" test above already relies on). Frame 330: ledge catch -> Ledge Trap.
    // Frames 340 and 355: TWO additional hits landed WHILE already at the ledge (the reported
    // scenario: "Jump Punish, 1 hit, Ledge Trap, 2 hit, KO", not "Jump Punish, 3 hit, Edge Guard,
    // Ledge Trap, KO"). Frame 400: kill.
    for (let f = 0; f < 450; f++) {
      const isHit1 = f >= 233 && f < 255;
      const isLedgeHit1 = f >= 340 && f < 345;
      const isLedgeHit2 = f >= 355 && f < 360;
      const inHit = isHit1 || isLedgeHit1 || isLedgeHit2;
      const isFlyingOffstage = f >= 255 && f < 280;
      const isOffstage = f >= 280 && f < 330;
      const isOnLedge = f >= 330 && f < 400;
      const isDead = f >= 400;

      let p1State = 0x00a;
      if (inHit) p1State = 0x028;
      else if (isDead) p1State = 0x000;
      else if (isFlyingOffstage || isOffstage)
        p1State = 0x01a; // Fall
      else if (isOnLedge) p1State = 0x055; // CliffWait

      let damage = 0;
      if (f >= 355) damage = 60;
      else if (f >= 340) damage = 40;
      else if (f >= 233) damage = 18;

      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: 0,
              actionStateId: 0x00a,
              actionFrameCounter: f,
              positionX: 1000,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: 1,
              actionStateId: p1State,
              actionFrameCounter: f,
              positionX: isOffstage ? 3600 : isFlyingOffstage ? 2400 : 1200,
              positionY: isOffstage || isFlyingOffstage ? 500 : 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: damage,
              stocksRemaining: isDead ? 3 : 4,
              jumpsRemaining: 0,
              grounded:
                !isOffstage && !isFlyingOffstage && !isOnLedge && !isDead,
              hurtboxState: 0,
              hitstunCounter: inHit ? 15 : 0,
              comboHitCount: inHit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      header: {
        version: 5,
        gameFamily: "smash64",
        goodName: GoodName.SuperSmashBros_U,
        recorderSchemaVersion: 1,
        recordedAtEpochMillis: 1724300000000,
        uncompressedLength: 0,
        compressedLength: 0,
      },
      matchStart: {
        playerNames: ["Harold", "George", "", ""],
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
        characterId: [0, 1, 0, 0],
        costumeId: [0, 0, 0, 0],
        teamColor: [0, 0, 0, 0],
        portTeam: [0, 1, 0, 0],
        portHandicap: [0, 0, 0, 0],
        portCpuLevel: [0, 0, 0, 0],
      },
      frames,
      matchEnd: { finalFrame: frames.length - 1, endReason: "normal" },
      matchResult: { placements: [0, -1, -1, -1] },
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);

    expect(events.length).toBe(1);
    const ev = events[0]!;
    expect(ev.attackerPort).toBe(p0);
    expect(ev.victimPort).toBe(p1);
    expect(ev.totalHitsLanded).toBe(3);
    expect(ev.convertedToLedgeTrap).toBe(true);
    expect(ev.convertedToKill).toBe(true);
    // The fix: 1 hit before any situation conversion (Jump Punish), 2 hits landed once already at
    // the ledge (Ledge Trap) -- not one combined "3 hits" next to Jump Punish.
    expect(ev.preSituationHits).toBe(1);
    expect(ev.situationHits).toBe(2);
  });

  it("does not tag a hit as convertedToEdgeGuard when the classifier confirmed the victim was already dead", () => {
    // Fox (characterId 1) at (20000, -5000) with vx=5, vy=-30, jumpsRemaining=0 is a fixture
    // probed directly against classify() -- see classifiedSituations.test.ts -- confirmed to
    // return "dead": no simulated strategy gets them back. The hit here knocks them straight to
    // that position, so buildRecoveryMap flags them as "recovering" (as it always does for any
    // offstage+actionable player) for the whole span, but it should never have been credited as a
    // real edge-guard conversion -- the neutral hit alone already secured the kill.
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    for (let f = 0; f < 60; f++) {
      const inHit = f >= 0 && f < 20;
      const dead = f >= 20 && f < 40;

      let p1State: number;
      if (inHit) p1State = 0x028;
      else if (dead)
        p1State = 0x039; // Fall, actionable
      else p1State = 0x000; // DeadD

      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: 0,
              actionStateId: 0x00a,
              actionFrameCounter: f,
              positionX: 1000,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: 1,
              actionStateId: p1State,
              actionFrameCounter: f,
              positionX: dead ? 20000 : 1200,
              positionY: dead ? -5000 : 0,
              velocityX: dead ? 5 : 0,
              velocityY: dead ? -30 : 0,
              damagePercent: f >= 0 ? 30 : 0,
              stocksRemaining: f >= 40 ? 3 : 4,
              jumpsRemaining: 0,
              grounded: false,
              hurtboxState: 0,
              hitstunCounter: inHit ? 15 : 0,
              comboHitCount: inHit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      header: {
        version: 5,
        gameFamily: "smash64",
        goodName: GoodName.SuperSmashBros_U,
        recorderSchemaVersion: 1,
        recordedAtEpochMillis: 1724300000000,
        uncompressedLength: 0,
        compressedLength: 0,
      },
      matchStart: {
        playerNames: ["Harold", "George", "", ""],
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
        characterId: [0, 1, 0, 0],
        costumeId: [0, 0, 0, 0],
        teamColor: [0, 0, 0, 0],
        portTeam: [0, 1, 0, 0],
        portHandicap: [0, 0, 0, 0],
        portCpuLevel: [0, 0, 0, 0],
      },
      frames,
      matchEnd: { finalFrame: frames.length - 1, endReason: "normal" },
      matchResult: { placements: [0, -1, -1, -1] },
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);

    expect(events.length).toBe(1);
    const ev = events[0]!;
    expect(ev.attackerPort).toBe(p0);
    expect(ev.victimPort).toBe(p1);
    expect(ev.convertedToKill).toBe(true);
    expect(ev.convertedToEdgeGuard).toBe(false);
  });

  it("handles reversal when defender escapes edge guard and puts attacker into disadvantage", () => {
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    // F0-F10: Neutral
    // F10: P0 hits P1 in neutral (Hit 1) -> P1 in hitstun F10-F30
    // F30-F60: P1 offstage (Recovery / Edge Guard)
    // F60-F80: P1 at ledge (Ledge Trap)
    // F80: P1 gets back on stage (CliffWait -> LandingLight -> Idle)
    // F90: P1 hits P0 and sends P0 offstage into Recovery (Reversal!)
    for (let f = 0; f < 120; f++) {
      const isHit1 = f >= 10 && f < 30;
      const isP1Offstage = f >= 30 && f < 60;
      const isP1Ledge = f >= 60 && f < 80;
      const isP0HitByReversal = f >= 90 && f < 95;
      const isP0ReversedOffstage = f >= 95;

      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 0,
              actionStateId: isP0HitByReversal
                ? 0x028
                : isP0ReversedOffstage
                  ? 0x039
                  : 0x00a,
              actionFrameCounter: f,
              positionX: isP0ReversedOffstage ? 3500 : 1000,
              positionY: isP0ReversedOffstage ? -200 : 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: isP0HitByReversal || isP0ReversedOffstage ? 20 : 0,
              stocksRemaining: 4,
              grounded: !isP0HitByReversal && !isP0ReversedOffstage,
              shieldSize: 50,
              hitstunCounter: isP0HitByReversal ? 25 : 0,
              comboHitCount: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 1,
              actionStateId: isHit1
                ? 0x028
                : isP1Offstage
                  ? 0x01a
                  : isP1Ledge
                    ? 0x055
                    : 0x00a,
              actionFrameCounter: f,
              positionX: isP1Offstage ? 3200 : isP1Ledge ? 2378 : 1200,
              positionY: isP1Offstage ? 400 : isP1Ledge ? -450 : 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: isHit1
                ? 15
                : isP0HitByReversal || isP0ReversedOffstage
                  ? 15
                  : 0,
              stocksRemaining: 4,
              grounded: !isHit1 && !isP1Offstage && !isP1Ledge,
              hitstunCounter: isHit1 ? 20 : 0,
              comboHitCount: isHit1 ? 1 : 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      header: {
        gameMode: 0,
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
      },
      matchSettings: {
        stageId: DREAM_LAND_STAGE_ID,
      },
      gameStart: {
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
        ports: [{ characterId: 0 }, { characterId: 1 }],
      },
      metadata: {
        date: "2026-08-26",
        stage: "Dream Land",
        durationFrames: frames.length,
        durationSeconds: frames.length / 60,
        players: [
          { port: p0, character: "Mario" },
          { port: p1, character: "Fox" },
        ],
      },
      frames,
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);
    expect(events.length).toBeGreaterThan(0);
    const ev = events[0]!;
    expect(ev.attackerPort).toBe(p0);
    expect(ev.victimPort).toBe(p1);
    expect(ev.outcome).toBe("reversal");
    expect(ev.convertedToKill).toBe(false);
  });

  it("does not classify as landing lag punish if victim was airborne at hit frame", () => {
    // 5 frames of airborne JumpAerialF (0x018) with positionY = 500, hit on frame 5
    const replay = makeMockReplayWithAction({
      victimActionsBeforeHit: [0x018, 0x018, 0x018, 0x018, 0x018],
      victimAirborne: true,
    });
    const result = classifyNeutralOpening(
      replay,
      5,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(result.reason).not.toBe("landing-lag");
  });

  it("counts every hit in a multi-hit combo and records killFrameIndex on death state entry", () => {
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    // F0-F9: neutral
    // F10: P0 hits P1 (Hit 1, combo=1)
    // F15: P0 hits P1 (Hit 2, combo=2)
    // F20: P0 hits P1 (Hit 3, combo=3)
    // F25: P0 hits P1 (Hit 4, combo=4)
    // F30: P0 hits P1 (Hit 5, combo=5)
    // F35: P0 hits P1 (Hit 6, combo=6)
    // F40: P1 dies (DeadU 0x002) -> killFrameIndex should be 40
    for (let f = 0; f < 50; f++) {
      let combo = 0;
      let state = 0x00a;
      if (f >= 10 && f < 15) {
        combo = 1;
        state = 0x028;
      } else if (f >= 15 && f < 20) {
        combo = 2;
        state = 0x028;
      } else if (f >= 20 && f < 25) {
        combo = 3;
        state = 0x028;
      } else if (f >= 25 && f < 30) {
        combo = 4;
        state = 0x028;
      } else if (f >= 30 && f < 35) {
        combo = 5;
        state = 0x028;
      } else if (f >= 35 && f < 40) {
        combo = 6;
        state = 0x028;
      } else if (f >= 40) {
        combo = 0;
        state = 0x002; // DeadU (Star KO)
      }

      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 0,
              actionStateId: 0x00a,
              actionFrameCounter: f,
              positionX: 1000,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              shieldSize: 50,
              hitstunCounter: 0,
              comboHitCount: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: {
              stickX: 0,
              stickY: 0,
              buttonA: false,
              buttonB: false,
              buttonZ: false,
              buttonL: false,
              buttonR: false,
              buttonCUp: false,
              buttonCDown: false,
              buttonCLeft: false,
              buttonCRight: false,
              buttonStart: false,
            },
            state: {
              characterId: 1,
              actionStateId: state,
              actionFrameCounter: f,
              positionX: 1200,
              positionY: 0,
              positionZ: 0,
              velocityX: 0,
              velocityY: 0,
              velocityZ: 0,
              damagePercent: f >= 10 ? 60 : 0,
              stocksRemaining: f >= 40 ? 3 : 4,
              shieldSize: 50,
              hitstunCounter: f >= 10 && f < 40 ? 10 : 0,
              comboHitCount: combo,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      matchSettings: { stageId: DREAM_LAND_STAGE_ID },
      header: {
        gameMode: 0,
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
      },
      gameStart: {
        stageId: DREAM_LAND_STAGE_ID,
        isTeams: false,
        itemSpawnRate: 0,
        randomSeed: 0,
        ports: [{ characterId: 0 }, { characterId: 1 }],
      },
      metadata: {
        date: "2026-08-26",
        stage: "Dream Land",
        durationFrames: frames.length,
        durationSeconds: frames.length / 60,
        players: [
          { port: p0, character: "Fox" },
          { port: p1, character: "Pikachu" },
        ],
      },
      frames,
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);
    expect(events.length).toBe(1);
    const ev = events[0]!;
    expect(ev.totalHitsLanded).toBe(6);
    expect(ev.convertedToKill).toBe(true);
    expect(ev.outcome).toBe("ko");
    expect(ev.killFrameIndex).toBe(40);
  });

  it("never resets neutral interaction while a player is in offstage recovery or disadvantage", () => {
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    // F0-F5: Neutral setup
    for (let f = 0; f < 5; f++) {
      frames.push({
        frame: f,
        ports: [
          {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: 0,
              actionStateId: 0x0a, // Idle
              positionX: -500,
              positionY: 0,
              facingDirection: 1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              actionFrameCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
            },
          },
          {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: 1,
              actionStateId: 0x0a, // Idle
              positionX: 500,
              positionY: 0,
              facingDirection: -1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              actionFrameCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
            },
          },
        ],
      });
    }

    // F5: P0 hits P1
    frames.push({
      frame: 5,
      ports: [
        {
          input: { frame: 5, port: p0, buttons: 0, stickX: 0, stickY: 0 },
          state: {
            frame: 5,
            port: p0,
            characterId: 0,
            actionStateId: 0x42, // Attack
            positionX: 400,
            positionY: 0,
            facingDirection: 1,
            velocityX: 0,
            velocityY: 0,
            damagePercent: 0,
            stocksRemaining: 4,
            jumpsRemaining: 0,
            grounded: true,
            hurtboxState: 0,
            hitstunCounter: 0,
            actionFrameCounter: 0,
            comboHitCount: 0,
            comboDamage: 0,
          },
        },
        {
          input: { frame: 5, port: p1, buttons: 0, stickX: 0, stickY: 0 },
          state: {
            frame: 5,
            port: p1,
            characterId: 1,
            actionStateId: 0x33, // DamageFlyRoll
            positionX: 500,
            positionY: 0,
            facingDirection: -1,
            velocityX: 0,
            velocityY: 0,
            damagePercent: 12,
            stocksRemaining: 4,
            jumpsRemaining: 0,
            grounded: false,
            hurtboxState: 0,
            hitstunCounter: 20,
            actionFrameCounter: 0,
            comboHitCount: 1,
            comboDamage: 12,
          },
        },
      ],
    });

    // F6-F80: P1 is launched offstage in recovery (x = 3500, actionable after hitstun)
    // 75 frames pass while P1 is offstage (more than 60 frames!). Neutral must NOT reset here!
    for (let f = 6; f <= 80; f++) {
      const inHitstun = f < 25;
      frames.push({
        frame: f,
        ports: [
          {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: 0,
              actionStateId: 0x0a, // Idle on stage
              positionX: 0,
              positionY: 0,
              facingDirection: 1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              actionFrameCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
            },
          },
          {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: 1,
              actionStateId: inHitstun ? 0x33 : 0x16, // DamageFlyRoll then JumpF offstage
              positionX: 3500,
              positionY: -200,
              facingDirection: -1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 12,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: false,
              hurtboxState: 0,
              hitstunCounter: inHitstun ? 25 - f : 0,
              actionFrameCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
            },
          },
        ],
      });
    }

    // F81-F90: P1 recovers back onto stage (x = 1000, y = 0, grounded)
    for (let f = 81; f <= 90; f++) {
      frames.push({
        frame: f,
        ports: [
          {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: 0,
              actionStateId: 0x0a,
              positionX: -500,
              positionY: 0,
              facingDirection: 1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              actionFrameCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
            },
          },
          {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: 1,
              actionStateId: 0x0a, // Landing on stage
              positionX: 1000,
              positionY: 0,
              facingDirection: -1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 12,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              actionFrameCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
            },
          },
        ],
      });
    }

    // F91-F200: Both players remain actionable on stage for 110 frames (30f to end recovery + 60f to reset neutral)
    for (let f = 91; f <= 200; f++) {
      frames.push({
        frame: f,
        ports: [
          {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: 0,
              actionStateId: 0x0a,
              positionX: -500,
              positionY: 0,
              facingDirection: 1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              actionFrameCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
            },
          },
          {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: 1,
              actionStateId: 0x0a,
              positionX: 500,
              positionY: 0,
              facingDirection: -1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 12,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              actionFrameCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
            },
          },
        ],
      });
    }

    const replay = {
      header: {
        version: 4,
        streamLength: frames.length,
        goodName: GoodName.SuperSmashBros_U,
        recorderSchemaVersion: 1,
        recordedAtEpochMillis: 1724300000000,
        recordedAtNanosOffset: 0,
      },
      matchSettings: {
        stageId: DREAM_LAND_STAGE_ID,
      },
      gameStart: {
        stageId: DREAM_LAND_STAGE_ID,
        randomSeed: 0,
        ports: [{ characterId: 0 }, { characterId: 1 }],
      },
      frames,
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);
    expect(events.length).toBe(1);
    const ev = events[0]!;
    expect(ev.outcome).toBe("reset");
    expect(ev.convertedToKill).toBe(false);
    expect(ev.convertedToEdgeGuard).toBe(true);
    // Neutral reset must have happened AFTER P1 was back on stage (>= frame 140), not during offstage F6-F80
    expect(ev.endFrameIndex).toBeGreaterThanOrEqual(140);
  });

  it("splits sequential disadvantage reversals into distinct advantage phases", () => {
    const frames: Frame[] = [];
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    // Helper to push frame
    const pushF = (
      f: number,
      p0Action: number,
      p0Hitstun: number,
      p0Combo: number,
      p1Action: number,
      p1Hitstun: number,
      p1Combo: number,
      p0Stocks = 4,
      p1Stocks = 4,
    ) => {
      frames.push({
        frame: f,
        ports: [
          {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: 0,
              actionStateId: p0Action,
              positionX: -500,
              positionY: 0,
              facingDirection: 1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: p0Stocks,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: p0Hitstun,
              actionFrameCounter: 0,
              comboHitCount: p0Combo,
              comboDamage: 0,
            },
          },
          {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: 1,
              actionStateId: p1Action,
              positionX: 500,
              positionY: 0,
              facingDirection: -1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: p1Stocks,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: p1Hitstun,
              actionFrameCounter: 0,
              comboHitCount: p1Combo,
              comboDamage: 0,
            },
          },
        ],
      });
    };

    // F0-F9: Neutral
    for (let f = 0; f < 10; f++) pushF(f, 0x0a, 0, 0, 0x0a, 0, 0);

    // F10: P0 hits P1
    pushF(10, 0x42, 0, 0, 0x33, 20, 1);
    for (let f = 11; f < 25; f++) pushF(f, 0x0a, 0, 0, 0x33, 25 - f, 1);
    for (let f = 25; f < 40; f++) pushF(f, 0x0a, 0, 0, 0x16, 0, 0);

    // F40: P1 reverses and hits P0!
    pushF(40, 0x33, 20, 1, 0x42, 0, 0);
    for (let f = 41; f < 55; f++) pushF(f, 0x33, 55 - f, 1, 0x0a, 0, 0);
    for (let f = 55; f < 70; f++) pushF(f, 0x16, 0, 0, 0x0a, 0, 0);

    // F70: P0 reverses back and hits P1!
    pushF(70, 0x42, 0, 0, 0x33, 30, 1);
    for (let f = 71; f < 90; f++) pushF(f, 0x0a, 0, 0, 0x33, 90 - f, 1);

    // F90: P1 dies (KO)
    pushF(90, 0x0a, 0, 0, 0x00, 0, 0, 4, 3);

    const replay = {
      matchSettings: { stageId: DREAM_LAND_STAGE_ID },
      header: {
        version: 4,
        streamLength: frames.length,
        goodName: GoodName.SuperSmashBros_U,
        recorderSchemaVersion: 1,
        recordedAtEpochMillis: 1724300000000,
        recordedAtNanosOffset: 0,
      },
      gameStart: {
        stageId: DREAM_LAND_STAGE_ID,
        randomSeed: 0,
        ports: [{ characterId: 0 }, { characterId: 1 }],
      },
      frames,
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);
    expect(events.length).toBe(3);

    // Event 1: P0 opening on P1, ended in Reversal at F40
    expect(events[0]!.attackerPort).toBe(p0);
    expect(events[0]!.victimPort).toBe(p1);
    expect(events[0]!.outcome).toBe("reversal");
    expect(events[0]!.endFrameIndex).toBe(40);

    // Event 2: P1 reversal on P0, ended in Reversal at F70
    expect(events[1]!.attackerPort).toBe(p1);
    expect(events[1]!.victimPort).toBe(p0);
    expect(events[1]!.isReversal).toBe(true);
    expect(events[1]!.reason).toBe("standing-hit");
    expect(events[1]!.totalHitsLanded).toBe(1);
    expect(events[1]!.outcome).toBe("reversal");
    expect(events[1]!.endFrameIndex).toBe(70);

    // Event 3: P0 second reversal on P1, ended in KO at F90
    expect(events[2]!.attackerPort).toBe(p0);
    expect(events[2]!.victimPort).toBe(p1);
    expect(events[2]!.isReversal).toBe(true);
    expect(events[2]!.reason).toBe("standing-hit");
    expect(events[2]!.outcome).toBe("ko");
    expect(events[2]!.convertedToKill).toBe(true);
  });

  it("isActionableState excludes ShieldStun and DownWaitD/U, and treats Teeter as actionable", () => {
    expect(isActionableState(ActionStateId.ShieldStun, 0)).toBe(false);
    expect(isActionableState(ActionStateId.DownWaitD, 0)).toBe(false);
    expect(isActionableState(ActionStateId.DownWaitU, 0)).toBe(false);
    expect(isActionableState(ActionStateId.Teeter, 0)).toBe(true);
  });

  it("classifies grounded platform standing hit (grounded: true, positionY: 907) as standing-hit", () => {
    const port0 = 0 as PortIndex;
    const port1 = 1 as PortIndex;
    const frames: Frame[] = [];
    for (let f = 0; f < 15; f++) {
      const isHit = f >= 10;
      frames.push({
        frame: f,
        ports: {
          [port0]: {
            input: { frame: f, port: port0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: port0,
              characterId: CharacterId.Mario,
              actionStateId: isHit
                ? ActionStateId.DashAttack
                : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: 0,
              positionY: 907,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [port1]: {
            input: { frame: f, port: port1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: port1,
              characterId: CharacterId.Fox,
              actionStateId: isHit
                ? ActionStateId.DamageMid1
                : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: 100,
              positionY: 907,
              velocityX: 0,
              velocityY: 0,
              damagePercent: isHit ? 10 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: isHit ? 20 : 0,
              comboHitCount: isHit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }
    const replay = { frames } as unknown as Replay;
    const result = classifyNeutralOpening(replay, 10, port1, port0);
    expect(result.reason).toBe("standing-hit");
  });

  it("classifies LandingAirN through LandingAirLw (0x0d6-0x0da) as missed-z-cancel with aerial move", () => {
    const cases: Array<[number, string]> = [
      [ActionStateId.LandingAirN, "nair"],
      [ActionStateId.LandingAirF, "fair"],
      [ActionStateId.LandingAirB, "bair"],
      [ActionStateId.LandingAirHi, "uair"],
      [ActionStateId.LandingAirLw, "dair"],
    ];
    for (const [landingState, expectedMove] of cases) {
      const replay = makeMockReplayWithAction({
        victimActionsBeforeHit: [
          ActionStateId.Idle,
          ActionStateId.Idle,
          landingState,
          landingState,
        ],
      });
      const result = classifyNeutralOpening(
        replay,
        4,
        1 as PortIndex,
        0 as PortIndex,
      );
      expect(result.reason).toBe("missed-z-cancel");
      expect(result.victimMove).toBe(expectedMove);
    }
  });

  it("treats Kirby JumpAerialF1 (0x0df) as a jump, not an attack (never misclassified as whiff-punish)", () => {
    expect(isAttackActionState(0x0df, CharacterId.Kirby)).toBe(false);
    expect(isJumpActionState(0x0df, CharacterId.Kirby)).toBe(true);

    const port0 = 0 as PortIndex;
    const port1 = 1 as PortIndex;
    const frames: Frame[] = [];
    for (let f = 0; f < 15; f++) {
      const isHit = f >= 10;
      const victimState =
        f < 4
          ? ActionStateId.Idle
          : f < 10
            ? 0x0df // Kirby JumpAerialF1
            : ActionStateId.DamageAir1;
      frames.push({
        frame: f,
        ports: {
          [port0]: {
            input: { frame: f, port: port0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: port0,
              characterId: CharacterId.Fox,
              actionStateId: isHit ? ActionStateId.Uair : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: 0,
              positionY: 200,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: false,
              hurtboxState: 0,
              hitstunCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [port1]: {
            input: { frame: f, port: port1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: port1,
              characterId: CharacterId.Kirby,
              actionStateId: victimState,
              actionFrameCounter: f,
              positionX: 50,
              positionY: f < 4 ? 0 : 200,
              velocityX: 0,
              velocityY: 0,
              damagePercent: isHit ? 10 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 4,
              grounded: f < 4,
              hurtboxState: 0,
              hitstunCounter: isHit ? 20 : 0,
              comboHitCount: isHit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }
    const replay = { frames } as unknown as Replay;
    const result = classifyNeutralOpening(replay, 10, port1, port0);
    expect(result.reason).toBe("jump-punish");
  });

  it("checks attacker port (not victim comboHitCount) when determining whiff-punish", () => {
    const port0 = 0 as PortIndex;
    const port1 = 1 as PortIndex;

    const makeExchange = (opts: {
      attackerTookDamageDuringVictimAttack: boolean;
      victimHadStaleComboCount: boolean;
    }): Replay => {
      const frames: Frame[] = [];
      for (let f = 0; f < 20; f++) {
        const victimAttacking = f >= 4 && f <= 13;
        const attackerHit =
          opts.attackerTookDamageDuringVictimAttack && f >= 6 && f <= 9;
        const victimHit = f >= 14;
        frames.push({
          frame: f,
          ports: {
            [port0]: {
              input: {
                frame: f,
                port: port0,
                buttons: 0,
                stickX: 0,
                stickY: 0,
              },
              state: {
                frame: f,
                port: port0,
                characterId: CharacterId.Mario,
                actionStateId: victimHit
                  ? ActionStateId.DashAttack
                  : attackerHit
                    ? ActionStateId.DamageMid1
                    : ActionStateId.Idle,
                actionFrameCounter: f,
                positionX: 0,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent:
                  opts.attackerTookDamageDuringVictimAttack && f >= 6 ? 8 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: true,
                hurtboxState: 0,
                hitstunCounter: attackerHit ? 4 : 0,
                comboHitCount: attackerHit ? 1 : 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [port1]: {
              input: {
                frame: f,
                port: port1,
                buttons: 0,
                stickX: 0,
                stickY: 0,
              },
              state: {
                frame: f,
                port: port1,
                characterId: CharacterId.Fox,
                actionStateId: victimHit
                  ? ActionStateId.DamageMid1
                  : victimAttacking
                    ? ActionStateId.Jab1
                    : ActionStateId.Idle,
                actionFrameCounter: victimAttacking ? f - 4 : f,
                positionX: 80,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: victimHit ? 10 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: true,
                hurtboxState: 0,
                hitstunCounter: victimHit ? 20 : 0,
                comboHitCount: victimHit
                  ? 1
                  : opts.victimHadStaleComboCount && victimAttacking
                    ? 1
                    : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        });
      }
      return { frames } as unknown as Replay;
    };

    const makeLandingExchange = (opts: {
      attackerTookDamageDuringVictimAttack: boolean;
      victimHadStaleComboCount: boolean;
    }): Replay => {
      const frames: Frame[] = [];
      for (let f = 0; f < 20; f++) {
        const victimAttacking = f >= 4 && f <= 10;
        const victimLanding = f >= 11 && f <= 13;
        const attackerHit =
          opts.attackerTookDamageDuringVictimAttack && f >= 6 && f <= 9;
        const victimHit = f >= 14;
        frames.push({
          frame: f,
          ports: {
            [port0]: {
              input: {
                frame: f,
                port: port0,
                buttons: 0,
                stickX: 0,
                stickY: 0,
              },
              state: {
                frame: f,
                port: port0,
                characterId: CharacterId.Mario,
                actionStateId: victimHit
                  ? ActionStateId.DashAttack
                  : attackerHit
                    ? ActionStateId.DamageMid1
                    : ActionStateId.Idle,
                actionFrameCounter: f,
                positionX: 0,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent:
                  opts.attackerTookDamageDuringVictimAttack && f >= 6 ? 8 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: true,
                hurtboxState: 0,
                hitstunCounter: attackerHit ? 4 : 0,
                comboHitCount: attackerHit ? 1 : 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [port1]: {
              input: {
                frame: f,
                port: port1,
                buttons: 0,
                stickX: 0,
                stickY: 0,
              },
              state: {
                frame: f,
                port: port1,
                characterId: CharacterId.Fox,
                actionStateId: victimHit
                  ? ActionStateId.DamageMid1
                  : victimAttacking
                    ? ActionStateId.Bair
                    : victimLanding
                      ? ActionStateId.LandingLight
                      : ActionStateId.Idle,
                actionFrameCounter: victimAttacking
                  ? f - 4
                  : victimLanding
                    ? f - 11
                    : f,
                positionX: 80,
                positionY: victimAttacking ? 50 : 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: victimHit ? 10 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: !victimAttacking,
                hurtboxState: 0,
                hitstunCounter: victimHit ? 20 : 0,
                comboHitCount: victimHit
                  ? 1
                  : opts.victimHadStaleComboCount &&
                      (victimAttacking || victimLanding)
                    ? 1
                    : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        });
      }
      return { frames } as unknown as Replay;
    };

    // Rule 6: Victim is still in Jab1 endlag after freshly connecting -> classified as unsafe-hit (not whiff-punish or standing-hit)
    const connectedActive = makeExchange({
      attackerTookDamageDuringVictimAttack: true,
      victimHadStaleComboCount: false,
    });
    const connectedActiveRes = classifyNeutralOpening(
      connectedActive,
      14,
      port1,
      port0,
    );
    expect(connectedActiveRes.reason).toBe("unsafe-hit");
    expect(connectedActiveRes.reasonDetail).toBe(
      "Punished in move endlag after connecting",
    );
    expect(connectedActiveRes.victimMove).toBe("jab");

    // Rule 7: Victim's aerial actually connected before LandingLight -> NOT a whiff-punish (falls to landing-lag)
    const connectedLanding = makeLandingExchange({
      attackerTookDamageDuringVictimAttack: true,
      victimHadStaleComboCount: false,
    });
    expect(
      classifyNeutralOpening(connectedLanding, 14, port1, port0).reason,
    ).toBe("landing-lag");

    // Rule 7: Victim whiffed aerial while carrying stale victim comboHitCount -> STILL a whiff-punish
    const whiffedLanding = makeLandingExchange({
      attackerTookDamageDuringVictimAttack: false,
      victimHadStaleComboCount: true,
    });
    expect(
      classifyNeutralOpening(whiffedLanding, 14, port1, port0).reason,
    ).toBe("whiff-punish");

    // Rule 6: Victim whiffed Jab1 while carrying non-zero victim comboHitCount -> STILL a whiff-punish
    const whiffed = makeExchange({
      attackerTookDamageDuringVictimAttack: false,
      victimHadStaleComboCount: true,
    });
    expect(classifyNeutralOpening(whiffed, 14, port1, port0).reason).toBe(
      "whiff-punish",
    );
  });

  it("classifies roll-punish, shield-punish (grabbed vs ShieldOff), and stuffed-startup cleanly", () => {
    const rollReplay = makeMockReplayWithAction({
      victimActionsBeforeHit: [
        ActionStateId.Idle,
        ActionStateId.RollB,
        ActionStateId.RollB,
        ActionStateId.RollB,
      ],
    });
    expect(
      classifyNeutralOpening(rollReplay, 4, 1 as PortIndex, 0 as PortIndex)
        .reason,
    ).toBe("roll-punish");

    const shieldGrabReplay = makeMockReplayWithAction({
      victimActionsBeforeHit: [
        ActionStateId.Idle,
        ActionStateId.Shield,
        ActionStateId.Shield,
      ],
      hitType: "grab",
    });
    const sg = classifyNeutralOpening(
      shieldGrabReplay,
      3,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(sg.reason).toBe("shield-punish");
    expect(sg.reasonDetail).toBe("Grabbed while shielding");

    const shieldOffReplay = makeMockReplayWithAction({
      victimActionsBeforeHit: [
        ActionStateId.Shield,
        ActionStateId.ShieldOff,
        ActionStateId.ShieldOff,
      ],
      hitType: "attack",
    });
    const so = classifyNeutralOpening(
      shieldOffReplay,
      3,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(so.reason).toBe("shield-punish");
    expect(so.reasonDetail).toContain("ShieldOff");

    const stuffedAttackReplay = makeMockReplayWithAction({
      victimActionsBeforeHit: [
        ActionStateId.Idle,
        ActionStateId.UTilt,
        ActionStateId.UTilt,
        ActionStateId.UTilt,
      ],
    });
    const sa = classifyNeutralOpening(
      stuffedAttackReplay,
      4,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(sa.reason).toBe("stuffed-startup");
    expect(sa.victimMove).toBe("utilt");

    const stuffedJumpSquatReplay = makeMockReplayWithAction({
      victimActionsBeforeHit: [
        ActionStateId.Idle,
        ActionStateId.JumpSquat,
        ActionStateId.JumpSquat,
      ],
    });
    expect(
      classifyNeutralOpening(
        stuffedJumpSquatReplay,
        3,
        1 as PortIndex,
        0 as PortIndex,
      ).reason,
    ).toBe("stuffed-startup");
  });

  it("classifies long airborne falls (>30f after jump) as air-hit separate from jump-punish", () => {
    const actions = [
      ActionStateId.JumpSquat,
      ...new Array(42).fill(ActionStateId.Fall),
    ];
    const replay = makeMockReplayWithAction({
      victimActionsBeforeHit: actions,
      victimAirborne: true,
    });
    expect(
      classifyNeutralOpening(
        replay,
        actions.length,
        1 as PortIndex,
        0 as PortIndex,
      ).reason,
    ).toBe("air-hit");
  });

  it("tags Dream Land cornered openings and treats settled counter-hits (>20f mutual actionable) as fresh neutral openings", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;
    const frames: Frame[] = [];
    const pushF = (
      f: number,
      p0Act: number,
      p0Hs: number,
      p0Combo: number,
      p1Act: number,
      p1Hs: number,
      p1Combo: number,
      p0X = 1200,
      p1X = 1950,
    ) => {
      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: CharacterId.Pikachu,
              actionStateId: p0Act,
              positionX: p0X,
              positionY: 0,
              facingDirection: 1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: p0Combo > 0 ? 12 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: p0Hs,
              actionFrameCounter: 0,
              comboHitCount: p0Combo,
              comboDamage: 0,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: CharacterId.CaptainFalcon,
              actionStateId: p1Act,
              positionX: p1X,
              positionY: 0,
              facingDirection: -1,
              velocityX: 0,
              velocityY: 0,
              damagePercent: p1Combo > 0 ? 10 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: p1Hs,
              actionFrameCounter: 0,
              comboHitCount: p1Combo,
              comboDamage: 0,
            },
          },
        },
      });
    };

    for (let f = 0; f < 10; f++) {
      pushF(f, ActionStateId.Idle, 0, 0, ActionStateId.Idle, 0, 0);
    }
    // F10: P0 hits cornered P1 with Bair
    pushF(10, ActionStateId.Bair, 0, 0, ActionStateId.DamageMid1, 10, 1);
    for (let f = 11; f < 20; f++) {
      pushF(f, ActionStateId.Idle, 0, 0, ActionStateId.DamageMid1, 20 - f, 1);
    }
    // F20..F54: 35 mutual actionable frames (> 20f reversal threshold, < 60f reset)
    for (let f = 20; f < 55; f++) {
      pushF(f, ActionStateId.Idle, 0, 0, ActionStateId.Idle, 0, 0, 0, 150);
    }
    // F55: P1 hits P0 with Fair after neutral already settled
    pushF(
      55,
      ActionStateId.DamageMid1,
      15,
      1,
      ActionStateId.Fair,
      0,
      0,
      0,
      150,
    );
    for (let f = 56; f < 130; f++) {
      pushF(f, ActionStateId.Idle, 0, 0, ActionStateId.Idle, 0, 0, 0, 150);
    }

    const replay = {
      header: {
        version: 5,
        gameFamily: "smash64",
        goodName: "SmashRemix2.0.1",
        recorderSchemaVersion: 2,
        recordedAtEpochMillis: 1724300000000,
        uncompressedLength: 0,
        compressedLength: 0,
      },
      matchStart: {
        playerNames: ["P1", "P2", "", ""],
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
        characterId: [CharacterId.Pikachu, CharacterId.CaptainFalcon, 0, 0],
        costumeId: [0, 0, 0, 0],
        teamColor: [0, 0, 0, 0],
        portTeam: [0, 1, 0, 0],
        portHandicap: [0, 0, 0, 0],
        portCpuLevel: [0, 0, 0, 0],
      },
      frames,
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);
    expect(events).toHaveLength(2);

    // Event 0: P0 opened cornered P1 with Bair; closed cleanly as reset (not reversal)
    expect(events[0]!.attackerMove).toBe("bair");
    expect(events[0]!.victimZone).toBe("corner");
    expect(events[0]!.victimCornered).toBe(true);
    expect(events[0]!.outcome).toBe("reset");

    // Event 1: P1 opened P0 with Fair after 35 mutual actionable frames -> NOT a reversal
    expect(events[1]!.attackerMove).toBe("fair");
    expect(events[1]!.isReversal).toBeUndefined();
    expect(events[1]!.victimZone).toBe("center");
    expect(events[1]!.victimCornered).toBeUndefined();
  });

  it("uses per-character decomp first-active frames to distinguish stuffed-startup from whiff-punish", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;
    const makeMidMoveHit = (
      victimChar: number,
      victimMoveState: number,
      prevAfc: number,
    ): Replay => {
      const frames: Frame[] = [];
      for (let f = 0; f <= prevAfc + 2; f++) {
        const inMove = f >= 1 && f <= prevAfc + 1;
        const isHit = f === prevAfc + 2;
        frames.push({
          frame: f,
          ports: {
            [p0]: {
              input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p0,
                characterId: CharacterId.CaptainFalcon,
                actionStateId: isHit ? ActionStateId.Uair : ActionStateId.Idle,
                actionFrameCounter: f,
                positionX: 0,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: true,
                hurtboxState: 1,
                hitstunCounter: 0,
                comboHitCount: 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [p1]: {
              input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p1,
                characterId: victimChar,
                actionStateId: isHit
                  ? ActionStateId.DamageMid1
                  : inMove
                    ? victimMoveState
                    : ActionStateId.Idle,
                actionFrameCounter: inMove ? f - 1 : 0,
                positionX: 80,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: isHit ? 10 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: true,
                hurtboxState: 1,
                hitstunCounter: isHit ? 20 : 0,
                comboHitCount: isHit ? 1 : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        });
      }
      return { frames } as unknown as Replay;
    };

    // Pikachu Bair first active is afc=9: prevAfc=7 (move frame 8 < 9) -> stuffed-startup
    const bairStuffed = makeMidMoveHit(
      CharacterId.Pikachu,
      ActionStateId.Bair,
      7,
    );
    expect(classifyNeutralOpening(bairStuffed, 9, p1, p0).reason).toBe(
      "stuffed-startup",
    );

    // Pikachu Bair at prevAfc=8 (move frame 9 >= 9) -> whiff-punish
    const bairActive = makeMidMoveHit(
      CharacterId.Pikachu,
      ActionStateId.Bair,
      8,
    );
    expect(classifyNeutralOpening(bairActive, 10, p1, p0).reason).toBe(
      "whiff-punish",
    );

    // Pikachu Jab first active is afc=1: prevAfc=2 (move frame 3 >= 1) -> whiff-punish (not stuffed)
    const jabActive = makeMidMoveHit(
      CharacterId.Pikachu,
      ActionStateId.Jab1,
      2,
    );
    expect(classifyNeutralOpening(jabActive, 4, p1, p0).reason).toBe(
      "whiff-punish",
    );
  });

  it("detects simultaneous same-frame trades without lower-port bias", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;
    const frames: Frame[] = [];
    for (let f = 0; f <= 80; f++) {
      const preTrade = f === 9;
      const tradeFrame = f === 10;
      const postTrade = f > 10 && f < 25;
      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: CharacterId.Pikachu,
              actionStateId: preTrade
                ? ActionStateId.Uair
                : tradeFrame || postTrade
                  ? ActionStateId.DamageFlyMid
                  : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: 0,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              // P1 dealt 14% to P0 while P0 only dealt 6% to P1 -> P1 won the trade
              damagePercent: f >= 10 ? 14 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: tradeFrame ? 22 : postTrade ? 10 : 0,
              comboHitCount: tradeFrame || postTrade ? 1 : 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: CharacterId.CaptainFalcon,
              actionStateId: preTrade
                ? ActionStateId.Dair
                : tradeFrame
                  ? ActionStateId.DamageMid1
                  : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: 60,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: f >= 10 ? 6 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: tradeFrame ? 10 : 0,
              comboHitCount: tradeFrame ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      header: {
        version: 5,
        gameFamily: "smash64",
        goodName: "SmashRemix2.0.1",
        recorderSchemaVersion: 2,
        recordedAtEpochMillis: 1724300000000,
        uncompressedLength: 0,
        compressedLength: 0,
      },
      matchStart: {
        playerNames: ["P1", "P2", "", ""],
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
        characterId: [CharacterId.Pikachu, CharacterId.CaptainFalcon, 0, 0],
        costumeId: [0, 0, 0, 0],
        teamColor: [0, 0, 0, 0],
        portTeam: [0, 1, 0, 0],
        portHandicap: [0, 0, 0, 0],
        portCpuLevel: [0, 0, 0, 0],
      },
      frames,
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);
    expect(events).toHaveLength(1);
    expect(events[0]!.reason).toBe("trade");
    // Higher-port P1 dealt more damage (14% vs 6%), so P1 is credited rather than port-order P0
    expect(events[0]!.attackerPort).toBe(p1);
    expect(events[0]!.victimPort).toBe(p0);
    expect(events[0]!.attackerMove).toBe("dair");
    expect(events[0]!.victimMove).toBe("uair");
    expect(events[0]!.totalHitsLanded).toBe(1);
  });

  it("requires a victim attack or projectile for shield-pressure and limits victimCornered to grounded main-stage victims", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;
    // Attacker was in ShieldStun while victim stayed Idle -> must NOT classify as shield-pressure
    const frames: Frame[] = [];
    for (let f = 0; f < 16; f++) {
      const isHit = f === 15;
      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: CharacterId.Mario,
              actionStateId: isHit
                ? ActionStateId.Jab1
                : f >= 5 && f <= 8
                  ? ActionStateId.ShieldStun
                  : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: -600,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: CharacterId.Fox,
              actionStateId: isHit
                ? ActionStateId.DamageMid1
                : ActionStateId.Idle,
              actionFrameCounter: f,
              // Grounded in corner (x=1900), but attacker is >1800 units away (x=-600)
              positionX: 1900,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: isHit ? 8 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: isHit ? 15 : 0,
              comboHitCount: isHit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }
    const replay = {
      matchSettings: { stageId: DREAM_LAND_STAGE_ID },
      frames,
    } as unknown as Replay;

    const res = classifyNeutralOpening(replay, 15, p1, p0);
    expect(res.reason).toBe("standing-hit");
    expect(res.victimZone).toBe("corner");
    // Attacker is 2500u away (> CORNER_PRESSURE_MAX_DX=1800) -> not cornered
    expect(res.victimCornered).toBe(false);

    // Airborne victim at x=1900 -> air zone and never cornered
    const airborneFrames = frames.map((fr) => ({
      ...fr,
      ports: {
        ...fr.ports,
        [p0]: {
          ...fr.ports[p0]!,
          state: { ...fr.ports[p0]!.state, positionX: 1400 },
        },
        [p1]: {
          ...fr.ports[p1]!,
          state: {
            ...fr.ports[p1]!.state,
            actionStateId:
              fr.frame === 15 ? ActionStateId.DamageAir1 : ActionStateId.Fall,
            grounded: false,
            positionY: 300,
          },
        },
      },
    }));
    const airRes = classifyNeutralOpening(
      {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames: airborneFrames,
      } as unknown as Replay,
      15,
      p1,
      p0,
    );
    expect(airRes.victimZone).toBe("air");
    expect(airRes.victimCornered).toBe(false);
  });

  it("classifies shield-break dizzy states as shield-punish and ledge hang/getup as ledge-punish", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;
    const makeStateReplay = (
      victimPrevState: number,
      victimGrounded: boolean,
    ): Replay => {
      const frames: Frame[] = [0, 1].map((f) => ({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: CharacterId.Pikachu,
              actionStateId:
                f === 1 ? ActionStateId.FSmash3 : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: 0,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: 0,
              comboHitCount: 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: CharacterId.CaptainFalcon,
              actionStateId:
                f === 1 ? ActionStateId.DamageMid1 : victimPrevState,
              actionFrameCounter: f,
              positionX: 100,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: f === 1 ? 15 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: victimGrounded,
              hurtboxState: 1,
              hitstunCounter: f === 1 ? 25 : 0,
              comboHitCount: f === 1 ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      }));
      return {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames,
      } as unknown as Replay;
    };

    const stunRes = classifyNeutralOpening(
      makeStateReplay(ActionStateId.Stun, true),
      1,
      p1,
      p0,
    );
    expect(stunRes.reason).toBe("shield-punish");
    expect(stunRes.reasonDetail).toBe("Punished after shield break (dizzy)");

    const breakFlyRes = classifyNeutralOpening(
      makeStateReplay(ActionStateId.ShieldBreakFly, false),
      1,
      p1,
      p0,
    );
    expect(breakFlyRes.reason).toBe("shield-punish");

    const ledgeHangRes = classifyNeutralOpening(
      makeStateReplay(ActionStateId.CliffWait, false),
      1,
      p1,
      p0,
    );
    expect(ledgeHangRes.reason).toBe("ledge-punish");
    expect(ledgeHangRes.reasonDetail).toBe("Hit while hanging on ledge");

    const ledgeGetupRes = classifyNeutralOpening(
      makeStateReplay(ActionStateId.CliffClimbQuick2, false),
      1,
      p1,
      p0,
    );
    expect(ledgeGetupRes.reason).toBe("ledge-punish");
    expect(ledgeGetupRes.reasonDetail).toBe("Punished during ledge getup");
  });

  it("routes counter-hit same-frame trades through fair winner resolution instead of crediting the counter-hitter", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;
    const frames: Frame[] = [];

    // Frame 5: P0 opens on P1 (10% damage, brief hitstun until frame 10).
    // Frames 11..40: 30 mutual actionable frames (> REVERSAL_MAX_ACTIONABLE_FRAMES=20, < 60 reset).
    // Frame 41: Counter-hit trade where P1 hits P0 (comboHitCount 0->1, +4% dmg) AND P1 also takes
    // +15% damage without P1's comboHitCount incrementing (so !attHitVic && vicHitAtt && vicAlsoDamaged).
    // Because P0 dealt strictly more damage (15% vs 4%) on the trade frame, P0 must win the trade.
    for (let f = 0; f < 110; f++) {
      const p1FirstHit = f >= 5 && f <= 10;
      const tradeFrame = f === 41;
      const postTradeP0Hit = f >= 41 && f <= 48;
      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: CharacterId.Pikachu,
              actionStateId: postTradeP0Hit
                ? ActionStateId.DamageMid1
                : f === 5 || f === 40
                  ? ActionStateId.FSmash3
                  : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: -100,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: f >= 41 ? 4 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: postTradeP0Hit ? 8 - (f - 41) : 0,
              comboHitCount: postTradeP0Hit ? 1 : 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: CharacterId.Fox,
              actionStateId: p1FirstHit
                ? ActionStateId.DamageMid1
                : f === 40 || tradeFrame
                  ? ActionStateId.Jab1
                  : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: 100,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: f >= 41 ? 25 : f >= 5 ? 10 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: p1FirstHit ? 6 - (f - 5) : 0,
              comboHitCount: p1FirstHit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const replay = {
      header: {
        version: 5,
        gameFamily: "smash64",
        goodName: "Super Smash Bros. (U) [!]",
        recorderSchemaVersion: 2,
        recordedAtEpochMillis: 1700000000000,
        uncompressedLength: 0,
        compressedLength: 0,
      },
      matchStart: {
        playerNames: ["P1", "P2", "", ""],
        slotType: ["human", "human", "empty", "empty"],
      },
      matchSettings: {
        stageId: DREAM_LAND_STAGE_ID,
        characterId: [CharacterId.Pikachu, CharacterId.Fox, 0, 0],
      },
      frames,
      matchEnd: { finalFrame: 109, endReason: "normal" },
    } as unknown as Replay;

    const events = computeNeutralHitEvents(replay);
    expect(events).toHaveLength(2);
    expect(events[0]!.outcome).toBe("reset");
    expect(events[1]!.reason).toBe("trade");
    expect(events[1]!.attackerPort).toBe(p0);
    expect(events[1]!.victimPort).toBe(p1);
    expect(events[1]!.isReversal).toBeUndefined();
  });

  it("ignores leftover hitstun from before a move started and stops move windows on actionFrameCounter restarts", () => {
    const p0 = 0 as PortIndex; // Luigi (attacker on frame 16)
    const p1 = 1 as PortIndex; // Yoshi (victim whose uair is stuffed at afc 6, first active 8)
    const frames: Frame[] = [];

    // Frames 0..11: Luigi is in decaying hitstun from an earlier hit (hitstunCounter 12 -> 1, no fresh damage).
    // Frames 10..15: Yoshi starts Uair (afc 0..5) while Luigi still has 2 frames of leftover hitstun left.
    // Frame 16: Luigi escapes hitstun and nairs Yoshi at uair victimMoveFrame = 6 (< firstActiveAfc = 8).
    for (let f = 0; f <= 16; f++) {
      const luigiLeftoverHitstun = f <= 11;
      const yoshiUair = f >= 10 && f <= 15;
      const yoshiHit = f === 16;
      frames.push({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: CharacterId.Luigi,
              actionStateId: luigiLeftoverHitstun
                ? ActionStateId.DamageFlyMid
                : f >= 14
                  ? ActionStateId.Nair
                  : ActionStateId.Fall,
              actionFrameCounter: f,
              positionX: 0,
              positionY: 200,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 30,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: false,
              hurtboxState: 1,
              hitstunCounter: luigiLeftoverHitstun ? 12 - f : 0,
              comboHitCount: luigiLeftoverHitstun ? 1 : 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: CharacterId.Yoshi,
              actionStateId: yoshiHit
                ? ActionStateId.DamageAir1
                : yoshiUair
                  ? ActionStateId.Uair
                  : ActionStateId.Fall,
              actionFrameCounter: yoshiUair ? f - 10 : f,
              positionX: 50,
              positionY: 160,
              velocityX: 0,
              velocityY: 0,
              damagePercent: yoshiHit ? 14 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: false,
              hurtboxState: 1,
              hitstunCounter: yoshiHit ? 18 : 0,
              comboHitCount: yoshiHit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }

    const leftoverRes = classifyNeutralOpening(
      {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames,
      } as unknown as Replay,
      16,
      p1,
      p0,
    );
    expect(leftoverRes.reason).toBe("stuffed-startup");
    expect(leftoverRes.victimMove).toBe("uair");

    // Back-to-back copies of the same aerial (Nair #1 hits on frame 4, then Nair #2 starts fresh at afc=0 on frame 10 and whiffs).
    // Frame 18: attacker punishes Nair #2 -> must classify as whiff-punish, NOT unsafe-hit inherited from Nair #1.
    const backToBackFrames: Frame[] = [];
    for (let f = 0; f <= 18; f++) {
      const nair1 = f >= 2 && f <= 9;
      const nair2 = f >= 10 && f <= 17;
      const p0HitByNair1 = f >= 4 && f <= 9;
      const p1Hit = f === 18;
      backToBackFrames.push({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: CharacterId.Fox,
              actionStateId: p0HitByNair1
                ? ActionStateId.DamageAir1
                : f >= 16
                  ? ActionStateId.Uair
                  : ActionStateId.Fall,
              actionFrameCounter: f,
              positionX: 0,
              positionY: 200,
              velocityX: 0,
              velocityY: 0,
              damagePercent: f >= 4 ? 10 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: false,
              hurtboxState: 1,
              hitstunCounter: p0HitByNair1 ? 10 - f : 0,
              comboHitCount: p0HitByNair1 ? 1 : 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: CharacterId.Pikachu,
              actionStateId: p1Hit
                ? ActionStateId.DamageAir1
                : nair1 || nair2
                  ? ActionStateId.Nair
                  : ActionStateId.Fall,
              actionFrameCounter: nair1 ? f - 2 : nair2 ? f - 10 : f,
              positionX: 60,
              positionY: 200,
              velocityX: 0,
              velocityY: 0,
              damagePercent: p1Hit ? 10 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: false,
              hurtboxState: 1,
              hitstunCounter: p1Hit ? 15 : 0,
              comboHitCount: p1Hit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }
    const backToBackRes = classifyNeutralOpening(
      {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames: backToBackFrames,
      } as unknown as Replay,
      18,
      p1,
      p0,
    );
    expect(backToBackRes.reason).toBe("whiff-punish");
    expect(backToBackRes.victimMove).toBe("nair");

    // Non-hitstun states share the raw status_vars union slot with `hitstunCounter`
    // (e.g. ShieldOn=8, JumpAerialF=27839). Rising values on non-damage states must
    // NOT be treated as a fresh hit connection.
    const unionGarbageFrames: Frame[] = [];
    for (let f = 0; f <= 12; f++) {
      const p1Whiff = f >= 2 && f <= 11;
      const p1Hit = f === 12;
      unionGarbageFrames.push({
        frame: f,
        ports: {
          [p0]: {
            input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p0,
              characterId: CharacterId.Yoshi,
              actionStateId:
                f === 12
                  ? ActionStateId.Uair
                  : f >= 5 && f <= 9
                    ? ActionStateId.JumpAerialF
                    : ActionStateId.Idle,
              actionFrameCounter: f,
              positionX: 0,
              positionY: f >= 5 ? 100 : 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: f < 5,
              hurtboxState: 1,
              hitstunCounter: f >= 5 && f <= 9 ? 20000 + f * 1000 : 0,
              comboHitCount: 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
          [p1]: {
            input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
            state: {
              frame: f,
              port: p1,
              characterId: CharacterId.Fox,
              actionStateId: p1Hit
                ? ActionStateId.DamageMid1
                : p1Whiff
                  ? ActionStateId.FTilt3
                  : ActionStateId.Idle,
              actionFrameCounter: p1Whiff ? f - 2 : f,
              positionX: 80,
              positionY: 0,
              velocityX: 0,
              velocityY: 0,
              damagePercent: p1Hit ? 12 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 1,
              grounded: true,
              hurtboxState: 1,
              hitstunCounter: p1Hit ? 16 : 0,
              comboHitCount: p1Hit ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
        },
      });
    }
    const unionRes = classifyNeutralOpening(
      {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames: unionGarbageFrames,
      } as unknown as Replay,
      12,
      p1,
      p0,
    );
    expect(unionRes.reason).toBe("whiff-punish");
    expect(unionRes.victimMove).toBe("ftilt");
  });

  it("classifies tech and non-attack knockdown/getup states as tech-chase while keeping DownAttack under Rule 6", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;
    const makeDownReplay = (victimPrevState: number, prevAfc = 5): Replay =>
      ({
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames: [0, 1].map((f) => ({
          frame: f,
          ports: {
            [p0]: {
              input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p0,
                characterId: CharacterId.CaptainFalcon,
                actionStateId:
                  f === 1 ? ActionStateId.FSmash3 : ActionStateId.Idle,
                actionFrameCounter: f,
                positionX: 0,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: true,
                hurtboxState: 1,
                hitstunCounter: 0,
                comboHitCount: 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [p1]: {
              input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p1,
                characterId: CharacterId.Pikachu,
                actionStateId:
                  f === 1 ? ActionStateId.DamageMid1 : victimPrevState,
                actionFrameCounter: f === 0 ? prevAfc : 0,
                positionX: 80,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: f === 1 ? 15 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: true,
                hurtboxState: 1,
                hitstunCounter: f === 1 ? 20 : 0,
                comboHitCount: f === 1 ? 1 : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        })),
      }) as unknown as Replay;

    const techInPlace = classifyNeutralOpening(
      makeDownReplay(ActionStateId.Tech),
      1,
      p1,
      p0,
    );
    expect(techInPlace.reason).toBe("tech-chase");
    expect(techInPlace.reasonDetail).toBe("Tech-in-place chased");

    const techRoll = classifyNeutralOpening(
      makeDownReplay(ActionStateId.TechF),
      1,
      p1,
      p0,
    );
    expect(techRoll.reason).toBe("tech-chase");
    expect(techRoll.reasonDetail).toBe("Tech roll chased");

    const missedTech = classifyNeutralOpening(
      makeDownReplay(ActionStateId.DownWaitD),
      1,
      p1,
      p0,
    );
    expect(missedTech.reason).toBe("tech-chase");
    expect(missedTech.reasonDetail).toBe("Punished after missed tech");

    const floorGetup = classifyNeutralOpening(
      makeDownReplay(ActionStateId.DownForwardU),
      1,
      p1,
      p0,
    );
    expect(floorGetup.reason).toBe("tech-chase");
    expect(floorGetup.reasonDetail).toBe("Punished during floor getup");

    // Floor getup attack (DownAttackD) stays under Rule 6 with victimMove="getup-attack"
    const getupAttack = classifyNeutralOpening(
      makeDownReplay(ActionStateId.DownAttackD, 2),
      1,
      p1,
      p0,
    );
    expect(getupAttack.reason).toBe("stuffed-startup");
    expect(getupAttack.victimMove).toBe("getup-attack");
  });

  it("does not misclassify a later whiffed move, forced whiff lag, roll, shield, or non-OoS hit as shield-pressure", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    const buildTimelineReplay = (
      p0Seq: Array<{ id: number; afc?: number; grounded?: boolean }>,
      p1Seq: Array<{
        id: number;
        afc?: number;
        grounded?: boolean;
        hit?: boolean;
      }>,
    ): Replay => {
      const len = Math.min(p0Seq.length, p1Seq.length);
      const frames: Frame[] = [];
      for (let f = 0; f < len; f++) {
        const s0 = p0Seq[f]!;
        const s1 = p1Seq[f]!;
        frames.push({
          frame: f,
          ports: {
            [p0]: {
              input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p0,
                characterId: CharacterId.Yoshi,
                actionStateId: s0.id,
                actionFrameCounter: s0.afc ?? 0,
                positionX: 0,
                positionY: s0.grounded === false ? 150 : 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s0.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: 0,
                comboHitCount: 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [p1]: {
              input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p1,
                characterId: CharacterId.Pikachu,
                actionStateId: s1.id,
                actionFrameCounter: s1.afc ?? 0,
                positionX: 120,
                positionY: s1.grounded === false ? 150 : 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: s1.hit ? 12 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s1.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: s1.hit ? 20 : 0,
                comboHitCount: s1.hit ? 1 : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        } as unknown as Frame);
      }
      return {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames,
      } as unknown as Replay;
    };

    const run = (
      id: number,
      count: number,
      grounded = true,
    ): Array<{ id: number; afc: number; grounded: boolean }> =>
      Array.from({ length: count }, (_, idx) => ({ id, afc: idx, grounded }));

    // 1. Uair hits shield -> Z-cancel -> jump -> new whiffed Nair -> Dair punish
    //    Attacker jumped OoS and floated in JumpF before starting Dair.
    const whiffNewNairP0 = [
      ...run(ActionStateId.Shield, 4),
      ...run(ActionStateId.ShieldStun, 8),
      ...run(ActionStateId.Shield, 2),
      ...run(ActionStateId.ShieldJumpSquat, 2),
      ...run(ActionStateId.JumpF, 18, false),
      ...run(ActionStateId.Dair, 4, false),
    ];
    const whiffNewNairP1 = [
      ...run(ActionStateId.Uair, 10, false),
      ...run(ActionStateId.LandingLight, 4, true),
      ...run(ActionStateId.JumpSquat, 3, true),
      ...run(ActionStateId.JumpF, 2, false),
      ...run(ActionStateId.Nair, 18, false),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: false, hit: true },
    ];
    const rNewNair = classifyNeutralOpening(
      buildTimelineReplay(whiffNewNairP0, whiffNewNairP1),
      whiffNewNairP1.length - 1,
      p1,
      p0,
    );
    expect(rNewNair.reason).toBe("whiff-punish");
    expect(rNewNair.victimMove).toBe("nair");

    // 2. Uair hits shield -> land -> shield -> shield-drop -> new whiffed Fair -> LandingLight
    const whiffLagAfterNewP0 = [
      ...run(ActionStateId.Shield, 3),
      ...run(ActionStateId.ShieldStun, 7),
      ...run(ActionStateId.Shield, 4),
      ...run(ActionStateId.ShieldJumpSquat, 3),
      ...run(ActionStateId.JumpF, 14, false),
      ...run(ActionStateId.Fair, 5, false),
    ];
    const whiffLagAfterNewP1 = [
      ...run(ActionStateId.Uair, 8, false),
      ...run(ActionStateId.LandingLight, 4, true),
      ...run(ActionStateId.ShieldOn, 2, true),
      ...run(ActionStateId.ShieldDrop, 5, false),
      ...run(ActionStateId.Fair, 12, false),
      ...run(ActionStateId.LandingLight, 4, true),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: true, hit: true },
    ];
    const rWhiffLag = classifyNeutralOpening(
      buildTimelineReplay(whiffLagAfterNewP0, whiffLagAfterNewP1),
      whiffLagAfterNewP1.length - 1,
      p1,
      p0,
    );
    expect(rWhiffLag.reason).toBe("whiff-punish");
    expect(rWhiffLag.victimMove).toBe("fair");

    // 3. Uair hits shield -> land -> rolls (RollB) -> punished in roll -> roll-punish
    const rollAfterP0 = [
      ...run(ActionStateId.Shield, 3),
      ...run(ActionStateId.ShieldStun, 7),
      ...run(ActionStateId.ShieldOff, 11),
      ...run(ActionStateId.Dash, 3),
      ...run(ActionStateId.USmash, 4),
    ];
    const rollAfterP1 = [
      ...run(ActionStateId.Uair, 8, false),
      ...run(ActionStateId.LandingLight, 4, true),
      ...run(ActionStateId.ShieldOn, 3, true),
      ...run(ActionStateId.RollB, 12, true),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: true, hit: true },
    ];
    const rRoll = classifyNeutralOpening(
      buildTimelineReplay(rollAfterP0, rollAfterP1),
      rollAfterP1.length - 1,
      p1,
      p0,
    );
    expect(rRoll.reason).toBe("roll-punish");

    // 4. Uair hits shield -> land -> shields and drops shield -> caught in ShieldOff -> shield-punish
    const shieldOffP0 = [
      ...run(ActionStateId.Shield, 3),
      ...run(ActionStateId.ShieldStun, 7),
      ...run(ActionStateId.Shield, 4),
      ...run(ActionStateId.Grab, 5),
      ...run(ActionStateId.GrabPull, 1),
    ];
    const shieldOffP1 = [
      ...run(ActionStateId.Uair, 8, false),
      ...run(ActionStateId.LandingLight, 4, true),
      ...run(ActionStateId.ShieldOn, 3, true),
      ...run(ActionStateId.ShieldOff, 4, true),
      { id: ActionStateId.CapturePulled, afc: 0, grounded: true, hit: true },
    ];
    const rShield = classifyNeutralOpening(
      buildTimelineReplay(shieldOffP0, shieldOffP1),
      shieldOffP1.length - 1,
      p1,
      p0,
    );
    expect(rShield.reason).toBe("shield-punish");

    // 5. Uair hits shield -> attacker drops shield and idles 12f while victim dashes -> standing-hit
    const staleIdleP0 = [
      ...run(ActionStateId.Shield, 3),
      ...run(ActionStateId.ShieldStun, 7),
      ...run(ActionStateId.ShieldOff, 11),
      ...run(ActionStateId.Idle, 12),
      ...run(ActionStateId.USmash, 4),
    ];
    const staleIdleP1 = [
      ...run(ActionStateId.Uair, 8, false),
      ...run(ActionStateId.LandingLight, 4, true),
      ...run(ActionStateId.Idle, 10, true),
      ...run(ActionStateId.Dash, 14, true),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: true, hit: true },
    ];
    const rStale = classifyNeutralOpening(
      buildTimelineReplay(staleIdleP0, staleIdleP1),
      staleIdleP1.length - 1,
      p1,
      p0,
    );
    expect(rStale.reason).toBe("standing-hit");

    // 6. Uair hits shield -> Z-cancel -> starts follow-up UTilt, stuffed before active -> stuffed-startup (utilt)
    const followUpStartupP0 = [
      ...run(ActionStateId.Shield, 4),
      ...run(ActionStateId.ShieldStun, 6),
      ...run(ActionStateId.Shield, 1),
      ...run(ActionStateId.Grab, 5),
      ...run(ActionStateId.GrabPull, 1),
    ];
    const followUpStartupP1 = [
      ...run(ActionStateId.Uair, 10, false),
      ...run(ActionStateId.LandingLight, 4, true),
      ...run(ActionStateId.UTilt, 2, true), // afc 0..1 -> moveFrame 2 < Pikachu UTilt firstActive (4)
      { id: ActionStateId.CapturePulled, afc: 0, grounded: true, hit: true },
    ];
    const rFollowUpStartup = classifyNeutralOpening(
      buildTimelineReplay(followUpStartupP0, followUpStartupP1),
      followUpStartupP1.length - 1,
      p1,
      p0,
    );
    expect(rFollowUpStartup.reason).toBe("stuffed-startup");
    expect(rFollowUpStartup.victimMove).toBe("utilt");
  });

  it("preserves genuine shield-pressure in move endlag, forced landing lag, and direct OoS punishes", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    const buildTimelineReplay = (
      p0Seq: Array<{ id: number; afc?: number; grounded?: boolean }>,
      p1Seq: Array<{
        id: number;
        afc?: number;
        grounded?: boolean;
        hit?: boolean;
      }>,
    ): Replay => {
      const len = Math.min(p0Seq.length, p1Seq.length);
      const frames: Frame[] = [];
      for (let f = 0; f < len; f++) {
        const s0 = p0Seq[f]!;
        const s1 = p1Seq[f]!;
        frames.push({
          frame: f,
          ports: {
            [p0]: {
              input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p0,
                characterId: CharacterId.Fox,
                actionStateId: s0.id,
                actionFrameCounter: s0.afc ?? 0,
                positionX: 0,
                positionY: s0.grounded === false ? 150 : 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s0.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: 0,
                comboHitCount: 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [p1]: {
              input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p1,
                characterId: CharacterId.Pikachu,
                actionStateId: s1.id,
                actionFrameCounter: s1.afc ?? 0,
                positionX: 80,
                positionY: s1.grounded === false ? 150 : 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: s1.hit ? 10 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s1.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: s1.hit ? 20 : 0,
                comboHitCount: s1.hit ? 1 : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        } as unknown as Frame);
      }
      return {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames,
      } as unknown as Replay;
    };

    const run = (
      id: number,
      count: number,
      grounded = true,
    ): Array<{ id: number; afc: number; grounded: boolean }> =>
      Array.from({ length: count }, (_, idx) => ({ id, afc: idx, grounded }));

    // Case A1: Victim still stuck in laggy FSmash endlag after hitting shield,
    // even when attacker drops shield and dashes in to grab.
    // Pikachu FSmash first active frame is afc=20, so ShieldStun begins at f=20.
    const sameMoveP0 = [
      ...run(ActionStateId.Shield, 20),
      ...run(ActionStateId.ShieldStun, 8),
      ...run(ActionStateId.ShieldOff, 11),
      ...run(ActionStateId.Dash, 3),
      ...run(ActionStateId.Grab, 5),
      ...run(ActionStateId.GrabPull, 1),
    ];
    const sameMoveP1 = [
      ...run(ActionStateId.FSmash3, 47, true),
      { id: ActionStateId.CapturePulled, afc: 0, grounded: true, hit: true },
    ];
    const rSameMove = classifyNeutralOpening(
      buildTimelineReplay(sameMoveP0, sameMoveP1),
      sameMoveP1.length - 1,
      p1,
      p0,
    );
    expect(rSameMove.reason).toBe("shield-pressure");
    expect(rSameMove.victimMove).toBe("fsmash");

    // Case A2: Victim hits shield with Uair and is punished during Z-cancel LandingLight.
    const sameLagP0 = [
      ...run(ActionStateId.Shield, 4),
      ...run(ActionStateId.ShieldStun, 6),
      ...run(ActionStateId.Grab, 5),
      ...run(ActionStateId.GrabPull, 1),
    ];
    const sameLagP1 = [
      ...run(ActionStateId.Uair, 12, false),
      ...run(ActionStateId.LandingLight, 3, true),
      { id: ActionStateId.CapturePulled, afc: 0, grounded: true, hit: true },
    ];
    const rSameLag = classifyNeutralOpening(
      buildTimelineReplay(sameLagP0, sameLagP1),
      sameLagP1.length - 1,
      p1,
      p0,
    );
    expect(rSameLag.reason).toBe("shield-pressure");
    expect(rSameLag.victimMove).toBe("uair");

    // Case B: Victim hits shield high with Uair, attacker waits in Shield while
    // victim falls/lands in LandingLight, then immediate Shield Grab catches
    // victim after 3 actionable frames.
    const directOoSP0 = [
      ...run(ActionStateId.Shield, 4),
      ...run(ActionStateId.ShieldStun, 6),
      ...run(ActionStateId.Shield, 14),
      ...run(ActionStateId.Grab, 5),
      ...run(ActionStateId.GrabPull, 1),
    ];
    const directOoSP1 = [
      ...run(ActionStateId.Uair, 22, false),
      ...run(ActionStateId.LandingLight, 4, true),
      ...run(ActionStateId.Idle, 3, true),
      { id: ActionStateId.CapturePulled, afc: 0, grounded: true, hit: true },
    ];
    const rDirectOoS = classifyNeutralOpening(
      buildTimelineReplay(directOoSP0, directOoSP1),
      directOoSP1.length - 1,
      p1,
      p0,
    );
    expect(rDirectOoS.reason).toBe("shield-pressure");
    expect(rDirectOoS.victimMove).toBe("uair");
  });

  it("scopes missed-z-cancel on-shield detail to the missed-Z aerial itself", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    const buildReplay = (p0States: number[], p1States: number[]): Replay =>
      ({
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames: p0States.map((s0, f) => ({
          frame: f,
          ports: {
            [p0]: {
              input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p0,
                characterId: CharacterId.Fox,
                actionStateId: s0,
                actionFrameCounter: f,
                positionX: 0,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: true,
                hurtboxState: 1,
                hitstunCounter: 0,
                comboHitCount: 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [p1]: {
              input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p1,
                characterId: CharacterId.Pikachu,
                actionStateId: p1States[f]!,
                actionFrameCounter: f,
                positionX: 80,
                positionY: 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: f === p0States.length - 1 ? 10 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: true,
                hurtboxState: 1,
                hitstunCounter: f === p0States.length - 1 ? 18 : 0,
                comboHitCount: f === p0States.length - 1 ? 1 : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        })),
      }) as unknown as Replay;

    // Earlier Uair hit shield, then a separate Nair whiffed and missed Z-cancel -> NOT "on shield"
    const p0PriorStun = [
      ActionStateId.Shield,
      ActionStateId.ShieldStun,
      ActionStateId.ShieldStun,
      ActionStateId.ShieldStun,
      ActionStateId.ShieldOff,
      ActionStateId.ShieldOff,
      ActionStateId.Idle,
      ActionStateId.Idle,
      ActionStateId.Idle,
      ActionStateId.Idle,
      ActionStateId.Idle,
      ActionStateId.Idle,
      ActionStateId.USmash,
    ];
    const p1SeparateNair = [
      ActionStateId.Uair,
      ActionStateId.Uair,
      ActionStateId.LandingLight,
      ActionStateId.JumpSquat,
      ActionStateId.JumpF,
      ActionStateId.Nair,
      ActionStateId.Nair,
      ActionStateId.Nair,
      ActionStateId.Nair,
      ActionStateId.LandingAirN,
      ActionStateId.LandingAirN,
      ActionStateId.LandingAirN,
      ActionStateId.DamageMid1,
    ];
    const rWhiffedMissedZ = classifyNeutralOpening(
      buildReplay(p0PriorStun, p1SeparateNair),
      p0PriorStun.length - 1,
      p1,
      p0,
    );
    expect(rWhiffedMissedZ.reason).toBe("missed-z-cancel");
    expect(rWhiffedMissedZ.victimMove).toBe("nair");
    expect(rWhiffedMissedZ.reasonDetail).toBe(
      "Punished during missed Z-cancel landing lag",
    );

    // Nair itself hit shield and missed Z-cancel -> "on shield"
    const p0DirectStun = [
      ActionStateId.Shield,
      ActionStateId.Shield,
      ActionStateId.ShieldStun,
      ActionStateId.ShieldStun,
      ActionStateId.ShieldStun,
      ActionStateId.Grab,
      ActionStateId.Grab,
      ActionStateId.GrabPull,
    ];
    const p1DirectNair = [
      ActionStateId.Nair,
      ActionStateId.Nair,
      ActionStateId.Nair,
      ActionStateId.Nair,
      ActionStateId.LandingAirN,
      ActionStateId.LandingAirN,
      ActionStateId.LandingAirN,
      ActionStateId.CapturePulled,
    ];
    const rOnShieldMissedZ = classifyNeutralOpening(
      buildReplay(p0DirectStun, p1DirectNair),
      p0DirectStun.length - 1,
      p1,
      p0,
    );
    expect(rOnShieldMissedZ.reason).toBe("missed-z-cancel");
    expect(rOnShieldMissedZ.victimMove).toBe("nair");
    expect(rOnShieldMissedZ.reasonDetail).toBe(
      "Missed Z-cancel on shield (punished out of shield)",
    );

    // Nair hit shield and missed Z-cancel, but attacker dropped shield and dashed in -> omit "(punished out of shield)"
    const p0DashPunish = [
      ActionStateId.Shield,
      ActionStateId.ShieldStun,
      ActionStateId.ShieldStun,
      ActionStateId.ShieldOff,
      ActionStateId.ShieldOff,
      ActionStateId.Dash,
      ActionStateId.Dash,
      ActionStateId.Grab,
      ActionStateId.GrabPull,
    ];
    const p1LongMissedZ = [
      ActionStateId.Nair,
      ActionStateId.Nair,
      ActionStateId.Nair,
      ActionStateId.LandingAirN,
      ActionStateId.LandingAirN,
      ActionStateId.LandingAirN,
      ActionStateId.LandingAirN,
      ActionStateId.LandingAirN,
      ActionStateId.CapturePulled,
    ];
    const rOnShieldNonOoS = classifyNeutralOpening(
      buildReplay(p0DashPunish, p1LongMissedZ),
      p0DashPunish.length - 1,
      p1,
      p0,
    );
    expect(rOnShieldNonOoS.reason).toBe("missed-z-cancel");
    expect(rOnShieldNonOoS.victimMove).toBe("nair");
    expect(rOnShieldNonOoS.reasonDetail).toBe("Missed Z-cancel on shield");
  });

  it("skips missed Z-cancel lag and allows platform push-off double-jumps in shield-pressure Case B", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    const buildTimelineReplay = (
      p0Seq: Array<{ id: number; afc?: number; grounded?: boolean }>,
      p1Seq: Array<{
        id: number;
        afc?: number;
        grounded?: boolean;
        hit?: boolean;
      }>,
    ): Replay => {
      const len = Math.min(p0Seq.length, p1Seq.length);
      const frames: Frame[] = [];
      for (let f = 0; f < len; f++) {
        const s0 = p0Seq[f]!;
        const s1 = p1Seq[f]!;
        frames.push({
          frame: f,
          ports: {
            [p0]: {
              input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p0,
                characterId: CharacterId.Fox,
                actionStateId: s0.id,
                actionFrameCounter: s0.afc ?? 0,
                positionX: 0,
                positionY: s0.grounded === false ? 150 : 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s0.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: 0,
                comboHitCount: 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [p1]: {
              input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p1,
                characterId: CharacterId.Pikachu,
                actionStateId: s1.id,
                actionFrameCounter: s1.afc ?? 0,
                positionX: 80,
                positionY: s1.grounded === false ? 150 : 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: s1.hit ? 10 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s1.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: s1.hit ? 20 : 0,
                comboHitCount: s1.hit ? 1 : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        } as unknown as Frame);
      }
      return {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames,
      } as unknown as Replay;
    };

    const run = (
      id: number,
      count: number,
      grounded = true,
    ): Array<{ id: number; afc: number; grounded: boolean }> =>
      Array.from({ length: count }, (_, idx) => ({ id, afc: idx, grounded }));

    // 1. Aerial on shield -> missed Z-cancel (LandingAirX) x 12 -> Idle x 2 -> shield grab => shield-pressure
    const missedZShieldGrabP0 = [
      ...run(ActionStateId.Shield, 4),
      ...run(ActionStateId.ShieldStun, 6),
      ...run(ActionStateId.Shield, 8),
      ...run(ActionStateId.Grab, 5),
      ...run(ActionStateId.GrabPull, 1),
    ];
    const missedZShieldGrabP1 = [
      ...run(ActionStateId.Uair, 9, false),
      ...run(ActionStateId.LandingAirX, 12, true),
      ...run(ActionStateId.Idle, 2, true),
      { id: ActionStateId.CapturePulled, afc: 0, grounded: true, hit: true },
    ];
    const rMissedZGrab = classifyNeutralOpening(
      buildTimelineReplay(missedZShieldGrabP0, missedZShieldGrabP1),
      missedZShieldGrabP1.length - 1,
      p1,
      p0,
    );
    expect(rMissedZGrab.reason).toBe("shield-pressure");
    expect(rMissedZGrab.victimMove).toBe("uair");

    // 2. Platform shield pushed directly into Fall -> JumpAerialF -> Uair catching victim 2f after Uair ends
    const pushOffP0 = [
      ...run(ActionStateId.Shield, 4),
      ...run(ActionStateId.ShieldStun, 6),
      ...run(ActionStateId.Fall, 8, false),
      ...run(ActionStateId.JumpAerialF, 3, false),
      ...run(ActionStateId.Uair, 3, false),
    ];
    const pushOffP1 = [
      ...run(ActionStateId.Uair, 21, false),
      ...run(ActionStateId.Fall, 2, false),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: false, hit: true },
    ];
    const rPushOff = classifyNeutralOpening(
      buildTimelineReplay(pushOffP0, pushOffP1),
      pushOffP1.length - 1,
      p1,
      p0,
    );
    expect(rPushOff.reason).toBe("shield-pressure");
    expect(rPushOff.victimMove).toBe("uair");

    // 3. Grounded Shield -> ShieldJumpSquat -> JumpF -> JumpAerialF (NOT pushed off platform) is NOT shield-pressure
    const groundedDjP0 = [
      ...run(ActionStateId.Shield, 4),
      ...run(ActionStateId.ShieldStun, 6),
      ...run(ActionStateId.ShieldJumpSquat, 3, true),
      ...run(ActionStateId.JumpF, 4, false),
      ...run(ActionStateId.JumpAerialF, 4, false),
      ...run(ActionStateId.Uair, 3, false),
    ];
    const groundedDjP1 = [
      ...run(ActionStateId.Uair, 21, false),
      ...run(ActionStateId.Fall, 2, false),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: false, hit: true },
    ];
    const rGroundedDj = classifyNeutralOpening(
      buildTimelineReplay(groundedDjP0, groundedDjP1),
      groundedDjP1.length - 1,
      p1,
      p0,
    );
    expect(rGroundedDj.reason).not.toBe("shield-pressure");
  });

  it("classifies early platform ShieldDrop as shield-punish and leaves extended falls as air-hit", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    const buildTimelineReplay = (
      p0Seq: Array<{ id: number; afc?: number; grounded?: boolean }>,
      p1Seq: Array<{
        id: number;
        afc?: number;
        grounded?: boolean;
        hit?: boolean;
      }>,
    ): Replay => {
      const len = Math.min(p0Seq.length, p1Seq.length);
      const frames: Frame[] = [];
      for (let f = 0; f < len; f++) {
        const s0 = p0Seq[f]!;
        const s1 = p1Seq[f]!;
        frames.push({
          frame: f,
          ports: {
            [p0]: {
              input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p0,
                characterId: CharacterId.Fox,
                actionStateId: s0.id,
                actionFrameCounter: s0.afc ?? 0,
                positionX: 0,
                positionY: 1542,
                velocityX: 0,
                velocityY: 0,
                damagePercent: 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s0.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: 0,
                comboHitCount: 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [p1]: {
              input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p1,
                characterId: CharacterId.Pikachu,
                actionStateId: s1.id,
                actionFrameCounter: s1.afc ?? 0,
                positionX: 60,
                positionY: s1.grounded === false ? 1480 : 1542,
                velocityX: 0,
                velocityY: 0,
                damagePercent: s1.hit ? 4 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s1.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: s1.hit ? 18 : 0,
                comboHitCount: s1.hit ? 1 : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        } as unknown as Frame);
      }
      return {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames,
      } as unknown as Replay;
    };

    const run = (
      id: number,
      count: number,
      grounded = true,
    ): Array<{ id: number; afc: number; grounded: boolean }> =>
      Array.from({ length: count }, (_, idx) => ({ id, afc: idx, grounded }));

    // 1. ShieldStun -> Shield -> ShieldDrop (6f) hit by Jab1 => shield-punish (escaping shield pressure)
    const escapeP0 = [
      ...run(ActionStateId.Dair, 6, false),
      ...run(ActionStateId.LandingLight, 6, true),
      ...run(ActionStateId.Jab1, 2, true),
    ];
    const escapeP1 = [
      ...run(ActionStateId.ShieldStun, 6, true),
      ...run(ActionStateId.Shield, 1, true),
      ...run(ActionStateId.ShieldDrop, 6, false),
      { id: ActionStateId.DamageFlyRoll, afc: 0, grounded: false, hit: true },
    ];
    const rEscape = classifyNeutralOpening(
      buildTimelineReplay(escapeP0, escapeP1),
      escapeP1.length - 1,
      p1,
      p0,
    );
    expect(rEscape.reason).toBe("shield-punish");
    expect(rEscape.reasonDetail).toBe(
      "Caught escaping shield pressure (shield drop)",
    );

    // 2. Neutral ShieldOn -> Shield -> ShieldDrop (4f) hit by Uair => shield-punish
    const neutralDropP0 = [
      ...run(ActionStateId.JumpF, 5, false),
      ...run(ActionStateId.Uair, 5, false),
    ];
    const neutralDropP1 = [
      ...run(ActionStateId.ShieldOn, 3, true),
      ...run(ActionStateId.Shield, 2, true),
      ...run(ActionStateId.ShieldDrop, 4, false),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: false, hit: true },
    ];
    const rNeutralDrop = classifyNeutralOpening(
      buildTimelineReplay(neutralDropP0, neutralDropP1),
      neutralDropP1.length - 1,
      p1,
      p0,
    );
    expect(rNeutralDrop.reason).toBe("shield-punish");
    expect(rNeutralDrop.reasonDetail).toBe("Caught shield-dropping");

    // 3. ShieldDrop (5f) grabbed => shield-punish ("Grabbed while shield-dropping")
    const grabDropP0 = [
      ...run(ActionStateId.Idle, 4, true),
      ...run(ActionStateId.Grab, 5, true),
      ...run(ActionStateId.GrabPull, 1, true),
    ];
    const grabDropP1 = [
      ...run(ActionStateId.ShieldOn, 2, true),
      ...run(ActionStateId.Shield, 2, true),
      ...run(ActionStateId.ShieldDrop, 5, false),
      { id: ActionStateId.CapturePulled, afc: 0, grounded: false, hit: true },
    ];
    const rGrabDrop = classifyNeutralOpening(
      buildTimelineReplay(grabDropP0, grabDropP1),
      grabDropP1.length - 1,
      p1,
      p0,
    );
    expect(rGrabDrop.reason).toBe("shield-punish");
    expect(rGrabDrop.reasonDetail).toBe("Grabbed while shield-dropping");

    // 4. Extended midair ShieldDrop fall (15f > 11f) => air-hit
    const longDropP0 = [
      ...run(ActionStateId.Idle, 15, true),
      ...run(ActionStateId.Uair, 4, false),
    ];
    const longDropP1 = [
      ...run(ActionStateId.ShieldOn, 2, true),
      ...run(ActionStateId.Shield, 1, true),
      ...run(ActionStateId.ShieldDrop, 15, false),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: false, hit: true },
    ];
    const rLongDrop = classifyNeutralOpening(
      buildTimelineReplay(longDropP0, longDropP1),
      longDropP1.length - 1,
      p1,
      p0,
    );
    expect(rLongDrop.reason).toBe("air-hit");
  });

  it("classifies immediate post-whiff punishes right after recovery without misattributing later neutral hits", () => {
    const p0 = 0 as PortIndex;
    const p1 = 1 as PortIndex;

    const buildTimelineReplay = (
      p0Seq: Array<{ id: number; afc?: number; grounded?: boolean }>,
      p1Seq: Array<{
        id: number;
        afc?: number;
        grounded?: boolean;
        hit?: boolean;
      }>,
    ): Replay => {
      const len = Math.min(p0Seq.length, p1Seq.length);
      const frames: Frame[] = [];
      for (let f = 0; f < len; f++) {
        const s0 = p0Seq[f]!;
        const s1 = p1Seq[f]!;
        frames.push({
          frame: f,
          ports: {
            [p0]: {
              input: { frame: f, port: p0, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p0,
                characterId: CharacterId.Fox,
                actionStateId: s0.id,
                actionFrameCounter: s0.afc ?? 0,
                positionX: 0,
                positionY: s0.grounded === false ? 200 : 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s0.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: 0,
                comboHitCount: 0,
                comboDamage: 0,
                facingDirection: 1,
              },
            },
            [p1]: {
              input: { frame: f, port: p1, buttons: 0, stickX: 0, stickY: 0 },
              state: {
                frame: f,
                port: p1,
                characterId: CharacterId.Pikachu,
                actionStateId: s1.id,
                actionFrameCounter: s1.afc ?? 0,
                positionX: 80,
                positionY: s1.grounded === false ? 200 : 0,
                velocityX: 0,
                velocityY: 0,
                damagePercent: s1.hit ? 10 : 0,
                stocksRemaining: 4,
                jumpsRemaining: 1,
                grounded: s1.grounded ?? true,
                hurtboxState: 1,
                hitstunCounter: s1.hit ? 20 : 0,
                comboHitCount: s1.hit ? 1 : 0,
                comboDamage: 0,
                facingDirection: -1,
              },
            },
          },
        } as unknown as Frame);
      }
      return {
        matchSettings: { stageId: DREAM_LAND_STAGE_ID },
        frames,
      } as unknown as Replay;
    };

    const run = (
      id: number,
      count: number,
      grounded = true,
    ): Array<{ id: number; afc: number; grounded: boolean }> =>
      Array.from({ length: count }, (_, idx) => ({ id, afc: idx, grounded }));

    // 1. Whiffed Grab (15f) -> Idle (4f) -> hit by Uair started 1f after Grab ended => whiff-punish (grab)
    const whiffGrabP0 = [
      ...run(ActionStateId.Dash, 4, true),
      ...run(ActionStateId.JumpSquat, 2, true),
      ...run(ActionStateId.JumpB, 9, false),
      ...run(ActionStateId.Uair, 5, false),
    ];
    const whiffGrabP1 = [
      ...run(ActionStateId.Grab, 15, true),
      ...run(ActionStateId.Idle, 4, true),
      { id: ActionStateId.DamageFlyTop, afc: 0, grounded: false, hit: true },
    ];
    const rWhiffGrab = classifyNeutralOpening(
      buildTimelineReplay(whiffGrabP0, whiffGrabP1),
      whiffGrabP1.length - 1,
      p1,
      p0,
    );
    expect(rWhiffGrab.reason).toBe("whiff-punish");
    expect(rWhiffGrab.victimMove).toBe("grab");

    // 2. Whiffed Grab (15f) -> Idle (3f), but attacker didn't start Jab1 until 3f after Grab ended -> standing-hit
    const lateJabP0 = [
      ...run(ActionStateId.Idle, 17, true),
      ...run(ActionStateId.Jab1, 2, true),
    ];
    const lateJabP1 = [
      ...run(ActionStateId.Grab, 15, true),
      ...run(ActionStateId.Idle, 3, true),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: true, hit: true },
    ];
    const rLateJab = classifyNeutralOpening(
      buildTimelineReplay(lateJabP0, lateJabP1),
      lateJabP1.length - 1,
      p1,
      p0,
    );
    expect(rLateJab.reason).toBe("standing-hit");

    // 3. Airborne JumpF -> whiffed Dair -> Fall (2f) hit by Uair started during Dair => whiff-punish (dair)
    const airWhiffP0 = [
      ...run(ActionStateId.JumpSquat, 3, true),
      ...run(ActionStateId.JumpF, 7, false),
      ...run(ActionStateId.Uair, 6, false),
    ];
    const airWhiffP1 = [
      ...run(ActionStateId.JumpF, 5, false),
      ...run(ActionStateId.Dair, 8, false),
      ...run(ActionStateId.Fall, 2, false),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: false, hit: true },
    ];
    const rAirWhiff = classifyNeutralOpening(
      buildTimelineReplay(airWhiffP0, airWhiffP1),
      airWhiffP1.length - 1,
      p1,
      p0,
    );
    expect(rAirWhiff.reason).toBe("whiff-punish");
    expect(rAirWhiff.victimMove).toBe("dair");

    // 4. Airborne JumpF -> whiffed Dair -> prolonged Fall (12f) => air-hit (NOT jump-punish, since victim attacked)
    const longAirFallP0 = [
      ...run(ActionStateId.Idle, 20, true),
      ...run(ActionStateId.Uair, 6, false),
    ];
    const longAirFallP1 = [
      ...run(ActionStateId.JumpF, 5, false),
      ...run(ActionStateId.Dair, 8, false),
      ...run(ActionStateId.Fall, 12, false),
      { id: ActionStateId.DamageMid1, afc: 0, grounded: false, hit: true },
    ];
    const rLongAirFall = classifyNeutralOpening(
      buildTimelineReplay(longAirFallP0, longAirFallP1),
      longAirFallP1.length - 1,
      p1,
      p0,
    );
    expect(rLongAirFall.reason).toBe("air-hit");
  });
});
