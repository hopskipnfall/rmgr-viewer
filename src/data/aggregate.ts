import { supportsNeutralAnalysis } from "../stageGeometry.js";
import type {
  GameSummary,
  OpeningMoveCounts,
  OpeningReasonCounts,
} from "./gameSummary.js";
import {
  resolvePerspectivePort,
  resolveOpponentPort,
  type Identity,
} from "./identity.js";
import { getCharacterGroup, type CharacterGroup } from "../lookups.js";
import type { NeutralOpeningReason } from "../neutralHits.js";
import type { MicroStatCounts } from "../microStats.js";

export const NEUTRAL_OPENING_REASONS: readonly NeutralOpeningReason[] = [
  "whiff-punish",
  "stuffed-startup",
  "unsafe-hit",
  "missed-z-cancel",
  "shield-pressure",
  "shield-punish",
  "roll-punish",
  "landing-lag",
  "ledge-punish",
  "tech-chase",
  "jump-punish",
  "air-hit",
  "standing-hit",
  "trade",
  "reversal",
  "unknown",
];

export interface FilterCriteria {
  yourCharacterId?: number | "all";
  oppCharacterId?: number | "all";
  opponentName?: string | "all";
  stageId?: number | "all";
}

export interface DerivedRates {
  totalGames: number;
  /** Games on Dream Land or a stage with the same ground. */
  dreamLandGames: number;
  wins: number;
  losses: number;
  winRatePct: number | null;

  recoveryPct: number | null;
  recoverySuccesses: number;
  recoveryTotal: number;

  /** Average Edge Guard Effectiveness score (-50..100) across in-scope situations. */
  edgeGuardEffectivenessAvg: number | null;
  edgeGuardEffectivenessCount: number;

  /**
   * Plain edge guard conversion: of the opponent's recovery situations while
   * this port was edge-guarding, the percentage that ended in a kill (i.e.
   * the opponent's own recoverySituations/recoverySuccesses counters, read
   * from the opposing port for the same games).
   */
  edgeGuardConversionPct: number | null;
  edgeGuardConversionKills: number;
  edgeGuardConversionTotal: number;

  ledgeGetupPct: number | null;
  ledgeGetupSuccesses: number;
  ledgeGetupTotal: number;

  ledgeTrapPct: number | null;
  ledgeTrapSuccesses: number;
  ledgeTrapTotal: number;

  angelAvoidPct: number | null;
  angelAvoidSuccesses: number;
  angelAvoidTotal: number;

  neutralHitsPerStock: number | null;
  neutralHitsLanded: number;
  stocksTaken: number;

  /** Total frames across the Dream Land ground games, for opportunity-rate ("per minute") displays (§5.3). */
  totalFrames: number;

  // Neutral game / opening share (§5.1-5.2) — symmetric, self-normalizing.
  openingsWon: number;
  openingsLost: number;
  /** won / (won + lost) as a percentage — the "Neutral Score" (§6). */
  openingShare: number | null;
  openingsWonByReason: OpeningReasonCounts;
  openingsLostByReason: OpeningReasonCounts;
  openingsWonByMove: OpeningMoveCounts;
  openingsLostByMove: OpeningMoveCounts;
  openingsWonByReversal: number;
  openingsLostByReversal: number;
  /** % of openings won that were reversals (`openingsWonByReversal / openingsWon`). */
  reversalWonPct: number | null;
  /** % of openings conceded that were opponent reversals (`openingsLostByReversal / openingsLost`). */
  reversalLostPct: number | null;

  /** Sum of damage dealt across openings won. */
  damageDealtOnOpenings: number;
  /** Damage per opening won — conversion efficiency. */
  damagePerOpening: number | null;
  /** Sum of damage taken while holding advantage on openings won ("leak"). */
  damageLeakOnOpenings: number;
  /** Leak per opening won — advantage retention. */
  leakPerOpening: number | null;
  openingsConvertedToKill: number;
  /** % of openings won that converted all the way to a kill. */
  conversionToKillPct: number | null;

  /** Granular/secondary stats (see microStats.ts), summed element-wise across resolved games. */
  microStats: MicroStatCounts;
}

export interface ReasonDifferential {
  reason: NeutralOpeningReason;
  wonPct: number | null;
  lostPct: number | null;
  /** wonPct - lostPct. Positive = this reason favors you; negative = it favors your opponent. */
  differential: number | null;
}

export interface RateDeltas {
  winRatePctDelta: number | null;
  recoveryPctDelta: number | null;
  edgeGuardEffectivenessDelta: number | null;
  ledgeGetupPctDelta: number | null;
  ledgeTrapPctDelta: number | null;
  angelAvoidPctDelta: number | null;
  neutralHitsPerStockDelta: number | null;
}

export interface CharacterBreakdownRow {
  characterId: number;
  games: number;
  wins: number;
  losses: number;
  rates: DerivedRates;
}

/**
 * Checks if any filter is actively applied.
 */
export function hasActiveFilters(criteria: FilterCriteria): boolean {
  return (
    (criteria.yourCharacterId !== undefined &&
      criteria.yourCharacterId !== "all") ||
    (criteria.oppCharacterId !== undefined &&
      criteria.oppCharacterId !== "all") ||
    (criteria.opponentName !== undefined && criteria.opponentName !== "all") ||
    (criteria.stageId !== undefined && criteria.stageId !== "all")
  );
}

/**
 * Filters game summaries according to identity and criteria.
 * Ambiguous identity games are strictly excluded from aggregates (§2.2).
 */
export function filterGameSummaries(
  summaries: GameSummary[],
  identity: Identity,
  criteria: FilterCriteria = {},
): { summary: GameSummary; yourPort: number; oppPort: number }[] {
  const result: { summary: GameSummary; yourPort: number; oppPort: number }[] =
    [];

  for (const summary of summaries) {
    if (summary.ports.length !== 2) continue;

    const yourPort = resolvePerspectivePort(summary, identity);
    if (yourPort === null) continue; // Ambiguous or unseated

    const oppPort = resolveOpponentPort(summary, yourPort);
    if (oppPort === null) continue;

    const yourPortSummary = summary.ports.find((p) => p.port === yourPort);
    const oppPortSummary = summary.ports.find((p) => p.port === oppPort);
    if (!yourPortSummary || !oppPortSummary) continue;

    // Filter: your character
    if (
      criteria.yourCharacterId !== undefined &&
      criteria.yourCharacterId !== "all" &&
      yourPortSummary.characterId !== criteria.yourCharacterId
    ) {
      continue;
    }

    // Filter: opponent character
    if (
      criteria.oppCharacterId !== undefined &&
      criteria.oppCharacterId !== "all" &&
      oppPortSummary.characterId !== criteria.oppCharacterId
    ) {
      continue;
    }

    // Filter: opponent name
    if (
      criteria.opponentName !== undefined &&
      criteria.opponentName !== "all" &&
      oppPortSummary.playerName.trim() !== criteria.opponentName.trim()
    ) {
      continue;
    }

    // Filter: stage
    if (
      criteria.stageId !== undefined &&
      criteria.stageId !== "all" &&
      summary.stageId !== criteria.stageId
    ) {
      continue;
    }

    result.push({ summary, yourPort, oppPort });
  }

  return result;
}

/**
 * Aggregates a filtered set of games into integer sums and derives rates.
 * Avoids average-of-averages trap (§4.1) and enforces stage gating (§4.2).
 */
export function aggregateFilteredGames(
  resolvedGames: { summary: GameSummary; yourPort: number; oppPort: number }[],
): DerivedRates {
  let dreamLandGames = 0;
  let wins = 0;
  let losses = 0;

  // Dream Land ground only counters
  let recoverySituations = 0;
  let recoverySuccesses = 0;
  let edgeGuardEffectivenessSum = 0;
  let edgeGuardEffectivenessCount = 0;
  let edgeGuardConversionKills = 0;
  let edgeGuardConversionTotal = 0;
  let ledgeGetupSituations = 0;
  let ledgeGetupSuccesses = 0;
  let ledgeTrapSituations = 0;
  let ledgeTrapSuccesses = 0;

  // Stage-agnostic counters
  let angelAvoidSituations = 0;
  let angelAvoidSuccesses = 0;

  // Neutral analysis, Dream Land ground only
  let neutralHitsLanded = 0;
  let stocksTaken = 0;
  let totalFrames = 0;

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
  const microStats: { [id: string]: number } = {};

  for (const { summary, yourPort, oppPort } of resolvedGames) {
    const yourP = summary.ports.find((p) => p.port === yourPort);
    const oppP = summary.ports.find((p) => p.port === oppPort);
    if (
      yourP &&
      oppP &&
      yourP.finalStocks >= 0 &&
      oppP.finalStocks >= 0 &&
      !summary.isUnevenStockStart
    ) {
      if (yourP.finalStocks > oppP.finalStocks) {
        wins++;
      } else if (oppP.finalStocks > yourP.finalStocks) {
        losses++;
      }
    }

    const stats = summary.statsByPort[yourPort as 0 | 1 | 2 | 3];
    if (!stats) continue;

    const analysed = supportsNeutralAnalysis(summary.stageId);
    if (analysed) {
      dreamLandGames++;
      recoverySituations += stats.recoverySituations;
      recoverySuccesses += stats.recoverySuccesses;
      edgeGuardEffectivenessSum += stats.edgeGuardEffectivenessSum;
      edgeGuardEffectivenessCount += stats.edgeGuardEffectivenessCount;
      const oppStats = summary.statsByPort[oppPort as 0 | 1 | 2 | 3];
      if (oppStats) {
        edgeGuardConversionTotal += oppStats.recoverySituations;
        edgeGuardConversionKills +=
          oppStats.recoverySituations - oppStats.recoverySuccesses;
      }
      ledgeGetupSituations += stats.ledgeGetupSituations;
      ledgeGetupSuccesses += stats.ledgeGetupSuccesses;
      ledgeTrapSituations += stats.ledgeTrapSituations;
      ledgeTrapSuccesses += stats.ledgeTrapSuccesses;
    }

    angelAvoidSituations += stats.angelAvoidSituations;
    angelAvoidSuccesses += stats.angelAvoidSuccesses;
    for (const [id, count] of Object.entries(stats.microStats ?? {})) {
      microStats[id] = (microStats[id] ?? 0) + count;
    }

    // Neutral analysis (supportsNeutralAnalysis()). Summaries of other stages
    // may still hold openings from an earlier version, so filter here.
    if (!analysed) continue;
    neutralHitsLanded += stats.neutralHitsLanded;
    stocksTaken += stats.stocksTaken;
    totalFrames += summary.frameCount;

    openingsWon += stats.openingsWon ?? 0;
    openingsLost += stats.openingsLost ?? 0;
    openingsWonByReversal += stats.openingsWonByReversal ?? 0;
    openingsLostByReversal += stats.openingsLostByReversal ?? 0;
    damageDealtOnOpenings += stats.damageDealtOnOpenings ?? 0;
    damageLeakOnOpenings += stats.damageLeakOnOpenings ?? 0;
    openingsConvertedToKill += stats.openingsConvertedToKill ?? 0;
    for (const reason of NEUTRAL_OPENING_REASONS) {
      openingsWonByReason[reason] =
        (openingsWonByReason[reason] ?? 0) +
        (stats.openingsWonByReason?.[reason] ?? 0);
      openingsLostByReason[reason] =
        (openingsLostByReason[reason] ?? 0) +
        (stats.openingsLostByReason?.[reason] ?? 0);
    }
    for (const [move, count] of Object.entries(stats.openingsWonByMove ?? {})) {
      const k = move as keyof OpeningMoveCounts;
      openingsWonByMove[k] = (openingsWonByMove[k] ?? 0) + (count ?? 0);
    }
    for (const [move, count] of Object.entries(
      stats.openingsLostByMove ?? {},
    )) {
      const k = move as keyof OpeningMoveCounts;
      openingsLostByMove[k] = (openingsLostByMove[k] ?? 0) + (count ?? 0);
    }
  }

  const rate = (num: number, den: number): number | null =>
    den > 0 ? (num / den) * 100 : null;

  const totalDecided = wins + losses;
  const winRatePct = totalDecided > 0 ? (wins / totalDecided) * 100 : null;

  return {
    totalGames: resolvedGames.length,
    dreamLandGames,
    wins,
    losses,
    winRatePct,

    recoveryPct: rate(recoverySuccesses, recoverySituations),
    recoverySuccesses,
    recoveryTotal: recoverySituations,

    edgeGuardEffectivenessAvg:
      edgeGuardEffectivenessCount > 0
        ? edgeGuardEffectivenessSum / edgeGuardEffectivenessCount
        : null,
    edgeGuardEffectivenessCount,

    edgeGuardConversionPct: rate(
      edgeGuardConversionKills,
      edgeGuardConversionTotal,
    ),
    edgeGuardConversionKills,
    edgeGuardConversionTotal,

    ledgeGetupPct: rate(ledgeGetupSuccesses, ledgeGetupSituations),
    ledgeGetupSuccesses,
    ledgeGetupTotal: ledgeGetupSituations,

    ledgeTrapPct: rate(ledgeTrapSuccesses, ledgeTrapSituations),
    ledgeTrapSuccesses,
    ledgeTrapTotal: ledgeTrapSituations,

    angelAvoidPct: rate(angelAvoidSuccesses, angelAvoidSituations),
    angelAvoidSuccesses,
    angelAvoidTotal: angelAvoidSituations,

    neutralHitsPerStock:
      stocksTaken > 0 ? neutralHitsLanded / stocksTaken : null,
    neutralHitsLanded,
    stocksTaken,

    totalFrames,

    openingsWon,
    openingsLost,
    openingShare: rate(openingsWon, openingsWon + openingsLost),
    openingsWonByReason,
    openingsLostByReason,
    openingsWonByMove,
    openingsLostByMove,
    openingsWonByReversal,
    openingsLostByReversal,
    reversalWonPct: rate(openingsWonByReversal, openingsWon),
    reversalLostPct: rate(openingsLostByReversal, openingsLost),

    damageDealtOnOpenings,
    damagePerOpening:
      openingsWon > 0 ? damageDealtOnOpenings / openingsWon : null,
    damageLeakOnOpenings,
    leakPerOpening: openingsWon > 0 ? damageLeakOnOpenings / openingsWon : null,
    openingsConvertedToKill,
    conversionToKillPct: rate(openingsConvertedToKill, openingsWon),

    microStats: microStats as MicroStatCounts,
  };
}

/** Frames per second replays are recorded at. */
const FRAMES_PER_SECOND = 60;

/** Converts a `DerivedRates.totalFrames` count into minutes of play. */
export function ratesToMinutes(rates: DerivedRates): number {
  return rates.totalFrames / FRAMES_PER_SECOND / 60;
}

/**
 * Computes the per-reason won%/conceded% differential (§5.2) — the "neutral fingerprint".
 * Positive differential means that reason favors you; negative means it favors your opponent.
 */
export function computeReasonDifferentials(
  rates: DerivedRates,
): ReasonDifferential[] {
  return NEUTRAL_OPENING_REASONS.map((reason) => {
    const wonCount = rates.openingsWonByReason[reason] ?? 0;
    const lostCount = rates.openingsLostByReason[reason] ?? 0;
    const wonPct =
      rates.openingsWon > 0 ? (wonCount / rates.openingsWon) * 100 : null;
    const lostPct =
      rates.openingsLost > 0 ? (lostCount / rates.openingsLost) * 100 : null;
    const differential =
      wonPct !== null && lostPct !== null ? wonPct - lostPct : null;
    return { reason, wonPct, lostPct, differential };
  });
}

/**
 * Computes deltas between a filtered rate set and baseline (unfiltered-you).
 */
export function computeRateDeltas(
  filtered: DerivedRates,
  baseline: DerivedRates,
): RateDeltas {
  const delta = (
    f: number | null,
    b: number | null,
    round = false,
  ): number | null => {
    if (f === null || b === null) return null;
    const diff = f - b;
    return round ? Math.round(diff) : Number(diff.toFixed(1));
  };

  return {
    winRatePctDelta: delta(filtered.winRatePct, baseline.winRatePct, true),
    recoveryPctDelta: delta(filtered.recoveryPct, baseline.recoveryPct, true),
    edgeGuardEffectivenessDelta: delta(
      filtered.edgeGuardEffectivenessAvg,
      baseline.edgeGuardEffectivenessAvg,
      false,
    ),
    ledgeGetupPctDelta: delta(
      filtered.ledgeGetupPct,
      baseline.ledgeGetupPct,
      true,
    ),
    ledgeTrapPctDelta: delta(
      filtered.ledgeTrapPct,
      baseline.ledgeTrapPct,
      true,
    ),
    angelAvoidPctDelta: delta(
      filtered.angelAvoidPct,
      baseline.angelAvoidPct,
      true,
    ),
    neutralHitsPerStockDelta: delta(
      filtered.neutralHitsPerStock,
      baseline.neutralHitsPerStock,
      false,
    ),
  };
}

/**
 * Computes the overall baseline across all resolved games for the user's identity.
 * Returns null if fewer than 2 resolved games exist.
 */
export function computeOverallBaseline(
  summaries: GameSummary[],
  identity: Identity,
): DerivedRates | null {
  const resolved = filterGameSummaries(summaries, identity, {});
  if (resolved.length < 2) return null;
  return aggregateFilteredGames(resolved);
}

/**
 * Computes the aggregate baseline for a specific character matchup across all games.
 * If matchup games exist, aggregates those; otherwise aggregates all games for your character.
 */
export function computeMatchupBaseline(
  summaries: GameSummary[],
  identity: Identity,
  yourCharId: number,
  oppCharId: number,
): DerivedRates {
  if (identity.aliases.size > 0) {
    const matchupGames = filterGameSummaries(summaries, identity, {
      yourCharacterId: yourCharId,
      oppCharacterId: oppCharId,
    });

    if (matchupGames.length > 0) {
      return aggregateFilteredGames(matchupGames);
    }

    // Fallback to all games with your character
    const yourCharGames = filterGameSummaries(summaries, identity, {
      yourCharacterId: yourCharId,
    });
    if (yourCharGames.length > 0) {
      return aggregateFilteredGames(yourCharGames);
    }

    // Fallback to overall
    return aggregateFilteredGames(filterGameSummaries(summaries, identity, {}));
  }

  // If no identity aliases configured, aggregate directly by character matchup across all games
  const directMatchupGames: {
    summary: GameSummary;
    yourPort: number;
    oppPort: number;
  }[] = [];
  for (const s of summaries) {
    if (s.ports.length !== 2) continue;
    const p0 = s.ports[0]!;
    const p1 = s.ports[1]!;
    if (p0.characterId === yourCharId && p1.characterId === oppCharId) {
      directMatchupGames.push({
        summary: s,
        yourPort: p0.port,
        oppPort: p1.port,
      });
    } else if (p1.characterId === yourCharId && p0.characterId === oppCharId) {
      directMatchupGames.push({
        summary: s,
        yourPort: p1.port,
        oppPort: p0.port,
      });
    }
  }

  if (directMatchupGames.length > 0) {
    return aggregateFilteredGames(directMatchupGames);
  }

  const directCharGames: {
    summary: GameSummary;
    yourPort: number;
    oppPort: number;
  }[] = [];
  for (const s of summaries) {
    if (s.ports.length !== 2) continue;
    const p0 = s.ports[0]!;
    const p1 = s.ports[1]!;
    if (p0.characterId === yourCharId) {
      directCharGames.push({
        summary: s,
        yourPort: p0.port,
        oppPort: p1.port,
      });
    } else if (p1.characterId === yourCharId) {
      directCharGames.push({
        summary: s,
        yourPort: p1.port,
        oppPort: p0.port,
      });
    }
  }

  if (directCharGames.length > 0) {
    return aggregateFilteredGames(directCharGames);
  }

  // Fallback to all 2-player games
  const all2pGames: {
    summary: GameSummary;
    yourPort: number;
    oppPort: number;
  }[] = [];
  for (const s of summaries) {
    if (s.ports.length === 2) {
      all2pGames.push({
        summary: s,
        yourPort: s.ports[0]!.port,
        oppPort: s.ports[1]!.port,
      });
    }
  }
  return aggregateFilteredGames(all2pGames);
}

/**
 * Computes the breakdown by opponent character for the filtered subset of games.
 */
export function computeOpponentCharacterBreakdown(
  resolvedGames: { summary: GameSummary; yourPort: number; oppPort: number }[],
): CharacterBreakdownRow[] {
  const gamesByChar = new Map<
    number,
    { summary: GameSummary; yourPort: number; oppPort: number }[]
  >();

  for (const item of resolvedGames) {
    const oppSummary = item.summary.ports.find((p) => p.port === item.oppPort);
    if (!oppSummary) continue;
    const charId = oppSummary.characterId;
    const list = gamesByChar.get(charId) || [];
    list.push(item);
    gamesByChar.set(charId, list);
  }

  const rows: CharacterBreakdownRow[] = [];

  for (const [characterId, games] of gamesByChar.entries()) {
    let wins = 0;
    let losses = 0;

    for (const g of games) {
      const yourP = g.summary.ports.find((p) => p.port === g.yourPort);
      const oppP = g.summary.ports.find((p) => p.port === g.oppPort);
      if (yourP && oppP && !g.summary.isUnevenStockStart) {
        if (yourP.finalStocks > oppP.finalStocks) {
          wins++;
        } else if (oppP.finalStocks > yourP.finalStocks) {
          losses++;
        }
      }
    }

    const rates = aggregateFilteredGames(games);
    rows.push({
      characterId,
      games: games.length,
      wins,
      losses,
      rates,
    });
  }

  // Sort descending by games count, then character ID
  rows.sort((a, b) => b.games - a.games || a.characterId - b.characterId);
  return rows;
}

export interface GroupedCharacterBreakdown {
  group: CharacterGroup;
  rows: CharacterBreakdownRow[];
}

/**
 * Computes opponent character breakdown grouped by character roster category:
 * 1. North America (Original 12)
 * 2. Japan (Original 12 J)
 * 3. Remix Characters
 */
export function computeGroupedOpponentCharacterBreakdown(
  resolvedGames: { summary: GameSummary; yourPort: number; oppPort: number }[],
): GroupedCharacterBreakdown[] {
  const allRows = computeOpponentCharacterBreakdown(resolvedGames);
  const naRows: CharacterBreakdownRow[] = [];
  const jpRows: CharacterBreakdownRow[] = [];
  const remixRows: CharacterBreakdownRow[] = [];

  for (const row of allRows) {
    const group = getCharacterGroup(row.characterId);
    if (group === "na") {
      naRows.push(row);
    } else if (group === "jp") {
      jpRows.push(row);
    } else {
      remixRows.push(row);
    }
  }

  const groups: GroupedCharacterBreakdown[] = [];
  if (naRows.length > 0) {
    groups.push({ group: "na", rows: naRows });
  }
  if (jpRows.length > 0) {
    groups.push({ group: "jp", rows: jpRows });
  }
  if (remixRows.length > 0) {
    groups.push({ group: "remix", rows: remixRows });
  }

  return groups;
}

// ---------------------------------------------------------------------------
// Character-level shrinkage baselines (§4.1)
//
// Recovery success is driven almost entirely by *your* character; edge guard
// success is driven almost entirely by the *opponent's* character (§1.1-1.2).
// Every asymmetric rate is displayed shrunk toward its parent so a 12/12
// doesn't read as a flawless 100% and a 1/3 doesn't scream as a 33%.
// ---------------------------------------------------------------------------

/** Shrinkage constant (in opportunities) for character-level baselines. */
const SHRINKAGE_K = 15;

export interface ShrunkRate {
  raw: number | null;
  shrunk: number | null;
  successes: number;
  opportunities: number;
}

function shrinkRate(
  successes: number,
  opportunities: number,
  parentRatePct: number | null,
): ShrunkRate {
  const raw = opportunities > 0 ? (successes / opportunities) * 100 : null;
  if (parentRatePct === null) {
    return { raw, shrunk: raw, successes, opportunities };
  }
  const parentFrac = parentRatePct / 100;
  const shrunk =
    ((successes + SHRINKAGE_K * parentFrac) / (opportunities + SHRINKAGE_K)) *
    100;
  return { raw, shrunk, successes, opportunities };
}

export interface ShrunkAverage {
  raw: number | null;
  shrunk: number | null;
  count: number;
}

/** Same shrinkage idea as shrinkRate, but for an average score (e.g. Edge Guard Effectiveness) rather than a success/opportunity ratio. */
function shrinkAverage(
  avg: number | null,
  count: number,
  parentAvg: number | null,
): ShrunkAverage {
  if (avg === null || count === 0) {
    return { raw: null, shrunk: parentAvg, count: 0 };
  }
  if (parentAvg === null) {
    return { raw: avg, shrunk: avg, count };
  }
  const shrunk =
    (avg * count + SHRINKAGE_K * parentAvg) / (count + SHRINKAGE_K);
  return { raw: avg, shrunk, count };
}

export interface CharacterBaselines {
  globalRecovery: ShrunkRate;
  globalEdgeGuard: ShrunkAverage;
  /** Recovery baseline per your-character ID, shrunk toward the global rate. */
  recoveryByMyCharacter: Map<number, ShrunkRate>;
  /** Edge guard effectiveness baseline per opponent-character ID, shrunk toward the global average. */
  edgeGuardByOppCharacter: Map<number, ShrunkAverage>;
}

/**
 * Computes the aggregation hierarchy from §4: global -> my character (recovery)
 * and global -> opponent character (edge guard). Always pools over every
 * resolved game for the identity, ignoring the currently active filter —
 * baselines must be stable regardless of what the user is looking at.
 */
export function computeCharacterBaselines(
  summaries: GameSummary[],
  identity: Identity,
): CharacterBaselines {
  const allResolved = filterGameSummaries(summaries, identity, {});
  const overall = aggregateFilteredGames(allResolved);
  const globalRecovery = shrinkRate(
    overall.recoverySuccesses,
    overall.recoveryTotal,
    null,
  );
  const globalEdgeGuard = shrinkAverage(
    overall.edgeGuardEffectivenessAvg,
    overall.edgeGuardEffectivenessCount,
    null,
  );

  const byMyChar = new Map<number, { succ: number; opp: number }>();
  const byOppChar = new Map<number, { sum: number; count: number }>();

  for (const { summary, yourPort, oppPort } of allResolved) {
    if (!supportsNeutralAnalysis(summary.stageId)) continue; // recovery/edge guard need Dream Land's ground (§4.2 of aggregateFilteredGames)
    const yourP = summary.ports.find((p) => p.port === yourPort);
    const oppP = summary.ports.find((p) => p.port === oppPort);
    const stats = summary.statsByPort[yourPort as 0 | 1 | 2 | 3];
    if (!yourP || !oppP || !stats) continue;

    const rc = byMyChar.get(yourP.characterId) ?? { succ: 0, opp: 0 };
    rc.succ += stats.recoverySuccesses;
    rc.opp += stats.recoverySituations;
    byMyChar.set(yourP.characterId, rc);

    const ec = byOppChar.get(oppP.characterId) ?? { sum: 0, count: 0 };
    ec.sum += stats.edgeGuardEffectivenessSum;
    ec.count += stats.edgeGuardEffectivenessCount;
    byOppChar.set(oppP.characterId, ec);
  }

  const recoveryByMyCharacter = new Map<number, ShrunkRate>();
  for (const [charId, { succ, opp }] of byMyChar) {
    recoveryByMyCharacter.set(
      charId,
      shrinkRate(succ, opp, globalRecovery.raw),
    );
  }

  const edgeGuardByOppCharacter = new Map<number, ShrunkAverage>();
  for (const [charId, { sum, count }] of byOppChar) {
    const avg = count > 0 ? sum / count : null;
    edgeGuardByOppCharacter.set(
      charId,
      shrinkAverage(avg, count, globalEdgeGuard.raw),
    );
  }

  return {
    globalRecovery,
    globalEdgeGuard,
    recoveryByMyCharacter,
    edgeGuardByOppCharacter,
  };
}

export interface BaselineDeltas {
  /** Filtered raw recovery% minus the shrunk baseline for the selected my-character (or global, if "all"). */
  recoveryDeltaPct: number | null;
  recoveryBaselinePct: number | null;
  /** Filtered raw edge guard effectiveness average minus the shrunk baseline for the selected opponent-character (or global, if "all"). */
  edgeGuardEffectivenessDelta: number | null;
  edgeGuardEffectivenessBaseline: number | null;
}

/**
 * Computes Recovery Δ / Edge guard Δ (§6 items 4-5) — always shown as a delta
 * against the character baseline, never as a bare percentage.
 */
export function computeBaselineDeltas(
  filteredRates: DerivedRates,
  baselines: CharacterBaselines,
  myCharacterId: number | "all",
  oppCharacterId: number | "all",
): BaselineDeltas {
  const recoveryBaselinePct =
    (myCharacterId !== "all"
      ? baselines.recoveryByMyCharacter.get(myCharacterId)?.shrunk
      : undefined) ?? baselines.globalRecovery.shrunk;
  const edgeGuardEffectivenessBaseline =
    (oppCharacterId !== "all"
      ? baselines.edgeGuardByOppCharacter.get(oppCharacterId)?.shrunk
      : undefined) ?? baselines.globalEdgeGuard.shrunk;

  const round1 = (v: number): number => Number(v.toFixed(1));

  return {
    recoveryDeltaPct:
      filteredRates.recoveryPct !== null && recoveryBaselinePct !== null
        ? round1(filteredRates.recoveryPct - recoveryBaselinePct)
        : null,
    recoveryBaselinePct: recoveryBaselinePct ?? null,
    edgeGuardEffectivenessDelta:
      filteredRates.edgeGuardEffectivenessAvg !== null &&
      edgeGuardEffectivenessBaseline !== null
        ? round1(
            filteredRates.edgeGuardEffectivenessAvg -
              edgeGuardEffectivenessBaseline,
          )
        : null,
    edgeGuardEffectivenessBaseline: edgeGuardEffectivenessBaseline ?? null,
  };
}
