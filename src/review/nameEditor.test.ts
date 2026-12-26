import { expect, it } from "vitest";
import type { GameSummary } from "../data/gameSummary";
import { createDefaultIdentity } from "../data/identity";
import { NameResolver, mergeName } from "../data/playerNames";
import { sessionsFor } from "./model";
import { checkCollisions, editSessionNames, sessionFields } from "./nameEditor";

const empty = { aliases: {}, overrides: {} };
function make(id: number, first: string, second: string): GameSummary {
  return {
    id: String(id),
    source: null,
    sourceName: "",
    recordedAt: new Date(id * 3000),
    frameCount: 60,
    stageId: 6,
    isComplete: true,
    statsByPort: {},
    ports: [
      { port: 0, playerName: first, characterId: 1, finalStocks: 2 },
      { port: 1, playerName: second, characterId: 2, finalStocks: 0 },
    ],
    lobbyNames: [first, second],
  };
}

it("renames the same participant across port swaps and games they sat out, then restores the recording", () => {
  const games = [
    make(1, "Me", "Guest"),
    make(2, "guest", "Me"),
    make(3, "Me", "Alice"),
  ];
  games[0]!.lobbyNames!.push("Alice");
  games[1]!.lobbyNames!.push("Alice");
  games[2]!.lobbyNames!.push("Guest");
  const fields = sessionFields(games, empty);
  expect(fields).toHaveLength(3);
  const guest = fields.find((f) => f.recorded === "Guest")!;
  const names = editSessionNames(empty, new Map([[guest, "Nue"]]));
  const resolver = new NameResolver(names);
  games.forEach((g) => resolver.apply(g));
  expect(games.map((g) => g.ports.map((p) => p.playerName))).toEqual([
    ["Me", "Nue"],
    ["Nue", "Me"],
    ["Me", "Alice"],
  ]);
  expect(games[2]!.lobbyNames).toEqual(["Me", "Alice", "Nue"]);
  const saved = sessionFields(games, names).filter((f) => f.changed);
  expect(saved).toHaveLength(1);
  expect(editSessionNames(names, new Map([[saved[0]!, null]]))).toEqual(empty);
});

it("keeps session IDs and notes separate when two opponents turn out to be the same person", () => {
  const games = [make(1, "Me", "OldTag"), make(2, "Me", "NewTag")];
  const me = createDefaultIdentity("Me");
  const ids = () => sessionsFor(games, me).map((s) => s.group.id);
  const before = ids();
  expect(before).toHaveLength(2);
  const resolver = new NameResolver(mergeName(empty, "OldTag", "NewTag"));
  games.forEach((g) => resolver.apply(g));
  expect(ids()).toEqual(before);
  expect(sessionsFor(games, me).map((s) => s.group.opponentName)).toEqual([
    "NewTag",
    "NewTag",
  ]);
});

it("keeps duplicate tags separate and rejects a merge between opponents", () => {
  const games = [make(1, "Sam", "Sam"), make(2, "Sam", "Lia")];
  const rows = sessionFields(games, empty);
  expect(rows.filter((f) => f.recorded === "Sam")).toHaveLength(3);
  expect(
    editSessionNames(empty, new Map([[rows[0]!, "Guest"]])).overrides,
  ).toEqual({ "1": { 0: "Guest" } });
  expect(() => checkCollisions(games, mergeName(empty, "Lia", "Sam"))).toThrow(
    /same game/,
  );
});
