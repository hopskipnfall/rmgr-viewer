import { expect, it } from "vitest";
import type { GameSummary } from "../data/gameSummary";
import { createDefaultIdentity } from "../data/identity";
import {
  addNames,
  aliasForChoice,
  nameOptions,
  pendingSessions,
} from "./identity";
import { sessionsFor } from "./model";

function game(id: number, first: string, second: string): GameSummary {
  return {
    id: String(id),
    source: null,
    sourceName: "",
    recordedAt: new Date(id * 3000),
    frameCount: 60,
    stageId: 6,
    isComplete: true,
    ports: [
      { port: 0, playerName: first, characterId: 1, finalStocks: 2 },
      { port: 1, playerName: second, characterId: 2, finalStocks: 0 },
    ],
    statsByPort: {},
  };
}

it("keeps unresolved games between previous opponents at the end of the review list", () => {
  const games = [
    game(0, "Me", "Tom"),
    game(1, "Me", "Ned"),
    game(2, "Ada", "Lia"),
    game(3, "ada", "Lia"),
    { ...game(4, "Sol", "Sky"), manualPerspectivePort: "neither" as const },
    { ...game(5, "Al", "Lia"), lobbyNames: ["Al", "Lia", "Me"] },
    game(6, "Tom", "Ned"),
    game(7, "Ned", "Sol"),
  ];
  const identity = createDefaultIdentity("me");
  const pending = pendingSessions(sessionsFor(games, identity), identity);
  expect(pending.map(({ game, count }) => [game.id, count])).toEqual([
    ["3", 2],
    ["7", 1],
    ["6", 1],
  ]);
});

it("suggests five names before searching and preserves a selected result across queries", () => {
  const candidates = ["Ada", "Lia", "Ned", "Tom", "Sol", "Jo & Al"].map(
    (name, i) => ({ name, count: 10 - i }),
  );
  expect(
    nameOptions(candidates, new Set(), "").match(/type="checkbox"/g),
  ).toHaveLength(5);
  expect(nameOptions(candidates, new Set(), " JO ")).toContain("Jo &amp; Al");
  expect(nameOptions(candidates, new Set(["jo & al"]), "")).toContain(
    'data-player="Jo &amp; Al" checked',
  );
});

it("adds only selected aliases while keeping unrelated explicit negatives", () => {
  const previous = {
    displayName: "Me",
    aliases: new Set(["Me"]),
    notMe: new Set([" BRUNO ", "Ada"]),
  };
  const identity = addNames(previous, ["Bruno", "Casey"]);
  expect(identity.displayName).toBe("Me");
  expect([...identity.aliases]).toEqual(["Me", "Bruno", "Casey"]);
  expect([...identity.notMe!]).toEqual(["Ada"]);
  expect(addNames(createDefaultIdentity(), ["Bruno"]).notMe).toBeUndefined();
});

it("offers alias scope when adding a new name can identify the chosen player", () => {
  const unknown = createDefaultIdentity();
  const recorded = game(0, "Ada", " Nell ");
  expect(aliasForChoice(recorded, unknown, 1)).toBe("Nell");
  expect(aliasForChoice(recorded, createDefaultIdentity("Ada"), 1)).toBe("");
  expect(
    aliasForChoice({ ...recorded, manualPerspectivePort: 0 }, unknown, 1),
  ).toBe("");
  expect(
    aliasForChoice(
      { ...recorded, manualPerspectivePort: "neither" },
      unknown,
      1,
    ),
  ).toBe("");
  expect(aliasForChoice(game(1, "Nell", "NELL"), unknown, 1)).toBe("");
  expect(aliasForChoice(game(2, "Ada", "Player 2"), unknown, 1)).toBe("");
});
