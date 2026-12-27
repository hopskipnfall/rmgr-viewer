import { ANALYSIS_VERSION, INDEX_ONLY } from "../data/analysisVersion";
import {
  formatFor,
  supportsNeutralAnalysis,
} from "@hopskipnfall/rmgr-analysis";
import {
  computeEdgeGuardEvents,
  computeLedgeTrapEvents,
  computeNeutralHitEvents,
  computeClassifiedSituations,
  hopelessEnteredFrameIndices,
} from "@hopskipnfall/rmgr-analysis/detectors";
import { type Replay, type PortIndex } from "@hopskipnfall/rmgr";
import type { GameSummary, GamePortSummary } from "../data/gameSummary";
import { groupGamesIntoSessions, type SessionGroup } from "../data/session";
import { resolvePerspectivePort, type Identity } from "../data/identity";
import { getCharacterGroup } from "../lookups";

export const categories = [
  "Neutral",
  "Edge guard",
  "Recovery",
  "Ledge trap",
  "Ledge getup",
] as const;
export type Category = (typeof categories)[number];
export type Moment = {
  frame: number;
  end: number;
  category: Category;
  detail: string;
  success: boolean | null;
};
export const version = (id: number) =>
  ({ jp: "NTSC-J", na: "NTSC-U", remix: "Remix" })[getCharacterGroup(id)];
export function analyze(r: Replay, port: PortIndex): Moment[] {
  const openings = computeNeutralHitEvents(r),
    edges = computeEdgeGuardEvents(r),
    ledges = computeLedgeTrapEvents(r);
  const excluded = hopelessEnteredFrameIndices(computeClassifiedSituations(r));

  const moments: Moment[] = openings.map((o) => ({
    frame: o.frameIndex,
    end: o.endFrameIndex ?? o.frameIndex,
    category: "Neutral",
    detail: o.reason,
    success: o.attackerPort === port,
  }));
  // Pair each entry with its own resolution so review starts before the choice.
  const recoveries = new Map<PortIndex, Moment>(),
    getups = new Map<PortIndex, Moment>();
  for (const e of edges) {
    const mine = e.recoveringPort === port;
    if (e.kind === "situation-entered") {
      const state = r.frames[e.frameIndex]?.ports[e.recoveringPort]?.state;
      const m: Moment = {
        frame: e.frameIndex,
        end: e.frameIndex,
        category: mine ? "Recovery" : "Edge guard",
        detail: (state?.positionX ?? 0) < 0 ? "Left side" : "Right side",
        success: null,
      };
      recoveries.set(e.recoveringPort, m);
      if (!excluded.has(e.frameIndex)) moments.push(m);
    } else {
      const m = recoveries.get(e.recoveringPort);
      if (m) m.end = e.frameIndex;
      if (m) m.success = mine === (e.kind === "recovery-success");
    }
  }
  for (const e of ledges) {
    const mine = e.ledgePort === port;
    if (e.kind === "ledge-getup-entered") {
      const m: Moment = {
        frame: e.frameIndex,
        end: e.frameIndex,
        category: mine ? "Ledge getup" : "Ledge trap",
        detail: e.isUnder100 ? "Under 100%" : "100% or more",
        success: null,
      };
      getups.set(e.ledgePort, m);
      moments.push(m);
    } else {
      const m = getups.get(e.ledgePort);
      if (m) m.end = e.frameIndex;
      if (m) m.success = mine === (e.kind === "ledge-getup-success");
    }
  }
  return moments.sort((a, b) => a.frame - b.frame);
}

export type Entry = {
  game: GameSummary;
  me: GamePortSummary;
  opp: GamePortSummary;
  session: SessionGroup;
  number: number;
  pair: string;
};
export type Session = { group: SessionGroup; entries: Entry[] };
const rulesFor = (game: GameSummary) => game.rules ?? "Unknown";
const statsVersionFor = (game: GameSummary) =>
  game.analysisVersion ?? ANALYSIS_VERSION;
const hasDistinctJRom = (game: GameSummary, characterId: number) =>
  game.romRegion === "J" && getCharacterGroup(characterId) === "na";

export function sessionsFor(
  games: GameSummary[],
  identity: Identity,
): Session[] {
  return groupGamesIntoSessions(games, identity).map((group) => {
    const entries = group.games
      .slice()
      .reverse()
      .flatMap((game, index) => {
        const port = resolvePerspectivePort(game, identity);
        const me = game.ports.find((p) => p.port === port),
          opp = game.ports.find((p) => p.port !== port);
        if (game.ports.length !== 2 || !me || !opp) return [];
        return [
          {
            game,
            me,
            opp,
            session: group,
            number: index + 1,
            pair:
              me.characterId +
              "/" +
              opp.characterId +
              "/" +
              rulesFor(game) +
              (hasDistinctJRom(game, me.characterId) ? "/J-ROM" : "") +
              (statsVersionFor(game) === ANALYSIS_VERSION
                ? ""
                : "/stats-" + game.analysisVersion),
          },
        ];
      });
    return { group, entries };
  });
}
export function format(game: GameSummary) {
  return formatFor(
    game.ports.map((p) => p.characterId),
    game.rules,
    game.romRegion,
  );
}
export function chooseMatchup(
  options: Entry[],
  current: Entry,
  side: "me" | "opp",
  id: number,
): Entry {
  const allowed = options.filter(
    (entry) =>
      entry[side].characterId === id &&
      (side === "me" || entry.me.characterId === current.me.characterId),
  );
  const other = side === "me" ? "opp" : "me";
  const sameOther = allowed.filter(
    (entry) => entry[other].characterId === current[other].characterId,
  );
  const candidates = sameOther.length ? sameOther : allowed;
  return (
    candidates.find((entry) => entry.pair === current.pair) ??
    candidates.find(
      ({ game }) =>
        rulesFor(game) === rulesFor(current.game) &&
        statsVersionFor(game) === statsVersionFor(current.game),
    ) ??
    candidates[0] ??
    current
  );
}

export function formatLabel({ me, game }: Entry): string {
  const labels = [rulesFor(game) + " rules"];
  if (hasDistinctJRom(game, me.characterId)) labels.push("J ROM");
  const statsVersion = statsVersionFor(game);
  if (statsVersion === INDEX_ONLY) labels.push("Not analyzed");
  else if (statsVersion !== ANALYSIS_VERSION)
    labels.push("Stats v" + statsVersion);
  return labels.join(" · ");
}
export function result({ game, me, opp }: Entry) {
  if (
    game.isUnevenStockStart ||
    Math.min(me.finalStocks, opp.finalStocks) < 0 ||
    me.finalStocks === opp.finalStocks
  )
    return "–";
  return me.finalStocks > opp.finalStocks ? "W" : "L";
}
export function record(entries: Entry[]) {
  const outcomes = entries.map(result);
  return (
    outcomes.filter((x) => x === "W").length +
    "W · " +
    outcomes.filter((x) => x === "L").length +
    "L"
  );
}
export function history(sessions: Session[], pair: string, opponent = "") {
  return sessions
    .map((s) =>
      s.entries.filter(
        (e) => e.pair === pair && (!opponent || e.opp.playerName === opponent),
      ),
    )
    .filter((g) => g.length);
}
export function periods(groups: Entry[][], mode: number) {
  const n = mode === 1 ? 5 : 1;
  return [
    groups.slice(0, n).flat(),
    groups.slice(n, mode === 2 ? undefined : n + 5).flat(),
  ] as const;
}
export function totals(entries: Entry[], category: Category) {
  let count = 0,
    wins = 0;
  for (const { game, me, opp } of entries) {
    if (!supportsNeutralAnalysis(game.stageId)) continue;
    const a = game.statsByPort[me.port],
      b = game.statsByPort[opp.port];
    if (!a || !b) continue;
    switch (category) {
      case "Neutral":
        count += (a.openingsWon ?? 0) + (a.openingsLost ?? 0);
        wins += a.openingsWon ?? 0;
        break;
      case "Edge guard":
        count += b.recoverySituations;
        wins += b.recoverySituations - b.recoverySuccesses;
        break;
      case "Recovery":
        count += a.recoverySituations;
        wins += a.recoverySuccesses;
        break;
      case "Ledge trap":
        count += a.ledgeTrapSituations;
        wins += a.ledgeTrapSuccesses;
        break;
      case "Ledge getup":
        count += a.ledgeGetupSituations;
        wins += a.ledgeGetupSuccesses;
    }
  }
  return { count, wins, rate: count ? Math.round((100 * wins) / count) : null };
}
