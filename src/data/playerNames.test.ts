import { describe, expect, it } from "vitest";
import type { GameSummary } from "./gameSummary.js";
import { resolveIdentity, type Identity } from "./identity.js";
import {
  mergeName,
  NameResolver,
  parsePlayerNames,
  recordedLobby,
} from "./playerNames.js";

const empty = { aliases: {}, overrides: {} };

function game(id = "g1"): GameSummary {
  return {
    id,
    sourceName: `${id}.rmgr`,
    recordedAt: new Date(0),
    stageId: 6,
    frameCount: 300,
    isComplete: true,
    ports: [
      { port: 0, playerName: "JANE64", characterId: 2, finalStocks: 1 },
      { port: 3, playerName: "Other", characterId: 3, finalStocks: 0 },
    ],
    lobbyNames: ["Jane64", "Spectator", "Other"],
    statsByPort: {},
    source: null,
  };
}

describe("player name settings", () => {
  it("parses and flattens alias chains while preserving recorded spellings", () => {
    expect(
      parsePlayerNames({
        aliases: { Jane64: "JaneTag", JANETAG: "Jane" },
        overrides: { g1: { 0: " Sam ", "lobby:1": "Jo" } },
      }),
    ).toEqual({
      aliases: { Jane64: "Jane", JANETAG: "Jane" },
      overrides: { g1: { 0: "Sam", "lobby:1": "Jo" } },
    });
  });

  it.each([
    null,
    [],
    { aliases: [], overrides: {} },
    { aliases: { Tag: 1 }, overrides: {} },
    { aliases: { Tag: "Jane", tag: "Other" }, overrides: {} },
    { aliases: { First: "Second", Second: "First" }, overrides: {} },
    { aliases: {}, overrides: { g1: { 4: "Jane" } } },
    { aliases: {}, overrides: { g1: { "lobby:4": "Jane" } } },
    { aliases: {}, overrides: { g1: { 0: "CPU" } } },
  ])("rejects malformed settings (%j)", (value) => {
    expect(() => parsePlayerNames(value)).toThrow();
  });

  it("merges an existing canonical name and supports a casing correction", () => {
    const original = {
      aliases: { Jane64: "Jane" },
      overrides: { g1: { 0: "Jo" } },
    };
    const merged = mergeName(original, " jane ", "June");
    expect(merged).toEqual({
      aliases: { Jane64: "June", jane: "June" },
      overrides: original.overrides,
    });
    expect(original.aliases).toEqual({ Jane64: "Jane" });
    const recased = mergeName(merged, "JUNE", "june");
    expect(new NameResolver(recased).resolve("June")).toBe("june");
    expect(new NameResolver(recased).resolve("jane64")).toBe("june");
  });

  it("rejects an alias merge that creates a cycle or uses a placeholder", () => {
    const names = { aliases: { Jane64: "Jane" }, overrides: {} };
    expect(() => mergeName(names, "JANE", "jane64")).toThrow(/cycle/);
    expect(() => mergeName(names, "P1", "Jane")).toThrow();
    expect(() => mergeName(names, "Jane", " ")).toThrow();
    expect(() => mergeName(names, "Jane", "Bad\u0000Name")).toThrow();
  });
});

describe("NameResolver", () => {
  it("applies game-specific overrides before aliases to the matching seats and lobby entries", () => {
    const resolver = new NameResolver({
      aliases: { Jane64: "Jane", Sammy: "Sam", Spectator: "Jo" },
      overrides: { g1: { 0: "Sammy", "lobby:1": "Guest" } },
    });
    const corrected = game();
    const other = game("g2");
    resolver.apply(corrected);
    resolver.apply(other);

    expect(corrected.ports.map((port) => port.playerName)).toEqual([
      "Sam",
      "Other",
    ]);
    expect(corrected.lobbyNames).toEqual(["Sam", "Guest", "Other"]);
    expect(other.ports.map((port) => port.playerName)).toEqual([
      "Jane",
      "Other",
    ]);
    expect(other.lobbyNames).toEqual(["Jane", "Jo", "Other"]);
    expect(resolver.original(corrected, 0)).toBe("JANE64");
    expect(recordedLobby(corrected)).toEqual(["Jane64", "Spectator", "Other"]);
    expect(resolver.resolve("jAnE")).toBe("Jane");
  });

  it("avoids ambiguous lobby guesses when multiple players share a recorded name", () => {
    const summary = game();
    summary.lobbyNames = ["Jane64", "Jane64", "Other"];
    const resolver = new NameResolver({
      aliases: {},
      overrides: { g1: { 0: "Sam" } },
    });
    resolver.apply(summary);
    expect(summary.ports[0]?.playerName).toBe("Sam");
    expect(summary.lobbyNames).toEqual(["Jane64", "Jane64", "Other"]);
  });

  it("keeps cached raw summaries intact and remaps across resolver instances and rescans", () => {
    const cache = game();
    const summary = { ...cache };
    const resolver = new NameResolver({
      aliases: { Jane64: "Jane" },
      overrides: {},
    });
    resolver.apply(summary);
    resolver.apply(summary);
    expect(summary.ports[0]?.playerName).toBe("Jane");
    expect(cache.ports[0]?.playerName).toBe("JANE64");
    expect(cache.lobbyNames?.[0]).toBe("Jane64");

    const reset = new NameResolver(empty);
    reset.apply(summary);
    expect(summary.ports[0]?.playerName).toBe("JANE64");
    expect(summary.lobbyNames?.[0]).toBe("Jane64");

    resolver.apply(summary);
    const fresh = game();
    fresh.ports[0]!.playerName = "New tag";
    fresh.lobbyNames = ["New tag", "Other"];
    Object.assign(summary, fresh);
    resolver.apply(summary);
    expect(resolver.original(summary, 0)).toBe("New tag");
    expect(summary.ports[0]?.playerName).toBe("New tag");
    expect(recordedLobby(summary)).toEqual(["New tag", "Other"]);
  });

  it("uses the recorded seats as the lobby fallback for older summaries", () => {
    const summary = game();
    summary.lobbyNames = undefined;
    summary.ports[1]!.playerName = "";
    new NameResolver({ aliases: { Jane64: "Jane" }, overrides: {} }).apply(
      summary,
    );
    expect(recordedLobby(summary)).toEqual(["JANE64", "P4"]);
    expect(summary.lobbyNames).toBeUndefined();
  });

  it("projects alias and exclusion sets for identity matching without changing the profile", () => {
    const profile: Identity = {
      displayName: "Jane64",
      aliases: new Set(["jAnE64", "Old tag"]),
      notMe: new Set(["SomeoneElse"]),
    };
    const resolver = new NameResolver({
      aliases: { Jane64: "Jane", "Old tag": "Jane", SomeoneElse: "Other" },
      overrides: {},
    });
    const summary = game();
    resolver.apply(summary);
    const projected = resolver.identity(profile);
    expect(projected).toEqual({
      displayName: "Jane64",
      aliases: new Set(["Jane"]),
      notMe: new Set(["Other"]),
    });
    expect(resolveIdentity(summary, projected)).toEqual({
      kind: "me",
      port: 0,
    });
    expect(profile.aliases).toEqual(new Set(["jAnE64", "Old tag"]));
  });
});
