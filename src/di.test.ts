import { GoodName } from "@hopskipnfall/rmgr";
import { describe, it, expect } from "vitest";
import {
  calculateDIFrames,
  calculateHitlagFrames,
  checkDIActivation,
  classifyDICardinal,
  classifyDIRelative,
  calculateHitDI,
  extractAllHitsWithDI,
  DI_STICK_DISPLACEMENT_FACTOR,
} from "./di.js";
import {
  ActionStateId,
  type Replay,
  type Frame,
  type PortIndex,
} from "@hopskipnfall/rmgr";

describe("calculateHitlagFrames and calculateDIFrames", () => {
  it("calculates U version standard hitlag frames correctly (+5 bonus)", () => {
    // formula: floor(damage / 3) + 5
    expect(calculateHitlagFrames(0, { version: "U" })).toBe(0);
    expect(calculateHitlagFrames(3, { version: "U" })).toBe(6); // floor(3/3)+5 = 6
    expect(calculateHitlagFrames(8, { version: "U" })).toBe(7); // floor(8/3)+5 = 7
    expect(calculateHitlagFrames(10, { version: "U" })).toBe(8); // floor(10/3)+5 = 8
    expect(calculateDIFrames(10)).toBe(8);
    expect(calculateHitlagFrames(16, { version: "U" })).toBe(10); // Falcon uair: floor(16/3)+5 = 10
  });

  it("calculates J version standard hitlag frames correctly (+4 bonus)", () => {
    // formula: floor(damage / 3) + 4
    expect(calculateHitlagFrames(10, { version: "J" })).toBe(7); // floor(10/3)+4 = 7
    expect(calculateHitlagFrames(16, { version: "J" })).toBe(9); // floor(16/3)+4 = 9
  });

  it("calculates crouch-cancel hitlag frames correctly", () => {
    // formula: floor((floor(dmg/3)*2 + bonus*2) / 3)
    // 10% on U version: floor((3*2 + 5*2) / 3) = floor(16/3) = 5
    expect(
      calculateHitlagFrames(10, { targetState: "crouching", version: "U" }),
    ).toBe(5);
  });

  it("calculates laying target hitlag frames correctly", () => {
    // formula: floor(ceil(dmg/2)/3) + bonus
    // 10% on U version: ceil(10/2) = 5 -> floor(5/3)+5 = 1+5 = 6
    expect(
      calculateHitlagFrames(10, { targetState: "laying", version: "U" }),
    ).toBe(6);
  });

  it("calculates electric attack hitlag frames with 1.5x multiplier", () => {
    // formula: floor(floor(damage / 3 + 5) * 1.5) on U version
    expect(calculateHitlagFrames(10, { isElectric: true, version: "U" })).toBe(
      Math.floor(8 * 1.5),
    ); // 12
    expect(calculateHitlagFrames(16, { isElectric: true, version: "U" })).toBe(
      Math.floor(10 * 1.5),
    ); // 15
  });

  it("verifies 2.1 units per stick input constant", () => {
    expect(DI_STICK_DISPLACEMENT_FACTOR).toBe(2.1);
    expect(80 * DI_STICK_DISPLACEMENT_FACTOR).toBe(168.0);
  });
});

describe("checkDIActivation", () => {
  it("triggers activation when stick leaves the deadzone box into active magnitude", () => {
    // was in deadzone (0,0), now at (80, 0) (magnitude 80 >= 53)
    expect(checkDIActivation(0, 0, 80, 0)).toBe(true);
    // was at (15, 10), now at (0, -70)
    expect(checkDIActivation(15, 10, 0, -70)).toBe(true);
    // was at (-20, 20), now at (-60, -60) (magnitude ~84.8 >= 53)
    expect(checkDIActivation(-20, 20, -60, -60)).toBe(true);
  });

  it("triggers activation when stick crosses opposite side across center", () => {
    // left (-80, 0) to right (80, 0)
    expect(checkDIActivation(-80, 0, 80, 0)).toBe(true);
    // down (0, -70) to up (0, 75)
    expect(checkDIActivation(0, -70, 0, 75)).toBe(true);
  });

  it("does not trigger when stick stays in the same active quadrant", () => {
    // held right (80, 0) -> (78, 2)
    expect(checkDIActivation(80, 0, 78, 2)).toBe(false);
    // held up (0, 80) -> (0, 75)
    expect(checkDIActivation(0, 80, 0, 75)).toBe(false);
  });

  it("does not trigger when magnitude is below 53", () => {
    // (0,0) -> (35, 0) (magnitude 35 < 53)
    expect(checkDIActivation(0, 0, 35, 0)).toBe(false);
    // (0,0) -> (35, 35) (magnitude 49.5 < 53)
    expect(checkDIActivation(0, 0, 35, 35)).toBe(false);
  });

  it("triggers on one axis alone while the other axis stays pinned outside its own band (real replay regression)", () => {
    // Per smash64.net's DI mechanics guide, the two axes are independent
    // "boxes" - leaving either one activates DI, even if the other axis
    // never returns to its own band. Real stick trace from a 260828205834
    // recording where the player held X hard-left the whole time but
    // flicked Y from up to down and back - previously missed entirely
    // because the old joint-deadzone check required X to also return to
    // center before Y's flip could register.
    // X held at -70 to -80 throughout (always outside its ±30 band);
    // Y flips from +20 (inside band) to -66 (outside) - Y-axis activation.
    expect(checkDIActivation(-80, 20, -73, -66)).toBe(true);
    // Y flips back from -20 (inside band) to +76 (outside) - Y-axis activation again.
    expect(checkDIActivation(-80, -20, -69, 76)).toBe(true);
  });

  it("does not trigger when an axis moves between two values that are both already outside its band on the same side", () => {
    // Y held solidly positive and outside its band the whole time (74 -> 77) -
    // wobbling in magnitude without crossing or leaving anything isn't DI.
    expect(checkDIActivation(-70, 74, -70, 77)).toBe(false);
  });
});

describe("classifyDICardinal", () => {
  it("classifies cardinal angles correctly", () => {
    expect(classifyDICardinal(0, 0)).toBe("neutral");
    expect(classifyDICardinal(100, 0)).toBe("right");
    expect(classifyDICardinal(-100, 0)).toBe("left");
    expect(classifyDICardinal(0, 100)).toBe("up");
    expect(classifyDICardinal(0, -100)).toBe("down");
    expect(classifyDICardinal(100, 100)).toBe("up-right");
    expect(classifyDICardinal(-100, 100)).toBe("up-left");
    expect(classifyDICardinal(-100, -100)).toBe("down-left");
    expect(classifyDICardinal(100, -100)).toBe("down-right");
  });
});

describe("classifyDIRelative", () => {
  it("classifies DI relative to opponent position correctly", () => {
    // Victim at x=1000, Attacker at x=1200 (on right)
    // Moving left (-100, 0) is AWAY
    expect(classifyDIRelative(-100, 0, 1000, 1200)).toBe("away");
    // Moving right (100, 0) is IN
    expect(classifyDIRelative(100, 0, 1000, 1200)).toBe("in");
    // Moving up-left (-100, 100) is UP-AWAY
    expect(classifyDIRelative(-100, 100, 1000, 1200)).toBe("up-away");
    // Moving up-right (100, 100) is UP-IN
    expect(classifyDIRelative(100, 100, 1000, 1200)).toBe("up-in");
  });
});

describe("calculateHitDI and extractAllHitsWithDI", () => {
  function makeMockReplay(opts?: {
    prevActionState?: number;
    hitActionState?: number;
    withDI?: boolean;
    stickX?: number;
    stickY?: number;
    zeroDisplacement?: boolean;
    knockbackStartFrame?: number;
    port0HitAtFrame?: number;
  }): Replay {
    const frames: Frame[] = [];
    const port0 = 0 as PortIndex;
    const port1 = 1 as PortIndex;
    const prevState = opts?.prevActionState ?? ActionStateId.Idle;
    const hitState = opts?.hitActionState ?? ActionStateId.DamageFlyHigh;
    const withDI = opts?.withDI ?? true;
    const customStickX = opts?.stickX ?? -80;
    const customStickY = opts?.stickY ?? 0;
    const kbStart = opts?.knockbackStartFrame ?? 18;
    const port0HitFrame = opts?.port0HitAtFrame;

    // Build 30 frames:
    // Frame 0-9: Victim on Port 1 is at (1000, 500) with 0% damage
    // Frame 10: Hit lands on Port 1: damage increases from 0% to 10% (DI window: 7 frames, 10 to 17)
    // Frame 10-12: Stick at (0, 0), pos (1000, 500)
    // Frame 13: Stick moves to (-80, 0) (triggers DI left), pos shifts to (832, 500)
    // Frame 17: Hitlag ends
    for (let f = 0; f < 30; f++) {
      const isHitlag = f >= 10 && f < kbStart;
      const dmg = f < 10 ? 0 : 10;
      const stickX = withDI && f >= 13 && f < kbStart ? customStickX : 0;
      const stickY = withDI && f >= 13 && f < kbStart ? customStickY : 0;
      const posX = withDI && f >= 13 && !opts?.zeroDisplacement ? 832 : 1000;
      const velX = f >= kbStart ? -20 : 0;

      const p0Hit = port0HitFrame !== undefined && f >= port0HitFrame;
      const p0Hitlag =
        port0HitFrame !== undefined &&
        f >= port0HitFrame &&
        f < port0HitFrame + 8;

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
              characterId: 0,
              actionStateId: p0Hitlag
                ? ActionStateId.DamageFlyHigh
                : ActionStateId.Idle,
              actionFrameCounter: p0Hitlag ? f - port0HitFrame! : f,
              positionX: 1200,
              positionY: 500,
              velocityX:
                port0HitFrame !== undefined && f >= port0HitFrame + 8 ? 20 : 0,
              velocityY: 0,
              damagePercent: p0Hit ? 12 : 0,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: true,
              hurtboxState: 0,
              hitstunCounter: p0Hitlag ? 20 : 0,
              comboHitCount: p0Hitlag ? 1 : 0,
              comboDamage: 0,
              facingDirection: -1,
            },
          },
          [port1]: {
            input: {
              frame: f,
              port: port1,
              buttons: 0,
              stickX,
              stickY,
            },
            state: {
              frame: f,
              port: port1,
              characterId: 1,
              actionStateId:
                f < 10 ? prevState : isHitlag ? hitState : ActionStateId.Idle,
              actionFrameCounter: isHitlag ? f - 10 : f,
              positionX: posX,
              positionY: 500,
              velocityX: velX,
              velocityY: 0,
              damagePercent: dmg,
              stocksRemaining: 4,
              jumpsRemaining: 0,
              grounded: false,
              hurtboxState: 0,
              hitstunCounter: isHitlag ? 20 : 0,
              comboHitCount: isHitlag ? 1 : 0,
              comboDamage: 0,
              facingDirection: 1,
            },
          },
        },
      });
    }

    return {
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
        playerNames: ["Mario", "Fox", "", ""],
        slotType: ["human", "human", "empty", "empty"],
      },
      matchSettings: {
        stageId: 2,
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
      matchEnd: { finalFrame: 29, endReason: "normal" },
      matchResult: { placements: [0, -1, -1, -1] },
    } as unknown as Replay;
  }

  it("calculates DI result accurately from hitlag sequence", () => {
    const replay = makeMockReplay();
    const hitDI = calculateHitDI(replay, 10, 1 as PortIndex, 0 as PortIndex);

    expect(hitDI).not.toBeNull();
    expect(hitDI?.damageDealt).toBe(10);
    expect(hitDI?.diWindowFrames).toBe(8);
    expect(hitDI?.inputCount).toBe(1);
    expect(hitDI?.startPos.x).toBe(1000);
    expect(hitDI?.endPos.x).toBe(832);
    expect(hitDI?.displacement.dx).toBe(-168);
    expect(hitDI?.theoreticalDisplacement?.dx).toBe(-168);
    expect(hitDI?.cardinal).toBe("left");
    expect(hitDI?.relative).toBe("away");
  });

  it("extracts all hits across replay", () => {
    const replay = makeMockReplay();
    const allHits = extractAllHitsWithDI(replay);

    expect(allHits).toHaveLength(1);
    expect(allHits[0]?.victimPort).toBe(1);
    expect(allHits[0]?.damageDealt).toBe(10);
    expect(allHits[0]?.inputCount).toBe(1);
  });

  it("ignores hits originating from throw or capture action states", () => {
    // Simulate victim in DamageThrown (0x0ba)
    const replay = makeMockReplay({ hitActionState: 0x0ba });
    const hitDI = calculateHitDI(replay, 10, 1 as PortIndex, 0 as PortIndex);
    expect(hitDI).toBeNull();
  });

  it("returns zero displacement and distance when no DI inputs occur", () => {
    const replay = makeMockReplay({ withDI: false });
    const hitDI = calculateHitDI(replay, 10, 1 as PortIndex, 0 as PortIndex);
    expect(hitDI).not.toBeNull();
    expect(hitDI?.inputCount).toBe(0);
    expect(hitDI?.displacement.dx).toBe(0);
    expect(hitDI?.displacement.dy).toBe(0);
    expect(hitDI?.displacement.distance).toBe(0);
    expect(hitDI?.cardinal).toBe("neutral");
  });

  it("derives intended direction from stick vector when displacement is constrained", () => {
    // Stick input down (X=0, Y=-80), but physical displacement is 0 (grounded)
    const replay = makeMockReplay({
      withDI: true,
      stickX: 0,
      stickY: -80,
      zeroDisplacement: true,
    });
    const hitDI = calculateHitDI(replay, 10, 1 as PortIndex, 0 as PortIndex);
    expect(hitDI).not.toBeNull();
    expect(hitDI?.inputCount).toBe(1);
    expect(hitDI?.cardinal).toBe("down");
    expect(hitDI?.relative).toBe("down");
  });

  it("applies crouch hitlag for CrouchIdle (0x01d) and standing hitlag for JumpAerialF (0x018)", () => {
    // Keep velocity 0 past the hitlag scan bound so diWindowFrames reflects expectedHitlag + 5.
    const crouchReplay = makeMockReplay({
      prevActionState: ActionStateId.CrouchIdle, // 0x01d -> expectedHitlag 5 (10% U)
      knockbackStartFrame: 30,
    });
    const aerialJumpReplay = makeMockReplay({
      prevActionState: ActionStateId.JumpAerialF, // 0x018 -> NOT crouch; expectedHitlag 8
      knockbackStartFrame: 30,
    });

    const crouchHit = calculateHitDI(
      crouchReplay,
      10,
      1 as PortIndex,
      0 as PortIndex,
    );
    const jumpHit = calculateHitDI(
      aerialJumpReplay,
      10,
      1 as PortIndex,
      0 as PortIndex,
    );

    expect(crouchHit).not.toBeNull();
    expect(jumpHit).not.toBeNull();
    // 5 + 5 = 10 for crouch vs 8 + 5 = 13 for non-crouch
    expect(crouchHit?.diWindowFrames).toBe(10);
    expect(jumpHit?.diWindowFrames).toBe(13);
  });

  it("applies laying hitlag for prone states like DownWaitD (0x045)", () => {
    const proneReplay = makeMockReplay({
      prevActionState: ActionStateId.DownWaitD, // 0x045 -> laying expectedHitlag 6 (10% U)
      knockbackStartFrame: 30,
    });
    const proneHit = calculateHitDI(
      proneReplay,
      10,
      1 as PortIndex,
      0 as PortIndex,
    );
    expect(proneHit).not.toBeNull();
    // 6 + 5 = 11 for laying vs 13 for standing
    expect(proneHit?.diWindowFrames).toBe(11);
  });

  it("applies 1.5x electric hitlag for DamageElec1/2 (0x031/0x032) and not DamageFlyRoll (0x037)", () => {
    const elec1Replay = makeMockReplay({
      hitActionState: ActionStateId.DamageElec1, // 0x031 -> electric (expectedHitlag 12)
      knockbackStartFrame: 30,
    });
    const elec2Replay = makeMockReplay({
      hitActionState: ActionStateId.DamageElec2, // 0x032 -> electric (expectedHitlag 12)
      knockbackStartFrame: 30,
    });
    const flyRollReplay = makeMockReplay({
      hitActionState: ActionStateId.DamageFlyRoll, // 0x037 -> NOT electric (expectedHitlag 8)
      knockbackStartFrame: 30,
    });

    const elec1Hit = calculateHitDI(
      elec1Replay,
      10,
      1 as PortIndex,
      0 as PortIndex,
    );
    const elec2Hit = calculateHitDI(
      elec2Replay,
      10,
      1 as PortIndex,
      0 as PortIndex,
    );
    const flyRollHit = calculateHitDI(
      flyRollReplay,
      10,
      1 as PortIndex,
      0 as PortIndex,
    );

    expect(elec1Hit?.isElectric).toBe(true);
    expect(elec1Hit?.diWindowFrames).toBe(17); // 12 + 5
    expect(elec2Hit?.isElectric).toBe(true);
    expect(elec2Hit?.diWindowFrames).toBe(17); // 12 + 5
    expect(flyRollHit?.isElectric).toBe(false);
    expect(flyRollHit?.diWindowFrames).toBe(13); // 8 + 5
  });

  it("extracts both ports' HitDIResult entries on a simultaneous same-frame trade", () => {
    const tradeReplay = makeMockReplay({ port0HitAtFrame: 10 });
    const allHits = extractAllHitsWithDI(tradeReplay);

    expect(allHits).toHaveLength(2);
    expect(allHits.map((h) => h.victimPort).sort()).toEqual([0, 1]);
    expect(allHits.every((h) => h.hitFrameIndex === 10)).toBe(true);
  });
  describe("input representation", () => {
    /** The mock replay re-labelled as a familyVersion 6 (raw input) file, with port 1's stick overridden per frame. */
    function makeRawReplay(
      sticks: Record<number, [number, number]>,
      extra?: Record<string, unknown>,
    ): Replay {
      const base = makeMockReplay({ withDI: false });
      const frames = base.frames.map((fr) => {
        const stick = sticks[fr.frame];
        const port1 = fr.ports[1 as PortIndex];
        if (!stick || !port1) return fr;
        return {
          ...fr,
          ports: {
            ...fr.ports,
            1: {
              ...port1,
              input: { ...port1.input, stickX: stick[0], stickY: stick[1] },
            },
          },
        };
      });
      return {
        ...base,
        header: { ...base.header, familyVersion: 6 },
        frames,
        ...extra,
      } as unknown as Replay;
    }

    it("clamps raw sticks to the game range for activations and cancellation inputs", () => {
      const replay = makeRawReplay({ 13: [110, 0], 15: [-60, 0] });
      const hit = calculateHitDI(replay, 10, 1 as PortIndex, 0 as PortIndex);
      expect(hit?.inputUnavailable).toBeNull();
      const activations = hit?.inputs.filter((i) => i.isActivation) ?? [];
      expect(activations.map((i) => i.stickX)).toEqual([80, -60]);
      expect(hit?.inputs.every((i) => Math.abs(i.stickX) <= 80)).toBe(true);
      expect(hit?.theoreticalDisplacement?.dx).toBeCloseTo((80 - 60) * 2.1);
    });

    it("halves the stick under the half-stick flag", () => {
      const replay = makeRawReplay(
        { 13: [100, 0] },
        { matchSettings: { backupErrorFlags: 0x02 } },
      );
      const hit = calculateHitDI(replay, 10, 1 as PortIndex, 0 as PortIndex);
      expect(hit?.inputs.map((i) => i.stickX).filter((x) => x !== 0)).toEqual([
        40,
      ]);
    });

    it("marks a CPU victim on raw frames as unavailable instead of no DI", () => {
      const replay = makeRawReplay(
        { 13: [100, 0] },
        {
          matchStart: {
            playerNames: ["", "", "", ""],
            slotType: ["human", "cpu", "empty", "empty"],
          },
        },
      );
      const hit = calculateHitDI(replay, 10, 1 as PortIndex, 0 as PortIndex);
      expect(hit?.inputUnavailable).toBe("cpu");
      expect(hit?.inputCount).toBe(0);
      expect(hit?.inputs).toEqual([]);
    });

    it("marks a victim with Remix D-pad settings as unavailable", () => {
      const css = new Array<number>(76).fill(0);
      css[16 * 4 + 1] = 2; // DpadControl, port 1
      const replay = makeRawReplay(
        { 13: [100, 0] },
        { remixSettings: { cssDebugMenu: css } },
      );
      const hit = calculateHitDI(replay, 10, 1 as PortIndex, 0 as PortIndex);
      expect(hit?.inputUnavailable).toBe("dpad");
      expect(hit?.inputCount).toBe(0);
    });

    it("keeps using processed values as-is on older files", () => {
      const replay = makeMockReplay();
      const hit = calculateHitDI(replay, 10, 1 as PortIndex, 0 as PortIndex);
      expect(hit?.inputUnavailable).toBeNull();
      expect(hit?.inputCount).toBe(1);
    });
  });
});
