import type { Replay, PortIndex } from "@hopskipnfall/rmgr";
import {
  findEdgeGuardSituations,
  type EdgeGuardEffectivenessTier,
  type RecoveryTrajectoryPoint,
} from "../../packages/smash-analysis/src/index.js";
import type { GameSummary } from "../data/gameSummary.js";

/**
 * Single source of truth for how each effectiveness tier is colored and
 * labeled - shared by the canvas (dots/trajectories) and the sidebar list
 * (badges), per Jonn's request (2026-09-24) to color-code edge guards by
 * the same kill/damage/missed-hog/accidental-save scoring already computed
 * in classifiedSituations.ts, not just a binary success/fail split. "kill"
 * and "no-damage" reuse the app's existing success (blue) / fail (red)
 * colors so this reads as a superset of the old two-color scheme, not a
 * replacement.
 */
export const EFFECTIVENESS_TIER_COLOR: Record<
  EdgeGuardEffectivenessTier,
  { readonly dark: string; readonly light: string }
> = {
  kill: { dark: "#38bdf8", light: "#0284c7" },
  "damage-high": { dark: "#34d399", light: "#059669" },
  "damage-mid": { dark: "#fbbf24", light: "#d97706" },
  "damage-low": { dark: "#fb923c", light: "#ea580c" },
  "no-damage": { dark: "#f87171", light: "#dc2626" },
  "missed-ledge-hog": { dark: "#e11d48", light: "#be123c" },
  "accidental-save": { dark: "#c084fc", light: "#7c3aed" },
  unscored: { dark: "#94a3b8", light: "#64748b" },
};

export const EFFECTIVENESS_TIER_LABEL: Record<
  EdgeGuardEffectivenessTier,
  string
> = {
  kill: "KO",
  "damage-high": "Heavy Dmg",
  "damage-mid": "Mid Dmg",
  "damage-low": "Light Dmg",
  "no-damage": "No Dmg",
  "missed-ledge-hog": "Missed Hog",
  "accidental-save": "Accidental Save",
  unscored: "Unscored",
};

export const EFFECTIVENESS_TIER_ICON: Record<
  EdgeGuardEffectivenessTier,
  string
> = {
  kill: "🎯",
  "damage-high": "💥",
  "damage-mid": "💥",
  "damage-low": "💥",
  "no-damage": "🛡️",
  "missed-ledge-hog": "⚠️",
  "accidental-save": "🚨",
  unscored: "❔",
};

export type { RecoveryTrajectoryPoint };

export interface EdgeGuardSituationData {
  readonly id: string;
  readonly gameId: string;
  readonly gameDate: string;
  readonly timestamp: number;
  readonly opponentName: string;
  readonly sessionId?: string;
  readonly startFrameIndex: number;
  readonly endFrameIndex: number;
  readonly recoveringPort: PortIndex;
  readonly edgeGuardingPort: PortIndex;
  readonly recoveringCharId: number;
  readonly edgeGuardingCharId: number;
  readonly outcome: "success" | "fail"; // "success" = edge guard succeeded (opponent KO'd), "fail" = opponent recovered
  /** Effectiveness tier from classifiedSituations.ts's scoring model - a finer-grained read than
   * `outcome` alone (e.g. distinguishes a clean kill from "dealt heavy damage but they got away,"
   * or flags a missed free ledge-hog / an accidental save). "unscored" when the situation was
   * classifier-hopeless and resolved normally (nothing was actually being tested). Falls back to
   * a plain kill/no-damage split derived from `outcome` if no ClassifiedSituation could be matched
   * for this entry (should only happen if the two independently-computed event lists ever
   * disagree, which they shouldn't since both derive from the same computeEdgeGuardEvents call).
   */
  readonly effectivenessTier: EdgeGuardEffectivenessTier;
  /** Did the recovering player land a hit on the edge-guarder during this situation? Shown as a
   * marker independent of the tier color, since it doesn't change a kill's tier but is still
   * worth flagging (e.g. "succeeded, but took a hit doing it"). */
  readonly edgeGuarderWasHit: boolean;
  readonly startX: number; // Mirrored: always on positive x side (Math.abs)
  readonly startY: number;
  readonly rawStartX: number; // Original x before mirroring
  readonly wasLeft: boolean; // rawStartX < 0
  readonly jumpsAtEntry: number;
  readonly stocksRemaining: number;
  readonly damageAtEntry: number;
  readonly trajectory: RecoveryTrajectoryPoint[];
}

export interface EdgeGuardFilterState {
  readonly jumps: number | "all"; // "all", 0, 1, 2, 3, 4, 5
  readonly opponent: string | "all";
  readonly session: string | "all";
  readonly recency: "all" | "month" | "since";
  readonly sinceDate?: string; // YYYY-MM-DD
  readonly outcome: "all" | "success" | "fail";
}

/**
 * Extracts edge-guard recovery situations from a replay where the user (yourPort)
 * is edge-guarding and the opponent (oppPort) is recovering.
 * Mirrors all coordinates across x = 0 when the recovery started on the left (x < 0).
 */
export function extractEdgeGuardSituations(
  replay: Replay,
  summary: GameSummary,
  yourPort: PortIndex,
  oppPort: PortIndex,
  sessionId?: string,
): EdgeGuardSituationData[] {
  const yourPortSummary = summary.ports.find((p) => p.port === yourPort);
  const oppPortSummary = summary.ports.find((p) => p.port === oppPort);
  const oppName = oppPortSummary?.playerName || `Player ${oppPort + 1}`;
  const yourCharId = yourPortSummary?.characterId ?? 0;
  const oppCharId = oppPortSummary?.characterId ?? 0;
  const recordedDate = summary.recordedAt ? new Date(summary.recordedAt) : null;
  const gameDate = recordedDate ? recordedDate.toISOString() : "";
  const timestamp = recordedDate ? recordedDate.getTime() : 0;

  return findEdgeGuardSituations(replay, yourPort, oppPort).map((found) => {
    const wasLeft = found.startX < 0;
    return {
      ...found,
      id: `${summary.id}-${found.startFrameIndex}`,
      gameId: summary.id,
      gameDate,
      timestamp,
      opponentName: oppName,
      sessionId,
      recoveringPort: oppPort,
      edgeGuardingPort: yourPort,
      recoveringCharId: oppCharId,
      edgeGuardingCharId: yourCharId,
      startX: Math.abs(found.startX),
      rawStartX: found.startX,
      wasLeft,
      trajectory: wasLeft
        ? found.trajectory.map((pt) => ({
            ...pt,
            x: -pt.x,
            facing: -pt.facing,
          }))
        : found.trajectory,
    };
  });
}

/**
 * Filter recoveries based on jumps, opponent, session, recency, and outcome.
 */
export function filterEdgeGuardSituations(
  situations: readonly EdgeGuardSituationData[],
  filters: EdgeGuardFilterState,
): EdgeGuardSituationData[] {
  const now = Date.now();
  const oneMonthAgo = now - 30 * 24 * 60 * 60 * 1000;
  const sinceTimestamp = filters.sinceDate
    ? Date.parse(filters.sinceDate)
    : null;

  return situations.filter((sit) => {
    // 1. Outcome filter
    if (filters.outcome !== "all" && sit.outcome !== filters.outcome) {
      return false;
    }

    // 2. Jumps filter
    if (filters.jumps !== "all") {
      if (filters.jumps >= 5) {
        if (sit.jumpsAtEntry < 5) return false;
      } else if (sit.jumpsAtEntry !== filters.jumps) {
        return false;
      }
    }

    // 3. Opponent filter
    if (filters.opponent !== "all") {
      if (
        sit.opponentName.trim().toLowerCase() !==
        filters.opponent.trim().toLowerCase()
      ) {
        return false;
      }
    }

    // 4. Session filter
    if (filters.session !== "all") {
      if (sit.sessionId !== filters.session) {
        return false;
      }
    }

    // 5. Recency filter
    if (filters.recency === "month") {
      if (sit.timestamp > 0 && sit.timestamp < oneMonthAgo) {
        return false;
      }
    } else if (filters.recency === "since" && sinceTimestamp !== null) {
      if (sit.timestamp > 0 && sit.timestamp < sinceTimestamp) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Controls whether situations are shown in their natural (as-recorded)
 * position or all mirrored onto the positive-X (right) side of the stage.
 *
 * `extractEdgeGuardSituations` always stores coordinates pre-mirrored to the
 * right (see its own comment) - that mirroring is undone here when
 * `mirrorToRight` is false, using `wasLeft` to recover each situation's
 * original side. Since the mirror transform (negate X and facing) is its
 * own inverse, undoing it is the same operation as applying it: negate X and
 * facing again for any situation that started on the left.
 */
export function applyMirrorDisplay(
  situations: readonly EdgeGuardSituationData[],
  mirrorToRight: boolean,
): readonly EdgeGuardSituationData[] {
  if (mirrorToRight) return situations;
  return situations.map((sit) => {
    if (!sit.wasLeft) return sit;
    return {
      ...sit,
      startX: -sit.startX,
      trajectory: sit.trajectory.map((pt) => ({
        ...pt,
        x: -pt.x,
        facing: -pt.facing,
      })),
    };
  });
}
