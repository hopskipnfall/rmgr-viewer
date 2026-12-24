/**
 * Precomputes `GameSummary` data for the bundled demo `.rmgr` replays and
 * writes it to `public/replays/demo-summaries.json`.
 *
 * Why: on startup, demo mode used to fetch and fully parse every demo
 * `.rmgr` file just to build the small per-game summary the library list
 * needs (character matchups, stage, duration, stats, ...). Those files can
 * be large, so that meant a lot of network + CPU work before the user saw
 * anything. Precomputing the summaries once (here, offline) lets the app
 * fetch one small JSON file at startup instead, and lazily fetch+parse an
 * individual replay's full frame data only when the user opens that
 * specific game (see `replaySource.ts` and the "match" route handler in
 * `main.ts`).
 *
 * Run with `npm run generate:demo-summaries` whenever a demo replay file
 * is added, removed, or replaced (also update `DEMO_REPLAY_FILENAMES` in
 * `src/data/demoReplayFiles.ts` if the set of files changes).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readReplay } from "@hopskipnfall/rmgr-analysis";
import {
  serializeGameSummary,
  summarizeReplay,
  type DemoSummariesFile,
  type SerializedGameSummary,
} from "../src/data/gameSummary.js";
import { ANALYSIS_VERSION } from "../src/data/analysisVersion.js";
import type { LoadedReplay } from "../src/replaySource.js";
import { DEMO_REPLAY_FILENAMES } from "../src/data/demoReplayFiles.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const replaysDir = resolve(__dirname, "../public/replays");
const outPath = resolve(replaysDir, "demo-summaries.json");

async function loadReplayFromDisk(filename: string): Promise<LoadedReplay> {
  const buffer = readFileSync(resolve(replaysDir, filename));
  const bytes = new Uint8Array(
    buffer.buffer,
    buffer.byteOffset,
    buffer.byteLength,
  );
  const replay = await readReplay(bytes);
  return {
    replay,
    sourceName: filename,
    recordedAt: new Date(replay.header.recordedAtEpochMillis),
  };
}

async function main(): Promise<void> {
  const results: SerializedGameSummary[] = [];

  for (const filename of DEMO_REPLAY_FILENAMES) {
    const loaded = await loadReplayFromDisk(filename);
    const summary = summarizeReplay(loaded, null);
    results.push(serializeGameSummary(summary));
    console.log(`Summarized ${filename}`);
  }

  // This file is also the analysis-output snapshot (demoSummaries.test.ts).
  // Refuse to silently change its contents under the same ANALYSIS_VERSION -
  // users' cached summaries would never be marked stale. A pre-versioning
  // file (a bare array) counts as version 0.
  if (existsSync(outPath)) {
    const previous = JSON.parse(readFileSync(outPath, "utf8")) as
      DemoSummariesFile | SerializedGameSummary[];
    const old: DemoSummariesFile = Array.isArray(previous)
      ? { analysisVersion: 0, games: previous }
      : previous;
    const changed = JSON.stringify(old.games) !== JSON.stringify(results);
    if (changed && old.analysisVersion === ANALYSIS_VERSION) {
      throw new Error(
        "Analysis output changed under the same ANALYSIS_VERSION - it needs a bump in @hopskipnfall/rmgr-analysis.",
      );
    }
  }

  const out: DemoSummariesFile = {
    analysisVersion: ANALYSIS_VERSION,
    games: results,
  };
  writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");
  console.log(`\nWrote ${results.length} summaries to ${outPath}`);
}

main();
