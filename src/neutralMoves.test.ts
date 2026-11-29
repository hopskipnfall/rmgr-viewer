import { describe, it, expect } from "vitest";
import {
  ActionStateId,
  CharacterId,
  ITKind,
  ItemLinkId,
  WPKind,
  type Frame,
  type ItemUpdate,
  type PortIndex,
  type Replay,
} from "@rmg-k/rmgr";
import {
  attributeOpeningMove,
  classifyActionStateToMove,
  formatNeutralMove,
  isMissedZCancelState,
  missedZCancelAerialMove,
} from "./neutralMoves.js";
import { DREAM_LAND_STAGE_ID } from "./stageGeometry.js";

function makeReplay(
  frameDefs: Array<{
    p0State: number;
    p1State: number;
    p0Char?: number;
    p1Char?: number;
    p0X?: number;
    p0Y?: number;
    p1X?: number;
    p1Y?: number;
    items?: ItemUpdate[];
  }>,
): Replay {
  const frames: Frame[] = frameDefs.map((def, idx) => ({
    frame: idx,
    items: def.items,
    ports: {
      0: {
        input: {
          frame: idx,
          port: 0 as PortIndex,
          buttons: 0,
          stickX: 0,
          stickY: 0,
        },
        state: {
          frame: idx,
          port: 0 as PortIndex,
          characterId: def.p0Char ?? CharacterId.Pikachu,
          actionStateId: def.p0State,
          positionX: def.p0X ?? 0,
          positionY: def.p0Y ?? 0,
          facingDirection: 1,
          velocityX: 0,
          velocityY: 0,
          damagePercent: 0,
          stocksRemaining: 4,
          jumpsRemaining: 1,
          grounded: true,
          hurtboxState: 1,
          hitstunCounter: 0,
          actionFrameCounter: idx,
          comboHitCount: 0,
          comboDamage: 0,
        },
      },
      1: {
        input: {
          frame: idx,
          port: 1 as PortIndex,
          buttons: 0,
          stickX: 0,
          stickY: 0,
        },
        state: {
          frame: idx,
          port: 1 as PortIndex,
          characterId: def.p1Char ?? CharacterId.CaptainFalcon,
          actionStateId: def.p1State,
          positionX: def.p1X ?? 100,
          positionY: def.p1Y ?? 0,
          facingDirection: -1,
          velocityX: 0,
          velocityY: 0,
          damagePercent: 0,
          stocksRemaining: 4,
          jumpsRemaining: 1,
          grounded: true,
          hurtboxState: 1,
          hitstunCounter: 0,
          actionFrameCounter: idx,
          comboHitCount: 0,
          comboDamage: 0,
        },
      },
    },
  }));

  return {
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
      characterId: [
        frameDefs[0]?.p0Char ?? CharacterId.Pikachu,
        frameDefs[0]?.p1Char ?? CharacterId.CaptainFalcon,
        0,
        0,
      ],
      costumeId: [0, 0, 0, 0],
      teamColor: [0, 0, 0, 0],
      portTeam: [0, 1, 0, 0],
      portHandicap: [0, 0, 0, 0],
      portCpuLevel: [0, 0, 0, 0],
    },
    frames,
    matchEnd: { finalFrame: frames.length - 1, endReason: "normal" },
    matchResult: { placements: [1, 2, -1, -1] },
  };
}

describe("classifyActionStateToMove", () => {
  it("normalizes universal normals, angled tilts/smashes, aerials, and grabs", () => {
    expect(classifyActionStateToMove(ActionStateId.Jab1)).toBe("jab");
    expect(classifyActionStateToMove(ActionStateId.Jab2)).toBe("jab");
    expect(classifyActionStateToMove(ActionStateId.DashAttack)).toBe(
      "dash-attack",
    );
    expect(classifyActionStateToMove(ActionStateId.FTilt3)).toBe("ftilt");
    expect(classifyActionStateToMove(ActionStateId.UTilt)).toBe("utilt");
    expect(classifyActionStateToMove(ActionStateId.DTilt)).toBe("dtilt");
    expect(classifyActionStateToMove(ActionStateId.FSmash2)).toBe("fsmash");
    expect(classifyActionStateToMove(ActionStateId.USmash)).toBe("usmash");
    expect(classifyActionStateToMove(ActionStateId.DSmash)).toBe("dsmash");
    expect(classifyActionStateToMove(ActionStateId.Nair)).toBe("nair");
    expect(classifyActionStateToMove(ActionStateId.Fair)).toBe("fair");
    expect(classifyActionStateToMove(ActionStateId.Bair)).toBe("bair");
    expect(classifyActionStateToMove(ActionStateId.Uair)).toBe("uair");
    expect(classifyActionStateToMove(ActionStateId.Dair)).toBe("dair");
    expect(classifyActionStateToMove(ActionStateId.Grab)).toBe("grab");
    expect(classifyActionStateToMove(ActionStateId.DownAttackU)).toBe(
      "getup-attack",
    );
    expect(classifyActionStateToMove(ActionStateId.CliffAttackQuick2)).toBe(
      "ledge-attack",
    );
  });

  it("maps original-12 character specials and excludes multi-jumps and entry states", () => {
    // Pikachu Quick Attack (0x0e9), Thunder Jolt (0x0de), Thunder (0x0e0)
    expect(classifyActionStateToMove(0x0de, CharacterId.Pikachu)).toBe(
      "special-n",
    );
    expect(classifyActionStateToMove(0x0e9, CharacterId.Pikachu)).toBe(
      "special-hi",
    );
    expect(classifyActionStateToMove(0x0e0, CharacterId.Pikachu)).toBe(
      "special-lw",
    );
    // Falcon Dive Catch (0x0ec) and Attack13 (0x0dc)
    expect(classifyActionStateToMove(0x0ec, CharacterId.CaptainFalcon)).toBe(
      "special-hi",
    );
    expect(classifyActionStateToMove(0x0dc, CharacterId.CaptainFalcon)).toBe(
      "jab",
    );
    // Kirby JumpAerialF1 (0x0df) is a jump, not a move; CopyPikachuSpecialN (0x0fc) is special-n
    expect(classifyActionStateToMove(0x0df, CharacterId.Kirby)).toBeNull();
    expect(classifyActionStateToMove(0x0fc, CharacterId.Kirby)).toBe(
      "special-n",
    );
    // Entry AppearR (0x0dc on Pikachu) is not a move
    expect(classifyActionStateToMove(0x0dc, CharacterId.Pikachu)).toBeNull();
  });
});

describe("missed Z-cancel helpers", () => {
  it("recognizes LandingAirN..X and maps specific aerial states", () => {
    expect(isMissedZCancelState(ActionStateId.LandingAirN)).toBe(true);
    expect(isMissedZCancelState(ActionStateId.LandingAirLw)).toBe(true);
    expect(isMissedZCancelState(ActionStateId.LandingAirX)).toBe(true);
    expect(isMissedZCancelState(ActionStateId.LandingLight)).toBe(false);
    expect(isMissedZCancelState(ActionStateId.LandingHeavy)).toBe(false);

    expect(missedZCancelAerialMove(ActionStateId.LandingAirB)).toBe("bair");
    expect(missedZCancelAerialMove(ActionStateId.LandingAirLw)).toBe("dair");
    expect(missedZCancelAerialMove(ActionStateId.LandingAirX)).toBeNull();
  });
});

describe("attributeOpeningMove", () => {
  it("distinguishes command-grab specials (Falcon Dive, Yoshi Egg Lay) from normal grabs", () => {
    const falconDive = makeReplay([
      {
        p0Char: CharacterId.CaptainFalcon,
        p0State: 0x0ec, // SpecialHiCatch
        p1State: 0x0b3, // capture state
      },
    ]);
    expect(
      attributeOpeningMove(
        falconDive,
        0,
        0 as PortIndex,
        1 as PortIndex,
        "grab",
      ),
    ).toEqual({ move: "special-hi" });

    const eggLay = makeReplay([
      {
        p0Char: CharacterId.Yoshi,
        p0State: 0x0e8, // SpecialAirNCatch
        p1State: ActionStateId.CaptureEgg,
      },
    ]);
    expect(
      attributeOpeningMove(eggLay, 0, 0 as PortIndex, 1 as PortIndex, "grab"),
    ).toEqual({ move: "special-n" });

    const normalGrab = makeReplay([
      {
        p0Char: CharacterId.Pikachu,
        p0State: ActionStateId.GrabPull,
        p1State: ActionStateId.CapturePulled,
      },
    ]);
    expect(
      attributeOpeningMove(
        normalGrab,
        0,
        0 as PortIndex,
        1 as PortIndex,
        "grab",
      ),
    ).toEqual({ move: "grab" });
  });

  it("recovers attacker move from frame i-1 on simultaneous trades", () => {
    const replay = makeReplay([
      { p0State: ActionStateId.Bair, p1State: ActionStateId.Fair },
      { p0State: ActionStateId.DamageAir1, p1State: ActionStateId.DamageAir1 },
    ]);
    expect(
      attributeOpeningMove(replay, 1, 0 as PortIndex, 1 as PortIndex, "attack"),
    ).toEqual({ move: "bair" });
  });

  it("attributes free-flying projectiles and yields distant melee swings to point-blank projectiles", () => {
    const boomerang: ItemUpdate = {
      frame: 1,
      objectAddress: 0x80200000,
      linkId: ItemLinkId.Weapon,
      kind: WPKind.Boomerang,
      positionX: 1050,
      positionY: 120,
      positionZ: 0,
    };
    const replay = makeReplay([
      {
        p0Char: CharacterId.Link,
        p0State: ActionStateId.Idle,
        p0X: -400,
        p1State: ActionStateId.Idle,
        p1X: 1000,
      },
      {
        p0Char: CharacterId.Link,
        // Even if Link starts a melee swing far away, the Boomerang right on the victim gets credit
        p0State: ActionStateId.UTilt,
        p0X: -400,
        p1State: ActionStateId.DamageMid1,
        p1X: 1000,
        items: [boomerang],
      },
    ]);
    expect(
      attributeOpeningMove(replay, 1, 0 as PortIndex, 1 as PortIndex, "attack"),
    ).toEqual({ move: "special-n", projectileKind: "Boomerang" });
  });

  it("attributes freshly exploded Link Bombs via short lookback when the item disappears", () => {
    const bomb: ItemUpdate = {
      frame: 0,
      objectAddress: 0x80200100,
      linkId: ItemLinkId.Item,
      kind: ITKind.Bomb,
      positionX: 500,
      positionY: 80,
      positionZ: 0,
    };
    const replay = makeReplay([
      {
        p0Char: CharacterId.Link,
        p0State: ActionStateId.Idle,
        p0X: -300,
        p1State: ActionStateId.Idle,
        p1X: 520,
        items: [bomb],
      },
      {
        p0Char: CharacterId.Link,
        p0State: ActionStateId.Idle,
        p0X: -300,
        p1State: ActionStateId.Idle,
        p1X: 520,
        items: [],
      },
      {
        p0Char: CharacterId.Link,
        p0State: ActionStateId.Idle,
        p0X: -300,
        p1State: ActionStateId.DamageFlyMid,
        p1X: 520,
        items: [],
      },
    ]);
    expect(
      attributeOpeningMove(replay, 2, 0 as PortIndex, 1 as PortIndex, "attack"),
    ).toEqual({ move: "special-lw", projectileKind: "Bomb" });
  });
});

describe("formatNeutralMove", () => {
  it("formats character-specific special names for US and JP IDs in English and generic labels in Japanese", () => {
    expect(
      formatNeutralMove("special-n", {
        characterId: CharacterId.Pikachu,
        lang: "en",
      }),
    ).toBe("Thunder Jolt");
    expect(
      formatNeutralMove("special-hi", {
        characterId: CharacterId.PikachuJP,
        lang: "en",
      }),
    ).toBe("Quick Attack");
    expect(
      formatNeutralMove("special-hi", {
        characterId: CharacterId.FalconJP,
        lang: "en",
      }),
    ).toBe("Falcon Dive");
    expect(
      formatNeutralMove("special-n", {
        characterId: CharacterId.Kirby,
        projectileKind: "ThunderJoltAir",
        lang: "en",
      }),
    ).toBe("Thunder Jolt");
    expect(formatNeutralMove("bair", { lang: "ja" })).toBe("空後");
    expect(formatNeutralMove("utilt", { lang: "ja" })).toBe("上強");
  });
});
