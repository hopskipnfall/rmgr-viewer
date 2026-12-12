import { File as NodeFile } from "node:buffer";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { ANALYSIS_VERSION } from "./analysisVersion.js";
import { DEMO_REPLAY_FILENAMES } from "./demoReplayFiles.js";
import { fromBrowserFile, type ReplayFileSource } from "./replayFileSource.js";
import { rewriteReplay, TEST_FILE_ID } from "./replayFixtures.js";
import * as importer from "./importer.js";
import { openLibraryStore, type LibraryStore } from "./libraryStore.js";
import {
  importIntoLibrary,
  loadPersistedLibrary,
  setManualPerspective,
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

describe("setManualPerspective", () => {
  it("persists the override and restores it on load", async () => {
    const store = await freshStore();
    const { summaries } = await importIntoLibrary(store, demoFiles());
    const id = summaries[0]!.id;

    await setManualPerspective(store, id, 1);
    const loaded = await loadPersistedLibrary(store);
    expect(
      loaded.summaries.find((s) => s.id === id)!.manualPerspectivePort,
    ).toBe(1);

    await setManualPerspective(store, id, null);
    const cleared = await loadPersistedLibrary(store);
    expect(
      cleared.summaries.find((s) => s.id === id)!.manualPerspectivePort,
    ).toBeUndefined();
  });
});

describe("v7 files identified by fileId", () => {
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
    await setManualPerspective(store, id, 1);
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
  });
});
