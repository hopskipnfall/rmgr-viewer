import { computeRawCountersForPort } from "@hopskipnfall/rmgr-analysis/detectors";
import { describeMatch, type RawCounters } from "@hopskipnfall/rmgr-analysis";
import type { PortIndex } from "@hopskipnfall/rmgr";
import type { ReplayFileSource } from "./replayFileSource.js";
import type { LoadedReplay } from "../replaySource.js";

export interface GamePortSummary {
  port: PortIndex;
  playerName: string;
  characterId: number;
  finalStocks: number;
  startStocks?: number;
}

export interface GameSummary {
  /** Runtime projection of StoredGame.analysisVersion. Missing on samples and fresh summaries. */
  analysisVersion?: number;
  romRegion?: "J" | "U";
  rules?: import("@hopskipnfall/rmgr-analysis").Rules;
  id: string;
  sourceName: string;
  recordedAt: Date;
  stageId: number;
  frameCount: number;
  /**
   * Always true as of format v5 - the parser throws rather than returning a
   * partial Replay for a truncated file (docs/RMGR_SPEC.md §2/§3.4), so
   * there's no "truncated recording" case to represent. Kept as a field
   * (rather than removed) to avoid rippling through every fixture/serialized
   * summary that still sets it.
   */
  isComplete: boolean;
  ports: GamePortSummary[];
  /**
   * Every named player in the lobby (the header's playerNames, in port
   * order), including anyone sitting this game out - 3-4 player lobbies
   * rotate who plays. Used to group a rotation night into one session.
   * Undefined for summaries from before ANALYSIS_VERSION 2.
   */
  lobbyNames?: string[];
  statsByPort: Partial<Record<PortIndex, RawCounters>>;
  manualPerspectivePort?: PortIndex | null;
  source: ReplayFileSource | null;
  url?: string;
  isBundledSample?: boolean;
  isUnevenStockStart?: boolean;
}

/**
 * Deterministic fast string hash (FNV-1a 32-bit + length) for generating stable game IDs.
 */
function hashString(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * A game's identity: its recording timestamp plus its frame count. Both
 * come from the recording itself, so the ID survives renaming or moving
 * the file and editing player-name metadata. File-format versions are
 * deliberately excluded - a fixed re-export of the same game should
 * replace its cached entry, not appear as a second game (see
 * docs/superpowers/specs/2026-09-15-persistent-library-design.md §1).
 */
export function gameIdFor(
  recordedAtEpochMillis: number,
  frameCount: number,
): string {
  return `g_${recordedAtEpochMillis.toString(36)}_${frameCount.toString(36)}`;
}

/**
 * A replay's library id. A v7 file carries a stable random `fileId` that survives metadata edits
 * (changed bytes, hash and filename), so it is the identity: `f_<uuid>`. Older files have none and
 * fall back to `gameIdFor(...)`. The `f_` / `g_` prefixes keep the two id spaces from colliding
 * (every id starts with one or the other, never both).
 */
export function replayIdFor(
  header: { fileId: string | null; recordedAtEpochMillis: number },
  frameCount: number,
): string {
  return header.fileId !== null
    ? `f_${header.fileId}`
    : gameIdFor(header.recordedAtEpochMillis, frameCount);
}

/**
 * The pre-persistence, filename-based game ID. Only kept so data stored
 * under old IDs (YouTube video links) can be migrated to `gameIdFor` IDs.
 */
export function legacyGameId(
  sourceName: string,
  recordedAtEpochMillis: number,
  stageId: number,
  frameCount: number,
  ports: { port: PortIndex; characterId: number; name: string }[],
): string {
  const portKey = ports
    .map((p) => `${p.port}:${p.characterId}:${p.name}`)
    .join(",");
  const rawKey = `${sourceName}|${recordedAtEpochMillis}|${stageId}|${frameCount}|${portKey}`;
  return `g_${hashString(rawKey)}`;
}

/**
 * JSON-serializable form of the fields `summarizeReplay()` computes (i.e.
 * everything except `recordedAt`, which becomes an ISO string, and
 * `source`/`url`/`isBundledSample`/`manualPerspectivePort`, which are
 * either not applicable or assigned by the caller afterward).
 *
 * Written by `scripts/generateDemoSummaries.ts` to
 * `public/replays/demo-summaries.json` and read back by `main.ts` at
 * startup, so the app can populate the library list from one small JSON
 * fetch instead of downloading and parsing every bundled demo `.rmgr` file.
 */
export type SerializedGameSummary = Pick<
  GameSummary,
  | "id"
  | "sourceName"
  | "stageId"
  | "frameCount"
  | "isComplete"
  | "ports"
  | "lobbyNames"
  | "romRegion"
  | "rules"
  | "statsByPort"
  | "isUnevenStockStart"
> & {
  recordedAt: string;
};

/**
 * Shape of `public/replays/demo-summaries.json`. `analysisVersion` records
 * which ANALYSIS_VERSION produced `games`, which lets demoSummaries.test.ts
 * use this file as the analysis-output snapshot.
 */
export interface DemoSummariesFile {
  analysisVersion: number;
  games: SerializedGameSummary[];
}

export function serializeGameSummary(
  summary: GameSummary,
): SerializedGameSummary {
  return {
    id: summary.id,
    sourceName: summary.sourceName,
    recordedAt: summary.recordedAt.toISOString(),
    stageId: summary.stageId,
    frameCount: summary.frameCount,
    isComplete: summary.isComplete,
    ports: summary.ports,
    lobbyNames: summary.lobbyNames,
    romRegion: summary.romRegion,
    rules: summary.rules,
    statsByPort: summary.statsByPort,
    isUnevenStockStart: summary.isUnevenStockStart,
  };
}

export function deserializeGameSummary(
  serialized: SerializedGameSummary,
): GameSummary {
  return {
    id: serialized.id,
    sourceName: serialized.sourceName,
    recordedAt: new Date(serialized.recordedAt),
    stageId: serialized.stageId,
    frameCount: serialized.frameCount,
    isComplete: serialized.isComplete,
    ports: serialized.ports,
    lobbyNames: serialized.lobbyNames,
    romRegion: serialized.romRegion,
    rules: serialized.rules,
    statsByPort: serialized.statsByPort,
    source: null,
    isUnevenStockStart: serialized.isUnevenStockStart,
  };
}

/**
 * Converts a parsed Replay into a compact GameSummary (~1KB) and allows
 * discarding the large Replay instance from memory.
 */
export function summarizeReplay(
  loaded: LoadedReplay,
  source: ReplayFileSource | null = null,
  indexOnly = false,
): GameSummary {
  const { replay, sourceName, recordedAt } = loaded;
  const match = describeMatch(replay);

  const ports: GamePortSummary[] = match.players.map((p) => ({
    port: p.port,
    playerName: p.name,
    characterId: p.characterId ?? 0,
    finalStocks: p.finalStocks,
    startStocks: p.startStocks,
  }));

  // Only 1v1 games are flagged; stored summaries have always meant that.
  const isUnevenStockStart = ports.length === 2 && match.unevenStockStart;

  const statsByPort: Partial<Record<PortIndex, RawCounters>> = {};
  if (!indexOnly && ports.length === 2) {
    for (const { port } of ports) {
      statsByPort[port] = computeRawCountersForPort(replay, port);
    }
  }

  const stageId = match.stageId ?? 0;
  const id = replayIdFor(replay.header, replay.frames.length);

  return {
    id,
    sourceName,
    recordedAt,
    stageId,
    romRegion: match.region,
    rules: match.rules,
    frameCount: replay.frames.length,
    isComplete: true,
    ports,
    lobbyNames: replay.matchStart.playerNames.filter((n) => n.length > 0),
    statsByPort,
    source,
    isUnevenStockStart,
  };
}
