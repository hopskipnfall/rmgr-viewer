import type { Replay } from "@hopskipnfall/rmgr";
import { readReplay } from "@hopskipnfall/rmgr-analysis";
import type { ReplayFileSource } from "./data/replayFileSource.js";

export interface LoadedReplay {
  replay: Replay;
  /** Display label for wherever this came from - a filename or URL basename. */
  sourceName: string;
  /** Real-world recording start time, from the file's own `header.recordedAtEpochMillis` (docs/RMGR_SPEC.md §3.1). */
  recordedAt: Date;
}

function recordedAtFromReplay(replay: Replay): Date {
  return new Date(replay.header.recordedAtEpochMillis);
}

export async function loadReplayFromSource(
  source: ReplayFileSource,
): Promise<LoadedReplay> {
  const replay = await readReplay(await source.read());
  return {
    replay,
    sourceName: source.name,
    recordedAt: recordedAtFromReplay(replay),
  };
}
