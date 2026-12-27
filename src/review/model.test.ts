import { expect, it } from "vitest";
import { createDefaultIdentity } from "../data/identity";
import { createEmptyCounters } from "@hopskipnfall/rmgr-analysis/detectors";
import {
  serializeGameSummary,
  deserializeGameSummary,
  type GameSummary,
} from "../data/gameSummary";
import {
  chooseMatchup,
  format,
  formatLabel,
  history,
  periods,
  sessionsFor,
  totals,
  version,
} from "./model";
function game(index: number, mins: number, id = 41): GameSummary {
  return {
    id: String(index),
    source: null,
    sourceName: "",
    recordedAt: new Date(mins * 60000),
    frameCount: 3600,
    stageId: 6,
    isComplete: true,
    ports: [
      { port: 0, playerName: "George", characterId: id, finalStocks: 2 },
      { port: 1, playerName: "Harold", characterId: 50, finalStocks: 0 },
    ],
    statsByPort: {
      0: { ...createEmptyCounters(), openingsWon: index, openingsLost: 1 },
      1: createEmptyCounters(),
    },
  };
}
it("pools each session and excludes other versions before comparing sessions", () => {
  expect([41, 1, 55].map(version)).toEqual(["NTSC-J", "NTSC-U", "Remix"]);
  const sessions = sessionsFor(
    [game(1, 0), game(2, 300), game(3, 303), game(4, 309, 1)],
    createDefaultIdentity("George"),
  );
  expect(sessions.map((s) => s.entries.length)).toEqual([3, 1]);
  const [now, then] = periods(history(sessions, "41/50/Unknown"), 0);
  expect(totals(now, "Neutral")).toEqual({ count: 7, wins: 5, rate: 71 });
  expect(totals(then, "Neutral").rate).toBe(50);
});

it("keeps comparison windows disjoint and filters opponents before counting sessions", () => {
  const games = Array.from({ length: 12 }, (_, i) => game(i, i * 180));
  games[11]!.ports[1]!.playerName = "Another player";
  const groups = history(
    sessionsFor(games, createDefaultIdentity("George")),
    "41/50/Unknown",
    "Harold",
  );
  const [recent, prior] = periods(groups, 1);
  expect(recent.map((e) => e.game.id)).toEqual(["10", "9", "8", "7", "6"]);
  expect(prior.map((e) => e.game.id)).toEqual(["5", "4", "3", "2", "1"]);
  expect(periods(groups, 2)[1]).toHaveLength(10);
});

it("keeps game numbers when the player sits out a rotating lobby game", () => {
  const games = [game(1, 0), game(2, 3), game(3, 5)];
  for (const g of games) g.lobbyNames = ["George", "Harold", "Taylor"];
  games[1]!.ports[0]!.playerName = "Taylor";
  games[2]!.ports.reverse();
  const sessions = sessionsFor(games, createDefaultIdentity("George"));
  expect(sessions).toHaveLength(1);
  expect(sessions[0]!.entries.map((e) => e.number)).toEqual([1, 3]);
  expect(totals(sessions[0]!.entries, "Edge guard").rate).toBeNull();
});

it("keeps the J ROM label after a reload and separates U fighters on J settings", () => {
  const native = game(1, 0, 6);
  native.ports[1]!.characterId = 2;
  native.romRegion = "J";
  native.rules = "J";
  const cached = deserializeGameSummary(serializeGameSummary(native));
  const mixed = {
    ...cached,
    id: "2",
    recordedAt: new Date(180000),
    romRegion: undefined,
  };
  expect(format(cached)).toBe("J");
  expect(format(mixed)).toBe("Other");
  const [session] = sessionsFor(
    [cached, mixed],
    createDefaultIdentity("George"),
  );
  expect(new Set(session!.entries.map((e) => e.pair)).size).toBe(2);
});

it("keeps earlier stats and unprocessed games out of current comparisons", () => {
  const [session] = sessionsFor(
    [
      game(1, 0),
      { ...game(2, 2), analysisVersion: 10 },
      { ...game(3, 4), analysisVersion: -1 },
    ],
    createDefaultIdentity("George"),
  );
  expect(new Set(session!.entries.map((e) => e.pair)).size).toBe(3);
  expect(history([session!], session!.entries[0]!.pair)).toEqual([
    [session!.entries[0]],
  ]);
});

it("chooses a recorded matchup by preservation, format, then recency", () => {
  const current = { ...game(1, 0), rules: "J" as const };
  const sameMatchup = { ...game(2, 1, 6), rules: "J" as const };
  const sameFighters = { ...game(3, 2, 6), rules: "U" as const };
  const differentOpponent = { ...game(4, 3, 6), rules: "J" as const };
  differentOpponent.ports[1]!.characterId = 10;
  const staleStats = {
    ...game(5, 4, 6),
    rules: "J" as const,
    analysisVersion: -1,
  };
  const [session] = sessionsFor(
    [current, sameMatchup, sameFighters, differentOpponent, staleStats],
    createDefaultIdentity("George"),
  );
  const [initial, preferred, same, different, stale] = session!.entries;
  expect(chooseMatchup(session!.entries, initial!, "me", 6)).toBe(preferred);
  expect(chooseMatchup([same!, different!], initial!, "me", 6)).toBe(same);
  expect(chooseMatchup([stale!, different!], initial!, "me", 6)).toBe(stale);
  expect(chooseMatchup([different!], initial!, "me", 6)).toBe(different);
  expect(chooseMatchup(session!.entries, initial!, "opp", 10)).toBe(initial);
  expect(chooseMatchup(session!.entries, same!, "opp", 10)).toBe(different);
});

it("labels rules and stats variants for identical character IDs", () => {
  const [session] = sessionsFor(
    [
      { ...game(1, 0, 6), rules: "J" },
      { ...game(2, 1, 6), rules: "J", romRegion: "J" },
      { ...game(3, 2, 6), rules: "U", analysisVersion: 10 },
      { ...game(4, 3, 6), rules: "Other", analysisVersion: -1 },
    ],
    createDefaultIdentity("George"),
  );
  expect(session!.entries.map(formatLabel)).toEqual([
    "J rules",
    "J rules · J ROM",
    "U rules · Stats v10",
    "Other rules · Not analyzed",
  ]);
});
