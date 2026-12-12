import { GoodName } from "@hopskipnfall/rmgr";
import { describe, it, expect } from "vitest";
import type { Frame, PortIndex, Replay } from "@hopskipnfall/rmgr";
import {
  computeClassifiedSituations,
  computeClassifiedSituationEvents,
  edgeGuardEffectivenessScore,
  averageEdgeGuardEffectiveness,
  edgeGuardEffectivenessGrade,
  EDGE_GUARD_EFFECTIVENESS_SCORE,
  type ClassifiedSituation,
} from "./classifiedSituations.js";
import { DREAM_LAND_STAGE_ID } from "./stageGeometry.js";

// Fox fixtures probed directly against classify() (jumpsRemaining=0, actionStateId=0x39,
// facingDirection irrelevant -- Fox is facing-independent):
//   (20000, -5000, vx=5,  vy=-30) -> "dead"
//   (3000,      0, vx=0,  vy=0)   -> "reaches-stage"
//   (5100,   -500, vx=0,  vy=-10) -> "dead-if-ledge-occupied"
const CHAR_FOX = 1;
const CHAR_KIRBY = 8; // unsupported by the classifier -- used for the edge-guarder, who never
// leaves the zone in these fixtures anyway, so its own classification never matters.

const DEAD_FIXTURE = { x: 20000, y: -5000, vx: 5, vy: -30 };
const FREE_FIXTURE = { x: 3000, y: 0, vx: 0, vy: 0 };
const CONTESTABLE_FIXTURE = { x: 5100, y: -500, vx: 0, vy: -10 };

const ACTION_STATE_HITSTUN = 0x037;
const ACTION_STATE_FALL = 0x039;
const ACTION_STATE_STAND = 0x00e;
const ACTION_STATE_DEAD = 0x000;
const ACTION_STATE_CLIFF_CATCH = 0x054;

function makeMockReplay(
  frames: Frame[],
  recoveringCharId: number = CHAR_FOX,
): Replay {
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
      playerNames: ["edgeguarder", "recoverer", "", ""],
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

interface PortState {
  characterId: number;
  state: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  dmg?: number;
  stocks?: number;
  grounded?: boolean;
  hitstun?: number;
  jumpsRemaining?: number;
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
      facingDirection: 1 as const,
      velocityX: p.vx ?? 0,
      velocityY: p.vy ?? 0,
      damagePercent: p.dmg ?? 0,
      stocksRemaining: p.stocks ?? 3,
      jumpsRemaining: p.jumpsRemaining ?? 0,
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
      post(0 as PortIndex, p0),
      post(1 as PortIndex, p1),
    ] as unknown as Frame["ports"],
  };
}

const EDGE_GUARDER_ONSTAGE: PortState = {
  characterId: CHAR_KIRBY,
  state: ACTION_STATE_STAND,
  x: 0,
  y: 0,
  grounded: true,
  hitstun: 0,
};

describe("computeClassifiedSituations", () => {
  it("categorizes a genuinely unsurvivable situation as hopeless, with neither flag set", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      // f1: hitstun ends while still outside the zone -- both the edgeGuard situation and the
      // recovery-verdict trigger fire here, on a fixture confirmed to classify() as "dead".
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
      }),
      // f2: stock lost -- resolves as recovery-failure. No damage change on the recovering port
      // anywhere in the window, so there's no hit to correlate an accidental save against either.
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_DEAD,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y - 500,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
        stocks: 2,
      }),
    ];

    const situations = computeClassifiedSituations(makeMockReplay(frames));
    expect(situations).toHaveLength(1);
    expect(situations[0]).toMatchObject({
      recoveringPort: 1,
      edgeGuardingPort: 0,
      enteredFrameIndex: 1,
      resolutionFrameIndex: 2,
      resolutionKind: "recovery-failure",
      entryVerdict: "dead",
      category: "hopeless",
      edgeGuarderHeldLedge: false,
      missedLedgeHogOpportunity: false,
      possibleAccidentalSave: false,
    });
  });

  it("categorizes a guaranteed-safe situation as free", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        vx: FREE_FIXTURE.vx,
        vy: FREE_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        vx: FREE_FIXTURE.vx,
        vy: FREE_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
      }),
    ];
    // f2..f31: 30 consecutive grounded, actionable, inside-zone frames -> recovery-success via
    // the 0.5s safety clock.
    for (let f = 2; f <= 31; f++) {
      frames.push(
        makeFrame(f, EDGE_GUARDER_ONSTAGE, {
          characterId: CHAR_FOX,
          state: ACTION_STATE_STAND,
          x: 100,
          y: 0,
          grounded: true,
          hitstun: 0,
          dmg: 50,
        }),
      );
    }

    const situations = computeClassifiedSituations(makeMockReplay(frames));
    expect(situations).toHaveLength(1);
    expect(situations[0]).toMatchObject({
      resolutionKind: "recovery-success",
      entryVerdict: "reaches-stage",
      category: "contestable",
      edgeGuarderHeldLedge: false,
      missedLedgeHogOpportunity: false,
      possibleAccidentalSave: false,
    });
  });

  it("flags a missed ledge-hog opportunity: contestable, edge-guarder never holds the ledge, recovering player escapes via the ledge", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: CONTESTABLE_FIXTURE.x,
        y: CONTESTABLE_FIXTURE.y,
        vx: CONTESTABLE_FIXTURE.vx,
        vy: CONTESTABLE_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: CONTESTABLE_FIXTURE.x,
        y: CONTESTABLE_FIXTURE.y,
        vx: CONTESTABLE_FIXTURE.vx,
        vy: CONTESTABLE_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
      }),
      // f2: grabs the ledge -- the edge-guarder (still onstage, never touched the ledge) could
      // have prevented this simply by holding it.
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2200,
        y: 0,
        hitstun: 0,
        dmg: 50,
      }),
    ];

    const situations = computeClassifiedSituations(makeMockReplay(frames));
    expect(situations).toHaveLength(1);
    expect(situations[0]).toMatchObject({
      resolutionKind: "recovery-success",
      entryVerdict: "dead-if-ledge-occupied",
      category: "contestable",
      edgeGuarderHeldLedge: false,
      missedLedgeHogOpportunity: true,
      possibleAccidentalSave: false,
    });
  });

  it("flags a possible accidental save: hopeless situation, edge-guarder lands a hit, recovering player survives anyway", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
      }),
      // f2: the edge-guarder's own attack connects (damagePercent jump on the recovering port,
      // with the edge-guarder as the only other seated port -- extractAllHitsWithDI attributes it
      // to them automatically).
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 65,
      }),
      // f3: against the odds, grabs the ledge anyway.
      makeFrame(3, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2200,
        y: 0,
        hitstun: 0,
        dmg: 65,
      }),
    ];

    const situations = computeClassifiedSituations(makeMockReplay(frames));
    expect(situations).toHaveLength(1);
    expect(situations[0]).toMatchObject({
      resolutionKind: "recovery-success",
      entryVerdict: "dead",
      category: "hopeless",
      edgeGuarderHeldLedge: false,
      // "hopeless" -- not "contestable" -- so this is an accidental save, not a missed ledge hog,
      // even though the resolution frame happens to also be a ledge-action-state.
      missedLedgeHogOpportunity: false,
      possibleAccidentalSave: true,
    });
  });

  it("flags a possible accidental save when the RECOVERING player lands the hit instead (e.g. Falcon's up-B connecting as a grab on the edge-guarder gives him another shot)", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
      }),
      // f2: the RECOVERING player's own attack connects on the edge-guarder this time
      // (damagePercent jump on port 0, the edge-guarder, instead of port 1).
      makeFrame(
        2,
        { ...EDGE_GUARDER_ONSTAGE, dmg: 15 },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_FALL,
          x: DEAD_FIXTURE.x,
          y: DEAD_FIXTURE.y,
          vx: DEAD_FIXTURE.vx,
          vy: DEAD_FIXTURE.vy,
          hitstun: 0,
          dmg: 50,
        },
      ),
      // f3: against the odds, grabs the ledge anyway.
      makeFrame(
        3,
        { ...EDGE_GUARDER_ONSTAGE, dmg: 15 },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_CLIFF_CATCH,
          x: 2200,
          y: 0,
          hitstun: 0,
          dmg: 50,
        },
      ),
    ];

    const situations = computeClassifiedSituations(makeMockReplay(frames));
    expect(situations).toHaveLength(1);
    expect(situations[0]).toMatchObject({
      resolutionKind: "recovery-success",
      entryVerdict: "dead",
      category: "hopeless",
      possibleAccidentalSave: true,
      edgeGuarderWasHit: true,
    });
  });

  it("flags a possible accidental save when a contestable recovery degrades to dead mid-situation and a subsequent hit saves them", () => {
    // Mirrors 260823171117-Wario-Player-38.rmgr f3412..f3919: enters "reaches-stage",
    // gets hit into a "dead" hitstun-exit span mid-situation, then gets hit AGAIN and survives.
    const frames: Frame[] = [
      // f0-f1: enters at FREE_FIXTURE -> entryVerdict "reaches-stage", category "contestable"
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        vx: FREE_FIXTURE.vx,
        vy: FREE_FIXTURE.vy,
        hitstun: 5,
        dmg: 25,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        vx: FREE_FIXTURE.vx,
        vy: FREE_FIXTURE.vy,
        hitstun: 0,
        dmg: 25,
      }),
      // f2: guarder hits recoverer far offstage (dmg 25 -> 40)
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 5,
        dmg: 40,
      }),
      // f3: exits hitstun in DEAD_FIXTURE -> mid-situation "dead" verdict span!
      makeFrame(3, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 40,
      }),
      // f4: guarder hits recoverer AGAIN after the dead span (dmg 40 -> 50), saving them
      makeFrame(4, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        vx: 0,
        vy: 0,
        hitstun: 0,
        dmg: 50,
      }),
      // f5: grabs ledge and survives
      makeFrame(5, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2318,
        y: 0,
        hitstun: 0,
        dmg: 50,
      }),
    ];

    const situations = computeClassifiedSituations(makeMockReplay(frames));
    expect(situations).toHaveLength(1);
    expect(situations[0]).toMatchObject({
      resolutionKind: "recovery-success",
      entryVerdict: "reaches-stage",
      category: "contestable",
      possibleAccidentalSave: true,
      missedLedgeHogOpportunity: false,
    });
    expect(edgeGuardEffectivenessScore(situations[0]!)).toBe(
      EDGE_GUARD_EFFECTIVENESS_SCORE.ACCIDENTAL_SAVE,
    );
  });

  it("still scores KILL (+100) when the edge-guarder knocks a contestable recovery into dead mid-situation and finishes the stock", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        hitstun: 5,
        dmg: 25,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        hitstun: 0,
        dmg: 25,
      }),
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 5,
        dmg: 40,
      }),
      makeFrame(3, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 40,
      }),
      makeFrame(4, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_DEAD,
        x: DEAD_FIXTURE.x,
        y: -4000,
        stocks: 2,
        dmg: 40,
      }),
    ];

    const situations = computeClassifiedSituations(makeMockReplay(frames));
    expect(situations).toHaveLength(1);
    expect(situations[0]).toMatchObject({
      resolutionKind: "recovery-failure",
      entryVerdict: "reaches-stage",
      category: "contestable",
      possibleAccidentalSave: false,
    });
    expect(edgeGuardEffectivenessScore(situations[0]!)).toBe(
      EDGE_GUARD_EFFECTIVENESS_SCORE.KILL,
    );
  });

  it("does not blame an earlier hit that caused mid-situation degradation into dead as an accidental save when no hit occurs after", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        hitstun: 5,
        dmg: 25,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        hitstun: 0,
        dmg: 25,
      }),
      // f2: hit puts recoverer into DEAD_FIXTURE
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 5,
        dmg: 40,
      }),
      // f3: exits hitstun with "dead" verdict; NO hit happens after f3
      makeFrame(3, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 40,
      }),
      makeFrame(4, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2318,
        y: 0,
        hitstun: 0,
        dmg: 40,
      }),
    ];

    const situations = computeClassifiedSituations(makeMockReplay(frames));
    expect(situations).toHaveLength(1);
    expect(situations[0]?.possibleAccidentalSave).toBe(false);
  });

  it("does not flag missedLedgeHogOpportunity from a mid-situation degradation when entryVerdict was reaches-stage", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        hitstun: 5,
        dmg: 25,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        hitstun: 0,
        dmg: 25,
      }),
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: CONTESTABLE_FIXTURE.x,
        y: CONTESTABLE_FIXTURE.y,
        vx: CONTESTABLE_FIXTURE.vx,
        vy: CONTESTABLE_FIXTURE.vy,
        hitstun: 5,
        dmg: 40,
      }),
      makeFrame(3, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: CONTESTABLE_FIXTURE.x,
        y: CONTESTABLE_FIXTURE.y,
        vx: CONTESTABLE_FIXTURE.vx,
        vy: CONTESTABLE_FIXTURE.vy,
        hitstun: 0,
        dmg: 40,
      }),
      makeFrame(4, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2318,
        y: 0,
        hitstun: 0,
        dmg: 40,
      }),
    ];

    const situations = computeClassifiedSituations(makeMockReplay(frames));
    expect(situations).toHaveLength(1);
    expect(situations[0]).toMatchObject({
      entryVerdict: "reaches-stage",
      edgeGuarderHeldLedge: false,
      missedLedgeHogOpportunity: false,
      possibleAccidentalSave: false,
    });
  });

  it("uses entrySpan.side for edgeGuarderHeldLedge even when the recovering player crosses x = 0 under Dream Land", () => {
    // Recoverer enters under stage on the RIGHT side (x = +100, y = -2600 -> span.side = "right",
    // verdict = "dead-if-ledge-occupied"), briefly drifts across x = 0 to x = -50 while guarder
    // hangs on the RIGHT ledge (+2375), then recovers to the right ledge. Anchoring on
    // entrySpan.side keeps the right-ledge hog valid.
    const CHAR_PIKACHU = 9;
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_PIKACHU,
        state: ACTION_STATE_HITSTUN,
        x: 100,
        y: -2550,
        hitstun: 5,
        dmg: 60,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_PIKACHU,
        state: ACTION_STATE_FALL,
        x: 100,
        y: -2600,
        hitstun: 0,
        dmg: 60,
      }),
      makeFrame(
        2,
        {
          characterId: CHAR_KIRBY,
          state: 0x055, // CliffWait on RIGHT ledge
          x: 2375,
          y: -330,
        },
        {
          characterId: CHAR_PIKACHU,
          state: ACTION_STATE_FALL,
          x: -50, // Crossed x = 0 underneath stage while guarder holds right ledge
          y: -2620,
          hitstun: 0,
          dmg: 60,
        },
      ),
      makeFrame(3, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_PIKACHU,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2318,
        y: 0,
        hitstun: 0,
        dmg: 60,
      }),
    ];
    const replay = makeMockReplay(frames, CHAR_PIKACHU);
    const situations = computeClassifiedSituations(replay);
    expect(situations).toHaveLength(1);
    expect(situations[0]).toMatchObject({
      entryVerdict: "dead-if-ledge-occupied",
      edgeGuarderHeldLedge: true,
      missedLedgeHogOpportunity: false,
    });
  });

  it("does not count opposite-side ledge hangs or pre-existing ledge getups as edgeGuarderHeldLedge", () => {
    // Recoverer is on the RIGHT (x = +5100). Guarder hangs on the OPPOSITE (left) ledge at x = -2375.
    const oppositeSideFrames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: CONTESTABLE_FIXTURE.x,
        y: CONTESTABLE_FIXTURE.y,
        vx: CONTESTABLE_FIXTURE.vx,
        vy: CONTESTABLE_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(
        1,
        {
          characterId: CHAR_KIRBY,
          state: 0x055, // CliffWait on LEFT ledge (opposite side!)
          x: -2375,
          y: -330,
        },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_FALL,
          x: CONTESTABLE_FIXTURE.x,
          y: CONTESTABLE_FIXTURE.y,
          vx: CONTESTABLE_FIXTURE.vx,
          vy: CONTESTABLE_FIXTURE.vy,
          hitstun: 0,
          dmg: 50,
        },
      ),
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2318,
        y: 0,
        hitstun: 0,
        dmg: 50,
      }),
    ];
    const oppSits = computeClassifiedSituations(
      makeMockReplay(oppositeSideFrames),
    );
    expect(oppSits).toHaveLength(1);
    expect(oppSits[0]).toMatchObject({
      edgeGuarderHeldLedge: false,
      missedLedgeHogOpportunity: true,
    });

    // Guarder is ALREADY mid-getup (CliffEscapeQuick2 0x061) on the same side BEFORE the situation opens
    // and never hangs (CliffCatch/CliffWait) during the window.
    const preExistingGetupFrames: Frame[] = [
      makeFrame(
        0,
        {
          characterId: CHAR_KIRBY,
          state: 0x061, // CliffEscapeQuick2 already underway before entry
          x: 2200,
          y: 0,
          grounded: true,
        },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_HITSTUN,
          x: CONTESTABLE_FIXTURE.x,
          y: CONTESTABLE_FIXTURE.y,
          vx: CONTESTABLE_FIXTURE.vx,
          vy: CONTESTABLE_FIXTURE.vy,
          hitstun: 5,
          dmg: 50,
        },
      ),
      makeFrame(
        1,
        {
          characterId: CHAR_KIRBY,
          state: 0x061, // Still finishing the pre-existing getup
          x: 2000,
          y: 0,
          grounded: true,
        },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_FALL,
          x: CONTESTABLE_FIXTURE.x,
          y: CONTESTABLE_FIXTURE.y,
          vx: CONTESTABLE_FIXTURE.vx,
          vy: CONTESTABLE_FIXTURE.vy,
          hitstun: 0,
          dmg: 50,
        },
      ),
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2318,
        y: 0,
        hitstun: 0,
        dmg: 50,
      }),
    ];
    const getupSits = computeClassifiedSituations(
      makeMockReplay(preExistingGetupFrames),
    );
    expect(getupSits).toHaveLength(1);
    expect(getupSits[0]).toMatchObject({
      edgeGuarderHeldLedge: false,
      missedLedgeHogOpportunity: true,
    });

    // Guarder actively hanging (CliffWait 0x055) on the SAME side DOES count as holding ledge.
    const sameSideHangFrames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: CONTESTABLE_FIXTURE.x,
        y: CONTESTABLE_FIXTURE.y,
        vx: CONTESTABLE_FIXTURE.vx,
        vy: CONTESTABLE_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(
        1,
        {
          characterId: CHAR_KIRBY,
          state: 0x055, // CliffWait on RIGHT ledge (same side!)
          x: 2375,
          y: -330,
        },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_FALL,
          x: CONTESTABLE_FIXTURE.x,
          y: CONTESTABLE_FIXTURE.y,
          vx: CONTESTABLE_FIXTURE.vx,
          vy: CONTESTABLE_FIXTURE.vy,
          hitstun: 0,
          dmg: 50,
        },
      ),
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_DEAD,
        x: CONTESTABLE_FIXTURE.x,
        y: -4000,
        stocks: 2,
        dmg: 50,
      }),
    ];
    const hangSits = computeClassifiedSituations(
      makeMockReplay(sameSideHangFrames),
    );
    expect(hangSits).toHaveLength(1);
    expect(hangSits[0]).toMatchObject({
      edgeGuarderHeldLedge: true,
      missedLedgeHogOpportunity: false,
    });
  });

  it("detects edgeGuarderWasHit on simultaneous trades and grab/throw damage that DI extraction skips", () => {
    // Case 1: Simultaneous trade on f2 where BOTH ports take damage on the same frame
    // (extractAllHitsWithDI breaks after the first seated port and drops the second).
    const tradeFrames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        hitstun: 0,
        dmg: 50,
      }),
      makeFrame(
        2,
        { ...EDGE_GUARDER_ONSTAGE, dmg: 12 },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_FALL,
          x: FREE_FIXTURE.x,
          y: FREE_FIXTURE.y,
          hitstun: 0,
          dmg: 62,
        },
      ),
      makeFrame(
        3,
        { ...EDGE_GUARDER_ONSTAGE, dmg: 12 },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_CLIFF_CATCH,
          x: 2318,
          y: 0,
          hitstun: 0,
          dmg: 62,
        },
      ),
    ];
    const tradeSits = computeClassifiedSituations(makeMockReplay(tradeFrames));
    expect(tradeSits).toHaveLength(1);
    expect(tradeSits[0]?.edgeGuarderWasHit).toBe(true);

    // Case 2: Grab/throw damage (CaptureFalconDive 0x0b3 -> DamageThrown 0x0ba), which
    // extractAllHitsWithDI intentionally returns null for.
    const grabFrames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
      }),
      makeFrame(
        2,
        { ...EDGE_GUARDER_ONSTAGE, state: 0x0b3, grounded: false, dmg: 0 },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_FALL,
          x: DEAD_FIXTURE.x,
          y: DEAD_FIXTURE.y,
          hitstun: 0,
          dmg: 50,
        },
      ),
      makeFrame(
        3,
        { ...EDGE_GUARDER_ONSTAGE, state: 0x0ba, grounded: false, dmg: 14 },
        {
          characterId: CHAR_FOX,
          state: ACTION_STATE_CLIFF_CATCH,
          x: 2318,
          y: 0,
          hitstun: 0,
          dmg: 50,
        },
      ),
    ];
    const grabSits = computeClassifiedSituations(makeMockReplay(grabFrames));
    expect(grabSits).toHaveLength(1);
    expect(grabSits[0]).toMatchObject({
      edgeGuarderWasHit: true,
      possibleAccidentalSave: true,
    });
  });
});

describe("computeClassifiedSituationEvents", () => {
  it("emits a missed-ledge-hog event at the resolution frame, not the entry frame", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: CONTESTABLE_FIXTURE.x,
        y: CONTESTABLE_FIXTURE.y,
        vx: CONTESTABLE_FIXTURE.vx,
        vy: CONTESTABLE_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: CONTESTABLE_FIXTURE.x,
        y: CONTESTABLE_FIXTURE.y,
        vx: CONTESTABLE_FIXTURE.vx,
        vy: CONTESTABLE_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
      }),
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2200,
        y: 0,
        hitstun: 0,
        dmg: 50,
      }),
    ];

    const events = computeClassifiedSituationEvents(makeMockReplay(frames));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: "missed-ledge-hog",
      frame: 2,
      frameIndex: 2,
      recoveringPort: 1,
      edgeGuardingPort: 0,
    });
  });

  it("emits a possible-accidental-save event, and nothing for an unflagged situation", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
      }),
      makeFrame(2, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: DEAD_FIXTURE.x,
        y: DEAD_FIXTURE.y,
        vx: DEAD_FIXTURE.vx,
        vy: DEAD_FIXTURE.vy,
        hitstun: 0,
        dmg: 65,
      }),
      makeFrame(3, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_CLIFF_CATCH,
        x: 2200,
        y: 0,
        hitstun: 0,
        dmg: 65,
      }),
    ];

    const events = computeClassifiedSituationEvents(makeMockReplay(frames));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: "possible-accidental-save",
      frame: 3,
      frameIndex: 3,
      recoveringPort: 1,
      edgeGuardingPort: 0,
    });
  });

  it("emits nothing for a plain hopeless-and-died or free-and-succeeded situation", () => {
    const frames: Frame[] = [
      makeFrame(0, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_HITSTUN,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        vx: FREE_FIXTURE.vx,
        vy: FREE_FIXTURE.vy,
        hitstun: 5,
        dmg: 50,
      }),
      makeFrame(1, EDGE_GUARDER_ONSTAGE, {
        characterId: CHAR_FOX,
        state: ACTION_STATE_FALL,
        x: FREE_FIXTURE.x,
        y: FREE_FIXTURE.y,
        vx: FREE_FIXTURE.vx,
        vy: FREE_FIXTURE.vy,
        hitstun: 0,
        dmg: 50,
      }),
    ];
    for (let f = 2; f <= 31; f++) {
      frames.push(
        makeFrame(f, EDGE_GUARDER_ONSTAGE, {
          characterId: CHAR_FOX,
          state: ACTION_STATE_STAND,
          x: 100,
          y: 0,
          grounded: true,
          hitstun: 0,
          dmg: 50,
        }),
      );
    }

    const events = computeClassifiedSituationEvents(makeMockReplay(frames));
    expect(events).toHaveLength(0);
  });
});

describe("edgeGuardEffectivenessScore", () => {
  const base: ClassifiedSituation = {
    recoveringPort: 1 as PortIndex,
    edgeGuardingPort: 0 as PortIndex,
    enteredFrameIndex: 0,
    resolutionFrameIndex: 10,
    resolutionKind: "recovery-failure",
    entryVerdict: "dead-if-ledge-occupied",
    jumpVerdict: null,
    category: "contestable",
    edgeGuarderHeldLedge: false,
    missedLedgeHogOpportunity: false,
    possibleAccidentalSave: false,
    damageDealtByGuarder: 0,
    edgeGuarderWasHit: false,
  };

  it("scores a contestable kill as KILL", () => {
    expect(edgeGuardEffectivenessScore(base)).toBe(
      EDGE_GUARD_EFFECTIVENESS_SCORE.KILL,
    );
  });

  it("a hopeless kill is null, not KILL -- nothing was actually tested, same reasoning as the stats exclusion", () => {
    expect(
      edgeGuardEffectivenessScore({ ...base, category: "hopeless" }),
    ).toBeNull();
  });

  it("buckets damage dealt when there's no kill, contestable only", () => {
    const noKill: ClassifiedSituation = {
      ...base,
      resolutionKind: "recovery-success",
    };
    expect(
      edgeGuardEffectivenessScore({ ...noKill, damageDealtByGuarder: 0 }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.NO_DAMAGE);
    expect(
      edgeGuardEffectivenessScore({ ...noKill, damageDealtByGuarder: 10 }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.DAMAGE_LOW);
    expect(
      edgeGuardEffectivenessScore({ ...noKill, damageDealtByGuarder: 17 }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.DAMAGE_MID);
    expect(
      edgeGuardEffectivenessScore({ ...noKill, damageDealtByGuarder: 34 }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.DAMAGE_MID);
    expect(
      edgeGuardEffectivenessScore({ ...noKill, damageDealtByGuarder: 35 }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.DAMAGE_HIGH);
    expect(
      edgeGuardEffectivenessScore({ ...noKill, damageDealtByGuarder: 90 }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.DAMAGE_HIGH);
  });

  it("missedLedgeHogOpportunity overrides any damage dealt", () => {
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        resolutionKind: "recovery-success",
        missedLedgeHogOpportunity: true,
        damageDealtByGuarder: 90,
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.MISSED_LEDGE_HOG);
  });

  it("possibleAccidentalSave overrides any damage dealt", () => {
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        category: "hopeless",
        resolutionKind: "recovery-success",
        possibleAccidentalSave: true,
        damageDealtByGuarder: 90,
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.ACCIDENTAL_SAVE);
  });

  it("scores unclassified situations the same as contestable, assuming reaches-stage -- per the user (2026-09-11): 'for unsupported characters, or when NOT_SUPPORTED is returned, let's just assume the answer was STAGE_REACHABLE for scoring purposes'", () => {
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        category: "unclassified",
        entryVerdict: null,
        resolutionKind: "recovery-failure",
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.KILL);
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        category: "unclassified",
        entryVerdict: null,
        resolutionKind: "recovery-success",
        damageDealtByGuarder: 0,
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.NO_DAMAGE);
  });

  it("scores a former-'reaches-stage' situation the same as any other contestable one -- the free/contestable split was retired", () => {
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        category: "contestable",
        entryVerdict: "reaches-stage",
        resolutionKind: "recovery-failure",
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.KILL);
  });

  it("is null for a hopeless situation that resolved as recovery-success but wasn't an accidental save -- nothing was actually tested", () => {
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        category: "hopeless",
        resolutionKind: "recovery-success",
        possibleAccidentalSave: false,
      }),
    ).toBe(null);
  });

  it("applies a flat -15 penalty on top of the base tier when the edge-guarder was hit AND the recovering player got away", () => {
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        resolutionKind: "recovery-success",
        damageDealtByGuarder: 90,
        edgeGuarderWasHit: true,
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.DAMAGE_HIGH - 15);
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        resolutionKind: "recovery-success",
        damageDealtByGuarder: 0,
        edgeGuarderWasHit: true,
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.NO_DAMAGE - 15);
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        resolutionKind: "recovery-success",
        missedLedgeHogOpportunity: true,
        edgeGuarderWasHit: true,
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.MISSED_LEDGE_HOG - 15);
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        category: "hopeless",
        resolutionKind: "recovery-success",
        possibleAccidentalSave: true,
        edgeGuarderWasHit: true,
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.ACCIDENTAL_SAVE - 15);
  });

  it("does NOT apply the hit penalty when the recovering player still died -- a hit that doesn't prevent the kill costs nothing, per the user", () => {
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        resolutionKind: "recovery-failure",
        edgeGuarderWasHit: true,
      }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.KILL);
  });

  it("does not apply the hit penalty when edgeGuarderWasHit is false", () => {
    expect(
      edgeGuardEffectivenessScore({ ...base, edgeGuarderWasHit: false }),
    ).toBe(EDGE_GUARD_EFFECTIVENESS_SCORE.KILL);
  });

  it("still returns null for a hopeless situation with no anomaly even if edgeGuarderWasHit is true -- the hit penalty never expands scope on its own", () => {
    expect(
      edgeGuardEffectivenessScore({
        ...base,
        category: "hopeless",
        resolutionKind: "recovery-success",
        possibleAccidentalSave: false,
        edgeGuarderWasHit: true,
      }),
    ).toBe(null);
  });
});

describe("averageEdgeGuardEffectiveness", () => {
  const makeSituation = (
    overrides: Partial<ClassifiedSituation>,
  ): ClassifiedSituation => ({
    recoveringPort: 1 as PortIndex,
    edgeGuardingPort: 0 as PortIndex,
    enteredFrameIndex: 0,
    resolutionFrameIndex: 10,
    resolutionKind: "recovery-failure",
    entryVerdict: "dead-if-ledge-occupied",
    jumpVerdict: null,
    category: "contestable",
    edgeGuarderHeldLedge: false,
    missedLedgeHogOpportunity: false,
    possibleAccidentalSave: false,
    damageDealtByGuarder: 0,
    edgeGuarderWasHit: false,
    ...overrides,
  });

  it("returns null when there are no in-scope situations for that port", () => {
    const situations = [
      makeSituation({
        category: "hopeless",
        entryVerdict: "dead",
        resolutionKind: "recovery-success",
      }),
    ];
    expect(
      averageEdgeGuardEffectiveness(situations, 0 as PortIndex),
    ).toBeNull();
  });

  it("averages across multiple in-scope situations, ignoring out-of-scope ones", () => {
    const situations = [
      makeSituation({ resolutionKind: "recovery-failure" }), // 100
      makeSituation({
        resolutionKind: "recovery-success",
        damageDealtByGuarder: 0,
      }), // 0
      makeSituation({
        category: "hopeless",
        entryVerdict: "dead",
        resolutionKind: "recovery-success",
      }), // excluded -- a hopeless kill that resolved normally, nothing was tested
    ];
    expect(averageEdgeGuardEffectiveness(situations, 0 as PortIndex)).toBe(50);
  });

  it("only counts situations where the given port was the edge-guarder", () => {
    const situations = [
      makeSituation({
        edgeGuardingPort: 0 as PortIndex,
        resolutionKind: "recovery-failure",
      }),
      makeSituation({
        edgeGuardingPort: 1 as PortIndex,
        resolutionKind: "recovery-success",
        damageDealtByGuarder: 0,
      }),
    ];
    expect(averageEdgeGuardEffectiveness(situations, 0 as PortIndex)).toBe(100);
    expect(averageEdgeGuardEffectiveness(situations, 1 as PortIndex)).toBe(0);
  });
});

describe("edgeGuardEffectivenessGrade", () => {
  it("returns S only for a clean 100", () => {
    expect(edgeGuardEffectivenessGrade(100)).toBe("S");
  });

  it("returns A just below 100 and down to 70", () => {
    expect(edgeGuardEffectivenessGrade(99.9)).toBe("A");
    expect(edgeGuardEffectivenessGrade(70)).toBe("A");
  });

  it("returns B just below 70 and down to 45", () => {
    expect(edgeGuardEffectivenessGrade(69.9)).toBe("B");
    expect(edgeGuardEffectivenessGrade(45)).toBe("B");
  });

  it("returns C just below 45 and down to 20", () => {
    expect(edgeGuardEffectivenessGrade(44.9)).toBe("C");
    expect(edgeGuardEffectivenessGrade(20)).toBe("C");
  });

  it("returns D just below 20 and down to 0", () => {
    expect(edgeGuardEffectivenessGrade(19.9)).toBe("D");
    expect(edgeGuardEffectivenessGrade(0)).toBe("D");
  });

  it("returns F for anything negative", () => {
    expect(edgeGuardEffectivenessGrade(-0.1)).toBe("F");
    expect(edgeGuardEffectivenessGrade(-50)).toBe("F");
  });
});
