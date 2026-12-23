import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { GameSummary } from "../data/gameSummary.js";
import { importReplayFiles, type ImportError } from "../data/importer.js";
import type { ReplayFileSource } from "../data/replayFileSource.js";

export interface OpenedFileInfo {
  /** Absolute normalized filesystem path. */
  path: string;
  /** Basename of the file (e.g. `20260813-175723-George-Harold.rmgr`). */
  name: string;
  size: number;
  /** Modification time in milliseconds since epoch (matches `tauri-plugin-fs` stat). */
  mtime: number;
}

/** Thin wrapper over the Rust open-file commands/events; the mock seam for unit tests. */
export interface OpenedFilesAdapter {
  takeOpenedFiles(): Promise<OpenedFileInfo[]>;
  onOpenedFiles(cb: (files: OpenedFileInfo[]) => void): Promise<() => void>;
  readOpenedFile(path: string): Promise<Uint8Array>;
  /**
   * Canonicalizes `root` on the OS side so symlinked library roots, macOS
   * `/tmp` -> `/private/tmp`, symlinked subfolders, and Windows mapped drives
   * classify accurately. Falls back to lexical `relativePathInRoot` if omitted.
   */
  classifyInRoot?(root: string, path: string): Promise<string | null>;
}

export const tauriOpenedFiles: OpenedFilesAdapter = {
  takeOpenedFiles: () => invoke<OpenedFileInfo[]>("take_opened_files"),
  onOpenedFiles: (cb) =>
    listen<OpenedFileInfo[]>("open-replay-files", (event) => cb(event.payload)),
  async readOpenedFile(path) {
    const buffer = await invoke<ArrayBuffer>("read_opened_file", { path });
    return new Uint8Array(buffer);
  },
  classifyInRoot: (root, path) =>
    invoke<string | null>("classify_opened_file", { root, path }),
};

const isReplayName = (name: string): boolean =>
  name.toLowerCase().endsWith(".rmgr");

const WINDOWS_PATH_RE = /^([a-zA-Z]:\/|\/\/)/;

/**
 * Lexical fallback: if `filePath` is inside `root`, returns its forward-slash
 * relative path (matching `ReplayFileSource.meta.sourcePath` on desktop);
 * otherwise `null`. Compares Windows drive/UNC prefixes case-insensitively
 * while preserving the file's original relative casing.
 */
export function relativePathInRoot(
  root: string,
  filePath: string,
): string | null {
  const normRoot = root.replace(/\\/g, "/").replace(/\/+$/, "");
  const normFile = filePath.replace(/\\/g, "/");
  if (!normRoot) return null;
  const prefix = `${normRoot}/`;
  const matches = WINDOWS_PATH_RE.test(normRoot)
    ? normFile.toLowerCase().startsWith(prefix.toLowerCase())
    : normFile.startsWith(prefix);
  if (!matches) return null;
  const rel = normFile.slice(prefix.length);
  return rel.length > 0 ? rel : null;
}

export function fromOpenedFile(
  adapter: OpenedFilesAdapter,
  file: OpenedFileInfo,
  sourcePath: string,
): ReplayFileSource {
  return {
    meta: {
      sourcePath,
      size: file.size,
      lastModified: file.mtime,
    },
    name: file.name,
    read: () => adapter.readOpenedFile(file.path),
  };
}

export interface OpenReplayFilesDeps {
  adapter: OpenedFilesAdapter;
  /** Current library folder path, or `null` if unavailable/missing. */
  getLibraryRoot(): string | null;
  /** Imports library-folder sources into the persistent library and returns summaries + errors. */
  importLibrarySources(sources: ReplayFileSource[]): Promise<{
    summaries: GameSummary[];
    errors: ImportError[];
  }>;
  /** Looks up a summary already present in the library by game ID. */
  getLibrarySummaryById(id: string): GameSummary | undefined;
  /** Stores an outside-library summary for this session only (without polluting library stats). */
  registerStandaloneSummary(summary: GameSummary): void;
  /** Re-applies hand-set perspectives from the library's project file. */
  applyPerspectives(): Promise<void>;
  /** Override for unit tests; defaults to `importReplayFiles`. */
  parseExternalFiles?: (sources: readonly ReplayFileSource[]) => Promise<{
    games: { summary: GameSummary }[];
    errors: ImportError[];
  }>;
}

export interface OpenReplayFilesResult {
  gameId: string | null;
  errors: ImportError[];
}

/**
 * Prepares OS-opened `.rmgr` files for playback and returns the game ID to open
 * (the first valid file in `files`) alongside any parse errors.
 *
 * Files inside the library folder go through the normal library import path (hitting
 * the IndexedDB fast path when already cached); files outside the library folder are
 * matched against existing library entries by game ID or kept session-only so opening
 * a one-off replay (e.g. from Downloads) doesn't pollute library stats or leave a
 * missing-file entry behind after restart. (Match notes and video links are keyed by
 * game ID so any notes added while viewing still reattach if the file is later moved
 * into the library.)
 */
export async function resolveOpenedReplayFiles(
  files: readonly OpenedFileInfo[],
  deps: OpenReplayFilesDeps,
): Promise<OpenReplayFilesResult> {
  const rmgrFiles = files.filter((f) => isReplayName(f.name));
  if (rmgrFiles.length === 0) return { gameId: null, errors: [] };

  const root = deps.getLibraryRoot();
  const libraryItems: { index: number; source: ReplayFileSource }[] = [];
  const externalItems: { index: number; source: ReplayFileSource }[] = [];

  for (let i = 0; i < rmgrFiles.length; i++) {
    const file = rmgrFiles[i]!;
    let relPath: string | null = null;
    if (root) {
      relPath = deps.adapter.classifyInRoot
        ? await deps.adapter.classifyInRoot(root, file.path)
        : relativePathInRoot(root, file.path);
    }
    if (relPath !== null) {
      libraryItems.push({
        index: i,
        source: fromOpenedFile(deps.adapter, file, relPath),
      });
    } else {
      externalItems.push({
        index: i,
        source: fromOpenedFile(deps.adapter, file, file.name),
      });
    }
  }

  const errors: ImportError[] = [];
  let firstLibraryId: string | null = null;
  if (libraryItems.length > 0) {
    const result = await deps.importLibrarySources(
      libraryItems.map((item) => item.source),
    );
    errors.push(...result.errors);
    await deps.applyPerspectives();
    firstLibraryId = result.summaries[0]?.id ?? null;
  }

  let firstExternalId: string | null = null;
  if (externalItems.length > 0) {
    const parseExternal =
      deps.parseExternalFiles ??
      ((files: ReplayFileSource[]) =>
        importReplayFiles(files, undefined, undefined, true));
    const { games, errors: externalErrors } = await parseExternal(
      externalItems.map((item) => item.source),
    );
    for (const err of externalErrors) {
      console.warn(`Could not open ${err.fileName}: ${err.error}`);
      errors.push(err);
    }
    for (const { summary } of games) {
      const existing = deps.getLibrarySummaryById(summary.id);
      if (existing) {
        if (!existing.source) existing.source = summary.source;
        firstExternalId ??= existing.id;
      } else {
        deps.registerStandaloneSummary(summary);
        firstExternalId ??= summary.id;
      }
    }
  }

  const firstLibIndex = libraryItems[0]?.index ?? Infinity;
  const firstExtIndex = externalItems[0]?.index ?? Infinity;
  const gameId =
    firstLibIndex <= firstExtIndex
      ? (firstLibraryId ?? firstExternalId)
      : (firstExternalId ?? firstLibraryId);

  return { gameId, errors };
}
