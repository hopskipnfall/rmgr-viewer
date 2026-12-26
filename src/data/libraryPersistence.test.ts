import { File as NodeFile } from "node:buffer";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYSIS_VERSION } from "./analysisVersion.js";
import type { Perspective } from "./identity.js";
import { DEMO_REPLAY_FILENAMES } from "./demoReplayFiles.js";
import { fromBrowserFile, type ReplayFileSource } from "./replayFileSource.js";
import { migrateUserDataIds } from "./idMigration.js";
import { loadMatchNotes, saveMatchNotes } from "../notes.js";
import { loadVideoLink, saveVideoLink } from "../video/youtubeSync.js";
import { rewriteReplay, TEST_FILE_ID } from "./replayFixtures.js";
import * as importer from "./importer.js";
import { openLibraryStore, type LibraryStore } from "./libraryStore.js";
import {
  importIntoLibrary,
  loadPersistedLibrary,
  setManualPerspectives,
} from "./libraryPersistence.js";

// `File` is only a global from Node 20 on, and CI still runs 18.
const FileCtor = (globalThis.File ?? NodeFile) as unknown as typeof File;

function src(
  parts: BlobPart[],
  name: string,
  options?: FilePropertyBag,
): ReplayFileSource {
  return fromBrowserFile(new FileCtor(parts, name, options));
}

const replaysDir = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../public/replays",
);
const NAMES = DEMO_REPLAY_FILENAMES.slice(0, 3);
const BYTES = NAMES.map(
  (name) => new Uint8Array(readFileSync(resolve(replaysDir, name))),
);

function demoFiles(
  rename: (name: string) => string = (n) => n,
): ReplayFileSource[] {
  return NAMES.map((name, i) =>
    src([BYTES[i]!], rename(name), { lastModified: 1000 }),
  );
}

async function freshStore(): Promise<LibraryStore> {
  return openLibraryStore(new IDBFactory());
}

describe("importIntoLibrary + loadPersistedLibrary", () => {
  it("persists imported games, which load after a 'refresh' with no files attached", async () => {
    const store = await freshStore();
    const imported = await importIntoLibrary(store, demoFiles());

    expect(imported.errors).toEqual([]);
    expect(imported.summaries).toHaveLength(3);
    expect(imported.summaries.every((s) => s.source !== null)).toBe(true);
    expect(imported.newIds).toHaveLength(3);

    const loaded = await loadPersistedLibrary(store);
    expect(loaded.staleEntries).toEqual([]);
    expect(loaded.summaries.map((s) => s.id).sort()).toEqual(
      imported.summaries.map((s) => s.id).sort(),
    );
    expect(loaded.summaries.every((s) => s.source === null)).toBe(true);
    expect(loaded.summaries[0]!.recordedAt).toBeInstanceOf(Date);
  });

  it("re-importing unchanged files attaches them without parsing", async () => {
    const store = await freshStore();
    await importIntoLibrary(store, demoFiles());

    const spy = vi.spyOn(importer, "importReplayFiles");
    const again = await importIntoLibrary(store, demoFiles());
    const parsedFileCount = spy.mock.calls.reduce(
      (n, [files]) => n + Array.from(files).length,
      0,
    );
    spy.mockRestore();

    expect(parsedFileCount).toBe(0);
    expect(again.summaries).toHaveLength(3);
    expect(again.summaries.every((s) => s.source !== null)).toBe(true);
    expect(again.newIds).toEqual([]);
  });

  it("attaches unchanged files to cached summaries without reading their bytes", async () => {
    const store = await freshStore();
    await importIntoLibrary(store, demoFiles());

    const read = vi.fn(async () => new Uint8Array());
    const lazy = demoFiles().map((s) => ({ ...s, read }));
    const again = await importIntoLibrary(store, lazy);

    expect(read).not.toHaveBeenCalled();
    expect(again.summaries).toHaveLength(3);
    expect(again.summaries.every((s) => s.source !== null)).toBe(true);
  });

  it("still shows stale entries (using cached stats) alongside flagging them for re-import", async () => {
    const store = await freshStore();
    await importIntoLibrary(store, demoFiles());
    const all = await store.getAll();
    await store.putMany(
      all.map((g) => ({ ...g, analysisVersion: ANALYSIS_VERSION - 1 })),
    );

    const loaded = await loadPersistedLibrary(store);
    expect(loaded.summaries).toHaveLength(3);
    expect(loaded.staleEntries).toHaveLength(3);

    const reimported = await importIntoLibrary(store, demoFiles());
    expect(reimported.staleEntries).toEqual([]);
    expect(reimported.newIds).toEqual([]);
    const after = await store.getAll();
    expect(after.every((g) => g.analysisVersion === ANALYSIS_VERSION)).toBe(
      true,
    );
  });

  it("a moved/renamed file with the same bytes only updates its path", async () => {
    const store = await freshStore();
    await importIntoLibrary(store, demoFiles());

    await importIntoLibrary(
      store,
      demoFiles((n) => `moved-${n}`),
    );
    const all = await store.getAll();
    expect(all).toHaveLength(3);
    expect(all.every((g) => g.sourcePath.startsWith("moved-"))).toBe(true);
  });

  it("reports stale entries that this import didn't cover", async () => {
    const store = await freshStore();
    await importIntoLibrary(store, demoFiles());
    const all = await store.getAll();
    await store.putMany(
      all.map((g) => ({ ...g, analysisVersion: ANALYSIS_VERSION - 1 })),
    );

    const partial = await importIntoLibrary(store, demoFiles().slice(0, 1));
    expect(partial.staleEntries).toHaveLength(2);
  });

  it("collapses duplicate copies of one game in the same import", async () => {
    const store = await freshStore();
    const [first] = demoFiles();
    const copy = src([BYTES[0]!], `copy-${NAMES[0]}`, {
      lastModified: 1000,
    });

    const result = await importIntoLibrary(store, [first!, copy]);
    expect(result.duplicateCount).toBe(1);
    expect(result.summaries).toHaveLength(1);
    expect(await store.getAll()).toHaveLength(1);
  });

  it("never stores a file that fails to parse", async () => {
    const store = await freshStore();
    const junk = src([new Uint8Array([1, 2, 3])], "junk.rmgr");
    const result = await importIntoLibrary(store, [junk]);
    expect(result.errors.map((e) => e.fileName)).toEqual(["junk.rmgr"]);
    expect(await store.getAll()).toEqual([]);
  });
});

describe("setManualPerspectives", () => {
  it("reads again when another writer got in between", async () => {
    let version = -1;
    const putMany = vi.fn(async ([row]: { analysisVersion: number }[]) => {
      if (row!.analysisVersion !== 25) {
        version = 25;
        throw new Error("A newer analysis is already available");
      }
    });
    const fake = {
      getAll: async () => [{ id: "g", analysisVersion: version }],
      putMany,
    } as unknown as LibraryStore;
    await setManualPerspectives(fake, new Map([["g", 1]]));
    expect(putMany).toHaveBeenLastCalledWith([
      { id: "g", analysisVersion: 25, manualPerspectivePort: 1 },
    ]);
  });

  it("persists the override and restores it on load", async () => {
    const store = await freshStore();
    const { summaries } = await importIntoLibrary(store, demoFiles());
    const id = summaries[0]!.id;

    await setManualPerspectives(store, new Map([[id, 1]]));
    const loaded = await loadPersistedLibrary(store);
    expect(
      loaded.summaries.find((s) => s.id === id)!.manualPerspectivePort,
    ).toBe(1);

    await setManualPerspectives(store, new Map([[id, null]]));
    const cleared = await loadPersistedLibrary(store);
    expect(
      cleared.summaries.find((s) => s.id === id)!.manualPerspectivePort,
    ).toBeUndefined();
  });

  it("updates multiple browser rows without loading the whole library", async () => {
    const store = await freshStore();
    await importIntoLibrary(store, demoFiles());
    const [first, second, untouched] = await store.getAll();
    const latest = { ...second!, manualPerspectivePort: 1 as const, size: 42 };
    const getAll = vi.spyOn(store, "getAll");
    await Promise.all([
      store.putMany([latest]),
      setManualPerspectives(
        store,
        new Map<string, Perspective | null>([
          [first!.id, 0],
          [second!.id, null],
          ["missing", "neither"],
        ]),
      ),
    ]);

    expect(getAll).not.toHaveBeenCalled();
    expect(await store.getAll()).toEqual([
      { ...first, manualPerspectivePort: 0 },
      { ...latest, manualPerspectivePort: null },
      untouched,
    ]);
  });
});

class MemStorage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

const note = {
  id: "n1",
  frameIndex: 3,
  text: "keep me",
  createdAt: 1,
  updatedAt: 1,
};
const link = { videoId: "abc123", offsetSeconds: 0 } as unknown as Parameters<
  typeof saveVideoLink
>[1];

describe("v7 files identified by fileId", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", new MemStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const v7 = (
    names?: [string, string, string, string],
    path = "v7.rmgr",
    mtime = 1000,
  ) =>
    rewriteReplay(BYTES[0]!, { fileId: TEST_FILE_ID, playerNames: names }).then(
      (b) => src([b as Uint8Array<ArrayBuffer>], path, { lastModified: mtime }),
    );

  it("keys the entry by fileId", async () => {
    const store = await freshStore();
    const result = await importIntoLibrary(store, [await v7()]);
    expect(result.summaries[0]!.id).toBe(`f_${TEST_FILE_ID}`);
    expect((await store.getAll()).map((e) => e.id)).toEqual([
      `f_${TEST_FILE_ID}`,
    ]);
  });

  it("falls back to the timestamp id for a v6 file", async () => {
    const store = await freshStore();
    const b = await rewriteReplay(BYTES[0]!, { fileId: null });
    const result = await importIntoLibrary(store, [
      src([b as Uint8Array<ArrayBuffer>], "v6.rmgr"),
    ]);
    expect(result.summaries[0]!.id.startsWith("g_")).toBe(true);
  });

  it("an edited v7 file (new bytes, new name) replaces its entry and keeps the perspective", async () => {
    const store = await freshStore();
    const first = await importIntoLibrary(store, [await v7()]);
    const id = first.summaries[0]!.id;
    await setManualPerspectives(store, new Map([[id, 1]]));
    saveMatchNotes(id, [note]);
    saveVideoLink(id, link);
    const before = (await store.getAll())[0]!;

    const edited = await v7(
      ["Fixed", "Names", "", ""],
      "renamed-after-fix.rmgr",
      2000,
    );
    const again = await importIntoLibrary(store, [edited]);

    const all = await store.getAll();
    expect(all).toHaveLength(1);
    expect(all[0]!.id).toBe(id);
    expect(all[0]!.contentHash).not.toBe(before.contentHash);
    expect(all[0]!.sourcePath).toBe("renamed-after-fix.rmgr");
    expect(all[0]!.manualPerspectivePort).toBe(1);
    expect(again.newIds).toEqual([]);
    expect(again.summaries[0]!.manualPerspectivePort).toBe(1);
    expect(loadMatchNotes(id)).toHaveLength(1);
    expect(loadVideoLink(id)?.videoId).toBe("abc123");
  });

  it("a v6 file re-imported as the v7 version of the same match keeps perspective, note and video link", async () => {
    const store = await freshStore();
    const v6Bytes = await rewriteReplay(BYTES[0]!, { fileId: null });
    const first = await importIntoLibrary(store, [
      src([v6Bytes as Uint8Array<ArrayBuffer>], "v6.rmgr", { lastModified: 1 }),
    ]);
    const oldId = first.summaries[0]!.id;
    expect(oldId.startsWith("g_")).toBe(true);
    await setManualPerspectives(store, new Map([[oldId, 0]]));
    saveMatchNotes(oldId, [note]);
    saveVideoLink(oldId, link);

    const second = await importIntoLibrary(store, [await v7()]);
    migrateUserDataIds(second.newIds);

    const newId = `f_${TEST_FILE_ID}`;
    expect(second.newIds).toEqual([
      expect.objectContaining({ id: newId, previousId: oldId }),
    ]);
    const all = await store.getAll();
    expect(all.map((e) => e.id)).toEqual([newId]);
    expect(all[0]!.manualPerspectivePort).toBe(0);
    expect(loadMatchNotes(newId)).toHaveLength(1);
    expect(loadMatchNotes(oldId)).toEqual([]);
    expect(loadVideoLink(newId)?.videoId).toBe("abc123");
    expect(loadVideoLink(oldId)).toBeNull();
  });

  it("two same-fileId copies in one import keep the more recently modified one", async () => {
    const store = await freshStore();
    const original = await v7(undefined, "original.rmgr", 1000);
    const edited = await v7(["Fixed", "Names", "", ""], "edited.rmgr", 2000);
    const result = await importIntoLibrary(store, [edited, original]);
    expect(result.duplicateCount).toBe(1);
    expect((await store.getAll())[0]!.sourcePath).toBe("edited.rmgr");
  });
});

it("attaches stale recordings immediately and checkpoints new games ahead of refreshes", async () => {
  const store = await freshStore();
  const [old, fresh] = demoFiles();
  await importIntoLibrary(store, [old!]);
  await store.putMany(
    (await store.getAll()).map((row) => ({
      ...row,
      analysisVersion: ANALYSIS_VERSION - 1,
    })),
  );
  const order: string[] = [];
  let attached = false;
  const chunks: string[][] = [];
  await importIntoLibrary(
    store,
    [old!, fresh!],
    undefined,
    (matches) => {
      expect(matches[0]?.source).toBe(old);
      attached = true;
    },
    {
      work: {
        ready: async () => {},
        async analyze(file) {
          expect(attached).toBe(true);
          if (file === old) expect((await store.getAll()).length).toBe(2);
          order.push(file.name);
          return importer.analyzeBytes(await file.read(), file.name, file.meta);
        },
      },
      publish(batch) {
        chunks.push(batch.map((g) => g.sourceName));
      },
    },
  );
  expect(order).toEqual([fresh!.name, old!.name]);
  expect(chunks).toEqual([[fresh!.name], [old!.name]]);
  expect((await loadPersistedLibrary(store)).staleEntries).toHaveLength(0);
}, 30000);

it("indexes without counters and only runs an approved analysis on the selected games", async () => {
  const store = await freshStore();
  const [first, second] = demoFiles();
  await importIntoLibrary(store, [first!]);
  const old = (await store.getAll())[0]!;
  await store.putMany([{ ...old, analysisVersion: ANALYSIS_VERSION - 1 }]);
  const read = vi.spyOn(first!, "read");
  const indexed = await importIntoLibrary(
    store,
    [first!, second!],
    undefined,
    undefined,
    undefined,
    "index",
  );
  expect(read).not.toHaveBeenCalled();
  expect(indexed.summaries[0]!.source).toBe(first);
  expect(indexed.summaries[0]!.statsByPort).toEqual(old.summary.statsByPort);
  expect(indexed.summaries[1]!.statsByPort).toEqual({});
  expect(indexed.staleEntries).toHaveLength(2);
  const reload = await loadPersistedLibrary(store);
  expect(reload.summaries).toHaveLength(2);
  expect(reload.staleEntries).toHaveLength(2);
  const analyzed = await importIntoLibrary(store, [second!]);
  expect(analyzed.staleEntries.map((g) => g.id)).toEqual([old.id]);
  expect(Object.keys(analyzed.summaries[0]!.statsByPort)).toHaveLength(2);
  const moved = demoFiles((n) => "moved/" + n)[0]!;
  const again = await importIntoLibrary(
    store,
    [moved],
    undefined,
    undefined,
    undefined,
    "index",
  );
  expect(again.summaries[0]!.analysisVersion).toBe(ANALYSIS_VERSION - 1);
  expect(again.summaries[0]!.statsByPort).toEqual(old.summary.statsByPort);
  expect(again.staleEntries).toHaveLength(1);
  expect((await importIntoLibrary(store, [moved])).staleEntries).toHaveLength(
    0,
  );
}, 30000);

it("saves the finished files before stopping for an update", async () => {
  const store = await freshStore();
  let stopping = false;
  const analyzed: string[] = [];
  const run = importIntoLibrary(store, demoFiles(), undefined, undefined, {
    work: {
      ready: async () => {},
      stopping: () => stopping,
      async analyze(file) {
        analyzed.push(file.name);
        const game = await importer.analyzeBytes(
          await file.read(),
          file.name,
          file.meta,
        );
        // Asked to stop while the second file is being analyzed.
        stopping = analyzed.length === 2;
        return game;
      },
    },
    publish: () => {},
  });
  await expect(run).rejects.toMatchObject({ name: "AbortError" });
  expect(analyzed).toHaveLength(2);
  expect(await store.getAll()).toHaveLength(2);
}, 30000);
