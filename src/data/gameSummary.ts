import { recordedRules, romRegion } from "./matchFormat.js";
import {
  getSeatedPorts,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";
import type { ReplayFileSource } from "./replayFileSource.js";
import { computeEdgeGuardEvents, computeEdgeGuardStats } from "../edgeGuard.js";
import {
  computeClassifiedSituations,
  hopelessEnteredFrameIndices,
  edgeGuardEffectivenessScore,
} from "../classifiedSituations.js";
import { computeLedgeTrapEvents, computeLedgeTrapStats } from "../ledgeTrap.js";
import {
  computeAngelInvincibilityEvents,
  computeAngelInvincibilityStats,
} from "../angelInvincibility.js";
import {
  computeNeutralHitsStats,
  computeNeutralHitEvents,
  type NeutralOpeningReason,
} from "../neutralHits.js";
import { computeKillCombos } from "../combos.js";
import { computeMicroStats, type MicroStatCounts } from "../microStats.js";
import type { NeutralMoveId } from "../neutralMoves.js";
import type { LoadedReplay } from "../replaySource.js";

/** Pooled per-reason opening counts, keyed by `NeutralOpeningReason`. */
export type OpeningReasonCounts = Partial<Record<NeutralOpeningReason, number>>;

/** Pooled per-move opening counts, keyed by `NeutralMoveId`. */
export type OpeningMoveCounts = Partial<Record<NeutralMoveId, number>>;

export interface KillComboSummary {
  readonly hitCount: number;
  readonly startDamage: number;
  readonly endDamage: number;
}

export interface RawCounters {
  recoverySituations: number;
  recoverySuccesses: number;
  /** Sum of edgeGuardEffectivenessScore() across every in-scope situation this port edge-guarded. */
  edgeGuardEffectivenessSum: number;
  /** Count of situations included in edgeGuardEffectivenessSum -- divide to get the average. */
  edgeGuardEffectivenessCount: number;
  ledgeGetupSituations: number;
  ledgeGetupSuccesses: number;
  ledgeTrapSituations: number;
  ledgeTrapSuccesses: number;
  angelAvoidSituations: number;
  angelAvoidSuccesses: number;
  neutralHitsLanded: number;
  stocksTaken: number;
  killCombos?: number;
  combosList?: KillComboSummary[];

  /** Neutral openings this port won (landed the initiating hit/grab). */
  openingsWon?: number;
  /** Neutral openings this port conceded (was hit/grabbed first). */
  openingsLost?: number;
  /** Openings won, broken out by why the opponent was caught. */
  openingsWonByReason?: OpeningReasonCounts;
  /** Openings lost, broken out by how this port was caught. */
  openingsLostByReason?: OpeningReasonCounts;
  /** Openings won, broken out by the move this port landed. */
  openingsWonByMove?: OpeningMoveCounts;
  /** Openings lost, broken out by the opponent move that opened this port up. */
  openingsLostByMove?: OpeningMoveCounts;
  /** Openings won that reversed an active disadvantage or scramble (`isReversal`). */
  openingsWonByReversal?: number;
  /** Openings conceded that were reversals by the opponent (`isReversal`). */
  openingsLostByReversal?: number;
  /** Total damage dealt across all openings this port won. */
  damageDealtOnOpenings?: number;
  /** Total damage taken *while holding advantage* on openings this port won (the "leak"). */
  damageLeakOnOpenings?: number;
  /** Openings won that were converted all the way to a kill. */
  openingsConvertedToKill?: number;

  /**
   * Granular/secondary stats not shown as top-level numbers yet - see microStats.ts. Tracked so
   * trends are visible once surfaced, without waiting on a UI for every new one.
   */
  microStats?: MicroStatCounts;
}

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
  rules?: import("./matchFormat").Rules;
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

export function createEmptyCounters(): RawCounters {
  return {
    recoverySituations: 0,
    recoverySuccesses: 0,
    edgeGuardEffectivenessSum: 0,
    edgeGuardEffectivenessCount: 0,
    ledgeGetupSituations: 0,
    ledgeGetupSuccesses: 0,
    ledgeTrapSituations: 0,
    ledgeTrapSuccesses: 0,
    angelAvoidSituations: 0,
    angelAvoidSuccesses: 0,
    neutralHitsLanded: 0,
    stocksTaken: 0,
    killCombos: 0,
    combosList: [],
    openingsWon: 0,
    openingsLost: 0,
    openingsWonByReason: {},
    openingsLostByReason: {},
    openingsWonByMove: {},
    openingsLostByMove: {},
    openingsWonByReversal: 0,
    openingsLostByReversal: 0,
    damageDealtOnOpenings: 0,
    damageLeakOnOpenings: 0,
    openingsConvertedToKill: 0,
    microStats: {},
  };
}

/**
 * Computes raw integer counters for a given port from a parsed replay.
 */
export function computeRawCountersForPort(
  replay: Replay,
  port: PortIndex,
): RawCounters {
  const seated = getSeatedPorts(replay);
  if (seated.length !== 2 || !seated.includes(port)) {
    return createEmptyCounters();
  }

  const edgeEvents = computeEdgeGuardEvents(replay);
  const ledgeEvents = computeLedgeTrapEvents(replay);
  const angelEvents = computeAngelInvincibilityEvents(replay);

  // Situations the recovery classifier confirmed were unsurvivable at entry are excluded from
  // Recovery% entirely, here as well as in the per-match panel (matchView.ts) -- this is what
  // feeds the library-wide aggregate stats. See edgeGuard.ts's computeEdgeGuardStats doc comment
  // and docs/superpowers/specs/2026-09-10-classifier-aware-recovery-stats.md.
  const classifiedSituations = computeClassifiedSituations(replay);
  const hopelessFrames = hopelessEnteredFrameIndices(classifiedSituations);
  const edgeStats = computeEdgeGuardStats(edgeEvents, port, hopelessFrames);

  let edgeGuardEffectivenessSum = 0;
  let edgeGuardEffectivenessCount = 0;
  for (const situation of classifiedSituations) {
    if (situation.edgeGuardingPort !== port) continue;
    const score = edgeGuardEffectivenessScore(situation);
    if (score !== null) {
      edgeGuardEffectivenessSum += score;
      edgeGuardEffectivenessCount++;
    }
  }
  const ledgeStats = computeLedgeTrapStats(ledgeEvents, port);
  const angelStats = computeAngelInvincibilityStats(angelEvents, port);
  const neutralStats = computeNeutralHitsStats(replay, port);
  const allCombos = computeKillCombos(replay);
  const playerCombos = allCombos.filter((c) => c.attackerPort === port);
  const combosList: KillComboSummary[] = playerCombos.map((c) => ({
    hitCount: c.hitCount,
    startDamage: Math.round(c.startDamage),
    endDamage: Math.round(c.endDamage),
  }));

  const openingEvents = computeNeutralHitEvents(replay);
  let openingsWon = 0;
  let openingsLost = 0;
  const openingsWonByReason: OpeningReasonCounts = {};
  const openingsLostByReason: OpeningReasonCounts = {};
  const openingsWonByMove: OpeningMoveCounts = {};
  const openingsLostByMove: OpeningMoveCounts = {};
  let openingsWonByReversal = 0;
  let openingsLostByReversal = 0;
  let damageDealtOnOpenings = 0;
  let damageLeakOnOpenings = 0;
  let openingsConvertedToKill = 0;

  for (const event of openingEvents) {
    if (event.attackerPort === port) {
      openingsWon++;
      openingsWonByReason[event.reason] =
        (openingsWonByReason[event.reason] ?? 0) + 1;
      if (event.attackerMove) {
        openingsWonByMove[event.attackerMove] =
          (openingsWonByMove[event.attackerMove] ?? 0) + 1;
      }
      if (event.isReversal) openingsWonByReversal++;
      damageDealtOnOpenings += event.totalDamageDealt ?? 0;
      damageLeakOnOpenings += event.damageTakenDuringAdvantage ?? 0;
      if (event.convertedToKill) openingsConvertedToKill++;
    } else if (event.victimPort === port) {
      openingsLost++;
      openingsLostByReason[event.reason] =
        (openingsLostByReason[event.reason] ?? 0) + 1;
      if (event.attackerMove) {
        openingsLostByMove[event.attackerMove] =
          (openingsLostByMove[event.attackerMove] ?? 0) + 1;
      }
      if (event.isReversal) openingsLostByReversal++;
    }
  }

  const microStats = computeMicroStats(replay, port);

  return {
    recoverySituations: edgeStats.recoverySituations,
    recoverySuccesses: edgeStats.recoverySuccesses,
    edgeGuardEffectivenessSum,
    edgeGuardEffectivenessCount,
    ledgeGetupSituations: ledgeStats.ledgeGetupSituations,
    ledgeGetupSuccesses: ledgeStats.ledgeGetupSuccesses,
    ledgeTrapSituations: ledgeStats.ledgeTrapSituations,
    ledgeTrapSuccesses: ledgeStats.ledgeTrapSuccesses,
    angelAvoidSituations: angelStats.avoidSituations,
    angelAvoidSuccesses: angelStats.avoidSuccesses,
    neutralHitsLanded: neutralStats.totalHitsLanded,
    stocksTaken: neutralStats.stocksTaken,
    killCombos: playerCombos.length,
    combosList,
    openingsWon,
    openingsLost,
    openingsWonByReason,
    openingsLostByReason,
    openingsWonByMove,
    openingsLostByMove,
    openingsWonByReversal,
    openingsLostByReversal,
    damageDealtOnOpenings,
    damageLeakOnOpenings,
    openingsConvertedToKill,
    microStats,
  };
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
  const seated = getSeatedPorts(replay);

  const ports: GamePortSummary[] = seated.map((port) => {
    const name = replay.matchStart.playerNames[port] || "";
    let finalStocks = 0;
    if (replay.matchResult) {
      const p = replay.matchResult.placements[port];
      finalStocks = p !== undefined && p >= 0 ? p + 1 : 0;
    } else if (replay.frames.length > 0) {
      const lastFrame = replay.frames[replay.frames.length - 1];
      const state = lastFrame?.ports[port]?.state;
      if (state) {
        finalStocks =
          state.stocksRemaining >= 0 ? state.stocksRemaining + 1 : 0;
      }
    }

    let startStocks: number | undefined;
    for (let fIdx = 0; fIdx < Math.min(replay.frames.length, 30); fIdx++) {
      const state = replay.frames[fIdx]?.ports[port]?.state;
      if (state && state.stocksRemaining >= 0) {
        startStocks = state.stocksRemaining + 1;
        break;
      }
    }
    if (startStocks === undefined) {
      startStocks = (replay.matchSettings?.stockCountSetting ?? 3) + 1;
    }

    return {
      port,
      playerName: name,
      characterId: replay.matchSettings?.characterId[port] ?? 0,
      finalStocks,
      startStocks,
    };
  });

  const seatedStartStocks = ports.map((p) => p.startStocks);
  const isUnevenStockStart =
    seated.length === 2 &&
    seatedStartStocks.length === 2 &&
    seatedStartStocks[0] !== undefined &&
    seatedStartStocks[1] !== undefined &&
    seatedStartStocks[0] !== seatedStartStocks[1];

  const statsByPort: Partial<Record<PortIndex, RawCounters>> = {};
  if (!indexOnly && seated.length === 2) {
    for (const port of seated) {
      statsByPort[port] = computeRawCountersForPort(replay, port);
    }
  }

  const stageId = replay.matchSettings?.stageId ?? 0;
  const id = replayIdFor(replay.header, replay.frames.length);

  return {
    id,
    sourceName,
    recordedAt,
    stageId,
    romRegion: romRegion(replay),
    rules: recordedRules(replay),
    frameCount: replay.frames.length,
    isComplete: true,
    ports,
    lobbyNames: replay.matchStart.playerNames.filter((n) => n.length > 0),
    statsByPort,
    source,
    isUnevenStockStart,
  };
}
