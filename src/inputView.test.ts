import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  INPUT_VIEW_STORAGE_KEY,
  getStoredInputViewMode,
  storeInputViewMode,
} from "./inputView.js";

describe("input view preference", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it("defaults to raw", () => {
    expect(getStoredInputViewMode()).toBe("raw");
  });

  it("round-trips and ignores unknown stored values", () => {
    storeInputViewMode("applied");
    expect(getStoredInputViewMode()).toBe("applied");
    localStorage.setItem(INPUT_VIEW_STORAGE_KEY, "bogus");
    expect(getStoredInputViewMode()).toBe("raw");
  });
});
