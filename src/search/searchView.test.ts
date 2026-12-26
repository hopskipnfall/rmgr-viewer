import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import type { GameSummary } from "../data/gameSummary";
import type { SearchRouteCriteria } from "../router";
import { searchCache } from "./searchCache";
import { SearchViewController } from "./searchView";

interface Stub {
  textContent: string;
  innerHTML: string;
  onclick?: () => void;
  querySelectorAll(): [];
  addEventListener(): void;
}
const stub = (): Stub => ({
  textContent: "",
  innerHTML: "",
  querySelectorAll: () => [],
  addEventListener: () => {},
});

const criteria: SearchRouteCriteria = {
  type: "combos",
  victimName: null,
  minAttacks: null,
  killed: null,
  allowGaps: false,
  result: null,
  sessionId: null,
  playerName: null,
  playerCharacterId: null,
  opponentCharacterId: null,
  jumpCount: null,
  startingAreaBox: null,
};
const game = {
  id: "a",
  recordedAt: new Date(0),
  ports: [],
  source: {},
} as unknown as GameSummary;

describe("search page", () => {
  const elements = new Map<string, Stub>();
  const el = (selector: string) => {
    if (!elements.has(selector)) elements.set(selector, stub());
    return elements.get(selector)!;
  };
  const container = {
    innerHTML: "",
    querySelector: el,
    querySelectorAll: () => [],
  } as unknown as HTMLElement;
  // Never settles, so a started search stays running until stopped.
  const load = vi.fn(() => new Promise<never>(() => {}));
  let view: SearchViewController;
  const run = () => el("#searchRunBtn").onclick!();

  beforeAll(() => searchCache.clear());
  beforeEach(() => {
    load.mockClear();
    view = new SearchViewController(
      container,
      container,
      load,
      () => {},
      () => {},
    );
    view.setData([game], { displayName: "", aliases: new Set() });
  });

  it("reads nothing on opening or changing a filter", () => {
    view.setCriteria(criteria);
    view.setCriteria({ ...criteria, minAttacks: 5 });
    expect(load).not.toHaveBeenCalled();
    expect(el("#searchResultsList").textContent).toBe(
      "Set the filters, then press Search.",
    );
    expect(el("#searchRunBtn").textContent).toBe("Search");
  });

  it("searches on request and can be stopped", () => {
    view.setCriteria(criteria);
    run();
    expect(load).toHaveBeenCalledTimes(1);
    expect(el("#searchRunBtn").textContent).toBe("Stop");
    // The same filters again (new games indexed, say) leave it running.
    view.setCriteria({ ...criteria });
    expect(el("#searchRunBtn").textContent).toBe("Stop");
    run();
    expect(el("#searchRunBtn").textContent).toBe("Search");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("stops when the filters change", () => {
    view.setCriteria(criteria);
    run();
    view.setCriteria({ ...criteria, killed: true });
    expect(el("#searchRunBtn").textContent).toBe("Search");
  });

  it("shows earlier results again without searching", async () => {
    load.mockImplementationOnce(() => Promise.reject(new Error("unreadable")));
    view.setCriteria(criteria);
    run();
    await vi.waitFor(() =>
      expect(el("#searchRunBtn").textContent).toBe("Search"),
    );
    load.mockClear();
    view.setCriteria({ ...criteria, killed: true });
    view.setCriteria(criteria);
    expect(load).not.toHaveBeenCalled();
    expect(el("#searchStatus").textContent).toBe(
      "No clips match these filters.",
    );
  });
});
