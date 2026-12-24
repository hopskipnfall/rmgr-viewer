import { describe, expect, it } from "vitest";
import type { Replay } from "@hopskipnfall/rmgr";
import {
  analyseDesync,
  assessDesync,
  DESYNC_MIN_FRAMES,
  type DesyncEvents,
} from "./desyncHeuristic.js";

function events(over: Partial<DesyncEvents> = {}): DesyncEvents {
  return {
    n: 6000,
    grabs: [],
    moves: [],
    deaths: [],
    dmg: [],
    attacks: [],
    spawns: [],
    pos: [],
    ledgeW: null,
    ...over,
  };
}

/** Damage increases to alternating players every `gap` frames from `from` to `to`. */
function hits(from: number, to: number, gap = 100) {
  const out: DesyncEvents["dmg"] = [];
  for (let f = from, i = 0; f < to; f += gap, i++) out.push({ f, p: i % 2 });
  return out;
}

describe("analyseDesync", () => {
  it("is good for a match with steady interaction and normal deaths", () => {
    const r = analyseDesync(
      events({
        dmg: hits(100, 5900),
        deaths: [{ f: 3000, p: 0, pct: 95, opp: 20 }],
      }),
    );
    expect(r.verdict).toBe("good");
    expect(r.signals).toEqual([]);
  });

  it("flags a low-damage death in the quiet tail after the last interaction", () => {
    const r = analyseDesync(
      events({
        dmg: hits(100, 2000),
        deaths: [{ f: 4000, p: 0, pct: 3, opp: 20 }],
      }),
    );
    expect(r.verdict).toBe("desync");
    expect(r.signals).toContain("low_damage_death");
    // Region starts at the last hit of the last window holding >= 3 hits.
    expect(r.regionStart).toBeGreaterThan(1500);
    expect(r.regionStart).toBeLessThanOrEqual(1900);
    expect(r.firstFire).not.toBeNull();
  });

  it("ignores low-damage deaths that happen while the fighters were interacting", () => {
    const r = analyseDesync(
      events({
        dmg: hits(100, 5900),
        deaths: [{ f: 2000, p: 0, pct: 3, opp: 20 }],
      }),
    );
    expect(r.verdict).toBe("good");
  });

  it("flags a death while the opponent is dead or respawning", () => {
    const r = analyseDesync(
      events({
        dmg: hits(100, 2000),
        deaths: [{ f: 4000, p: 0, pct: 80, opp: 5 }],
      }),
    );
    expect(r.signals).toContain("unprovoked_death");
    expect(r.verdict).toBe("desync");
  });

  it("flags a low-damage death soon after the player's own respawn", () => {
    const r = analyseDesync(
      events({
        dmg: hits(100, 2000),
        spawns: [{ f: 3800, p: 0 }],
        deaths: [{ f: 4000, p: 0, pct: 5, opp: 20 }],
      }),
    );
    expect(r.signals).toContain("early_redeath");
  });

  it("flags both players dying close together with no hit between", () => {
    const r = analyseDesync(
      events({
        dmg: hits(100, 2000),
        deaths: [
          { f: 4000, p: 0, pct: 60, opp: 20 },
          { f: 4100, p: 1, pct: 60, opp: 20 },
        ],
      }),
    );
    expect(r.signals).toContain("double_death");
  });

  it("counts a drift run only as part of long_quiet_end, and only after an attack", () => {
    const pos: DesyncEvents["pos"] = [];
    for (let i = 0; i < 6; i++) {
      pos.push([3000 + i * 30, 0, 0, 2000 + i * 200, 0]);
    }
    const common = { dmg: hits(100, 2000), ledgeW: 1000, pos };
    const withAttack = analyseDesync(
      events({ ...common, attacks: [{ f: 3100, p: 0 }] }),
    );
    expect(withAttack.signals).toEqual(["long_quiet_end"]);
    const noAttack = analyseDesync(events(common));
    expect(noAttack.verdict).toBe("good");
  });

  it("treats a long quiet end with a low-percent death as a desync", () => {
    const r = analyseDesync(
      events({
        n: 9000,
        dmg: hits(100, 1500),
        deaths: [{ f: 5000, p: 0, pct: 30, opp: 20 }],
      }),
    );
    expect(r.signals).toContain("long_quiet_end");
    expect(r.verdict).toBe("desync");
  });

  it("flags a match-wide majority of low-damage deaths", () => {
    const r = analyseDesync(
      events({
        dmg: hits(100, 5900),
        deaths: [200, 1200, 2200, 3200].map((f, i) => ({
          f,
          p: i % 2,
          pct: 5,
          opp: 20,
        })),
      }),
    );
    expect(r.signals).toContain("low_death_share");
  });

  it("returns good with region start 0 when there is no event data", () => {
    expect(analyseDesync(events())).toEqual({
      verdict: "good",
      regionStart: 0,
      firstFire: null,
      signals: [],
    });
  });
});

describe("assessDesync gating", () => {
  const base = {
    header: {
      gameFamily: "smash64",
      goodName: "Nintendo All-Star! Dairantou Smash Brothers (J) [!]",
    },
    remixSettings: null,
    matchEnd: { endReason: "normal", finalFrame: 0 },
    matchSettings: undefined,
  };
  function fakeReplay(over: Record<string, unknown>, frameCount: number) {
    const frames = Array.from({ length: frameCount }, (_, i) => ({
      frame: i,
      ports: {
        0: { input: {}, state: undefined },
        1: { input: {}, state: undefined },
      },
    }));
    return { ...base, frames, ...over } as unknown as Replay;
  }
  function withSeats(r: Replay): Replay {
    // getSeatedPorts reads matchStart.
    return Object.assign(r, {
      matchStart: { playerNames: ["a", "b", "", ""], seatedPorts: [0, 1] },
    }) as Replay;
  }

  it("is not applicable below the minimum length", () => {
    const r = assessDesync(withSeats(fakeReplay({}, DESYNC_MIN_FRAMES - 1)));
    expect(r.applicable).toBe(false);
  });

  it("is not applicable to Smash Remix", () => {
    const r = assessDesync(
      withSeats(
        fakeReplay(
          { header: { gameFamily: "smash64", goodName: "SmashRemix2.0.1" } },
          DESYNC_MIN_FRAMES,
        ),
      ),
    );
    expect(r.applicable).toBe(false);
  });

  it("is not applicable to other game families", () => {
    const r = assessDesync(
      withSeats(
        fakeReplay(
          { header: { gameFamily: "", goodName: "x" } },
          DESYNC_MIN_FRAMES,
        ),
      ),
    );
    expect(r.applicable).toBe(false);
  });
});
