import { GoodName } from "@hopskipnfall/rmgr";
import { describe, it, expect } from "vitest";
import type { Frame, PortIndex, Replay } from "@hopskipnfall/rmgr";
import { computeRecoveryVerdictSpans } from "./recoveryVerdicts.js";
import { DREAM_LAND_STAGE_ID } from "./stageGeometry.js";

const CHAR_MARIO = 0x00;
const CHAR_FOX = 0x01;
const CHAR_LUIGI = 0x04;
const CHAR_LINK = 0x05;
const CHAR_SAMUS = 0x03;
const CHAR_DK = 0x02;
const CHAR_FALCON = 0x07;
const CHAR_PIKACHU = 0x09;
const CHAR_KIRBY = 0x08;
const CHAR_NESS = 0x0b;

const ACTION_STATE_STAND = 0x00e;
const ACTION_STATE_HITSTUN = 0x037;
const ACTION_STATE_TUMBLE = 0x039;

interface PortState {
  characterId: number;
  state: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  hitstun?: number;
  jumpsRemaining?: number;
  facingDirection?: 1 | -1;
  grounded?: boolean;
  actionFrameCounter?: number;
}

function makeReplay(recoveringCharId: number, frames: Frame[]): Replay {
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
      playerNames: ["guarder", "recoverer", "", ""],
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
      characterId: [CHAR_KIRBY, recoveringCharId, 0, 0],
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

function makeFrame(frameNumber: number, p0: PortState, p1: PortState): Frame {
  const post = (port: PortIndex, p: PortState) => ({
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
      characterId: p.characterId,
      actionStateId: p.state,
      positionX: p.x,
      positionY: p.y,
      facingDirection: p.facingDirection ?? (-1 as const),
      velocityX: p.vx ?? 0,
      velocityY: p.vy ?? 0,
      damagePercent: 50,
      stocksRemaining: 3,
      jumpsRemaining: p.jumpsRemaining ?? 0,
      grounded: p.grounded ?? false,
      hurtboxState: 0,
      hitstunCounter: p.hitstun ?? 0,
      actionFrameCounter: p.actionFrameCounter ?? 0,
      comboHitCount: 0,
    },
  });

  return {
    frame: frameNumber,
    ports: [
      post(0 as PortIndex, p0),
      post(1 as PortIndex, p1),
    ] as unknown as Frame["ports"],
  };
}

const ONSTAGE: PortState = {
  characterId: CHAR_KIRBY,
  state: ACTION_STATE_STAND,
  x: 0,
  y: 0,
  grounded: true,
};

describe("computeRecoveryVerdictSpans below-stage zone handling", () => {
  it("computes real verdict spans for Pikachu below Dream Land's original diagonal zone", () => {
    const frames: Frame[] = [
      makeFrame(0, ONSTAGE, {
        characterId: CHAR_PIKACHU,
        state: ACTION_STATE_HITSTUN,
        x: 0,
        y: -2450,
        hitstun: 5,
      }),
      makeFrame(1, ONSTAGE, {
        characterId: CHAR_PIKACHU,
        state: ACTION_STATE_TUMBLE,
        x: 0,
        y: -2500,
        hitstun: 0,
      }),
    ];

    const spans = computeRecoveryVerdictSpans(makeReplay(CHAR_PIKACHU, frames));
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      port: 1,
      kind: "recovery-verdict",
      verdict: "dead-if-ledge-occupied",
    });
  });

  it("classifies below-diagonal wall-riding recoveries for non-Pikachu characters now that all simulators model underside collision", () => {
    // Mirrors real wall-riding recoveries beside Dream Land's cliff wall and under the
    // stage corner: ECB wall/ceiling collision keeps Link, Samus, and DK outside the solid
    // landmass and produces accurate verdicts instead of suppressing them as not-implemented.
    for (const [charId, pos, expectedVerdict] of [
      [
        CHAR_LINK,
        { x: 2293, y: -1420, vx: -31, vy: -64 },
        "dead-if-ledge-occupied",
      ],
      [
        CHAR_SAMUS,
        { x: 2212, y: -1114, vx: -20, vy: -20 },
        "dead-if-ledge-occupied",
      ],
      [
        CHAR_DK,
        { x: -2304, y: -1350, vx: 30, vy: -20 },
        "dead-if-ledge-occupied",
      ],
      // Re-derived with exact ECB underside collision (previously kept as a wall-riding
      // placeholder before ECB modeling): DK at (-2304, -1420) with 0 jumps peaks ~10 units
      // short of cliffcatchY = 600 and is genuinely dead.
      [CHAR_DK, { x: -2304, y: -1420, vx: 30, vy: -20 }, "dead"],
    ] as const) {
      const frames: Frame[] = [
        makeFrame(0, ONSTAGE, {
          characterId: charId,
          state: ACTION_STATE_HITSTUN,
          x: pos.x,
          y: pos.y + 40,
          vx: pos.vx,
          vy: pos.vy,
          hitstun: 5,
          facingDirection: pos.x < 0 ? 1 : -1,
        }),
        makeFrame(1, ONSTAGE, {
          characterId: charId,
          state: ACTION_STATE_TUMBLE,
          x: pos.x,
          y: pos.y,
          vx: pos.vx,
          vy: pos.vy,
          hitstun: 0,
          facingDirection: pos.x < 0 ? 1 : -1,
        }),
      ];

      const spans = computeRecoveryVerdictSpans(makeReplay(charId, frames));
      expect(spans).toHaveLength(1);
      expect(spans[0]).toMatchObject({
        port: 1,
        kind: "recovery-verdict",
        verdict: expectedVerdict,
      });
    }
  });

  it("still computes normal verdicts for non-Pikachu characters outside the original diagonal zone", () => {
    const frames: Frame[] = [
      makeFrame(0, ONSTAGE, {
        characterId: CHAR_LINK,
        state: ACTION_STATE_HITSTUN,
        x: 4500,
        y: -1500,
        vx: 0,
        vy: -50,
        hitstun: 5,
        facingDirection: -1,
      }),
      makeFrame(1, ONSTAGE, {
        characterId: CHAR_LINK,
        state: ACTION_STATE_TUMBLE,
        x: 4500,
        y: -1550,
        vx: 0,
        vy: -50,
        hitstun: 0,
        facingDirection: -1,
      }),
    ];

    const spans = computeRecoveryVerdictSpans(makeReplay(CHAR_LINK, frames));
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      port: 1,
      kind: "recovery-verdict",
      verdict: "dead",
    });
  });

  it("excludes Pikachu SpecialAirHi (0x0ec) and SpecialAirHiEnd (0x0ed) from triggering fresh Quick Attack verdicts", () => {
    for (const charId of [CHAR_PIKACHU, 0x32] as const) {
      for (const qaState of [0x0ec, 0x0ed] as const) {
        // Pikachu crosses past y = -1072 under the hull corner already mid-zip / post-zip
        // with no jumps left and falls into FallSpecial: must not emit a reaches-stage span.
        const frames: Frame[] = [
          makeFrame(0, ONSTAGE, {
            characterId: charId,
            state: qaState,
            x: -2283,
            y: -1050,
            vx: 8.4,
            vy: -52,
          }),
          makeFrame(1, ONSTAGE, {
            characterId: charId,
            state: qaState,
            x: -2283,
            y: -1094,
            vx: 8.4,
            vy: -52,
          }),
          makeFrame(2, ONSTAGE, {
            characterId: charId,
            state: 0x03a, // FallSpecial
            x: -2275,
            y: -1146,
            vx: 8.4,
            vy: -52,
          }),
        ];
        expect(computeRecoveryVerdictSpans(makeReplay(charId, frames))).toEqual(
          [],
        );
      }
    }

    // Exiting hitstun directly into SpecialAirHiStart (0x0eb, windup before zip 1) still
    // computes a valid verdict because both zips remain available.
    const windupFrames: Frame[] = [
      makeFrame(0, ONSTAGE, {
        characterId: CHAR_PIKACHU,
        state: ACTION_STATE_HITSTUN,
        x: 0,
        y: -2450,
        hitstun: 5,
      }),
      makeFrame(1, ONSTAGE, {
        characterId: CHAR_PIKACHU,
        state: 0x0eb, // SpecialAirHiStart
        x: 0,
        y: -2500,
        hitstun: 0,
      }),
    ];
    const windupSpans = computeRecoveryVerdictSpans(
      makeReplay(CHAR_PIKACHU, windupFrames),
    );
    expect(windupSpans).toHaveLength(1);
    expect(windupSpans[0]).toMatchObject({
      port: 1,
      kind: "recovery-verdict",
      verdict: "dead-if-ledge-occupied",
    });
  });

  it("excludes mid-Up-B SpecialAirHi states across Mario, Fox, DK, Samus, Luigi, Link, Falcon, Kirby, and Ness from emitting phantom verdicts", () => {
    const cases: Array<readonly [charId: number, stateId: number]> = [
      [CHAR_MARIO, 0x0e1],
      [CHAR_MARIO, 0x0e2],
      [0x2a, 0x0e1], // Mario (JP)
      [0x2a, 0x0e2], // Mario (JP)
      [CHAR_FOX, 0x0e8],
      [CHAR_FOX, 0x0ea],
      [CHAR_FOX, 0x0eb],
      [0x29, 0x0e8], // Fox (JP)
      [CHAR_DK, 0x0e7],
      [0x2c, 0x0e7], // DK (JP)
      [CHAR_SAMUS, 0x0e4],
      [0x24, 0x0e4], // Samus (JP)
      [CHAR_LUIGI, 0x0e1],
      [CHAR_LUIGI, 0x0e2],
      [0x2b, 0x0e1], // Luigi (JP)
      [0x2b, 0x0e2], // Luigi (JP)
      [CHAR_LINK, 0x0e4],
      [0x27, 0x0e4], // Link (JP)
      [CHAR_FALCON, 0x0ee],
      [0x28, 0x0ee], // Falcon (JP)
      [CHAR_KIRBY, 0x102],
      [CHAR_KIRBY, 0x103],
      [0x30, 0x102], // Kirby (JP)
      [CHAR_NESS, 0x0e8],
      [CHAR_NESS, 0x0e9],
      [CHAR_NESS, 0x0ea],
      [CHAR_NESS, 0x0eb],
      [CHAR_NESS, 0x0ec],
      [0x25, 0x0e9], // Ness (JP)
      [0x25, 0x0ec], // Ness (JP)
    ];

    for (const [charId, stateId] of cases) {
      // Character starts Up-B inside the zone and drifts outside mid-move (af = 12),
      // then enters FallSpecial: must not simulate a second fresh Up-B from scratch.
      const frames: Frame[] = [
        makeFrame(0, ONSTAGE, {
          characterId: charId,
          state: stateId,
          x: 2800,
          y: 200,
          vx: 20,
          vy: 10,
          actionFrameCounter: 11,
        }),
        makeFrame(1, ONSTAGE, {
          characterId: charId,
          state: stateId,
          x: 3100,
          y: 200,
          vx: 20,
          vy: 10,
          actionFrameCounter: 12,
        }),
        makeFrame(2, ONSTAGE, {
          characterId: charId,
          state: 0x03a, // FallSpecial
          x: 3120,
          y: 160,
          vx: 10,
          vy: -40,
          actionFrameCounter: 0,
        }),
      ];
      expect(computeRecoveryVerdictSpans(makeReplay(charId, frames))).toEqual(
        [],
      );
    }
  });

  it("classifies pre-input kinematics when a player buffers Up-B on frame 0 out of hitstun", () => {
    // DK exits hitstun offstage with his double jump intact (j = 1) and immediately buffers
    // Spinning Kong (0x0e7, af = 0) on the first actionable tick, which overwrites jumpsRemaining
    // to 0 in frame 1's state. Evaluating prevState preserves the pre-input j = 1 reachability.
    const frames: Frame[] = [
      makeFrame(0, ONSTAGE, {
        characterId: CHAR_DK,
        state: ACTION_STATE_HITSTUN,
        x: 3800,
        y: -900,
        vx: -10,
        vy: -20,
        hitstun: 1,
        jumpsRemaining: 1,
        facingDirection: -1,
      }),
      makeFrame(1, ONSTAGE, {
        characterId: CHAR_DK,
        state: 0x0e7, // SpecialAirHi (af = 0)
        x: 3780,
        y: -878,
        vx: -20,
        vy: 22,
        hitstun: 0,
        jumpsRemaining: 0,
        facingDirection: -1,
        actionFrameCounter: 0,
      }),
    ];

    const spans = computeRecoveryVerdictSpans(makeReplay(CHAR_DK, frames));
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      port: 1,
      kind: "recovery-verdict",
      verdictFrameIndex: 1,
      verdict: "reaches-stage",
    });

    // Ness buffering SpecialAirHiStart (0x0e8, af = 0) on frame 0 out of hitstun also
    // evaluates pre-input kinematics rather than dropping the span.
    const nessFrames: Frame[] = [
      makeFrame(0, ONSTAGE, {
        characterId: CHAR_NESS,
        state: ACTION_STATE_HITSTUN,
        x: 4200,
        y: -1200,
        vx: 0,
        vy: -20,
        hitstun: 1,
        jumpsRemaining: 0,
        facingDirection: -1,
      }),
      makeFrame(1, ONSTAGE, {
        characterId: CHAR_NESS,
        state: 0x0e8, // SpecialAirHiStart (af = 0)
        x: 4200,
        y: -1200,
        vx: 0,
        vy: 0,
        hitstun: 0,
        jumpsRemaining: 0,
        facingDirection: -1,
        actionFrameCounter: 0,
      }),
    ];
    const nessSpans = computeRecoveryVerdictSpans(
      makeReplay(CHAR_NESS, nessFrames),
    );
    expect(nessSpans).toHaveLength(1);
    expect(nessSpans[0]).toMatchObject({
      port: 1,
      kind: "recovery-verdict",
      verdictFrameIndex: 1,
      verdict: "reaches-stage",
    });
  });

  it("skips mid-Tornado (0x0e4, afc > 0) until Fall and suppresses spans when dying mid-Tornado", () => {
    // Mario drifts outside the danger zone at frame 60 of SpecialAirLw (0x0e4):
    // immediate SJP from (3400, -1800) would reach the ledge, but Tornado cannot
    // be interrupted for 22 more frames. The verdict must wait for post-Tornado
    // Fall (frame 2) rather than classifying mid-Tornado (frame 1).
    const framesWaitForFall: Frame[] = [
      makeFrame(0, ONSTAGE, {
        characterId: CHAR_MARIO,
        state: 0x0e4,
        x: 2000,
        y: 200,
        vx: 10,
        vy: -44,
        jumpsRemaining: 0,
        facingDirection: -1,
        actionFrameCounter: 59,
      }),
      makeFrame(1, ONSTAGE, {
        characterId: CHAR_MARIO,
        state: 0x0e4,
        x: 3400,
        y: -1800,
        vx: 0,
        vy: -44,
        jumpsRemaining: 0,
        facingDirection: -1,
        actionFrameCounter: 60,
      }),
      makeFrame(2, ONSTAGE, {
        characterId: CHAR_MARIO,
        state: 0x01a, // Fall
        x: 3400,
        y: -3600,
        vx: 0,
        vy: -44,
        jumpsRemaining: 0,
        facingDirection: -1,
        actionFrameCounter: 0,
      }),
    ];
    const spans = computeRecoveryVerdictSpans(
      makeReplay(CHAR_MARIO, framesWaitForFall),
    );
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      verdictFrameIndex: 2,
      verdict: "dead",
    });

    // If Mario dies while still locked inside SpecialAirLw (0x0e4), no span is emitted.
    const framesDieMidTornado: Frame[] = [
      framesWaitForFall[0]!,
      framesWaitForFall[1]!,
      makeFrame(2, ONSTAGE, {
        characterId: CHAR_MARIO,
        state: 0x000, // DeadDown
        x: 3400,
        y: -5100,
        vx: 0,
        vy: -44,
        jumpsRemaining: 0,
        facingDirection: -1,
      }),
    ];
    expect(
      computeRecoveryVerdictSpans(makeReplay(CHAR_MARIO, framesDieMidTornado)),
    ).toEqual([]);
  });

  it("classifies pre-input kinematics when Mario buffers aerial Tornado (0x0e4, afc = 0) on hitstun exit", () => {
    const frames: Frame[] = [
      makeFrame(0, ONSTAGE, {
        characterId: CHAR_MARIO,
        state: ACTION_STATE_HITSTUN,
        x: 3800,
        y: -900,
        vx: -10,
        vy: -20,
        hitstun: 1,
        jumpsRemaining: 1,
        facingDirection: -1,
      }),
      makeFrame(1, ONSTAGE, {
        characterId: CHAR_MARIO,
        state: 0x0e4, // SpecialAirLw (af = 0)
        x: 3790,
        y: -907,
        vx: -10,
        vy: -7,
        hitstun: 0,
        jumpsRemaining: 1,
        facingDirection: -1,
        actionFrameCounter: 0,
      }),
    ];

    const spans = computeRecoveryVerdictSpans(makeReplay(CHAR_MARIO, frames));
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      port: 1,
      kind: "recovery-verdict",
      verdictFrameIndex: 1,
      verdict: "reaches-stage",
    });
  });
});
