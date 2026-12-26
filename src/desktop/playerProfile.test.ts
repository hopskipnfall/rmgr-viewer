import { describe, it, expect } from "vitest";
import { createDefaultIdentity } from "../data/identity";
import { openPlayerProfile, mergeNames } from "./playerProfile";

describe("shared player profile", () => {
  it("retains explicit removals even when a previously unopened folder contains a variant", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => values.set(k, v),
    };
    const first = openPlayerProfile(createDefaultIdentity("Nue"), storage);
    expect([...first.initial.aliases]).toEqual(["Nue"]);
    first.save({
      ...createDefaultIdentity("newtag"),
      notMe: new Set(["Other"]),
    });
    const next = openPlayerProfile(
      { displayName: "nue", aliases: new Set([" nue ", "FriendTag", "OTHER"]) },
      storage,
    );
    expect([...next.initial.aliases]).toEqual(["newtag", "FriendTag"]);
    expect(next.initial.displayName).toBe("newtag");
    expect([...next.initial.notMe!]).toEqual(["Other"]);
    next.save(createDefaultIdentity("nue"));
    expect([
      ...openPlayerProfile(createDefaultIdentity("newtag"), storage).initial
        .aliases,
    ]).toEqual(["nue"]);
  });
  it("keeps current choices when importing conflicting backup names", () => {
    const result = mergeNames(createDefaultIdentity("Nue"), {
      aliases: new Set(["nue ", "Second"]),
      displayName: "Second",
      notMe: new Set(["NUE", "Someone"]),
    });
    expect(result).toEqual({
      displayName: "Nue",
      aliases: new Set(["Nue", "Second"]),
      notMe: new Set(["Someone"]),
    });
  });
});
