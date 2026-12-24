import {
  getSeatedPorts,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";
import { computeEdgeGuardEvents, computeEdgeGuardStats } from "./edgeGuard.js";
import {
  computeClassifiedSituations,
  hopelessEnteredFrameIndices,
  edgeGuardEffectivenessScore,
} from "./classifiedSituations.js";
import { computeLedgeTrapEvents, computeLedgeTrapStats } from "./ledgeTrap.js";
import {
  computeAngelInvincibilityEvents,
  computeAngelInvincibilityStats,
} from "./angelInvincibility.js";
import {
  computeNeutralHitsStats,
  computeNeutralHitEvents,
  type NeutralOpeningReason,
} from "./neutralHits.js";
import { computeKillCombos } from "./combos.js";
import { computeMicroStats, type MicroStatCounts } from "./microStats.js";
import type { NeutralMoveId } from "./neutralMoves.js";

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
