import {
  getRecognizedRomByGoodName,
  getSeatedPorts,
  GoodName,
  isAttackState,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";
import { stageLedges } from "./stageGeometry.js";

/**
 * "Possibly desynced" heuristic: flags a replay whose re-simulation (from a
 * Project64k krec) drifted away from the original game. After a desync the
 * fighters stop interacting - no damage, they drift apart, they die at low
 * percent or while the opponent is respawning.
 *
 * This is a faithful port of the frozen Python heuristic
 * (a frozen offline script that scored 39/39 on a blind batch).
 * Do not tune the constants or logic here; if the heuristic changes, port the
 * new frozen version instead.
 *
 * Evidence (in sync): a "hit" is a damage increase to one player, merged with
 * increases to the same player <= HIT_GAP frames apart. A 20 s window
 * (WINDOW frames, step STEP) is "alive" if it holds >= EVIDENCE_HITS hits
 * (either direction). The change point is found from the END backwards (a
 * desync never re-syncs): take the last alive window; the suspect region
 * starts at the last hit inside it. Signals are then evaluated on that region.
 *
 * Only validated for vanilla Smash 64 1v1 matches of >= MIN_FRAMES frames
 * ({@link assessDesync} returns `applicable: false` elsewhere).
 */

const WINDOW = 1200;
const STEP = 120;
const HIT_GAP = 30;
const EVIDENCE_HITS = 3;
const LOW_DEATH_PCT = 17;
const LONG_QUIET_FRAMES = 12 * 60;
const LONG_PATTERN_PCT = 40;
const DRIFT_RUN = 3;
const DRIFT_ATTACK_LOOKBACK = 90;
const SHARE_MIN_DEATHS = 4;
const SHARE_LOW = 0.75;
const REDEATH_FRAMES = 300;
const DOUBLE_DEATH_FRAMES = 300;

/** Matches shorter than this (30 s) were not validated; no verdict is given. */
export const DESYNC_MIN_FRAMES = 1800;

/** Signals that count toward the verdict (`drifting_apart` is display-only). */
export type DesyncSignal =
  | "low_damage_death"
  | "away_moves"
  | "bad_grabs"
  | "many_deaths"
  | "low_death_share"
  | "unprovoked_death"
  | "early_redeath"
  | "double_death"
  | "drifting_apart"
  | "long_quiet_end";

const SIGNAL_ORDER: readonly DesyncSignal[] = [
  "low_damage_death",
  "away_moves",
  "bad_grabs",
  "many_deaths",
  "low_death_share",
  "unprovoked_death",
  "early_redeath",
  "double_death",
  "drifting_apart",
  "long_quiet_end",
];

const IN_VERDICT: ReadonlySet<DesyncSignal> = new Set([
  "low_damage_death",
  "away_moves",
  "bad_grabs",
  "many_deaths",
  "low_death_share",
  "unprovoked_death",
  "early_redeath",
  "double_death",
  "long_quiet_end",
]);

/** Per-match events the heuristic works on (the Python `EVENTS.json` shape). */
export interface DesyncEvents {
  /** Frame count. */
  n: number;
  /** Move/grab starts: frame, port, distance to opponent, facing opponent. */
  grabs: { f: number; p: number; dist: number; facing: boolean }[];
  moves: { f: number; p: number; dist: number; facing: boolean }[];
  /** Deaths: frame, port, victim's percent, opponent's action state (null if unknown). */
  deaths: { f: number; p: number; pct: number; opp: number | null }[];
  /** Per-frame damage increases to port `p`. */
  dmg: { f: number; p: number }[];
  attacks: { f: number; p: number }[];
  spawns: { f: number; p: number }[];
  /** `[frame, x0, y0, x1, y1]` every 30 frames. */
  pos: [number, number, number, number, number][];
  /** Ledge-to-ledge width of the stage, null if unknown. */
  ledgeW: number | null;
}

export interface DesyncAnalysis {
  verdict: "good" | "desync";
  /** First frame of the suspect region (last hit of the last alive window). */
  regionStart: number;
  /** First frame at which a signal fired inside the region (null if good). */
  firstFire: number | null;
  signals: DesyncSignal[];
}

function clusterHits(dmg: readonly { f: number; p: number }[]): number[] {
  const out: number[] = [];
  const last = new Map<number, number>();
  for (const x of [...dmg].sort((a, b) => a.f - b.f)) {
    const prev = last.get(x.p);
    if (prev === undefined || x.f - prev > HIT_GAP) out.push(x.f);
    last.set(x.p, x.f);
  }
  return out.sort((a, b) => a - b);
}

/** Frames ending a run of >= DRIFT_RUN increasing, above-stage-width distance samples. */
function driftFrames(m: DesyncEvents): number[] {
  const w = m.ledgeW;
  if (!w) return [];
  const dths = m.deaths.map((x) => x.f);
  const ds: [number, number][] = [];
  for (const r of m.pos) {
    if (dths.some((f) => f - 90 <= r[0] && r[0] <= f + 300)) continue;
    ds.push([r[0], Math.hypot(r[1] - r[3], r[2] - r[4])]);
  }
  const out: number[] = [];
  let run = 0;
  for (let i = 0; i < ds.length; i++) {
    const [f, d] = ds[i]!;
    const prev = i > 0 ? ds[i - 1]! : undefined;
    if (prev && d > w && d > prev[1] && f - prev[0] === 30) run++;
    else run = 0;
    if (run >= DRIFT_RUN) {
      if (!m.attacks.some((a) => f - DRIFT_ATTACK_LOOKBACK <= a.f && a.f <= f))
        continue;
      out.push(f);
    }
  }
  return out;
}

function spanSignals(
  m: DesyncEvents,
  a: number,
  b: number,
  drift: readonly number[],
  hitFrames: readonly number[],
): DesyncSignal[] {
  const ins = (f: number) => a <= f && f < b;
  const fire: DesyncSignal[] = [];
  const d = m.deaths.filter((x) => ins(x.f));
  if (d.some((x) => x.pct < LOW_DEATH_PCT)) fire.push("low_damage_death");
  const mv = m.moves.filter((x) => ins(x.f) && x.dist >= 300);
  if (mv.length >= 3 && mv.filter((x) => !x.facing).length * 2 >= mv.length) {
    fire.push("away_moves");
  }
  const g = m.grabs.filter((x) => ins(x.f));
  if (g.length >= 5 && g.every((x) => x.dist > 1200 || !x.facing)) {
    fire.push("bad_grabs");
  }
  if (d.length >= 3) fire.push("many_deaths");
  if (drift.some(ins)) fire.push("drifting_apart");
  const low = d.filter((x) => x.pct < LOW_DEATH_PCT);
  // Nobody could have caused this death: the opponent was dead, reviving or entering.
  if (d.some((x) => x.opp !== null && x.opp <= 9))
    fire.push("unprovoked_death");
  if (
    low.some((x) =>
      m.spawns.some(
        (q) => 0 < x.f - q.f && x.f - q.f <= REDEATH_FRAMES && q.p === x.p,
      ),
    )
  ) {
    fire.push("early_redeath");
  }
  const ds = [...d].sort((x, y) => x.f - y.f);
  for (let i = 0; i + 1 < ds.length; i++) {
    const x = ds[i]!;
    const y = ds[i + 1]!;
    if (
      y.p !== x.p &&
      y.f - x.f <= DOUBLE_DEATH_FRAMES &&
      !hitFrames.some((h) => x.f < h && h < y.f)
    ) {
      fire.push("double_death");
      break;
    }
  }
  return fire;
}

/** Last alive window's last hit, else 0. */
function regionStartFrom(hits: readonly number[], n: number): number {
  if (n < WINDOW) return 0;
  for (let s = Math.floor((n - WINDOW) / STEP) * STEP; s >= 0; s -= STEP) {
    const h = hits.filter((f) => s <= f && f < s + WINDOW);
    if (h.length >= EVIDENCE_HITS) return h[h.length - 1]!;
  }
  return 0;
}

/** Runs the frozen heuristic over one match's events. */
export function analyseDesync(m: DesyncEvents): DesyncAnalysis {
  const hits = clusterHits(m.dmg);
  const drift = driftFrames(m);
  const n = m.n;
  const rs = regionStartFrom(hits, n);

  const segs: [number, number][] = [];
  for (let s = rs; s <= n - WINDOW; s += STEP) segs.push([s, s + WINDOW]);
  if (segs.length === 0 && n > rs) segs.push([rs, n]);

  const sigs = new Set<DesyncSignal>();
  let first: number | null = null;
  if (n > rs) {
    // The whole region too, so short end regions and match-wide patterns count.
    const f = spanSignals(m, rs, n, drift, hits);
    if (f.length > 0) {
      for (const x of f) sigs.add(x);
      first = rs;
    }
  }
  for (const [a, b] of segs) {
    const f = spanSignals(m, a, b, drift, hits);
    if (f.length > 0) {
      for (const x of f) sigs.add(x);
      if (first === null) first = a;
    }
  }
  // Match-wide (deliberately NOT limited to the region): most deaths are low-damage.
  const lows = m.deaths.filter((x) => x.pct < LOW_DEATH_PCT);
  if (
    m.deaths.length >= SHARE_MIN_DEATHS &&
    lows.length >= SHARE_LOW * m.deaths.length
  ) {
    sigs.add("low_death_share");
    if (first === null) first = lows[0]!.f;
  }
  if (n - rs >= LONG_QUIET_FRAMES) {
    if (
      m.deaths.some((x) => x.f >= rs && x.pct < LONG_PATTERN_PCT) ||
      drift.some((f) => f >= rs)
    ) {
      sigs.add("long_quiet_end");
    }
  }
  const signals = SIGNAL_ORDER.filter((s) => sigs.has(s) && IN_VERDICT.has(s));
  if (signals.length === 0) {
    return { verdict: "good", regionStart: rs, firstFire: null, signals: [] };
  }
  return {
    verdict: "desync",
    regionStart: rs,
    firstFire: first ?? rs,
    signals,
  };
}

const MOVE_STATES: Record<number, true> = {};
for (const id of [
  0xc1,
  0xc2,
  0xc3,
  0xc4,
  0xc5, // ftilt
  0xc9, // dtilt
  0xca,
  0xcb,
  0xcc,
  0xcd,
  0xce, // fsmash
]) {
  MOVE_STATES[id] = true;
}
const GRAB_STATE = 0xa6;

/** Extracts the heuristic's input events from a 1v1 replay. */
export function extractDesyncEvents(
  replay: Replay,
  ports: readonly [PortIndex, PortIndex],
): DesyncEvents {
  const F = replay.frames;
  const grabs: DesyncEvents["grabs"] = [];
  const moves: DesyncEvents["moves"] = [];
  const deaths: DesyncEvents["deaths"] = [];
  const dmg: DesyncEvents["dmg"] = [];
  const attacks: DesyncEvents["attacks"] = [];
  const spawns: DesyncEvents["spawns"] = [];
  const [a, b] = ports;
  const pairs: [PortIndex, PortIndex][] = [
    [a, b],
    [b, a],
  ];
  for (let i = 1; i < F.length; i++) {
    for (const [p, o] of pairs) {
      const s = F[i]?.ports[p]?.state;
      const prev = F[i - 1]?.ports[p]?.state;
      const os = F[i]?.ports[o]?.state;
      if (s && prev && s.damagePercent > prev.damagePercent) {
        dmg.push({ f: i, p });
      }
      if (!s || !prev || s.actionStateId === prev.actionStateId) continue;
      const id = s.actionStateId;
      if (isAttackState(id, { characterId: s.characterId })) {
        attacks.push({ f: i, p });
      }
      if (prev.actionStateId <= 9 && id > 9) spawns.push({ f: i, p });
      if (id >= 0 && id <= 3) {
        deaths.push({
          f: i,
          p,
          pct: prev.damagePercent,
          opp: os ? os.actionStateId : null,
        });
        continue;
      }
      if (!os) continue;
      const dx = os.positionX - s.positionX;
      const dy = os.positionY - s.positionY;
      const dist = Math.hypot(dx, dy);
      const facing = Math.sign(dx) === s.facingDirection || dx === 0;
      if (id === GRAB_STATE) {
        grabs.push({ f: i, p, dist, facing });
      } else if (MOVE_STATES[id]) {
        moves.push({ f: i, p, dist, facing });
      }
    }
  }

  const pos: DesyncEvents["pos"] = [];
  for (let i = 0; i < F.length; i += 30) {
    const s = F[i]?.ports[a]?.state;
    const t = F[i]?.ports[b]?.state;
    if (!s || !t || s.stocksRemaining < 0 || t.stocksRemaining < 0) continue;
    pos.push([i, s.positionX, s.positionY, t.positionX, t.positionY]);
  }
  const ledges = stageLedges(replay.matchSettings?.stageId);
  const ledgeW = ledges ? ledges[1].x - ledges[0].x : null;
  return {
    n: F.length,
    grabs,
    moves,
    deaths,
    dmg,
    attacks,
    spawns,
    pos,
    ledgeW,
  };
}

export type DesyncAssessment =
  | { applicable: false }
  | {
      applicable: true;
      verdict: "good" | "desync";
      /** Suspect region start (frame index); the region runs to the match end. */
      regionStart: number;
      /** First frame at which a signal fired. */
      firstFire: number | null;
      signals: DesyncSignal[];
      frameCount: number;
    };

const VANILLA_GOOD_NAMES: ReadonlySet<string> = new Set([
  GoodName.SuperSmashBros_U,
  GoodName.SuperSmashBros_J,
]);

/** True for vanilla Smash 64 (not Remix / 19XXTE / other families). */
export function isVanillaSmash64(replay: Replay): boolean {
  if (replay.header.gameFamily !== "smash64") return false;
  if (replay.remixSettings) return false;
  const rom = getRecognizedRomByGoodName(replay.header.goodName);
  return rom !== undefined && VANILLA_GOOD_NAMES.has(rom.goodName);
}

/**
 * Whether the heuristic was validated for this replay: vanilla Smash 64, 1v1,
 * at least {@link DESYNC_MIN_FRAMES} frames.
 */
export function canAssessDesync(replay: Replay): boolean {
  return (
    isVanillaSmash64(replay) &&
    replay.frames.length >= DESYNC_MIN_FRAMES &&
    getSeatedPorts(replay).length === 2
  );
}

/** Extracts events and runs the heuristic; `{applicable: false}` outside its validated scope. */
export function assessDesync(replay: Replay): DesyncAssessment {
  if (!canAssessDesync(replay)) return { applicable: false };
  const seated = getSeatedPorts(replay) as PortIndex[];
  const analysis = analyseDesync(
    extractDesyncEvents(replay, [seated[0]!, seated[1]!]),
  );
  return {
    applicable: true,
    verdict: analysis.verdict,
    regionStart: analysis.regionStart,
    firstFire: analysis.firstFire,
    signals: analysis.signals,
    frameCount: replay.frames.length,
  };
}
