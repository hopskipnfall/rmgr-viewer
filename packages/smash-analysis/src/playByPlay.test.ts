import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  ActionStateId,
  GoodName,
  getSeatedPorts,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";
import { describe, expect, it } from "vitest";
import { computeClassifiedSituations } from "./classifiedSituations.js";
import { readReplay } from "./comboMeter.js";
import {
  computeComboEscapeGaps,
  computeCombos,
  computeRollEscapeGaps,
} from "./combos.js";
import { assessDesync, DESYNC_MIN_FRAMES } from "./desyncHeuristic.js";
import { computeEdgeGuardEvents } from "./edgeGuard.js";
import { computeRawCountersForPort } from "./gameStats.js";
import { computeLedgeTrapEvents } from "./ledgeTrap.js";
import { findStockLossFrames } from "./matchTimeline.js";
import { computeNeutralHitEvents } from "./neutralHits.js";
import { analyzeMatch, type PlayEvent } from "./playByPlay.js";
import { DREAM_LAND_STAGE_ID } from "./stageGeometry.js";

const IDLE = 0x00a;
const CLIFF_CATCH = 0x054;

interface Fighter {
  readonly action?: number;
  readonly x?: number;
  readonly y?: number;
  readonly grounded?: boolean;
  readonly hitstun?: number;
  readonly damage?: number;
  readonly combo?: number;
  readonly stocks?: number;
}

/** `count` identical frames. */
function hold(
  count: number,
  a: Fighter,
  b: Fighter,
): (readonly [Fighter, Fighter])[] {
  return Array.from({ length: count }, () => [a, b] as const);
}

function makeReplay(
  script: (readonly [Fighter, Fighter])[],
  options: {
    stageId?: number;
    seated?: number;
    characters?: number[];
    /** -1 for a fighter who lost their last stock. */
    placements?: number[];
  } = {},
): Replay {
  const characters = options.characters ?? [1, 0, 0, 0];
  const seated = options.seated ?? 2;
  const state = (port: PortIndex, frame: number, f: Fighter) => ({
    frame,
    port,
    characterId: characters[port]!,
    actionStateId: f.action ?? IDLE,
    positionX: f.x ?? (port === 0 ? -200 : 200),
    positionY: f.y ?? 0,
    facingDirection: port === 0 ? 1 : -1,
    velocityX: 0,
    velocityY: 0,
    damagePercent: f.damage ?? 0,
    stocksRemaining: f.stocks ?? 3,
    jumpsRemaining: 1,
    grounded: f.grounded ?? true,
    hurtboxState: 0,
    hitstunCounter: f.hitstun ?? 0,
    actionFrameCounter: 0,
    comboHitCount: f.combo ?? 0,
    comboDamage: f.damage ?? 0,
  });
  return {
    header: { goodName: GoodName.SuperSmashBros_U },
    matchStart: {
      playerNames: ["A", "B", "", ""],
      slotType: [0, 1, 2, 3].map((p) => (p < seated ? "human" : "empty")),
    },
    matchSettings: {
      stageId: options.stageId ?? DREAM_LAND_STAGE_ID,
      characterId: characters,
      stockCountSetting: 3,
    },
    frames: script.map(([a, b], frame) => ({
      frame,
      ports: {
        0: { state: state(0, frame, a) },
        1: { state: state(1, frame, b) },
        // Ports with frame data are the seated ones.
        ...(seated > 2 ? { 2: { state: state(2, frame, b) } } : {}),
      },
      items: [],
    })),
    matchResult: options.placements ? { placements: options.placements } : null,
  } as unknown as Replay;
}

const hit = (damage: number, combo: number, extra: Fighter = {}): Fighter => ({
  action: ActionStateId.DamageAir1,
  hitstun: 10,
  damage,
  combo,
  grounded: false,
  ...extra,
});
const attack: Fighter = { action: ActionStateId.FSmash1 };
const offstage: Fighter = { x: 4000, y: -200, grounded: false };

function ofKind<K extends PlayEvent["kind"]>(replay: Replay, kind: K) {
  return analyzeMatch(replay).events.filter(
    (e): e is Extract<PlayEvent, { kind: K }> => e.kind === kind,
  );
}

/** Two hits, then the victim lands and stands. */
const twoHits = [
  ...hold(10, {}, {}),
  ...hold(5, attack, hit(10, 1)),
  ...hold(5, attack, hit(20, 2)),
  ...hold(60, {}, { damage: 20 }),
];

describe("analyzeMatch events", () => {
  it("reports a neutral hit", () => {
    expect(ofKind(makeReplay(twoHits), "neutral-hit")).toMatchObject([
      { startFrameIndex: 10, attackerPort: 0, victimPort: 1 },
    ]);
  });

  it("reports a combo", () => {
    expect(ofKind(makeReplay(twoHits), "combo")).toMatchObject([
      {
        startFrameIndex: 10,
        endFrameIndex: 19,
        attackerPort: 0,
        victimPort: 1,
        hitCount: 2,
        killed: false,
      },
    ]);
  });

  it("reports a gap the victim could have escaped in", () => {
    const replay = makeReplay([
      ...hold(10, {}, {}),
      ...hold(5, attack, hit(10, 1)),
      ...hold(4, {}, { damage: 10, action: ActionStateId.Fall }),
      ...hold(5, attack, hit(20, 1)),
      ...hold(60, {}, { damage: 20 }),
    ]);
    expect(ofKind(replay, "combo-gap")).toMatchObject([
      {
        source: "combo",
        startFrameIndex: 15,
        endFrameIndex: 18,
        actionableFrameCount: 4,
        attackerPort: 0,
        victimPort: 1,
      },
    ]);
  });

  const knockedOff = [
    ...hold(10, {}, {}),
    ...hold(5, attack, hit(50, 1, offstage)),
    ...hold(10, {}, { ...offstage, action: ActionStateId.Fall, damage: 50 }),
  ];

  it("reports one edge guard for a recovery, and the stock it cost", () => {
    const replay = makeReplay([
      ...knockedOff,
      ...hold(5, {}, { action: ActionStateId.DeadD, stocks: 2 }),
    ]);
    expect(ofKind(replay, "edge-guard")).toMatchObject([
      {
        startFrameIndex: 15,
        endFrameIndex: 25,
        recoveringPort: 1,
        edgeGuardingPort: 0,
        outcome: "recovery-failure",
        missedLedgeHog: false,
      },
    ]);
    expect(ofKind(replay, "stock-loss")).toMatchObject([
      { startFrameIndex: 25, port: 1, opponentPort: 0 },
    ]);
  });

  it("settles an edge guard that ends the match by who lost their last stock", () => {
    const outcome = (placements: number[]) =>
      ofKind(makeReplay(knockedOff, { placements }), "edge-guard")[0]?.outcome;
    expect(outcome([1, -1, 0, 0])).toBe("recovery-failure");
    expect(outcome([-1, 1, 0, 0])).toBe("recovery-success");
  });

  it("reports the stock that ends the match once", () => {
    const lost = { placements: [1, -1, 0, 0] };
    const last = [...hold(20, {}, { stocks: 0 })];
    const expected = [{ startFrameIndex: 19, port: 1, opponentPort: 0 }];
    expect(ofKind(makeReplay(last, lost), "stock-loss")).toMatchObject(
      expected,
    );
    expect(ofKind(makeReplay(last), "stock-loss")).toEqual([]);
    const counted = [
      ...hold(19, {}, { stocks: 0 }),
      ...hold(1, {}, { stocks: -1 }),
    ];
    expect(ofKind(makeReplay(counted, lost), "stock-loss")).toMatchObject(
      expected,
    );
    expect(ofKind(makeReplay(counted, lost), "stock-loss")).toHaveLength(1);
  });

  it("leaves an edge guard unresolved when the match ends some other way", () => {
    const [edgeGuard] = ofKind(makeReplay(knockedOff), "edge-guard");
    expect(edgeGuard?.outcome).toBe("unresolved");
    expect(edgeGuard).not.toHaveProperty("missedLedgeHog");
  });

  const onLedge = [
    ...hold(10, {}, {}),
    ...hold(10, {}, { action: CLIFF_CATCH, x: 2400, y: -100, grounded: false }),
  ];

  it("reports one ledge trap for a getup", () => {
    const replay = makeReplay([...onLedge, ...hold(40, {}, { x: 1500 })]);
    expect(ofKind(replay, "ledge-trap")).toMatchObject([
      {
        startFrameIndex: 10,
        endFrameIndex: 49,
        ledgePort: 1,
        trapPort: 0,
        outcome: "getup-success",
      },
    ]);
  });

  it("settles a ledge trap that ends the match by who lost their last stock", () => {
    const outcome = (placements: number[]) =>
      ofKind(makeReplay(onLedge, { placements }), "ledge-trap")[0]?.outcome;
    expect(outcome([1, -1, 0, 0])).toBe("getup-failure");
    expect(outcome([-1, 1, 0, 0])).toBe("getup-success");
  });

  it("leaves a ledge trap unresolved when the match ends some other way", () => {
    expect(ofKind(makeReplay(onLedge), "ledge-trap")).toMatchObject([
      { outcome: "unresolved", endFrameIndex: 19 },
    ]);
  });
});

describe("analyzeMatch support", () => {
  it("omits what needs Dream Land's ground on other stages", () => {
    const result = analyzeMatch(makeReplay(twoHits, { stageId: 0x00 }));
    expect(result.supported.neutralHits).toEqual({
      supported: false,
      reason: "stage",
    });
    expect(result.supported.combos).toEqual({ supported: true });
    expect(result.events.map((e) => e.kind)).toEqual(["combo"]);
    expect(result.stats?.[0]).toHaveProperty("killCombos");
    expect(result.stats?.[0]).not.toHaveProperty("openingsWon");
    expect(result.stats?.[0]).not.toHaveProperty("recoverySituations");
  });

  it("analyzes only 1v1 matches", () => {
    const result = analyzeMatch(makeReplay(twoHits, { seated: 3 }));
    expect(result.supported.stats).toEqual({
      supported: false,
      reason: "not-1v1",
    });
    expect(result.events).toEqual([]);
    expect(result).not.toHaveProperty("stats");
  });

  it("checks for desync only where the check was validated", () => {
    const long = hold(DESYNC_MIN_FRAMES, {}, {});
    const replay = (script: typeof long, gameFamily = "smash64") => {
      const made = makeReplay(script);
      return { ...made, header: { ...made.header, gameFamily } } as Replay;
    };
    expect(analyzeMatch(replay(long)).desync).toMatchObject({
      verdict: "good",
      frameCount: DESYNC_MIN_FRAMES,
    });
    const short = analyzeMatch(replay(long.slice(1)));
    expect(short.supported.desync).toEqual({
      supported: false,
      reason: "too-short",
    });
    expect(short).not.toHaveProperty("desync");
    expect(analyzeMatch(replay(long, "other")).supported.desync).toEqual({
      supported: false,
      reason: "game",
    });
  });

  it("says when neither fighter has recovery verdicts", () => {
    const result = analyzeMatch(
      makeReplay(twoHits, { characters: [0x34, 0x34, 0, 0] }),
    );
    expect(result.supported.recoveryVerdicts).toEqual({
      supported: false,
      reason: "fighter",
    });
  });
});

const replayDir = resolve(import.meta.dirname, "../../../public/replays");

describe("analyzeMatch on the bundled replays", () => {
  it("agrees with the functions it is built from and survives JSON", async () => {
    const totals: Partial<Record<PlayEvent["kind"], number>> = {};
    for (const name of readdirSync(replayDir)) {
      if (!name.endsWith(".rmgr")) continue;
      const replay = await readReplay(
        new Uint8Array(readFileSync(resolve(replayDir, name))),
      );
      const result = analyzeMatch(replay);
      expect(JSON.parse(JSON.stringify(result))).toStrictEqual(result);

      const starts = result.events.map((e) => e.startFrameIndex);
      expect(starts).toEqual([...starts].sort((a, b) => a - b));
      for (const e of result.events) {
        totals[e.kind] = (totals[e.kind] ?? 0) + 1;
      }
      const of = <K extends PlayEvent["kind"]>(kind: K) =>
        result.events.filter(
          (e): e is Extract<PlayEvent, { kind: K }> => e.kind === kind,
        );

      expect(
        of("neutral-hit").map((e) => [
          e.startFrameIndex,
          e.attackerPort,
          e.victimPort,
        ]),
      ).toEqual(
        computeNeutralHitEvents(replay).map((e) => [
          e.frameIndex,
          e.attackerPort,
          e.victimPort,
        ]),
      );

      expect(
        of("combo").map((e) => [
          e.startFrameIndex,
          e.endFrameIndex,
          e.attackerPort,
          e.hitCount,
          e.killed,
        ]),
      ).toEqual(
        computeCombos(replay).map((c) => [
          c.startFrameIndex,
          c.endFrameIndex,
          c.attackerPort,
          c.hitCount,
          c.killed,
        ]),
      );

      const edgeEvents = computeEdgeGuardEvents(replay);
      expect(
        of("edge-guard").flatMap((e) => [
          [e.startFrameIndex, e.recoveringPort, e.edgeGuardingPort],
          [e.endFrameIndex, e.recoveringPort, e.edgeGuardingPort],
        ]),
      ).toEqual(
        edgeEvents.map((e) => [
          e.frameIndex,
          e.recoveringPort,
          e.edgeGuardingPort,
        ]),
      );
      expect(of("edge-guard").map((e) => e.damageDealt)).toEqual(
        computeClassifiedSituations(replay).map((s) => s.damageDealtByGuarder),
      );

      expect(
        of("ledge-trap").flatMap((e) => [
          [e.startFrameIndex, e.ledgePort, e.trapPort],
          [e.endFrameIndex, e.ledgePort, e.trapPort],
        ]),
      ).toEqual(
        computeLedgeTrapEvents(replay).map((e) => [
          e.frameIndex,
          e.ledgePort,
          e.trapPort,
        ]),
      );

      const [first, second] = getSeatedPorts(replay) as [PortIndex, PortIndex];
      // The stock that ends the match is known only from the match result.
      const placements = replay.matchResult?.placements ?? [];
      expect(of("stock-loss").map((e) => [e.startFrameIndex, e.port])).toEqual([
        ...findStockLossFrames(replay, first, second).map((m) => [
          m.frameIndex,
          m.side === "perspective" ? first : second,
        ]),
        ...[first, second]
          .filter((port) => placements[port] === -1)
          .map((port) => [replay.frames.length - 1, port]),
      ]);

      const comboGaps = computeComboEscapeGaps(replay);
      expect(of("combo-gap")).toHaveLength(
        comboGaps.length +
          computeRollEscapeGaps(replay, undefined, comboGaps).length,
      );

      const assessment = assessDesync(replay);
      if (assessment.applicable) {
        const { applicable, ...expected } = assessment;
        expect(applicable).toBe(true);
        expect(result.desync).toEqual(expected);
      } else {
        expect(result).not.toHaveProperty("desync");
      }

      for (const port of [first, second]) {
        expect(result.stats?.[port]).toStrictEqual(
          computeRawCountersForPort(replay, port),
        );
      }
    }
    // Every kind appears somewhere in the bundled replays.
    expect(Object.keys(totals).sort()).toEqual([
      "combo",
      "combo-gap",
      "edge-guard",
      "ledge-trap",
      "neutral-hit",
      "stock-loss",
    ]);
  }, 120_000);
});
