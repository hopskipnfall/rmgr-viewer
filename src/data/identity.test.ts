import { describe, it, expect } from "vitest";
import {
  createDefaultIdentity,
  matchesAlias,
  resolveIdentity,
  resolvePerspectivePort,
  resolveOpponentPort,
  sessionCorrections,
  extractAllPlayerNames,
  type Identity,
  type Perspective,
} from "./identity.js";
import type { GameSummary } from "./gameSummary.js";
import type { RawCounters } from "@hopskipnfall/rmgr-analysis";

function dummyCounters(): RawCounters {
  return {
    recoverySituations: 0,
    recoverySuccesses: 0,
    edgeGuardEffectivenessSum: 0,
    edgeGuardEffectivenessCount: 0,
    ledgeGetupSituations: 0,
    ledgeGetupSuccesses: 0,
    ledgeTrapSituations: 0,
    ledgeTrapSuccesses: 0,
    angelAvoidSituations: 0,
    angelAvoidSuccesses: 0,
    neutralHitsLanded: 0,
    stocksTaken: 0,
  };
}

function createDummySummary(
  id: string,
  ports: { port: 0 | 1 | 2 | 3; playerName: string; characterId: number }[],
  stageId = 6,
  manualPerspectivePort: Perspective | null = null,
): GameSummary {
  return {
    id,
    sourceName: `${id}.rmgr`,
    recordedAt: new Date(2026, 7, 25),
    stageId,
    frameCount: 5000,
    isComplete: true,
    ports: ports.map((p) => ({
      port: p.port,
      playerName: p.playerName,
      characterId: p.characterId,
      finalStocks: 4,
    })),
    statsByPort: Object.fromEntries(
      ports.map(({ port }) => [port, dummyCounters()]),
    ),
    manualPerspectivePort,
    source: null,
  };
}

function duel(id: string, first: string, second: string): GameSummary {
  return createDummySummary(id, [
    { port: 0, playerName: first, characterId: 2 },
    { port: 1, playerName: second, characterId: 7 },
  ]);
}

describe("identity module", () => {
  it("matches aliases case-insensitively and trimmed", () => {
    const id: Identity = {
      displayName: "Me",
      aliases: new Set(["Marcela", "FalconMain"]),
    };
    expect(matchesAlias("Marcela", id)).toBe(true);
    expect(matchesAlias("marcela", id)).toBe(true);
    expect(matchesAlias("  MARCELA  ", id)).toBe(true);
    expect(matchesAlias("FalconMain", id)).toBe(true);
    expect(matchesAlias("Penelope", id)).toBe(false);
    expect(matchesAlias("", id)).toBe(false);
  });

  it("resolves perspective based on manual override first", () => {
    const id = createDefaultIdentity("Marcela");
    id.aliases.add("Marcela");

    const summary = createDummySummary(
      "g1",
      [
        { port: 0, playerName: "Marcela", characterId: 2 },
        { port: 1, playerName: "Penelope", characterId: 7 },
      ],
      6,
      1, // Manual override to port 1
    );

    expect(resolvePerspectivePort(summary, id)).toBe(1);
  });

  it("resolves perspective based on unique alias match", () => {
    const id = createDefaultIdentity("Marcela");
    id.aliases.add("Marcela");

    const summary = createDummySummary("g1", [
      { port: 0, playerName: "Penelope", characterId: 7 },
      { port: 1, playerName: "Marcela", characterId: 2 },
    ]);

    expect(resolvePerspectivePort(summary, id)).toBe(1);
    expect(resolveOpponentPort(summary, 1)).toBe(0);
  });

  it("returns null (ambiguous) when multiple ports match alias", () => {
    const id = createDefaultIdentity("Marcela");
    id.aliases.add("Marcela");
    id.aliases.add("Player");

    const summary = createDummySummary("g1", [
      { port: 0, playerName: "Marcela", characterId: 2 },
      { port: 1, playerName: "Player", characterId: 7 },
    ]);

    expect(resolvePerspectivePort(summary, id)).toBe(null);
  });

  it("returns null (ambiguous) when no port matches alias or offline", () => {
    const id = createDefaultIdentity("Marcela");
    id.aliases.add("Marcela");

    const summary = createDummySummary("g1", [
      { port: 0, playerName: "", characterId: 2 },
      { port: 1, playerName: "", characterId: 7 },
    ]);

    expect(resolvePerspectivePort(summary, id)).toBe(null);
  });

  it("honors a manual Neither even when an alias is seated", () => {
    const game = {
      ...duel("g1", "Marcela", "Penelope"),
      manualPerspectivePort: "neither" as const,
    };
    const identity = createDefaultIdentity("Marcela");
    expect(resolveIdentity(game, identity)).toEqual({ kind: "neither" });
    expect(resolvePerspectivePort(game, identity)).toBeNull();
  });

  it("requires explicit negative evidence for both names, with positive evidence taking precedence", () => {
    const game = duel("g1", "Marcela", "Penelope");
    const identity: Identity = {
      ...createDefaultIdentity(),
      notMe: new Set([" marcela "]),
    };
    expect(resolveIdentity(game, identity)).toEqual({ kind: "unknown" });
    identity.notMe!.add("PENELOPE");
    expect(resolveIdentity(game, identity)).toEqual({ kind: "neither" });
    identity.aliases.add("Penelope");
    expect(resolveIdentity(game, identity)).toEqual({ kind: "me", port: 1 });
    identity.aliases.add("Marcela");
    expect(resolveIdentity(game, identity)).toEqual({ kind: "unknown" });
  });

  it("requires an unambiguous lobby alias and two usable seated names to infer sitting out", () => {
    const game = {
      ...duel("g1", "Penelope", "FoxMaster"),
      lobbyNames: ["Penelope", "FoxMaster", "marcela "],
    };
    const identity = createDefaultIdentity("Marcela");
    expect(resolveIdentity(game, identity)).toEqual({ kind: "satOut" });
    expect(
      resolveIdentity(
        { ...game, lobbyNames: ["Marcela", "Penelope", "Someone else"] },
        identity,
      ),
    ).toEqual({ kind: "unknown" });
    identity.aliases.add("Second Tag");
    expect(
      resolveIdentity(
        { ...game, lobbyNames: [...game.lobbyNames, "Second Tag"] },
        identity,
      ),
    ).toEqual({ kind: "unknown" });
    expect(
      resolveIdentity(
        { ...duel("g2", "Penelope", " "), lobbyNames: game.lobbyNames },
        identity,
      ),
    ).toEqual({ kind: "unknown" });
    expect(
      resolveIdentity(
        { ...duel("g3", "Penelope", "Player 2"), lobbyNames: game.lobbyNames },
        identity,
      ),
    ).toEqual({ kind: "unknown" });
    expect(
      resolveIdentity(
        {
          ...duel("g4", "Penelope", " penelope "),
          lobbyNames: game.lobbyNames,
        },
        identity,
      ),
    ).toEqual({ kind: "unknown" });
  });

  it("propagates a session correction by exact name across ports, preserving other overrides", () => {
    const anchor = duel("anchor", "Marcela", "Penelope");
    const switched = duel("switch", "Penelope", " MARCELA ");
    const otherOpponent = duel("other", "Marcela", "FoxMaster");
    const overridden = {
      ...duel("manual", "Marcela", "Penelope"),
      manualPerspectivePort: 1 as const,
    };
    const neither = {
      ...duel("neither", "Marcela", "FoxMaster"),
      manualPerspectivePort: "neither" as const,
    };
    const sameName = duel("same", "Marcela", "marcela");
    const unnamed = duel("unnamed", "Marcela", "");
    const unrelated = duel("unrelated", "Shorty", "Penelope");
    const games = [
      anchor,
      switched,
      otherOpponent,
      overridden,
      neither,
      sameName,
      unnamed,
      unrelated,
    ];
    expect(sessionCorrections(games, anchor, 0)).toEqual(
      new Map([
        ["anchor", 0],
        ["switch", 1],
        ["other", 0],
      ]),
    );
    expect(sessionCorrections(games, anchor, "neither")).toEqual(
      new Map([
        ["anchor", "neither"],
        ["switch", "neither"],
      ]),
    );
    expect(sessionCorrections(games, sameName, 1)).toEqual(
      new Map([["same", 1]]),
    );
    expect(sessionCorrections(games, overridden, 0).get("manual")).toBe(0);
  });

  it("extracts and tallies unique player names ordered by count", () => {
    const s1 = createDummySummary("g1", [
      { port: 0, playerName: "Marcela", characterId: 2 },
      { port: 1, playerName: "Penelope", characterId: 7 },
    ]);
    const s2 = createDummySummary("g2", [
      { port: 0, playerName: "Marcela", characterId: 2 },
      { port: 1, playerName: "FoxMaster", characterId: 1 },
    ]);
    const s3 = createDummySummary("g3", [
      { port: 0, playerName: "Marcela", characterId: 2 },
      { port: 1, playerName: "Penelope", characterId: 7 },
    ]);

    const names = extractAllPlayerNames([s1, s2, s3]);
    expect(names).toEqual([
      { name: "Marcela", count: 3 },
      { name: "Penelope", count: 2 },
      { name: "FoxMaster", count: 1 },
    ]);
  });

  it("creates default identity with initial name and supports reset", () => {
    const demoIdentity = createDefaultIdentity("George");
    expect(demoIdentity.displayName).toBe("George");
    expect(demoIdentity.aliases.has("George")).toBe(true);

    const clearedIdentity = createDefaultIdentity("");
    expect(clearedIdentity.displayName).toBe("");
    expect(clearedIdentity.aliases.size).toBe(0);
  });

  it("counts each usable name once per 1v1, ignoring capitals and whitespace", () => {
    const solo = createDummySummary("solo", [
      { port: 2, playerName: "Solo", characterId: 2 },
    ]);
    const names = extractAllPlayerNames([
      duel("g1", "Marcela", " MARCELA "),
      duel("g2", "marcela", "Player 2"),
      duel("g3", "Penelope", " "),
      solo,
    ]);
    expect(names).toEqual([
      { name: "Marcela", count: 2 },
      { name: "Penelope", count: 1 },
    ]);
  });
});
