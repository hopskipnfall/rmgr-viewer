import { INDEX_ONLY, ANALYSIS_VERSION } from "./analysisVersion";
import type { AnalysisWork } from "./analysisLane";
import { readReplay } from "@hopskipnfall/rmgr-analysis";
import { summarizeReplay, type GameSummary } from "./gameSummary.js";
import type { FileMeta, ReplayFileSource } from "./replayFileSource.js";
import type { LoadedReplay } from "../replaySource.js";

export interface ImportProgress {
  loaded: number;
  total: number;
  currentFileName: string;
}

export interface ImportError {
  fileName: string;
  error: string;
}

/** One parsed file: its summary (with `source` set) plus what a persistent cache entry needs. */
export interface ImportedGame {
  summary: GameSummary;
  /** SHA-256 hex of the file's bytes. */
  contentHash: string;
  /** `replay.header.version`. */
  formatVersion: number;
  /** `replay.header.recorderSchemaVersion` for v5 files, or `replay.header.familyVersion` for v6+. */
  recorderSchemaVersion: number;
  meta: FileMeta;
}

export interface ImportResult {
  games: ImportedGame[];
  errors: ImportError[];
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  // Replay bytes always come from ReplayFileSource.read()/readFileSync, never a
  // SharedArrayBuffer, which is all SubtleCrypto's BufferSource excludes.
  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes as Uint8Array<ArrayBuffer>,
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * Yields to the browser's idle time, not just the next macrotask - a plain
 * `setTimeout(fn, 0)` queues another task that competes equally with
 * everything else (including a pending animation frame), which isn't
 * enough to keep something like active replay playback smooth against a
 * background import's per-file parse/summarize bursts (each summarizeReplay()
 * call is a single ~50ms synchronous block - reported by Jonn as choppy
 * playback during a large background re-import, 2026-09-22).
 * requestIdleCallback specifically waits for a gap after rendering, with a
 * `timeout` so a busy page still guarantees forward progress. Falls back to
 * setTimeout where requestIdleCallback isn't available (Safari, and
 * vitest's Node test environment).
 */
function yieldToIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(() => resolve(), { timeout: 200 });
    } else {
      setTimeout(resolve, 0);
    }
  });
}

/**
 * Parses multiple .rmgr files sequentially with event-loop yielding,
 * converts each into a compact GameSummary, and discards the parsed Replay to save memory (§3.1).
 */
export async function importReplayFiles(
  files: readonly ReplayFileSource[],
  onProgress?: (progress: ImportProgress) => void,
  work?: AnalysisWork,
  indexOnly = false,
): Promise<ImportResult> {
  const rmgrFiles = files.filter((f) => f.name.toLowerCase().endsWith(".rmgr"));

  const games: ImportedGame[] = [];
  const errors: ImportError[] = [];

  const total = rmgrFiles.length;

  for (let i = 0; i < total; i++) {
    const file = rmgrFiles[i]!;
    await work?.ready();
    if (work?.stopping?.()) break;
    onProgress?.({
      loaded: i,
      total,
      currentFileName: file.name,
    });

    // Yield so the UI remains responsive and progress renders (§3.5) -
    // see yieldToIdle()'s own comment for why this isn't a plain setTimeout.
    if (!work) await yieldToIdle();

    try {
      const game = work
        ? await work.analyze(file, indexOnly)
        : await analyzeBytes(
            await file.read(),
            file.name,
            file.meta,
            indexOnly,
          );
      game.summary.source = file;
      games.push(game);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        if (work?.stopping?.()) break;
        throw err;
      }
      errors.push({
        fileName: file.name,
        error: (err as Error).message || "Unknown error while parsing replay",
      });
    }
  }

  onProgress?.({
    loaded: total,
    total,
    currentFileName: "",
  });

  return { games, errors };
}

export async function analyzeBytes(
  bytes: Uint8Array,
  sourceName: string,
  meta: FileMeta,
  indexOnly = false,
): Promise<ImportedGame> {
  const replay = await readReplay(bytes);
  const loaded: LoadedReplay = {
    replay,
    sourceName,
    recordedAt: new Date(replay.header.recordedAtEpochMillis),
  };
  const summary = summarizeReplay(loaded, null, indexOnly);
  summary.analysisVersion =
    indexOnly && summary.ports.length === 2 ? INDEX_ONLY : ANALYSIS_VERSION;
  return {
    summary,
    contentHash: await sha256Hex(bytes),
    formatVersion: replay.header.version,
    recorderSchemaVersion:
      replay.header.recorderSchemaVersion ?? replay.header.familyVersion,
    meta,
  };
}
