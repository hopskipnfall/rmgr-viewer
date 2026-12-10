import { describe, expect, it, vi } from "vitest";
import type { GameSummary } from "../data/gameSummary.js";
import type { ReplayFileSource } from "../data/replayFileSource.js";
import {
  fromOpenedFile,
  relativePathInRoot,
  resolveOpenedReplayFiles,
  type OpenedFileInfo,
  type OpenedFilesAdapter,
} from "./openedFiles.js";

function makeAdapter(
  bytesByPath: Record<string, Uint8Array> = {},
): OpenedFilesAdapter & { readOpenedFile: ReturnType<typeof vi.fn> } {
  return {
    takeOpenedFiles: vi.fn(async () => []),
    onOpenedFiles: vi.fn(async () => () => {}),
    readOpenedFile: vi.fn(
      async (path: string) => bytesByPath[path] ?? new Uint8Array(),
    ),
  };
}

function makeSummary(id: string, source: ReplayFileSource | null): GameSummary {
  return {
    id,
    sourceName: source?.name ?? `${id}.rmgr`,
    recordedAt: new Date(0),
    stageId: 0,
    frameCount: 100,
    isComplete: true,
    ports: [],
    statsByPort: {},
    source,
  };
}

describe("relativePathInRoot", () => {
  it("extracts relative POSIX paths and ignores sibling prefixes", () => {
    expect(
      relativePathInRoot(
        "/Users/me/Documents/Replays",
        "/Users/me/Documents/Replays/game.rmgr",
      ),
    ).toBe("game.rmgr");
    expect(
      relativePathInRoot(
        "/Users/me/Documents/Replays/",
        "/Users/me/Documents/Replays/sub/dir/game.rmgr",
      ),
    ).toBe("sub/dir/game.rmgr");
    expect(
      relativePathInRoot(
        "/Users/me/Documents/Replays",
        "/Users/me/Documents/Replays2/game.rmgr",
      ),
    ).toBeNull();
    expect(
      relativePathInRoot(
        "/Users/me/Documents/Replays",
        "/Users/me/Downloads/game.rmgr",
      ),
    ).toBeNull();
  });

  it("matches Windows drive and UNC roots case-insensitively while keeping filename case", () => {
    expect(
      relativePathInRoot(
        "C:\\Users\\Me\\Documents\\Replays",
        "c:\\users\\me\\documents\\replays\\Set1\\Game1.RMGR",
      ),
    ).toBe("Set1/Game1.RMGR");
    expect(
      relativePathInRoot(
        "\\\\Server\\Share\\Replays",
        "\\\\server\\share\\replays\\match.rmgr",
      ),
    ).toBe("match.rmgr");
    expect(
      relativePathInRoot(
        "C:\\Users\\Me\\Documents\\Replays",
        "D:\\Downloads\\match.rmgr",
      ),
    ).toBeNull();
  });
});

describe("fromOpenedFile", () => {
  it("builds lazy ReplayFileSource backed by readOpenedFile", async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const adapter = makeAdapter({ "/tmp/a.rmgr": bytes });
    const source = fromOpenedFile(
      adapter,
      { path: "/tmp/a.rmgr", name: "a.rmgr", size: 4, mtime: 42 },
      "sub/a.rmgr",
    );
    expect(source.name).toBe("a.rmgr");
    expect(source.meta).toEqual({
      sourcePath: "sub/a.rmgr",
      size: 4,
      lastModified: 42,
    });
    expect(adapter.readOpenedFile).not.toHaveBeenCalled();
    expect(await source.read()).toEqual(bytes);
    expect(adapter.readOpenedFile).toHaveBeenCalledWith("/tmp/a.rmgr");
  });
});

describe("resolveOpenedReplayFiles", () => {
  it("imports files inside the library folder with root-relative sourcePath", async () => {
    const adapter = makeAdapter();
    const importLibrarySources = vi.fn(async (sources: ReplayFileSource[]) =>
      sources.map((s) => makeSummary("lib-game-1", s)),
    );
    const applyPerspectives = vi.fn(async () => {});
    const registerStandaloneSummary = vi.fn();

    const id = await resolveOpenedReplayFiles(
      [
        {
          path: "/docs/Replays/tourney/gf.rmgr",
          name: "gf.rmgr",
          size: 123,
          mtime: 999,
        },
      ],
      {
        adapter,
        getLibraryRoot: () => "/docs/Replays",
        importLibrarySources,
        getLibrarySummaryById: () => undefined,
        registerStandaloneSummary,
        applyPerspectives,
      },
    );

    expect(id).toBe("lib-game-1");
    expect(importLibrarySources).toHaveBeenCalledTimes(1);
    expect(importLibrarySources.mock.calls[0]![0][0]!.meta).toEqual({
      sourcePath: "tourney/gf.rmgr",
      size: 123,
      lastModified: 999,
    });
    expect(applyPerspectives).toHaveBeenCalledTimes(1);
    expect(registerStandaloneSummary).not.toHaveBeenCalled();
  });

  it("opens external files standalone without importing them into the library", async () => {
    const adapter = makeAdapter();
    const importLibrarySources = vi.fn(async () => []);
    const applyPerspectives = vi.fn(async () => {});
    const standalone: GameSummary[] = [];

    const id = await resolveOpenedReplayFiles(
      [
        {
          path: "/Users/me/Downloads/friend.rmgr",
          name: "friend.rmgr",
          size: 500,
          mtime: 1000,
        },
      ],
      {
        adapter,
        getLibraryRoot: () => "/Users/me/Documents/Replays",
        importLibrarySources,
        getLibrarySummaryById: () => undefined,
        registerStandaloneSummary: (s) => standalone.push(s),
        applyPerspectives,
        parseExternalFiles: async (sources) => ({
          games: sources.map((s) => ({ summary: makeSummary("ext-1", s) })),
          errors: [],
        }),
      },
    );

    expect(id).toBe("ext-1");
    expect(importLibrarySources).not.toHaveBeenCalled();
    expect(applyPerspectives).not.toHaveBeenCalled();
    expect(standalone).toHaveLength(1);
    expect(standalone[0]!.id).toBe("ext-1");
    expect(standalone[0]!.source?.name).toBe("friend.rmgr");
  });

  it("reuses an existing library entry when an external file matches its game ID", async () => {
    const adapter = makeAdapter();
    const existing = makeSummary("shared-id", null);
    const registerStandaloneSummary = vi.fn();

    const id = await resolveOpenedReplayFiles(
      [
        {
          path: "/tmp/copy.rmgr",
          name: "copy.rmgr",
          size: 200,
          mtime: 50,
        },
      ],
      {
        adapter,
        getLibraryRoot: () => "/docs/Replays",
        importLibrarySources: vi.fn(async () => []),
        getLibrarySummaryById: (gid) =>
          gid === "shared-id" ? existing : undefined,
        registerStandaloneSummary,
        applyPerspectives: vi.fn(async () => {}),
        parseExternalFiles: async (sources) => ({
          games: sources.map((s) => ({ summary: makeSummary("shared-id", s) })),
          errors: [],
        }),
      },
    );

    expect(id).toBe("shared-id");
    expect(existing.source?.name).toBe("copy.rmgr");
    expect(registerStandaloneSummary).not.toHaveBeenCalled();
  });

  it("ignores non-.rmgr files and handles missing library root gracefully", async () => {
    const adapter = makeAdapter();
    const standalone: GameSummary[] = [];
    const files: OpenedFileInfo[] = [
      { path: "/tmp/notes.txt", name: "notes.txt", size: 10, mtime: 1 },
      { path: "/tmp/MATCH.RMGR", name: "MATCH.RMGR", size: 20, mtime: 2 },
    ];

    const id = await resolveOpenedReplayFiles(files, {
      adapter,
      getLibraryRoot: () => null,
      importLibrarySources: vi.fn(async () => []),
      getLibrarySummaryById: () => undefined,
      registerStandaloneSummary: (s) => standalone.push(s),
      applyPerspectives: vi.fn(async () => {}),
      parseExternalFiles: async (sources) => ({
        games: sources.map((s) => ({ summary: makeSummary("upper-1", s) })),
        errors: [],
      }),
    });

    expect(id).toBe("upper-1");
    expect(standalone).toHaveLength(1);
  });
});
