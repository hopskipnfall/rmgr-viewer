import {
  type Frame,
  type PortIndex,
  type Replay,
  GoodName,
} from "@hopskipnfall/rmgr";
import { describe, expect, it } from "vitest";
import { DREAM_LAND_STAGE_ID } from "@hopskipnfall/rmgr-analysis/drawing";
import { type Combo } from "@hopskipnfall/rmgr-analysis/detectors";
import { computeComboClips, type ComboSearchCriteria } from "./playlist.js";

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
      playerNames: ["Harold", "George", "", ""],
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
      characterId: [1, 0, 0, 0], // Fox, Mario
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
          characterId: 1,
          actionStateId: p0.state,
          positionX: p0.x,
          positionY: p0.y,
          facingDirection: 1,
          velocityX: 0,
          velocityY: 0,
          damagePercent: p0.dmg ?? 0,
          stocksRemaining: p0.stocks ?? 4,
          jumpsRemaining: 0,
          grounded: p0.grounded ?? true,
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
          characterId: 0,
          actionStateId: p1.state,
          positionX: p1.x,
          positionY: p1.y,
          facingDirection: -1,
          velocityX: 0,
          velocityY: 0,
          damagePercent: p1.dmg ?? 0,
          stocksRemaining: p1.stocks ?? 4,
          jumpsRemaining: 0,
          grounded: p1.grounded ?? false,
          hurtboxState: 0,
          hitstunCounter: p1.hitstun ?? 0,
          actionFrameCounter: 0,
          comboHitCount: p1.comboHit ?? 0,
        },
      },
    ] as unknown as Frame["ports"],
  };
}

/**
 * A 3-hit true combo (frames 10-20) on port 1, the combo meter resets, then
 * 25 frames later a separate 2-hit combo launches them into the blast zone.
 */
function droppedComboFrames(): Frame[] {
  return [
    makeFrame(
      10,
      { state: 0x40, x: 0, y: 0 },
      { state: 0x36, x: 50, y: 0, dmg: 10, comboHit: 1, hitstun: 20 },
    ),
    makeFrame(
      15,
      { state: 0x41, x: 0, y: 0 },
      { state: 0x36, x: 100, y: 0, dmg: 20, comboHit: 2, hitstun: 20 },
    ),
    makeFrame(
      20,
      { state: 0x40, x: 0, y: 0 },
      { state: 0x36, x: 150, y: 0, dmg: 30, comboHit: 3, hitstun: 1 },
    ),
    makeFrame(
      45,
      { state: 0x41, x: 0, y: 0 },
      { state: 0x36, x: 200, y: 0, dmg: 45, comboHit: 1, hitstun: 20 },
    ),
    makeFrame(
      50,
      { state: 0x40, x: 0, y: 0 },
      { state: 0x34, x: 300, y: 0, dmg: 60, comboHit: 2, hitstun: 60 },
    ),
    makeFrame(
      70,
      { state: 0x0a, x: 0, y: 0 },
      { state: 0x00, x: 5000, y: 0, dmg: 60, stocks: 3 },
    ),
  ];
}

describe("computeComboClips", () => {
  const replay = makeMockReplay(droppedComboFrames());
  const label = (c: Combo) => `${c.hitCount}${c.killed ? " KO" : ""}`;
  const base: ComboSearchCriteria = {
    attackerPort: null,
    victimPort: null,
    attackerCharacterId: null,
    victimCharacterId: null,
    minAttacks: 3,
    killed: null,
    allowGaps: false,
  };
  const clips = (criteria: Partial<ComboSearchCriteria>) =>
    computeComboClips(replay, "g1", { ...base, ...criteria }, label).map(
      (c) => c.label,
    );

  it("true combos only: the 3-hit string, which didn't kill", () => {
    expect(clips({})).toEqual(["3"]);
    expect(clips({ killed: true })).toEqual([]);
    expect(clips({ killed: false })).toEqual(["3"]);
  });

  it("allowing short gaps: one 5-hit combo that killed", () => {
    expect(clips({ allowGaps: true })).toEqual(["5 KO"]);
    expect(clips({ allowGaps: true, minAttacks: 5 })).toEqual(["5 KO"]);
    expect(clips({ allowGaps: true, minAttacks: 6 })).toEqual([]);
    expect(clips({ allowGaps: true, killed: false })).toEqual([]);
  });

  it("filters by who did it and who it was done on, and their characters", () => {
    expect(clips({ attackerPort: 0, victimPort: 1 })).toEqual(["3"]);
    expect(clips({ attackerPort: 1 })).toEqual([]);
    expect(clips({ attackerCharacterId: 1, victimCharacterId: 0 })).toEqual([
      "3",
    ]);
    expect(clips({ victimCharacterId: 1 })).toEqual([]);
  });

  it("pads each clip by 1s either side, clamped to the replay", () => {
    const [clip] = computeComboClips(replay, "g1", base, label);
    expect(clip).toMatchObject({
      gameId: "g1",
      startFrameIndex: 0,
      endFrameIndex: 5,
    });
  });
});
