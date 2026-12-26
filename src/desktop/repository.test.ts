import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoredGame } from "../data/libraryStore";
import { desktopRepository } from "./repository";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const row = (id: string) =>
  ({ id, summary: { id, sourceName: id } }) as unknown as StoredGame;

describe("desktop repository snapshot", () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  it("loads pages once and isolates returned rows and writes", async () => {
    invoke.mockImplementation(async (_command, { request }) => {
      if (request.op === "page") return request.after ? [] : [row("a")];
    });
    const { store } = desktopRepository("library");
    const first = await store.getAll();
    first[0]!.summary.sourceName = "edited";
    first.pop();
    const before = await store.readSnapshot();
    expect(before[0]!.summary.sourceName).toBe("a");
    expect((await store.readSnapshot())[0]).toBe(before[0]);
    const b = row("b");
    const put = store.putMany([b]);
    b.summary.sourceName = "edited";
    await put;
    await store.delete("a");
    expect(before.map((r) => r.id)).toEqual(["a"]);
    const second = await store.getAll();
    expect(second.map((r) => r.summary.sourceName)).toEqual(["b"]);
    expect(
      invoke.mock.calls.filter(([, args]) => args.request.op === "page"),
    ).toHaveLength(2);
  });

  it("invalidates after catalog operations and failures", async () => {
    let current = [row("a")];
    invoke.mockImplementation(async (_command, { request }) => {
      if (request.op === "page") return request.after ? [] : current;
      if (request.op === "clear") current = [];
      if (request.op === "finishAnalysis") current = [row("b")];
      if (request.op === "delete") throw new Error("failed");
    });
    const repo = desktopRepository("library");
    await repo.store.getAll();
    await repo.finishAnalysis("ticket", row("b"));
    expect((await repo.store.getAll()).map((r) => r.id)).toEqual(["b"]);
    await expect(repo.store.delete("b")).rejects.toThrow("failed");
    await repo.store.getAll();
    await repo.store.clear();
    expect(await repo.store.getAll()).toEqual([]);
  });

  it("serializes a cache fill with concurrent writes", async () => {
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    invoke.mockImplementation(async (_command, { request }) => {
      if (request.op !== "page") return;
      if (request.after) return [];
      await blocked;
      return [row("a")];
    });
    const { store } = desktopRepository("library");
    const load = store.getAll();
    const write = store.putMany([row("b")]);
    release();
    await Promise.all([load, write]);
    expect((await store.getAll()).map((r) => r.id)).toEqual(["a", "b"]);
  });
});

it("discards partial pages on error and isolates separate folders", async () => {
  invoke
    .mockReset()
    .mockResolvedValueOnce([row("partial")])
    .mockRejectedValueOnce(new Error("interrupted"))
    .mockResolvedValueOnce([row("a")])
    .mockResolvedValueOnce([row("b")])
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([row("other")])
    .mockResolvedValueOnce([]);
  const first = desktopRepository("first").store;
  const second = desktopRepository("second").store;
  await expect(first.readSnapshot()).rejects.toThrow("interrupted");
  expect((await first.readSnapshot()).map((g) => g.id)).toEqual(["a", "b"]);
  expect((await second.readSnapshot()).map((g) => g.id)).toEqual(["other"]);
  expect((await first.readSnapshot()).length).toBe(2);
  expect(invoke).toHaveBeenCalledTimes(7);
});

it("settles only after every write, and counts the ones that failed", async () => {
  let release!: () => void;
  invoke.mockReset();
  invoke.mockImplementation((_command, { request }) =>
    request.op === "editAnnotations"
      ? new Promise<void>((resolve) => (release = resolve))
      : Promise.reject(new Error("disk full")),
  );
  const repo = desktopRepository("library");
  const edit = repo.editAnnotations([]);
  const put = repo.store.putMany([row("a")]);
  let settled = false;
  const settling = repo.settle().then(() => (settled = true));
  await expect(put).rejects.toThrow("disk full");
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(settled).toBe(false);
  release();
  await edit;
  await settling;
  expect(repo.failures()).toBe(1);
});

it("serves nothing cached while Rust writes, then reloads", async () => {
  let version = -1;
  invoke.mockReset();
  invoke.mockImplementation(async (_command, { request }) => {
    const current = { ...row("a"), analysisVersion: version };
    if (request.op === "page") return request.after ? [] : [current];
    if (request.op === "get") return [current];
  });
  const repo = desktopRepository("library");
  const seen = async () => (await repo.store.getAll())[0]!.analysisVersion;
  expect(await seen()).toBe(-1);
  const release = repo.external();
  version = 1;
  expect(await seen()).toBe(1);
  version = 2;
  expect(await seen()).toBe(2);
  version = 3;
  expect((await repo.reload(["a"]))[0]!.analysisVersion).toBe(3);
  version = 4;
  await release();
  expect(await seen()).toBe(4);
  version = 5;
  expect(await seen()).toBe(4);
});
