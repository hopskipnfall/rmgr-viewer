import { describe, expect, it } from "vitest";
import {
  parseRoute,
  previewHash,
  searchHash,
  sessionHash,
  type SearchRouteCriteria,
} from "./router.js";

const base: SearchRouteCriteria = {
  type: "edgeGuards",
  result: null,
  sessionId: null,
  playerName: null,
  playerCharacterId: null,
  opponentCharacterId: null,
  jumpCount: null,
  startingAreaBox: null,
  victimName: null,
  minAttacks: null,
  killed: null,
  allowGaps: false,
};

describe("search route", () => {
  it("defaults a session combo link to my KOs with short gaps", () => {
    expect(parseRoute("#/search?type=combos&sessionId=s")).toMatchObject({
      type: "combos",
      sessionId: "s",
      me: true,
      playerName: null,
      killed: true,
      allowGaps: true,
    });
  });

  it("preserves any attacker, any outcome, true combos and a literal tag named me", () => {
    for (const playerName of [null, "me"]) {
      const criteria = { ...base, type: "combos" as const, playerName };
      expect(parseRoute(searchHash(criteria))).toEqual({
        view: "search",
        ...criteria,
      });
    }
  });

  it("round-trips every combo filter through the URL", () => {
    const criteria: SearchRouteCriteria = {
      ...base,
      type: "combos",
      sessionId: "session_g_abc",
      playerName: "nue",
      victimName: "kix",
      playerCharacterId: 50,
      opponentCharacterId: 2,
      minAttacks: 5,
      killed: true,
      allowGaps: true,
    };
    expect(parseRoute(searchHash(criteria))).toEqual({
      view: "search",
      ...criteria,
    });
  });

  it("round-trips 'did not KO'", () => {
    const criteria = { ...base, type: "combos" as const, killed: false };
    expect(parseRoute(searchHash(criteria))).toEqual({
      view: "search",
      ...criteria,
    });
  });

  it("reads older edge-guard links (no type) as edge-guard searches", () => {
    expect(parseRoute("#/search?result=failure&player=nue")).toEqual({
      view: "search",
      ...base,
      result: "failure",
      playerName: "nue",
    });
  });
});

describe("session links", () => {
  it("round-trips the session ID including reserved characters", () => {
    const id = "session_g_abc/3 #1";
    expect(parseRoute(sessionHash(id))).toEqual({ view: "session", id });
  });
  it("falls back to the library for empty or broken links", () => {
    for (const hash of ["#/session/", "#/session/%xx"])
      expect(parseRoute(hash)).toEqual({ view: "library" });
  });
});

describe("preview links", () => {
  it("keeps #/preview and #/debug working", () => {
    expect(parseRoute("#/preview")).toEqual({ view: "preview" });
    expect(parseRoute("#/debug")).toEqual({ view: "preview" });
  });

  it("reads the section and selection back from previewHash()", () => {
    expect(parseRoute(previewHash("stage", 16))).toEqual({
      view: "preview",
      section: "stage",
      id: 16,
    });
    expect(parseRoute(previewHash("character", 7, 228))).toEqual({
      view: "preview",
      section: "character",
      id: 7,
      sub: 228,
    });
    expect(parseRoute(previewHash("items"))).toEqual({
      view: "preview",
      section: "items",
    });
  });
});
