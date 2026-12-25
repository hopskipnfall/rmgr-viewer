import {
  combineStats,
  computeRates,
  type DerivedRates as CombinedRates,
  type GameToCombine,
  type MatchDetails,
} from "@hopskipnfall/rmgr-analysis";
import type { PortIndex } from "@hopskipnfall/rmgr";
import type { GameSummary } from "./gameSummary.js";
import {
  resolvePerspectivePort,
  resolveOpponentPort,
  type Identity,
} from "./identity.js";
import { getCharacterGroup, type CharacterGroup } from "../lookups.js";

export {
  computeReasonDifferentials,
  type ReasonDifferential,
} from "@hopskipnfall/rmgr-analysis";

export interface FilterCriteria {
  yourCharacterId?: number | "all";
  oppCharacterId?: number | "all";
  opponentName?: string | "all";
  stageId?: number | "all";
}

export type DerivedRates = CombinedRates & {
  /** Games on Dream Land or a stage with the same ground. */
  dreamLandGames: number;
};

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

/** A stored summary as the library's input. It records no winner, only final stocks. */
function toCombine({
  summary,
  yourPort,
  oppPort,
}: {
  summary: GameSummary;
  yourPort: number;
  oppPort: number;
}): GameToCombine {
  const stocks = (port: number): number =>
    summary.ports.find((p) => p.port === port)?.finalStocks ?? -1;
  const yours = stocks(yourPort);
  const theirs = stocks(oppPort);
  let winnerPort: number | null = null;
  if (yours >= 0 && theirs >= 0 && yours !== theirs) {
    winnerPort = yours > theirs ? yourPort : oppPort;
  }
  return {
    match: {
      stageId: summary.stageId,
      frameCount: summary.frameCount,
      players: summary.ports,
      winnerPort,
      unevenStockStart: summary.isUnevenStockStart ?? false,
    } as unknown as MatchDetails,
    stats: summary.statsByPort,
    port: yourPort as PortIndex,
  };
}

/** Sums a filtered set of games and derives rates. */
export function aggregateFilteredGames(
  resolvedGames: { summary: GameSummary; yourPort: number; oppPort: number }[],
): DerivedRates {
  const rates = computeRates(combineStats(resolvedGames.map(toCombine)));
  return { ...rates, dreamLandGames: rates.analysedGames };
}

/** Frames per second replays are recorded at. */
const FRAMES_PER_SECOND = 60;

/** Converts a `DerivedRates.totalFrames` count into minutes of play. */
export function ratesToMinutes(rates: DerivedRates): number {
  return rates.totalFrames / FRAMES_PER_SECOND / 60;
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

function groupByCharacter(
  resolvedGames: { summary: GameSummary; yourPort: number; oppPort: number }[],
  side: "yourPort" | "oppPort",
) {
  const groups = new Map<number, typeof resolvedGames>();
  for (const item of resolvedGames) {
    const player = item.summary.ports.find((p) => p.port === item[side]);
    if (!player) continue;
    const list = groups.get(player.characterId) || [];
    list.push(item);
    groups.set(player.characterId, list);
  }
  return groups;
}

/**
 * Computes the breakdown by opponent character for the filtered subset of games.
 */
export function computeOpponentCharacterBreakdown(
  resolvedGames: { summary: GameSummary; yourPort: number; oppPort: number }[],
): CharacterBreakdownRow[] {
  const rows: CharacterBreakdownRow[] = [];

  for (const [characterId, games] of groupByCharacter(
    resolvedGames,
    "oppPort",
  )) {
    const rates = aggregateFilteredGames(games);
    rows.push({
      characterId,
      games: games.length,
      wins: rates.wins,
      losses: rates.losses,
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

  // Characters with no analysed game get no baseline of their own.
  const recoveryByMyCharacter = new Map<number, ShrunkRate>();
  for (const [charId, games] of groupByCharacter(allResolved, "yourPort")) {
    const rates = aggregateFilteredGames(games);
    if (rates.dreamLandGames === 0) continue;
    recoveryByMyCharacter.set(
      charId,
      shrinkRate(
        rates.recoverySuccesses,
        rates.recoveryTotal,
        globalRecovery.raw,
      ),
    );
  }

  const edgeGuardByOppCharacter = new Map<number, ShrunkAverage>();
  for (const [charId, games] of groupByCharacter(allResolved, "oppPort")) {
    const rates = aggregateFilteredGames(games);
    if (rates.dreamLandGames === 0) continue;
    edgeGuardByOppCharacter.set(
      charId,
      shrinkAverage(
        rates.edgeGuardEffectivenessAvg,
        rates.edgeGuardEffectivenessCount,
        globalEdgeGuard.raw,
      ),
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
