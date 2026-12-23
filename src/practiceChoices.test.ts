import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { migrateUserDataIds } from "./data/idMigration.js";
import { practiceChoicesKey } from "./practiceChoices.js";

describe("practice choices for a game re-recorded under a new id", () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const migrate = () =>
    migrateUserDataIds([{ id: "f_new", legacyId: "x", previousId: "g_old" }]);

  it("move to the new id for every port", () => {
    store.set(practiceChoicesKey("g_old", 0), '{"10":0}');
    store.set(practiceChoicesKey("g_old", 3), '{"20":1}');
    migrate();
    expect([...store]).toEqual([
      [practiceChoicesKey("f_new", 0), '{"10":0}'],
      [practiceChoicesKey("f_new", 3), '{"20":1}'],
    ]);
  });

  it("never replace choices already logged under the new id", () => {
    store.set(practiceChoicesKey("g_old", 1), '{"10":0}');
    store.set(practiceChoicesKey("f_new", 1), '{"10":2}');
    migrate();
    expect(store.get(practiceChoicesKey("f_new", 1))).toBe('{"10":2}');
  });
});
