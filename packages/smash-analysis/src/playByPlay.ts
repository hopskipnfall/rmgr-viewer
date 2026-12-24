import {
  getSeatedPorts,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";
import {
  computeClassifiedSituations,
  type SituationCategory,
} from "./classifiedSituations.js";
import {
  computeComboEscapeGaps,
  computeCombos,
  computeRollEscapeGaps,
  countAttacks,
  type ComboEscapeGap,
} from "./combos.js";
import {
  assessDesync,
  DESYNC_MIN_FRAMES,
  isVanillaSmash64,
  type DesyncAssessment,
} from "./desyncHeuristic.js";
import { traceEdgeGuardEvents } from "./edgeGuard.js";
import { computeRawCountersForPort, type RawCounters } from "./gameStats.js";
import { traceLedgeTrapEvents } from "./ledgeTrap.js";
import { findStockLossFrames } from "./matchTimeline.js";
import {
  computeNeutralHitEvents,
  type NeutralHitEvent,
} from "./neutralHits.js";
import {
  SUPPORTED_CHARACTERS,
  type RecoveryVerdict,
} from "./recoveryHeuristics.js";
import { supportsNeutralAnalysis } from "./stageGeometry.js";

/** Why a part of the analysis does not apply to a match. */
export type UnsupportedReason =
  "not-1v1" | "stage" | "fighter" | "game" | "too-short";

export type PartSupport =
  | { readonly supported: true }
  | { readonly supported: false; readonly reason: UnsupportedReason };

export interface MatchSupport {
  readonly neutralHits: PartSupport;
  readonly edgeGuards: PartSupport;
  readonly ledgeTraps: PartSupport;
  readonly combos: PartSupport;
  readonly comboGaps: PartSupport;
  readonly stockLosses: PartSupport;
  readonly stats: PartSupport;
  /** The desync check is validated only for Smash 64 itself, 1v1, 30 s or longer. */
  readonly desync: PartSupport;
  /** The reachability verdicts on edge guards, for the recovering fighters in `ports`. */
  readonly recoveryVerdicts:
    | { readonly supported: true; readonly ports: readonly PortIndex[] }
    | { readonly supported: false; readonly reason: UnsupportedReason };
}

interface EventSpan {
  /** Indices into `replay.frames`, both inclusive. */
  readonly startFrameIndex: number;
  readonly endFrameIndex: number;
}

/** One neutral opening and the exchange that followed it. */
export interface NeutralHitPlay
  extends
    EventSpan,
    Omit<
      NeutralHitEvent,
      "kind" | "frame" | "frameIndex" | "endFrame" | "endFrameIndex"
    > {
  readonly kind: "neutral-hit";
}

/** A true combo: the combo meter never reset. */
export interface ComboPlay extends EventSpan {
  readonly kind: "combo";
  readonly attackerPort: PortIndex;
  readonly victimPort: PortIndex;
  /** The last frame the victim was still being comboed; a kill ends later, at `endFrameIndex`. */
  readonly comboEndFrameIndex: number;
  /** Hits on the combo meter. */
  readonly hitCount: number;
  /** Attacks thrown, counting a multi-hit attack once. */
  readonly attackCount: number;
  readonly startDamage: number;
  readonly endDamage: number;
  readonly damageDealt: number;
  readonly killed: boolean;
}

/**
 * One edge-guard situation. It is also the recovery: `recoveringPort` recovers while
 * `edgeGuardingPort` guards.
 */
export interface EdgeGuardPlay extends EventSpan {
  readonly kind: "edge-guard";
  readonly recoveringPort: PortIndex;
  readonly edgeGuardingPort: PortIndex;
  /** From the recovering player's side. "unresolved": the match ended with neither losing a stock. */
  readonly outcome: "recovery-success" | "recovery-failure" | "unresolved";
  readonly category: SituationCategory;
  /** Whether the stage or ledge could be reached from the start. Absent if not computed. */
  readonly entryVerdict?: RecoveryVerdict;
  /** The same, after a jump during the situation. Absent if there was none. */
  readonly jumpVerdict?: RecoveryVerdict;
  /** Damage the edge guarder dealt during the situation. */
  readonly damageDealt: number;
  readonly edgeGuarderHeldLedge: boolean;
  readonly edgeGuarderWasHit: boolean;
  /** Absent when unresolved. */
  readonly missedLedgeHog?: boolean;
  /** Absent when unresolved. */
  readonly accidentalSave?: boolean;
}

/** One ledge trap. It is also the getup: `ledgePort` gets up while `trapPort` traps. */
export interface LedgeTrapPlay extends EventSpan {
  readonly kind: "ledge-trap";
  readonly ledgePort: PortIndex;
  readonly trapPort: PortIndex;
  /** From the ledge player's side. "unresolved": the match ended with neither losing a stock. */
  readonly outcome: "getup-success" | "getup-failure" | "unresolved";
  readonly damageAtEntry: number;
  readonly isUnder100: boolean;
}

export interface StockLossPlay extends EventSpan {
  readonly kind: "stock-loss";
  /** Who lost the stock. */
  readonly port: PortIndex;
  readonly opponentPort: PortIndex;
}

/** Frames where the victim could have acted to get away. */
export interface ComboGapPlay extends EventSpan {
  readonly kind: "combo-gap";
  readonly attackerPort: PortIndex;
  readonly victimPort: PortIndex;
  /** "combo": between two combos. "roll": after a roll, before getting hit. */
  readonly source: "combo" | "roll";
  readonly actionableFrameIndices: readonly number[];
  readonly actionableFrameCount: number;
  /** Where the victim was on the first actionable frame. */
  readonly anchorWorldX: number;
  readonly anchorWorldY: number;
  readonly anchorFacingRight: boolean;
}

export type PlayEvent =
  | NeutralHitPlay
  | ComboPlay
  | EdgeGuardPlay
  | LedgeTrapPlay
  | StockLossPlay
  | ComboGapPlay;

/** The counters that need a stage with neutral analysis. */
const STAGE_COUNTERS = [
  "recoverySituations",
  "recoverySuccesses",
  "edgeGuardEffectivenessSum",
  "edgeGuardEffectivenessCount",
  "ledgeGetupSituations",
  "ledgeGetupSuccesses",
  "ledgeTrapSituations",
  "ledgeTrapSuccesses",
  "neutralHitsLanded",
  "stocksTaken",
  "openingsWon",
  "openingsLost",
  "openingsWonByReason",
  "openingsLostByReason",
  "openingsWonByMove",
  "openingsLostByMove",
  "openingsWonByReversal",
  "openingsLostByReversal",
  "damageDealtOnOpenings",
  "damageLeakOnOpenings",
  "openingsConvertedToKill",
] as const satisfies readonly (keyof RawCounters)[];

type StageCounter = (typeof STAGE_COUNTERS)[number];

/** RawCounters, without the stage counters on a stage that has no neutral analysis. */
export type PortStats = Omit<RawCounters, StageCounter> &
  Partial<Pick<RawCounters, StageCounter>>;

export interface MatchAnalysis {
  readonly supported: MatchSupport;
  /** Sorted by `startFrameIndex`. */
  readonly events: readonly PlayEvent[];
  /** Absent unless the match is 1v1. */
  readonly stats?: Partial<Record<PortIndex, PortStats>>;
  /** Whether the replay seems to have drifted from the original game. */
  readonly desync?: DesyncResult;
}

/** `assessDesync`'s answer for a replay it applies to. */
export type DesyncResult = Omit<
  Extract<DesyncAssessment, { applicable: true }>,
  "applicable"
>;

/** Drops `undefined` properties, so that the result is exactly what JSON would keep. */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function matchSupport(replay: Replay): MatchSupport {
  const seated = getSeatedPorts(replay) as PortIndex[];
  const oneOnOne = seated.length === 2;
  const onStage = supportsNeutralAnalysis(replay.matchSettings?.stageId);
  const no = (reason: UnsupportedReason) =>
    ({ supported: false, reason }) as const;
  const anyMatch: PartSupport = oneOnOne ? { supported: true } : no("not-1v1");
  const staged: PartSupport = !oneOnOne
    ? no("not-1v1")
    : onStage
      ? { supported: true }
      : no("stage");
  const verdictPorts = seated.filter((port) =>
    SUPPORTED_CHARACTERS.has(replay.matchSettings?.characterId[port] ?? -1),
  );
  return {
    neutralHits: staged,
    edgeGuards: staged,
    ledgeTraps: staged,
    combos: anyMatch,
    comboGaps: anyMatch,
    stockLosses: anyMatch,
    stats: anyMatch,
    desync: !isVanillaSmash64(replay)
      ? no("game")
      : !oneOnOne
        ? no("not-1v1")
        : replay.frames.length < DESYNC_MIN_FRAMES
          ? no("too-short")
          : { supported: true },
    recoveryVerdicts: !staged.supported
      ? staged
      : verdictPorts.length > 0
        ? { supported: true, ports: verdictPorts }
        : no("fighter"),
  };
}

function neutralHitPlays(replay: Replay): NeutralHitPlay[] {
  return computeNeutralHitEvents(replay).map((event) => ({
    ...event,
    // Events are positioned by index alone.
    frame: undefined,
    frameIndex: undefined,
    endFrame: undefined,
    startFrameIndex: event.frameIndex,
    endFrameIndex: event.endFrameIndex ?? event.frameIndex,
  }));
}

function comboPlays(replay: Replay): ComboPlay[] {
  return computeCombos(replay).map((c) => ({
    kind: "combo",
    startFrameIndex: c.startFrameIndex,
    endFrameIndex: c.endFrameIndex,
    comboEndFrameIndex: c.comboEndFrameIndex,
    attackerPort: c.attackerPort,
    victimPort: c.victimPort,
    hitCount: c.hitCount,
    attackCount: countAttacks(
      replay,
      c.attackerPort,
      c.victimPort,
      c.startFrameIndex,
      c.comboEndFrameIndex,
    ),
    startDamage: c.startDamage,
    endDamage: c.endDamage,
    damageDealt: c.damageDealt,
    killed: c.killed,
  }));
}

/**
 * Whether the match ended with this port losing its last stock. The recording stops at that
 * moment, before the stock count or the action state shows it, so only the match result tells.
 */
function lostLastStock(replay: Replay, port: PortIndex): boolean {
  return replay.matchResult?.placements[port] === -1;
}

function edgeGuardPlays(replay: Replay): EdgeGuardPlay[] {
  const { openAtEnd } = traceEdgeGuardEvents(replay);
  const situations = computeClassifiedSituations(replay);
  return situations.map((s, i) => {
    const unresolved =
      openAtEnd &&
      i === situations.length - 1 &&
      !lostLastStock(replay, s.recoveringPort) &&
      !lostLastStock(replay, s.edgeGuardingPort);
    const verdict = (v: RecoveryVerdict | null) =>
      v === null || v === "not-implemented" ? undefined : v;
    return {
      kind: "edge-guard",
      startFrameIndex: s.enteredFrameIndex,
      endFrameIndex: s.resolutionFrameIndex,
      recoveringPort: s.recoveringPort,
      edgeGuardingPort: s.edgeGuardingPort,
      outcome: unresolved ? "unresolved" : s.resolutionKind,
      category: s.category,
      entryVerdict: verdict(s.entryVerdict),
      jumpVerdict: verdict(s.jumpVerdict),
      damageDealt: s.damageDealtByGuarder,
      edgeGuarderHeldLedge: s.edgeGuarderHeldLedge,
      edgeGuarderWasHit: s.edgeGuarderWasHit,
      missedLedgeHog: unresolved ? undefined : s.missedLedgeHogOpportunity,
      accidentalSave: unresolved ? undefined : s.possibleAccidentalSave,
    };
  });
}

function ledgeTrapPlays(replay: Replay): LedgeTrapPlay[] {
  const { events, openAtEnd } = traceLedgeTrapEvents(replay);
  const plays: LedgeTrapPlay[] = [];
  // Entries and resolutions strictly alternate: one situation is open at a time.
  for (let i = 0; i + 1 < events.length; i += 2) {
    const entered = events[i]!;
    const resolution = events[i + 1]!;
    const { ledgePort, trapPort } = entered;
    let outcome: LedgeTrapPlay["outcome"] =
      resolution.kind === "ledge-getup-success"
        ? "getup-success"
        : "getup-failure";
    if (openAtEnd && i + 2 === events.length) {
      outcome = lostLastStock(replay, ledgePort)
        ? "getup-failure"
        : lostLastStock(replay, trapPort)
          ? "getup-success"
          : "unresolved";
    }
    plays.push({
      kind: "ledge-trap",
      startFrameIndex: entered.frameIndex,
      endFrameIndex: resolution.frameIndex,
      ledgePort,
      trapPort,
      outcome,
      damageAtEntry: entered.damageAtEntry,
      isUnder100: entered.isUnder100,
    });
  }
  return plays;
}

function stockLossPlays(replay: Replay): StockLossPlay[] {
  const seated = getSeatedPorts(replay) as PortIndex[];
  if (seated.length !== 2) return [];
  const [first, second] = seated as [PortIndex, PortIndex];
  const stockLoss = (port: PortIndex, frameIndex: number): StockLossPlay => ({
    kind: "stock-loss",
    startFrameIndex: frameIndex,
    endFrameIndex: frameIndex,
    port,
    opponentPort: port === first ? second : first,
  });
  const lastFrameIndex = replay.frames.length - 1;
  const lastStocks = [first, second].filter(
    (port) =>
      lostLastStock(replay, port) &&
      // Still the last stock on the last frame: its loss was not recorded.
      replay.frames[lastFrameIndex]?.ports[port]?.state?.stocksRemaining === 0,
  );
  return [
    ...findStockLossFrames(replay, first, second).map((marker) =>
      stockLoss(
        marker.side === "perspective" ? first : second,
        marker.frameIndex,
      ),
    ),
    ...lastStocks.map((port) => stockLoss(port, lastFrameIndex)),
  ];
}

function comboGapPlays(replay: Replay): ComboGapPlay[] {
  const combo = computeComboEscapeGaps(replay);
  const roll = computeRollEscapeGaps(replay, undefined, combo);
  const play =
    (source: ComboGapPlay["source"]) =>
    (gap: ComboEscapeGap): ComboGapPlay => ({
      kind: "combo-gap",
      startFrameIndex: gap.gapStartFrameIndex,
      endFrameIndex: gap.gapEndFrameIndex,
      attackerPort: gap.attackerPort,
      victimPort: gap.victimPort,
      source,
      actionableFrameIndices: gap.actionableFrameIndices,
      actionableFrameCount: gap.actionableFrameCount,
      anchorWorldX: gap.anchorWorldX,
      anchorWorldY: gap.anchorWorldY,
      anchorFacingRight: gap.anchorFacingRight,
    });
  return [...combo.map(play("combo")), ...roll.map(play("roll"))];
}

function matchStats(replay: Replay): Partial<Record<PortIndex, PortStats>> {
  const onStage = supportsNeutralAnalysis(replay.matchSettings?.stageId);
  const stats: Partial<Record<PortIndex, PortStats>> = {};
  for (const port of getSeatedPorts(replay) as PortIndex[]) {
    const counters: PortStats = computeRawCountersForPort(replay, port);
    if (!onStage) for (const key of STAGE_COUNTERS) delete counters[key];
    stats[port] = counters;
  }
  return stats;
}

function desyncResult(replay: Replay): DesyncResult | undefined {
  const assessment = assessDesync(replay);
  if (!assessment.applicable) return undefined;
  const { verdict, regionStart, firstFire, signals, frameCount } = assessment;
  return { verdict, regionStart, firstFire, signals, frameCount };
}

/**
 * Everything the library can say about one match, as plain JSON data. Pass a replay from
 * `readReplay`, which gives every game the same combo counting.
 */
export function analyzeMatch(replay: Replay): MatchAnalysis {
  const supported = matchSupport(replay);
  const events: PlayEvent[] = [
    ...(supported.neutralHits.supported ? neutralHitPlays(replay) : []),
    ...(supported.combos.supported ? comboPlays(replay) : []),
    ...(supported.edgeGuards.supported ? edgeGuardPlays(replay) : []),
    ...(supported.ledgeTraps.supported ? ledgeTrapPlays(replay) : []),
    ...(supported.stockLosses.supported ? stockLossPlays(replay) : []),
    ...(supported.comboGaps.supported ? comboGapPlays(replay) : []),
  ].sort((a, b) => a.startFrameIndex - b.startFrameIndex);
  return plain({
    supported,
    events,
    stats: supported.stats.supported ? matchStats(replay) : undefined,
    desync: desyncResult(replay),
  });
}
