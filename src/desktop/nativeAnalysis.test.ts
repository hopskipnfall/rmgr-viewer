import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnalysisLane } from "../data/analysisLane";
import { ANALYSIS_VERSION, INDEX_ONLY } from "../data/analysisVersion";
import type { GameSummary } from "../data/gameSummary";
import type { StoredGame } from "../data/libraryStore";
import {
  attachNativeAnalysis,
  nativeResultMessage,
  runNativeAnalysis,
  type NativeEvent,
} from "./nativeAnalysis";
import type { Repository } from "./repository";

const { invoke, channels } = vi.hoisted(() => ({
  invoke: vi.fn(),
  channels: [] as { onmessage: (event: unknown) => void }[],
}));
vi.mock("@tauri-apps/api/core", () => ({
  invoke,
  Channel: class {
    onmessage: (event: unknown) => void = () => {};
    constructor() {
      channels.push(this);
    }
  },
}));

const done: NativeEvent = {
  type: "done",
  failures: [],
  skipped: [],
  error: null,
};
const send = (event: NativeEvent) => channels.at(-1)!.onmessage(event);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const game = (id: string, lastModified = 0) =>
  ({
    id,
    analysisVersion: INDEX_ONLY,
    manualPerspectivePort: 1,
    source: { name: id, meta: { lastModified } },
  }) as unknown as GameSummary;

function setup() {
  const lane = new AnalysisLane(() => {
    throw new Error("The TypeScript worker must not start");
  });
  const release = vi.fn(async () => {});
  const reload = vi.fn(async (ids: string[]) =>
    ids.map(
      (id) =>
        ({
          id,
          analysisVersion: ANALYSIS_VERSION,
          manualPerspectivePort: 0,
          summary: { id, recordedAt: "2026-01-01T00:00:00.000Z" },
        }) as unknown as StoredGame,
    ),
  );
  const repo = {
    library: "lib",
    external: vi.fn(() => release),
    reload,
  } as unknown as Repository;
  const games = [game("old", 1), game("new", 2)];
  const view = {
    find: (id: string) => games.find((g) => g.id === id),
    progress: vi.fn(),
    publish: vi.fn(),
    fallback: vi.fn(
      async (): Promise<{ fileName: string; error: string }[]> => [],
    ),
  };
  const run = () => runNativeAnalysis(lane, repo, games, view);
  return { lane, games, view, reload, release, run };
}

const controls = () =>
  invoke.mock.calls
    .filter(([command]) => command === "analysis_control")
    .map(([, args]) => [args.job, args.seq, args.state]);

beforeEach(() => {
  channels.length = 0;
  invoke.mockReset();
  invoke.mockImplementation(async (command) =>
    command === "analysis_start" ? 7 : undefined,
  );
});

it("falls back when the versions differ or the command is missing", async () => {
  invoke.mockResolvedValueOnce(ANALYSIS_VERSION);
  expect(await attachNativeAnalysis()).toBe(true);
  invoke.mockResolvedValueOnce(ANALYSIS_VERSION + 1);
  expect(await attachNativeAnalysis()).toBe(false);
  vi.spyOn(console, "warn").mockImplementationOnce(() => {});
  invoke.mockRejectedValueOnce(new Error("Command not found"));
  expect(await attachNativeAnalysis()).toBe(false);
});

describe("a native batch", () => {
  it("sends only IDs, newest first, and publishes what changed", async () => {
    const { run, games, view, release } = setup();
    const result = run();
    await tick();
    expect(invoke).toHaveBeenCalledWith("analysis_start", {
      library: "lib",
      ids: ["new", "old"],
      state: "run",
      onEvent: channels[0],
    });
    send({ type: "progress", done: 0, total: 2, file: "new" });
    send({ type: "changed", ids: ["new", "gone"] });
    send(done);
    expect(await result).toEqual(done);
    expect(view.progress).toHaveBeenCalledWith(0, 2);
    const [[published]] = view.publish.mock.calls as [[GameSummary[]]];
    expect(published).toHaveLength(1);
    expect(published[0]!.source).toBe(games[1]!.source);
    expect(published[0]!.analysisVersion).toBe(ANALYSIS_VERSION);
    expect("manualPerspectivePort" in published[0]!).toBe(false);
    expect(release).toHaveBeenCalledOnce();
  });

  it("finishes even if every event arrives before the job ID", async () => {
    const { run } = setup();
    invoke.mockImplementation(async (command) => {
      if (command !== "analysis_start") return;
      send(done);
      return 7;
    });
    expect(await run()).toEqual(done);
    expect(controls()).toEqual([]);
  });

  it("passes on pause and playback in order, including before the ID", async () => {
    const { run, lane } = setup();
    let started!: (id: number) => void;
    invoke.mockImplementation((command) =>
      command === "analysis_start"
        ? new Promise((resolve) => (started = resolve))
        : Promise.resolve(),
    );
    const result = run();
    await tick();
    lane.setPlayback(true);
    expect(controls()).toEqual([]);
    started(7);
    await tick();
    lane.setPaused(true);
    lane.setPlayback(false);
    lane.setPaused(false);
    lane.stop();
    send(done);
    await result;
    lane.setPlayback(true);
    expect(controls()).toEqual([
      [7, 1, "hold"],
      [7, 2, "run"],
      [7, 3, "finish"],
    ]);
  });

  it("does not redraw during playback, and waits to before finishing", async () => {
    const { run, lane, view } = setup();
    let ended = false;
    const result = run().then(() => (ended = true));
    await tick();
    lane.setPlayback(true);
    send({ type: "changed", ids: ["new"] });
    send(done);
    await tick();
    expect(view.publish).not.toHaveBeenCalled();
    expect(ended).toBe(false);
    lane.setPlayback(false);
    await result;
    expect(view.publish).toHaveBeenCalledOnce();
  });

  it("cancels, and ignores whatever the old job says later", async () => {
    const { run, lane, view } = setup();
    const result = run();
    await tick();
    lane.cancel();
    expect(controls()).toEqual([[7, 1, "cancel"]]);
    send(done);
    await result;
    send({ type: "changed", ids: ["new"] });
    await tick();
    expect(view.publish).not.toHaveBeenCalled();
  });

  it("starts nothing once an update is waiting", async () => {
    const { run, lane, release } = setup();
    lane.stop();
    await expect(run()).rejects.toThrow("Stopped");
    expect(invoke).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });

  const handedBack: NativeEvent = { ...done, skipped: ["old", "gone"] };

  it("runs what Rust left unread through TypeScript, keeping both failures", async () => {
    const { run, games, view, release } = setup();
    view.fallback.mockImplementation(async () => {
      // The catalog is this path's to write again.
      expect(release).toHaveBeenCalledOnce();
      return [{ fileName: "old", error: "missing" }];
    });
    const result = run();
    await tick();
    send({ ...handedBack, failures: [{ file: "new", error: "crash" }] });
    expect((await result).failures.map((f) => f.file)).toEqual(["new", "old"]);
    expect(view.fallback).toHaveBeenCalledOnce();
    expect(view.fallback).toHaveBeenCalledWith([games[0]], expect.anything());
  });

  it("skips games that no longer have a file", async () => {
    const { run, games, view } = setup();
    const result = run();
    await tick();
    games[0]!.source = null;
    send(handedBack);
    await result;
    expect(view.fallback).not.toHaveBeenCalled();
  });

  it("holds the fallback through a pause and playback", async () => {
    const { run, lane, view } = setup();
    const result = run();
    await tick();
    lane.setPaused(true);
    send(handedBack);
    await tick();
    lane.setPlayback(true);
    lane.setPaused(false);
    await tick();
    expect(view.fallback).not.toHaveBeenCalled();
    lane.setPlayback(false);
    await result;
    expect(view.fallback).toHaveBeenCalledOnce();
  });

  it.each([
    ["Stop", (lane: AnalysisLane) => lane.cancel()],
    ["an update", (lane: AnalysisLane) => lane.stop()],
    [
      "an update that was then called off",
      (lane: AnalysisLane) => {
        lane.stop();
        lane.resume();
      },
    ],
  ])("has no fallback after %s", async (_name, halt) => {
    const { run, lane, view } = setup();
    const result = run();
    await tick();
    halt(lane);
    send(handedBack);
    await result;
    expect(view.fallback).not.toHaveBeenCalled();
  });

  it("has no fallback after Stop during a pause, or a job error", async () => {
    const { run, lane, view } = setup();
    const stopped = run();
    await tick();
    lane.setPaused(true);
    send({ ...handedBack, failures: [{ file: "new", error: "crash" }] });
    await tick();
    lane.cancel();
    expect((await stopped).failures).toHaveLength(1);
    const failed = run();
    await tick();
    send({ ...handedBack, error: "The library folder changed" });
    await failed;
    expect(view.fallback).not.toHaveBeenCalled();
  });

  it("releases the cache when the job cannot start", async () => {
    const { run, release } = setup();
    invoke.mockRejectedValue("Analysis is already running");
    await expect(run()).rejects.toBe("Analysis is already running");
    expect(release).toHaveBeenCalledOnce();
  });
});

it("names the files that failed", () => {
  expect(nativeResultMessage(done)).toBe("");
  const message = nativeResultMessage({
    ...done,
    failures: ["a", "b", "c", "d"].map((file) => ({ file, error: "x" })),
    skipped: ["e"],
  });
  expect(message).toContain("a, b, c, 1 more");
});
