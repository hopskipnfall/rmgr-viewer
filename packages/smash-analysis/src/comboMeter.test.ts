import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  GoodName,
  getSeatedPorts,
  parseReplay,
  type Frame,
  type PortIndex,
  type Replay,
  type StateFrame,
} from "@hopskipnfall/rmgr";
import { improveComboMeter } from "./comboMeter.js";

interface Step {
  state: number;
  /** Recorded count and damage. */
  hits?: number;
  damage?: number;
  hitstun?: number;
  actionFrame?: number;
}

function replayOf(
  steps: Step[],
  goodName: string = GoodName.SuperSmashBros_U,
): Replay {
  const frames = steps.map(
    (s, frame) =>
      ({
        frame,
        ports: {
          0: {
            state: {
              actionStateId: s.state,
              comboHitCount: s.hits ?? 0,
              comboDamage: s.damage ?? (s.hits ?? 0) * 10,
              hitstunCounter: s.hitstun ?? 0,
              actionFrameCounter: s.actionFrame ?? 0,
              damagePercent: 0,
            },
          },
        },
      }) as unknown as Frame,
  );
  return { header: { goodName }, frames } as unknown as Replay;
}

const totals = (replay: Replay, port: PortIndex = 0) =>
  replay.frames.map((f) => {
    const s = f.ports[port]?.state;
    return [s?.comboHitCount ?? 0, s?.comboDamage ?? 0];
  });
const hits = (steps: Step[]) =>
  totals(improveComboMeter(replayOf(steps))).map(([n]) => n);

const DAMAGED = 0x34;
const WALL_BOUNCE = 0x38;
const WAIT = 0x0a;
const GRABBED = 0xab;
const THROWN = 0xb9;
const TECH_ROLL = 0x49;
const TECH_IN_PLACE = 0x51;

describe("improveComboMeter", () => {
  it("carries a combo through a wall bounce", () => {
    const replay = improveComboMeter(
      replayOf([
        { state: DAMAGED, hitstun: 20, hits: 2, damage: 25 },
        { state: WALL_BOUNCE, hitstun: 15 },
        { state: WALL_BOUNCE, hitstun: 14 },
        { state: DAMAGED, hitstun: 30, hits: 1, damage: 12 },
        { state: WAIT },
      ]),
    );
    expect(totals(replay)).toEqual([
      [2, 25],
      [2, 25],
      [2, 25],
      [3, 37],
      [0, 0],
    ]);
  });

  it("carries a combo through a grab and its throw", () => {
    expect(
      hits([
        { state: DAMAGED, hitstun: 9, hits: 1 },
        { state: GRABBED },
        { state: THROWN },
        { state: DAMAGED, hitstun: 30, hits: 1 },
      ]),
    ).toEqual([1, 1, 1, 2]);
  });

  it("carries a combo through a tech, unless the tech is over when the hit lands", () => {
    const techThenHit = (state: number, actionFrame: number) =>
      hits([
        { state: DAMAGED, hitstun: 20, hits: 1 },
        { state, actionFrame: 0 },
        { state, actionFrame },
        { state: DAMAGED, hitstun: 30, hits: 1, damage: 7 },
      ]);
    expect(techThenHit(TECH_ROLL, 38)).toEqual([1, 1, 1, 2]);
    expect(techThenHit(TECH_ROLL, 39)).toEqual([1, 1, 1, 1]);
    expect(techThenHit(TECH_IN_PLACE, 24)).toEqual([1, 1, 1, 2]);
    expect(techThenHit(TECH_IN_PLACE, 25)).toEqual([1, 1, 1, 1]);
  });

  it("starts over when hitstun runs out as a grab or a hit lands", () => {
    expect(
      hits([
        { state: DAMAGED, hitstun: 1, hits: 3 },
        { state: GRABBED },
        { state: THROWN },
        { state: DAMAGED, hitstun: 30, hits: 1 },
      ]),
    ).toEqual([3, 0, 0, 1]);
    expect(
      hits([
        { state: WALL_BOUNCE, hitstun: 2, hits: 0 },
        { state: DAMAGED, hitstun: 1, hits: 2 },
        { state: DAMAGED, hitstun: 30, hits: 1 },
      ]),
    ).toEqual([0, 2, 1]);
  });

  it("ignores hitstun left over outside damage states", () => {
    expect(
      hits([
        { state: DAMAGED, hitstun: 5, hits: 1 },
        { state: WAIT, hitstun: 5 },
        { state: DAMAGED, hitstun: 9, hits: 1 },
      ]),
    ).toEqual([1, 0, 1]);
  });

  it("keeps counting wherever the game itself did", () => {
    expect(
      hits([
        { state: DAMAGED, hitstun: 5, hits: 1 },
        { state: GRABBED },
        { state: DAMAGED, hitstun: 9, hits: 1 },
        { state: WAIT, hits: 1 },
        { state: WAIT },
      ]),
    ).toEqual([1, 1, 2, 2, 0]);
  });

  it("returns Smash Remix recordings untouched", () => {
    const replay = replayOf(
      [{ state: DAMAGED, hitstun: 5, hits: 1 }, { state: GRABBED }],
      GoodName.SmashRemix2_0_1,
    );
    expect(improveComboMeter(replay)).toBe(replay);
  });
});

/** Rewrites a recording's counts to what the original game would have shown. */
function withOriginalMeter(replay: Replay): Replay {
  const counting = (s: StateFrame) =>
    s.actionStateId >= 0x25 && s.actionStateId <= 0x37 && s.hitstunCounter > 0;
  const seated = getSeatedPorts(replay);
  const prev = new Map<number, StateFrame>();
  const own = new Map<number, [number, number]>();
  const frames = replay.frames.map((frame) => {
    const ports: Record<number, unknown> = { ...frame.ports };
    for (const port of seated) {
      const portFrame = frame.ports[port];
      const s = portFrame?.state;
      if (!portFrame || !s) {
        prev.delete(port);
        own.delete(port);
        continue;
      }
      const p = prev.get(port);
      // One hit straight after another single hit shows as a new damage total.
      const goesOn =
        p !== undefined &&
        (s.comboHitCount > p.comboHitCount ||
          (s.comboHitCount === p.comboHitCount &&
            s.comboDamage === p.comboDamage));
      const landed = s.comboHitCount - (goesOn ? p.comboHitCount : 0);
      const dealt = s.comboDamage - (goesOn ? p.comboDamage : 0);
      const kept =
        goesOn &&
        counting(p) &&
        (landed > 0 ? p.hitstunCounter > 1 : counting(s));
      const [n, d] = (kept && own.get(port)) || [0, 0];
      const now: [number, number] = [n + landed, d + dealt];
      prev.set(port, s);
      own.set(port, now);
      ports[port] = {
        ...portFrame,
        state: { ...s, comboHitCount: now[0], comboDamage: now[1] },
      };
    }
    return { ...frame, ports } as Frame;
  });
  return {
    ...replay,
    header: { ...replay.header, goodName: GoodName.SuperSmashBros_U },
    frames,
  };
}

describe("improveComboMeter on Smash Remix recordings stripped of their meter", () => {
  it("gets back the count Smash Remix recorded for every hit", async () => {
    const dir = resolve(import.meta.dirname, "../../../public/replays");
    let landed = 0;
    let strippedWrong = 0;
    const wrong: string[] = [];
    for (const name of readdirSync(dir).filter((f) => f.endsWith(".rmgr"))) {
      const recorded = await parseReplay(
        new Uint8Array(readFileSync(resolve(dir, name))),
      );
      const original = withOriginalMeter(recorded);
      const improved = improveComboMeter(original);
      for (const port of getSeatedPorts(recorded)) {
        const expected = totals(recorded, port);
        const before = totals(original, port);
        const after = totals(improved, port);
        expected.forEach(([n = 0, damage], i) => {
          if (n <= (expected[i - 1]?.[0] ?? 0)) return;
          landed++;
          if (before[i]?.[0] !== n) strippedWrong++;
          if (after[i]?.[0] !== n || after[i]?.[1] !== damage) {
            wrong.push(`${name} port ${port} frame ${i}`);
          }
        });
      }
    }
    expect(landed).toBeGreaterThan(1000);
    expect(strippedWrong).toBeGreaterThan(20);
    expect(wrong).toEqual([]);
  }, 60_000);
});
