import { describe, it, expect, vi, beforeEach } from "vitest";
import type { GameSummary } from "../data/gameSummary";
import { computeComboClips } from "../playlist";
import type { LoadedReplay } from "../replaySource";
import type { SearchRouteCriteria } from "../router";
import { searchCache } from "./searchCache";
import { SearchViewController } from "./searchView";

vi.mock("../playlist", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../playlist")>()),
  computeComboClips: vi.fn(() => []),
}));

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

const myCombos: SearchRouteCriteria = { ...criteria, me: true };
const identity = {
  displayName: "First Tag",
  aliases: new Set(["First Tag", "Second Tag"]),
};
const loadedReplay = {
  replay: {} as LoadedReplay["replay"],
  sourceName: "match.rmgr",
  recordedAt: game.recordedAt,
};

function match(
  id: string,
  first: string,
  second: string,
  manualPerspectivePort?: GameSummary["manualPerspectivePort"],
): GameSummary {
  return {
    ...game,
    id,
    ports: [
      { port: 0, playerName: first, characterId: 0, finalStocks: 1 },
      { port: 1, playerName: second, characterId: 1, finalStocks: 0 },
    ],
    manualPerspectivePort,
  };
}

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
  const load = vi.fn<(game: GameSummary) => Promise<LoadedReplay>>(
    () => new Promise<never>(() => {}),
  );
  let view: SearchViewController;
  const run = () => el("#searchRunBtn").onclick!();

  beforeEach(() => {
    searchCache.clear();
    load.mockClear();
    vi.mocked(computeComboClips).mockClear();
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

  it("searches from my resolved port in each game", async () => {
    const first = match("first-alias", "First Tag", "Rival");
    const second = match("second-alias", "Rival", "Second Tag");
    const manual = match("manual", "First Tag", "Rival", 1);
    const unknown = match("unknown", "Other", "Rival");
    const neither = match("neither", "First Tag", "Rival", "neither");
    view.setData([first, second, manual, unknown, neither], identity);
    load
      .mockResolvedValueOnce(loadedReplay)
      .mockResolvedValueOnce(loadedReplay)
      .mockResolvedValueOnce(loadedReplay);

    view.setCriteria(myCombos);
    run();
    await vi.waitFor(() =>
      expect(el("#searchRunBtn").textContent).toBe("Search"),
    );

    expect(vi.mocked(computeComboClips).mock.calls[0]?.[2].minAttacks).toBe(4);
    expect(load.mock.calls.map(([summary]) => summary.id)).toEqual([
      first.id,
      second.id,
      manual.id,
    ]);
    expect(
      vi
        .mocked(computeComboClips)
        .mock.calls.map(([, id, options]) => [id, options.attackerPort]),
    ).toEqual([
      [first.id, 0],
      [second.id, 1],
      [manual.id, 1],
    ]);
  });

  it("discards cached results when my resolved port changes", async () => {
    const original = match("corrected", "First Tag", "Rival");
    view.setData([original], identity);
    load.mockResolvedValueOnce(loadedReplay);
    view.setCriteria(myCombos);
    run();
    await vi.waitFor(() =>
      expect(el("#searchStatus").textContent).toBe(
        "No clips match these filters.",
      ),
    );

    view.setData([{ ...original, manualPerspectivePort: 1 }], identity);
    view.setCriteria(myCombos);

    expect(el("#searchStatus").textContent).toBe("");
    expect(load).toHaveBeenCalledTimes(1);
  });
});
