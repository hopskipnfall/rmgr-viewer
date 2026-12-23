import { describe, expect, it, vi } from "vitest";
import { sha256Hex } from "../data/importer";
import type { StoredGame } from "../data/libraryStore";
import { buildProjectFile } from "../data/projectFile";
import type { FsAdapter } from "./fsAdapter";
import {
  matchRecordings,
  migrationAnnotations,
  stageLibrary,
} from "./migrateLibrary";
import type { Annotation, Repository } from "./repository";

const bytes = new Uint8Array([1, 2, 3]);
const note = (text: string) => [
  { id: "n", frameIndex: 1, text, createdAt: 1, updatedAt: 1 },
];
function game(id: string, contentHash: string): StoredGame {
  return {
    id,
    contentHash,
    formatVersion: 5,
    recorderSchemaVersion: 2,
    analysisVersion: 1,
    sourcePath: "/outside/unsafe.rmgr",
    size: 3,
    lastModified: 0,
    manualPerspectivePort: 1,
    summary: {} as StoredGame["summary"],
  };
}
function snapshot(
  rows: StoredGame[],
  project?: ReturnType<typeof buildProjectFile>,
  local: Record<string, string> = {},
) {
  return { root: "/library", rows, project, local, files: {} };
}
function filesystem() {
  return {
    join: async (...parts: string[]) => parts.join("/"),
    readDir: async () => [{ name: "actual.rmgr", isDirectory: false }],
    stat: async () => ({ size: 3, mtime: 42 }),
    readFile: vi.fn(async () => bytes),
  };
}
function repository() {
  const games: StoredGame[] = [];
  let annotations: Annotation[] = [];
  return {
    create: vi.fn(async () => {}),
    store: {
      putMany: vi.fn(async (batch: StoredGame[]) => {
        games.push(...batch);
      }),
    },
    editAnnotations: vi.fn(async (items: Annotation[]) => {
      annotations = items;
    }),
    page: vi.fn(async (after?: string) => (after ? [] : games)),
    readAnnotations: vi.fn(async () => annotations),
    publish: vi.fn(async () => {}),
  };
}

describe("library migration", () => {
  it("matches cache rows only by hashing enumerated files and replaces untrusted paths", async () => {
    const hash = await sha256Hex(bytes);
    const fs = filesystem();
    const rows = [game("matched", hash), game("foreign", "unrelated")];
    const progress = vi.fn();
    const result = await matchRecordings(
      fs as unknown as FsAdapter,
      snapshot(rows),
      new AbortController().signal,
      progress,
    );
    expect(fs.readFile).toHaveBeenCalledOnce();
    expect(fs.readFile).toHaveBeenCalledWith("/library/actual.rmgr");
    expect(result).toEqual([
      {
        ...rows[0],
        sourcePath: "actual.rmgr",
        lastModified: 42,
        summary: { sourceName: "actual.rmgr" },
      },
    ]);
    expect(progress).toHaveBeenCalledWith(1, 1);
  });

  it("honors cancellation before reading or creating a destination", async () => {
    const controller = new AbortController();
    controller.abort();
    const fs = filesystem();
    await expect(
      matchRecordings(
        fs as unknown as FsAdapter,
        snapshot([]),
        controller.signal,
        vi.fn(),
      ),
    ).rejects.toThrow();
    expect(fs.readFile).not.toHaveBeenCalled();
    const repo = repository();
    await expect(
      stageLibrary(
        repo as unknown as Repository,
        snapshot([]),
        [],
        [],
        controller.signal,
      ),
    ).rejects.toThrow();
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.publish).not.toHaveBeenCalled();
  });

  it("isolates local annotations and prefers project values and stable perspective IDs", () => {
    const row = game("g", "hash");
    const project = buildProjectFile(
      [row],
      { displayName: "Player", aliases: new Set() },
      {},
      { g: note("project") },
      {},
      {},
      { hash: 1, g: 0 },
    );
    const items = migrationAnnotations(
      snapshot([row], project, {
        rmgr_notes_g: JSON.stringify(note("local")),
        rmgr_notes_foreign: JSON.stringify(note("foreign")),
        rmgr_yt_link_foreign: "{}",
        'rmgr-viewer-pin-["x","Other"]': "1",
      }),
      [row],
    );
    expect(items).toContainEqual({
      kind: "notes",
      key: "g",
      value: note("project"),
    });
    expect(items).toContainEqual({
      kind: "perspectiveOverrides",
      key: "g",
      value: 0,
    });
    expect(
      items.some(
        (item) =>
          item.key === "foreign" || item.kind === "pins" || item.key === "hash",
      ),
    ).toBe(false);
  });

  it("never publishes failed verification", async () => {
    const repo = repository();
    repo.page.mockResolvedValueOnce([game("unexpected", "hash")]);
    const beforePublish = vi.fn();
    await expect(
      stageLibrary(
        repo as unknown as Repository,
        snapshot([]),
        [game("g", "hash")],
        [],
        new AbortController().signal,
        beforePublish,
      ),
    ).rejects.toThrow("Recording verification failed");
    expect(beforePublish).not.toHaveBeenCalled();
    expect(repo.publish).not.toHaveBeenCalled();
  });

  it("publishes only after verifying recordings and annotations", async () => {
    const repo = repository();
    const row = game("g", "hash");
    const items: Annotation[] = [
      { kind: "sessionComments", key: "s", value: "comment" },
    ];
    const beforePublish = vi.fn();
    await stageLibrary(
      repo as unknown as Repository,
      snapshot([row]),
      [row],
      items,
      new AbortController().signal,
      beforePublish,
    );
    expect(beforePublish).toHaveBeenCalledOnce();
    expect(repo.publish).toHaveBeenCalledWith(
      "/library",
      1,
      1,
      expect.any(String),
    );
    expect(repo.readAnnotations.mock.invocationCallOrder[0]!).toBeLessThan(
      repo.publish.mock.invocationCallOrder[0]!,
    );
  });

  it("does not publish when annotation verification fails", async () => {
    const repo = repository();
    repo.readAnnotations.mockResolvedValueOnce([]);
    await expect(
      stageLibrary(
        repo as unknown as Repository,
        snapshot([]),
        [],
        [{ kind: "sessionComments", key: "s", value: "comment" }],
        new AbortController().signal,
      ),
    ).rejects.toThrow("Library verification failed");
    expect(repo.publish).not.toHaveBeenCalled();
  });
});
