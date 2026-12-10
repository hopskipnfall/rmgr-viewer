/**
 * Extracts per-match gameplay profile metrics using rmgr-viewer's real analysis modules
 * (neutralHits, combos, edgeGuard, ledgeTrap, di, recoveryHeuristics, classifiedSituations,
 * microStats) plus interaction coherence and suffix-MLE incoherence onset detection.
 *
 * Usage:
 *   npx tsx scripts/gameplayProfile.ts --dir <dir> [--out <file.jsonl>] [--workers 4] [--recursive]
 *   npx tsx scripts/gameplayProfile.ts --list <manifest.json> [--out <file.jsonl>] [--workers 4]
 *   npx tsx scripts/gameplayProfile.ts <file1.rmgr> [file2.rmgr ...] [--out <file.jsonl>]
 */
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  ActionStateId,
  getActionStateName,
  getCharacterName,
  getSeatedPorts,
  getStageName,
  isAttackState,
  isCaptureState,
  isDeadOrRespawningState,
  isDeadState,
  isJumpState,
  isLedgeState,
  isShieldState,
  isShieldStunState,
  parseReplay,
  type Frame,
  type PortIndex,
  type Replay,
  type StateFrame,
} from "@hopskipnfall/rmgr";
import {
  computeNeutralHitEvents,
  type NeutralHitEvent,
} from "../src/neutralHits.js";
import { computeCombos, type Combo } from "../src/combos.js";
import {
  computeEdgeGuardEvents,
  isHitstunState,
  isOutsideZone,
  type EdgeGuardEvent,
} from "../src/edgeGuard.js";
import {
  computeLedgeTrapEvents,
  type LedgeTrapEvent,
} from "../src/ledgeTrap.js";
import { extractAllHitsWithDI } from "../src/di.js";
import { computeClassifiedSituations } from "../src/classifiedSituations.js";
import { computeMicroStats } from "../src/microStats.js";
import { DREAM_LAND_STAGE_ID } from "../src/stageGeometry.js";
import { getAttackInfo } from "../src/renderer/common/attacks.js";
import { isSpecialState } from "../src/renderer/common/actionStates.js";
import {
  validateReplayRecoveries,
  type ValidationResult,
} from "./recoveryValidation.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CoherenceAnnotation {
  readonly frameIndex: number;
  readonly frame: number;
  readonly port: PortIndex;
  readonly kind: "KO" | "SD" | "NO_RECOVERY" | "WHIFF_FAR" | "SHIELD_NO_THREAT";
  readonly detail: string;
}

export interface CoherenceAnalysis {
  readonly annotations: CoherenceAnnotation[];
  readonly damageTotal: number;
  readonly stockLosses: number;
  readonly humanStockLosses: number;
  readonly sdCount: number;
  readonly sdRate: number | null;
  readonly offstageFallCount: number | null;
  readonly offstageNoRecoveryIntent: number | null;
  readonly offstageNoRecoveryIntentRate: number | null;
  readonly sepMean: number | null;
  readonly sepMedian: number | null;
  readonly sepP90: number | null;
  readonly fracFar2000: number | null;
  readonly fracAllIdle: number | null;
  readonly maxDamageFreeGapF: number;
  readonly attackStartups: number;
  readonly aimedAttacks: number;
  readonly farWhiffs: number;
  readonly aimedAttackRate: number | null;
  readonly farWhiffRate: number | null;
  readonly attackConnectRate: number | null;
  readonly shieldStartups: number;
  readonly shieldNoThreatCount: number;
  readonly shieldNoThreatRate: number | null;
  readonly coherenceMinWindow: number | null;
  readonly coherence300MinWindow: number | null;
  readonly farWhiffMaxWindow: number | null;
  readonly tailFarWhiffRate: number | null;
  readonly tailAimedAttackRate: number | null;
  readonly tailFracFar2000: number | null;
  readonly incoherenceScore: number;
  readonly shortZeroCombatFallback: boolean;
  readonly firstIncoherentFrame: number | null;
}

export interface GameplayProfileRow {
  // Metadata
  readonly file: string;
  readonly basename: string;
  readonly frames: number;
  readonly final_frame: number;
  readonly duration_min: number;
  readonly stage_id: number;
  readonly stage: string;
  readonly characters: string[];
  readonly character_ids: number[];
  readonly slot_types: string[];
  readonly teams_enabled: boolean;
  readonly end_reason: string;
  readonly good_name: string;
  readonly is_remix: boolean;

  // Viewer metrics (1v1-only metrics are null when seated.length !== 2;
  // Dream-Land-only situation metrics are null off Dream Land or non-1v1)
  readonly neutral_per_min: number | null;
  readonly neutral_count: number | null;
  readonly opening_move_entropy: number | null;
  readonly opening_reason_entropy: number | null;
  readonly neutral_outcome_ko_rate: number | null;
  readonly neutral_outcome_reset_rate: number | null;
  readonly neutral_outcome_reversal_rate: number | null;

  readonly combos_per_min: number | null;
  readonly combos_count: number | null;
  readonly kill_combos_count: number | null;
  readonly kill_combos_per_min: number | null;
  readonly mean_combo_hits: number | null;
  readonly mean_combo_damage: number | null;
  readonly max_combo_damage: number | null;

  readonly di_sample_count: number;
  readonly di_active_rate: number | null;
  readonly di_mean_efficiency: number | null;
  readonly di_mean_active_efficiency: number | null;
  readonly di_away_rate: number | null;
  readonly di_mean_displacement: number | null;

  readonly edgeguards_per_min: number | null;
  readonly edgeguards_count: number | null;
  readonly ledgetraps_per_min: number | null;
  readonly ledgetraps_count: number | null;
  readonly classified_situations_count: number | null;
  readonly hopeless_situations_count: number | null;
  readonly possible_accidental_saves: number | null;
  readonly micro_punishes_count: number | null;
  readonly micro_punishes_per_min: number | null;

  readonly recovery_violations: number | null;
  readonly recovery_attempts: number | null;
  readonly offstage_no_recovery_intent: number | null;
  readonly offstage_no_recovery_intent_rate: number | null;

  readonly damage_per_min: number;
  readonly damage_total: number;
  readonly stock_losses: number;
  readonly sd_count: number;
  readonly sd_rate: number | null;

  readonly sep_mean: number | null;
  readonly sep_median: number | null;
  readonly sep_p90: number | null;
  readonly frac_far_2000: number | null;
  readonly frac_all_idle: number | null;
  readonly max_damage_free_gap_f: number;

  // Interaction coherence metrics
  readonly attack_startups: number;
  readonly aimed_attack_rate: number | null;
  readonly far_whiff_rate: number | null;
  readonly attack_connect_rate: number | null;
  readonly shield_startups: number;
  readonly shield_no_threat_rate: number | null;
  readonly coherence_min_window: number | null;
  readonly coherence_300_min_window: number | null;
  readonly far_whiff_max_window: number | null;
  readonly tail_far_whiff_rate: number | null;
  readonly tail_aimed_attack_rate: number | null;
  readonly tail_frac_far_2000: number | null;
  readonly incoherence_score: number;
  readonly short_zero_combat_fallback: boolean;
  readonly first_incoherent_frame: number | null;
}

export interface DetailedReplayAnalysis {
  readonly row: GameplayProfileRow;
  readonly coherence: CoherenceAnalysis;
  readonly neutralEvents: readonly NeutralHitEvent[];
  readonly combos: readonly Combo[];
  readonly edgeGuardEvents: readonly EdgeGuardEvent[];
  readonly ledgeTrapEvents: readonly LedgeTrapEvent[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function round(n: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
}

function roundOrNull(n: number | null, digits = 4): number | null {
  return n === null || !Number.isFinite(n) ? null : round(n, digits);
}

function shannonEntropy(counts: Map<string, number>): number | null {
  let total = 0;
  for (const c of counts.values()) total += c;
  if (total === 0) return null;
  let h = 0;
  for (const c of counts.values()) {
    if (c <= 0) continue;
    const p = c / total;
    h -= p * Math.log2(p);
  }
  return h;
}

function quantileSorted(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const idx = (sorted.length - 1) * q;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! * (hi - idx) + sorted[hi]! * (idx - lo);
}

function getOpponentsForPort(
  seated: readonly PortIndex[],
  teamsEnabled: boolean,
  portTeam: readonly number[],
  port: PortIndex,
): PortIndex[] {
  if (teamsEnabled) {
    const myTeam = portTeam[port];
    return seated.filter((p) => p !== port && portTeam[p] !== myTeam);
  }
  return seated.filter((p) => p !== port);
}

interface AliveOpponent {
  readonly port: PortIndex;
  readonly state: StateFrame;
  readonly dx: number;
  readonly dy: number;
  readonly dist: number;
}

function findAliveOpponents(
  frame: Frame,
  selfState: StateFrame,
  opponents: readonly PortIndex[],
): AliveOpponent[] {
  const out: AliveOpponent[] = [];
  for (const oppPort of opponents) {
    const oppState = frame.ports[oppPort]?.state;
    if (!oppState) continue;
    if (isDeadOrRespawningState(oppState.actionStateId)) continue;
    const dx = oppState.positionX - selfState.positionX;
    const dy = oppState.positionY - selfState.positionY;
    out.push({
      port: oppPort,
      state: oppState,
      dx,
      dy,
      dist: Math.hypot(dx, dy),
    });
  }
  out.sort((a, b) => a.dist - b.dist);
  return out;
}

/**
 * Mean distance across alive seated ports to each port's nearest alive opponent
 * (equals exact pairwise distance in 2-player matches). Returns null when fewer
 * than two opposing ports are alive.
 */
export function computeFrameSeparation(
  frame: Frame,
  seated: readonly PortIndex[],
  teamsEnabled: boolean,
  portTeam: readonly number[],
): number | null {
  const alive: PortIndex[] = [];
  for (const p of seated) {
    const st = frame.ports[p]?.state;
    if (st && !isDeadOrRespawningState(st.actionStateId)) {
      alive.push(p);
    }
  }
  if (alive.length < 2) return null;

  let sepSum = 0;
  let sepCount = 0;
  for (const p of alive) {
    const st = frame.ports[p]?.state;
    if (!st) continue;
    const opps = getOpponentsForPort(seated, teamsEnabled, portTeam, p);
    const nearest = findAliveOpponents(frame, st, opps)[0];
    if (nearest) {
      sepSum += nearest.dist;
      sepCount++;
    }
  }
  return sepCount > 0 ? sepSum / sepCount : null;
}

// ---------------------------------------------------------------------------
// Core coherence, separation, death/SD, and incoherence onset analysis
// ---------------------------------------------------------------------------

interface AttackSample {
  readonly frameIndex: number;
  readonly frame: number;
  readonly port: PortIndex;
  readonly aimed: boolean;
  readonly farWhiff: boolean;
  readonly connected: boolean;
  readonly dist: number;
  readonly facingAway: boolean;
}

interface ShieldSample {
  readonly frameIndex: number;
  readonly frame: number;
  readonly port: PortIndex;
  readonly noThreat: boolean;
  readonly dist: number;
}

interface IncoherenceEvent {
  readonly frameIndex: number;
  readonly frame: number;
  readonly weight: number;
  readonly kind: string;
}

const INCOHERENCE_THRESHOLD = 9.0;

export function analyzeCoherenceAndDeaths(replay: Replay): CoherenceAnalysis {
  const frames = replay.frames;
  const seated = getSeatedPorts(replay);
  const goodName = replay.header.goodName;
  const ms = replay.matchSettings;
  const stageId = ms?.stageId;
  const isDreamLand = stageId === DREAM_LAND_STAGE_ID;
  const teamsEnabled = Boolean(ms?.teamsEnabled);
  const portTeam = ms?.portTeam ?? [0, 1, 2, 3];

  // Count only human ports as actors; CPU ports remain valid opponents/targets.
  const humanPorts = seated.filter(
    (p) => replay.matchStart.slotType[p] === "human",
  );
  const isHumanPort = new Set<PortIndex>(humanPorts);
  // Normalize per-actor event weights when >2 human actors share a match.
  const actorScale = Math.max(1, humanPorts.length / 2);

  const annotations: CoherenceAnnotation[] = [];
  const attackSamples: AttackSample[] = [];
  const shieldSamples: ShieldSample[] = [];
  const incoherenceEvents: IncoherenceEvent[] = [];

  const separations: number[] = [];
  const frameSep: (number | null)[] = new Array(frames.length).fill(null);

  let aliveFrames = 0;
  let far2000Frames = 0;
  let idleCheckFrames = 0;
  let allIdleFrames = 0;

  let damageTotal = 0;
  let stockLosses = 0;
  let humanStockLosses = 0;
  let sdCount = 0;
  let offstageFallCount = 0;
  let offstageNoRecoveryIntent = 0;

  // Track per-port last hit/damage/respawn frame for SD detection
  const lastRespawnIdx = new Map<PortIndex, number>();
  const lastHitOrDamageIdx = new Map<PortIndex, number>();
  const prevStateByPort = new Map<PortIndex, StateFrame>();
  for (const p of seated) {
    lastRespawnIdx.set(p, 0);
    lastHitOrDamageIdx.set(p, -9999);
  }

  // Damage-free gap & sustained-idle / sustained-far trackers
  let curDamageFreeAlive = 0;
  let maxDamageFreeGapF = 0;
  let curIdleRun = 0;
  let idleRunStartIdx = -1;
  let idleRunTier = 0;
  let curFarNoDmgRun = 0;
  let farNoDmgStartIdx = -1;
  let farNoDmgTier = 0;

  // Throttle coherent damage events for the suffix scorer
  let lastDamageEventIdx = -999;

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i]!;
    let anyDamageThisFrame = false;

    const alivePorts: PortIndex[] = [];
    for (const p of seated) {
      const portData = frame.ports[p];
      const state = portData?.state;
      if (!state) continue;

      const prev = prevStateByPort.get(p);
      const isHuman = isHumanPort.has(p);
      const isDeadOrResp = isDeadOrRespawningState(state.actionStateId);
      if (!isDeadOrResp) {
        alivePorts.push(p);
      }

      // Track respawn departure
      if (
        prev &&
        isDeadOrRespawningState(prev.actionStateId) &&
        !isDeadOrResp
      ) {
        lastRespawnIdx.set(p, i);
      }

      // Track damage / hitstun / capture across all seated ports
      if (prev && state.stocksRemaining === prev.stocksRemaining) {
        const dmgDelta = state.damagePercent - prev.damagePercent;
        if (dmgDelta > 0) {
          damageTotal += dmgDelta;
          lastHitOrDamageIdx.set(p, i);
          anyDamageThisFrame = true;
        }
      }
      if (
        isHitstunState(state.actionStateId, state.hitstunCounter) ||
        isCaptureState(state.actionStateId)
      ) {
        lastHitOrDamageIdx.set(p, i);
      }

      // Stock loss detection
      if (prev && state.stocksRemaining < prev.stocksRemaining) {
        stockLosses++;
        const respIdx = lastRespawnIdx.get(p) ?? 0;
        const lastHit = lastHitOrDamageIdx.get(p) ?? -9999;
        const hitWindowStart = Math.max(respIdx, i - 300);
        const isSD = lastHit < hitWindowStart;

        if (!isHuman) {
          annotations.push({
            frameIndex: i,
            frame: frame.frame,
            port: p,
            kind: isSD ? "SD" : "KO",
            detail: isSD
              ? `P${p + 1} [CPU] SD (no prior hit within 300f, stocks->${Math.max(0, state.stocksRemaining + 1)})`
              : `P${p + 1} [CPU] KO'd (stocks->${Math.max(0, state.stocksRemaining + 1)})`,
          });
        } else {
          humanStockLosses++;

          // Offstage no-recovery-intent uses Dream Land's danger-zone geometry only.
          const isTopKO =
            state.actionStateId === ActionStateId.DeadU ||
            state.actionStateId === ActionStateId.ScreenKO ||
            state.actionStateId === ActionStateId.ScreenKOWait;

          let noRecoveryIntent = false;
          let offstageStartIdx = i;
          if (isDreamLand && !isTopKO) {
            let stickTowardStageFrames = 0;
            let usedRecoveryJump = false;
            let usedSpecial = false;
            let runEnd = i - 1;
            while (
              runEnd >= 0 &&
              frames[runEnd]?.ports[p]?.state &&
              isDeadState(frames[runEnd]!.ports[p]!.state!.actionStateId)
            ) {
              runEnd--;
            }
            let runStart = runEnd;
            while (runStart >= 0) {
              const st = frames[runStart]?.ports[p]?.state;
              if (!st) break;
              if (
                isDeadOrRespawningState(st.actionStateId) ||
                isHitstunState(st.actionStateId, st.hitstunCounter) ||
                isCaptureState(st.actionStateId) ||
                isLedgeState(st.actionStateId)
              ) {
                break;
              }
              if (!isOutsideZone(st.positionX, st.positionY)) break;
              runStart--;
            }
            runStart++;
            offstageStartIdx = runStart;

            if (runEnd >= runStart) {
              const actionableOffstageFrames = runEnd - runStart + 1;
              let firstJumps = -1;
              for (let k = runStart; k <= runEnd; k++) {
                const pd = frames[k]?.ports[p];
                const st = pd?.state;
                const inp = pd?.input;
                if (!st) continue;
                if (firstJumps === -1) firstJumps = st.jumpsRemaining;
                if (
                  k > runStart + 3 &&
                  (st.jumpsRemaining < firstJumps ||
                    (isJumpState(st.actionStateId, {
                      characterId: st.characterId,
                    }) &&
                      st.actionFrameCounter <= 2))
                ) {
                  usedRecoveryJump = true;
                }
                if (isSpecialState(st.actionStateId)) {
                  usedSpecial = true;
                }
                if (inp && st.positionX !== 0) {
                  const towardSign = st.positionX > 0 ? -1 : 1;
                  if (inp.stickX * towardSign >= 30) {
                    stickTowardStageFrames++;
                  }
                }
              }

              if (actionableOffstageFrames >= 15) {
                offstageFallCount++;
                const stickTowardFrac =
                  stickTowardStageFrames / actionableOffstageFrames;
                if (
                  !usedRecoveryJump &&
                  !usedSpecial &&
                  stickTowardStageFrames < 8 &&
                  stickTowardFrac < 0.3
                ) {
                  noRecoveryIntent = true;
                  offstageNoRecoveryIntent++;
                }
              }
            }
          }

          // Final-stock match-ending "GG" SD concession: downweight so a lone
          // concession at the end of a real match cannot cross the threshold.
          const isMatchEndingFinalStock =
            state.stocksRemaining < 0 && frames.length - 1 - i <= 120;

          if (isSD) {
            sdCount++;
            annotations.push({
              frameIndex: i,
              frame: frame.frame,
              port: p,
              kind: "SD",
              detail: `P${p + 1} SD (no prior hit within 300f, stocks->${Math.max(0, state.stocksRemaining + 1)})`,
            });
            if (noRecoveryIntent) {
              annotations.push({
                frameIndex: offstageStartIdx,
                frame: frames[offstageStartIdx]?.frame ?? frame.frame,
                port: p,
                kind: "NO_RECOVERY",
                detail: `P${p + 1} fell offstage with zero recovery intent (f${frames[offstageStartIdx]?.frame ?? frame.frame}..f${frame.frame})`,
              });
              incoherenceEvents.push({
                frameIndex: offstageStartIdx,
                frame: frames[offstageStartIdx]?.frame ?? frame.frame,
                weight: (isMatchEndingFinalStock ? 1.0 : 3.5) / actorScale,
                kind: isMatchEndingFinalStock
                  ? "gg_no_recovery_sd"
                  : "no_recovery_sd",
              });
            } else {
              incoherenceEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: (isMatchEndingFinalStock ? 1.0 : 2.0) / actorScale,
                kind: isMatchEndingFinalStock ? "gg_sd" : "sd",
              });
            }
          } else {
            annotations.push({
              frameIndex: i,
              frame: frame.frame,
              port: p,
              kind: "KO",
              detail: `P${p + 1} KO'd (stocks->${Math.max(0, state.stocksRemaining + 1)})`,
            });
            if (noRecoveryIntent) {
              annotations.push({
                frameIndex: offstageStartIdx,
                frame: frames[offstageStartIdx]?.frame ?? frame.frame,
                port: p,
                kind: "NO_RECOVERY",
                detail: `P${p + 1} offstage death with zero recovery intent (f${frames[offstageStartIdx]?.frame ?? frame.frame}..f${frame.frame})`,
              });
              incoherenceEvents.push({
                frameIndex: offstageStartIdx,
                frame: frames[offstageStartIdx]?.frame ?? frame.frame,
                weight: (isMatchEndingFinalStock ? 0.5 : 1.5) / actorScale,
                kind: "no_recovery_after_hit",
              });
            }
          }
        }
      }

      // Interaction coherence: human actors only, when self AND >=1 opponent are alive
      if (isHuman && !isDeadOrResp) {
        const opponents = getOpponentsForPort(
          seated,
          teamsEnabled,
          portTeam,
          p,
        );
        const aliveOpponents = findAliveOpponents(frame, state, opponents);
        const nearest = aliveOpponents[0];
        if (nearest) {
          // A. Melee attack startups
          const atkInfo = getAttackInfo(state.actionStateId, state.characterId);
          const isPostGrabHold =
            state.actionStateId === ActionStateId.GrabPull ||
            state.actionStateId === ActionStateId.GrabWait;
          const isJabContinuation =
            state.actionStateId === ActionStateId.Jab2 &&
            prev?.actionStateId === ActionStateId.Jab1;
          const isNewAction =
            !prev ||
            prev.actionStateId !== state.actionStateId ||
            state.actionFrameCounter < prev.actionFrameCounter;

          if (atkInfo && !isPostGrabHold && !isJabContinuation && isNewAction) {
            const evalOpp = (opp: AliveOpponent) => {
              let inDirection = true;
              if (atkInfo.direction === "forward") {
                inDirection = opp.dx * state.facingDirection >= -250;
              } else if (atkInfo.direction === "back") {
                inDirection = opp.dx * -state.facingDirection >= -250;
              }
              return {
                opp,
                inDirection,
                aimed: inDirection && opp.dist <= 1800,
                farWhiff: opp.dist > 2000 || (!inDirection && opp.dist > 800),
              };
            };

            const evaluated = aliveOpponents.map(evalOpp);
            // In FFA/teams, an attack is aimed if aimed at ANY alive opponent,
            // and a far whiff only if far/unaimed against ALL alive opponents.
            const aimed = evaluated.some((e) => e.aimed);
            const farWhiff = evaluated.every((e) => e.farWhiff);
            const primary = evaluated.find((e) => e.aimed) ?? evaluated[0]!;

            // Narrow connection check to targeted opponent(s) within melee range at startup,
            // requiring a fresh damage increase or fresh hitstun/shieldstun/capture transition.
            const inRangeOpps = aliveOpponents.filter((o) => o.dist <= 1800);
            let connected = false;
            if (inRangeOpps.length > 0) {
              const endLook = Math.min(frames.length - 1, i + 20);
              for (const target of inRangeOpps) {
                let prevOs = target.state;
                for (let k = i + 1; k <= endLook; k++) {
                  const os = frames[k]?.ports[target.port]?.state;
                  if (!os) continue;
                  const newDamage =
                    os.stocksRemaining === prevOs.stocksRemaining &&
                    os.damagePercent > prevOs.damagePercent;
                  const curHitstun = isHitstunState(
                    os.actionStateId,
                    os.hitstunCounter,
                  );
                  const prevHitstun = isHitstunState(
                    prevOs.actionStateId,
                    prevOs.hitstunCounter,
                  );
                  const newHitstun =
                    curHitstun &&
                    (!prevHitstun || os.hitstunCounter > prevOs.hitstunCounter);
                  const newShieldStun =
                    isShieldStunState(os.actionStateId) &&
                    !isShieldStunState(prevOs.actionStateId);
                  const newCapture =
                    isCaptureState(os.actionStateId) &&
                    !isCaptureState(prevOs.actionStateId);
                  if (newDamage || newHitstun || newShieldStun || newCapture) {
                    connected = true;
                    break;
                  }
                  prevOs = os;
                }
                if (connected) break;
              }
            }

            attackSamples.push({
              frameIndex: i,
              frame: frame.frame,
              port: p,
              aimed,
              farWhiff,
              connected,
              dist: primary.opp.dist,
              facingAway: !primary.inDirection,
            });

            if (farWhiff) {
              const moveName = getActionStateName(state.actionStateId, {
                goodName,
                characterId: state.characterId,
              });
              const reasonStr =
                nearest.dist > 2000
                  ? `dist=${Math.round(nearest.dist)}`
                  : `facing-away dist=${Math.round(nearest.dist)}`;
              annotations.push({
                frameIndex: i,
                frame: frame.frame,
                port: p,
                kind: "WHIFF_FAR",
                detail: `P${p + 1} ${moveName} (${reasonStr})`,
              });
              incoherenceEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: (nearest.dist > 2400 ? 2.0 : 1.5) / actorScale,
                kind: "whiff_far",
              });
            } else if (aimed) {
              incoherenceEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: (connected ? -1.8 : -0.9) / actorScale,
                kind: connected ? "aimed_hit" : "aimed_attack",
              });
            }
          }

          // B. Shield startups (excluding ShieldStun and already-shielding)
          const currIsShield =
            isShieldState(state.actionStateId) &&
            !isShieldStunState(state.actionStateId);
          const prevIsShield =
            prev !== undefined &&
            (isShieldState(prev.actionStateId) ||
              isShieldStunState(prev.actionStateId));
          if (currIsShield && !prevIsShield) {
            let nearbyItem = false;
            if (frame.items && frame.items.length > 0) {
              for (const item of frame.items) {
                const idist = Math.hypot(
                  item.positionX - state.positionX,
                  item.positionY - state.positionY,
                );
                if (idist <= 1500) {
                  nearbyItem = true;
                  break;
                }
              }
            }
            const noThreat = nearest.dist > 1500 && !nearbyItem;
            shieldSamples.push({
              frameIndex: i,
              frame: frame.frame,
              port: p,
              noThreat,
              dist: nearest.dist,
            });
            if (noThreat) {
              annotations.push({
                frameIndex: i,
                frame: frame.frame,
                port: p,
                kind: "SHIELD_NO_THREAT",
                detail: `P${p + 1} shield with no threat (dist=${Math.round(nearest.dist)})`,
              });
              incoherenceEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: (nearest.dist > 2200 ? 1.1 : 0.75) / actorScale,
                kind: "shield_no_threat",
              });
            } else {
              incoherenceEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: -0.4 / actorScale,
                kind: "shield_near",
              });
            }
          }
        }
      }

      prevStateByPort.set(p, state);
    }

    // 2. Pairwise separation & activity across alive opposing ports
    const sep = computeFrameSeparation(frame, seated, teamsEnabled, portTeam);
    if (sep !== null) {
      separations.push(sep);
      frameSep[i] = sep;
      aliveFrames++;
      if (sep > 2000) far2000Frames++;

      // Idle check across all alive human ports; do not treat missing inputs as idle.
      const aliveHumanPorts = alivePorts.filter((p) => isHumanPort.has(p));
      if (aliveHumanPorts.length > 0) {
        let allHumanIdle = true;
        let missingInput = false;
        for (const p of aliveHumanPorts) {
          const inp = frame.ports[p]?.input;
          if (!inp) {
            missingInput = true;
            allHumanIdle = false;
            break;
          }
          if (
            Math.abs(inp.stickX) > 15 ||
            Math.abs(inp.stickY) > 15 ||
            inp.buttons !== 0
          ) {
            allHumanIdle = false;
            break;
          }
        }

        if (!missingInput) {
          idleCheckFrames++;
          if (allHumanIdle) {
            allIdleFrames++;
            if (curIdleRun === 0) idleRunStartIdx = i;
            curIdleRun++;
            // Capped per-run idle contribution (max 5.5 across 2 tiers) so a
            // brief pause plus a final-stock GG SD cannot falsely trigger.
            if (curIdleRun >= 240 && idleRunTier < 1) {
              idleRunTier = 1;
              incoherenceEvents.push({
                frameIndex: idleRunStartIdx,
                frame: frames[idleRunStartIdx]?.frame ?? frame.frame,
                weight: 3.5,
                kind: "sustained_idle",
              });
            } else if (curIdleRun >= 480 && idleRunTier < 2) {
              idleRunTier = 2;
              incoherenceEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: 2.0,
                kind: "sustained_idle_cont",
              });
            }
          } else {
            curIdleRun = 0;
            idleRunStartIdx = -1;
            idleRunTier = 0;
          }
        } else {
          curIdleRun = 0;
          idleRunStartIdx = -1;
          idleRunTier = 0;
        }
      }

      // Damage-free gap & capped sustained far-apart with zero damage
      if (anyDamageThisFrame) {
        curDamageFreeAlive = 0;
        curFarNoDmgRun = 0;
        farNoDmgStartIdx = -1;
        farNoDmgTier = 0;
        if (i - lastDamageEventIdx >= 15) {
          lastDamageEventIdx = i;
          incoherenceEvents.push({
            frameIndex: i,
            frame: frame.frame,
            weight: -1.5 / actorScale,
            kind: "damage_dealt",
          });
        }
      } else {
        curDamageFreeAlive++;
        if (curDamageFreeAlive > maxDamageFreeGapF) {
          maxDamageFreeGapF = curDamageFreeAlive;
        }
        if (sep > 2000) {
          if (curFarNoDmgRun === 0) farNoDmgStartIdx = i;
          curFarNoDmgRun++;
          // Cap each contiguous far-apart no-damage stretch at 4.0 total so
          // campy stretches never accumulate unboundedly without other signals.
          if (curFarNoDmgRun >= 360 && farNoDmgTier < 1) {
            farNoDmgTier = 1;
            incoherenceEvents.push({
              frameIndex: farNoDmgStartIdx,
              frame: frames[farNoDmgStartIdx]?.frame ?? frame.frame,
              weight: 2.5,
              kind: "sustained_far_no_dmg",
            });
          } else if (curFarNoDmgRun >= 720 && farNoDmgTier < 2) {
            farNoDmgTier = 2;
            incoherenceEvents.push({
              frameIndex: i,
              frame: frame.frame,
              weight: 1.5,
              kind: "sustained_far_no_dmg_cont",
            });
          }
        } else {
          curFarNoDmgRun = 0;
          farNoDmgStartIdx = -1;
          farNoDmgTier = 0;
        }
      }
    }
  }

  // Separation summary stats
  let sepMean: number | null = null;
  let sepMedian: number | null = null;
  let sepP90: number | null = null;
  if (separations.length > 0) {
    let sum = 0;
    for (const s of separations) sum += s;
    sepMean = sum / separations.length;
    const sorted = [...separations].sort((a, b) => a - b);
    sepMedian = quantileSorted(sorted, 0.5);
    sepP90 = quantileSorted(sorted, 0.9);
  }
  const fracFar2000 = aliveFrames > 0 ? far2000Frames / aliveFrames : null;
  const fracAllIdle =
    idleCheckFrames > 0 ? allIdleFrames / idleCheckFrames : null;

  // Overall attack & shield coherence
  const attackStartups = attackSamples.length;
  let aimedAttacks = 0;
  let farWhiffs = 0;
  let connectedAttacks = 0;
  for (const a of attackSamples) {
    if (a.aimed) aimedAttacks++;
    if (a.farWhiff) farWhiffs++;
    if (a.connected) connectedAttacks++;
  }
  const aimedAttackRate =
    attackStartups > 0 ? aimedAttacks / attackStartups : null;
  const farWhiffRate = attackStartups > 0 ? farWhiffs / attackStartups : null;
  const attackConnectRate =
    attackStartups > 0 ? connectedAttacks / attackStartups : null;

  const shieldStartups = shieldSamples.length;
  let shieldNoThreatCount = 0;
  for (const s of shieldSamples) {
    if (s.noThreat) shieldNoThreatCount++;
  }
  const shieldNoThreatRate =
    shieldStartups > 0 ? shieldNoThreatCount / shieldStartups : null;

  // Windowed coherence (600f windows step 150f for >= 1200f; 300f windows step 150f for >= 600f)
  let coherenceMinWindow: number | null = null;
  let farWhiffMaxWindow: number | null = null;
  if (frames.length >= 1200) {
    for (let start = 0; start + 600 <= frames.length; start += 150) {
      const end = start + 600;
      let wAtk = 0;
      let wAimed = 0;
      let wFar = 0;
      for (const a of attackSamples) {
        if (a.frameIndex >= start && a.frameIndex < end) {
          wAtk++;
          if (a.aimed) wAimed++;
          if (a.farWhiff) wFar++;
        }
      }
      if (wAtk >= 4) {
        const coh = wAimed / wAtk;
        const fw = wFar / wAtk;
        if (coherenceMinWindow === null || coh < coherenceMinWindow) {
          coherenceMinWindow = coh;
        }
        if (farWhiffMaxWindow === null || fw > farWhiffMaxWindow) {
          farWhiffMaxWindow = fw;
        }
      }
    }
  }

  let coherence300MinWindow: number | null = null;
  if (frames.length >= 600) {
    for (let start = 0; start + 300 <= frames.length; start += 150) {
      const end = start + 300;
      let wAtk = 0;
      let wAimed = 0;
      for (const a of attackSamples) {
        if (a.frameIndex >= start && a.frameIndex < end) {
          wAtk++;
          if (a.aimed) wAimed++;
        }
      }
      if (wAtk >= 3) {
        const coh = wAimed / wAtk;
        if (coherence300MinWindow === null || coh < coherence300MinWindow) {
          coherence300MinWindow = coh;
        }
      }
    }
  }

  // Tail coherence (last min(1200f, 35% of match))
  const tailLen = Math.min(1200, Math.floor(frames.length * 0.35));
  const tailStart = Math.max(0, frames.length - tailLen);
  let tailAtk = 0;
  let tailAimed = 0;
  let tailFarWhiff = 0;
  for (const a of attackSamples) {
    if (a.frameIndex >= tailStart) {
      tailAtk++;
      if (a.aimed) tailAimed++;
      if (a.farWhiff) tailFarWhiff++;
    }
  }
  const tailFarWhiffRate = tailAtk >= 3 ? tailFarWhiff / tailAtk : null;
  const tailAimedAttackRate = tailAtk >= 3 ? tailAimed / tailAtk : null;

  let tailSepTotal = 0;
  let tailSepFar = 0;
  for (let i = tailStart; i < frames.length; i++) {
    const s = frameSep[i];
    if (s !== null && s !== undefined) {
      tailSepTotal++;
      if (s > 2000) tailSepFar++;
    }
  }
  const tailFracFar2000 = tailSepTotal >= 60 ? tailSepFar / tailSepTotal : null;

  // Backward max-suffix change-point scorer for permanent desync onset.
  // Maximizes R(t) = sum_{e >= t} w(e) so transient mid-game anomalies that
  // recover to coherent fighting cancel out while a sustained incoherent tail peaks.
  incoherenceEvents.sort((a, b) => a.frameIndex - b.frameIndex);

  let runningSuffix = 0;
  let incoherenceScore = 0;
  let bestStartFrame: number | null = null;

  for (let idx = incoherenceEvents.length - 1; idx >= 0; idx--) {
    const ev = incoherenceEvents[idx]!;
    runningSuffix += ev.weight;
    if (runningSuffix > incoherenceScore) {
      incoherenceScore = runningSuffix;
      bestStartFrame = ev.frame;
    }
  }

  let firstIncoherentFrame: number | null =
    incoherenceScore >= INCOHERENCE_THRESHOLD ? bestStartFrame : null;

  // Separate short-match zero-combat fallback (never overwrites incoherenceScore).
  const shortZeroCombatFallback =
    firstIncoherentFrame === null &&
    humanPorts.length > 0 &&
    frames.length >= 60 &&
    frames.length <= 720 &&
    attackStartups === 0 &&
    damageTotal === 0 &&
    ((fracAllIdle !== null && fracAllIdle >= 0.65) || sdCount >= 1);

  if (shortZeroCombatFallback) {
    const firstSd = annotations.find(
      (a) =>
        isHumanPort.has(a.port) &&
        (a.kind === "SD" || a.kind === "NO_RECOVERY"),
    );
    firstIncoherentFrame = firstSd ? firstSd.frame : (frames[0]?.frame ?? 0);
  }

  return {
    annotations,
    damageTotal,
    stockLosses,
    humanStockLosses,
    sdCount,
    sdRate: humanStockLosses > 0 ? sdCount / humanStockLosses : null,
    offstageFallCount: isDreamLand ? offstageFallCount : null,
    offstageNoRecoveryIntent: isDreamLand ? offstageNoRecoveryIntent : null,
    offstageNoRecoveryIntentRate:
      isDreamLand && humanStockLosses > 0
        ? offstageNoRecoveryIntent / humanStockLosses
        : null,
    sepMean,
    sepMedian,
    sepP90,
    fracFar2000,
    fracAllIdle,
    maxDamageFreeGapF,
    attackStartups,
    aimedAttacks,
    farWhiffs,
    aimedAttackRate,
    farWhiffRate,
    attackConnectRate,
    shieldStartups,
    shieldNoThreatCount,
    shieldNoThreatRate,
    coherenceMinWindow,
    coherence300MinWindow,
    farWhiffMaxWindow,
    tailFarWhiffRate,
    tailAimedAttackRate,
    tailFracFar2000,
    incoherenceScore,
    shortZeroCombatFallback,
    firstIncoherentFrame,
  };
}

// ---------------------------------------------------------------------------
// Full per-replay profile
// ---------------------------------------------------------------------------

export function analyzeReplayDetailed(
  replay: Replay,
  filePath: string,
): DetailedReplayAnalysis {
  const frames = replay.frames;
  const durationMin = frames.length / 3600;
  const goodName = replay.header.goodName;
  const ms = replay.matchSettings;
  const stageId = ms?.stageId ?? -1;
  const seated = getSeatedPorts(replay);
  const is1v1 = seated.length === 2;
  const isDreamLand = stageId === DREAM_LAND_STAGE_ID;
  const is1v1DreamLand = is1v1 && isDreamLand;

  const characters = seated.map((p) =>
    ms ? getCharacterName(ms.characterId[p], { goodName }) : "Unknown",
  );
  const characterIds = seated.map((p) => (ms ? ms.characterId[p] : -1));
  const slotTypes = seated.map((p) => replay.matchStart.slotType[p]);

  // 1v1-only viewer modules return empty on FFA/teams; guard and emit null instead of 0.
  const neutralEvents = is1v1 ? computeNeutralHitEvents(replay) : [];
  const combos = is1v1 ? computeCombos(replay, 2) : [];
  const killCombos = is1v1
    ? combos.filter((c) => c.hitCount >= 3 && c.killed)
    : [];
  const edgeGuardEvents = is1v1DreamLand ? computeEdgeGuardEvents(replay) : [];
  const ledgeTrapEvents = is1v1DreamLand ? computeLedgeTrapEvents(replay) : [];
  const classifiedSituations = is1v1DreamLand
    ? computeClassifiedSituations(replay)
    : [];
  const diHits = extractAllHitsWithDI(replay);

  let microPunishesCount = 0;
  if (is1v1) {
    for (const p of seated) {
      const counts = computeMicroStats(replay, p);
      for (const v of Object.values(counts)) {
        if (typeof v === "number") microPunishesCount += v;
      }
    }
  }

  // Neutral metrics
  const neutralCount = neutralEvents.length;
  const openingMoveCounts = new Map<string, number>();
  const openingReasonCounts = new Map<string, number>();
  let resolvedNeutral = 0;
  let koCount = 0;
  let resetCount = 0;
  let reversalCount = 0;

  for (const ev of neutralEvents) {
    openingReasonCounts.set(
      ev.reason,
      (openingReasonCounts.get(ev.reason) ?? 0) + 1,
    );

    let moveLabel = ev.hitType === "grab" ? "Grab" : ev.reason;
    if (ev.hitType !== "grab") {
      for (let k = ev.frameIndex; k >= Math.max(0, ev.frameIndex - 12); k--) {
        const atkState = frames[k]?.ports[ev.attackerPort]?.state;
        if (!atkState) continue;
        if (
          isAttackState(atkState.actionStateId, {
            goodName,
            characterId: atkState.characterId,
          })
        ) {
          moveLabel = getActionStateName(atkState.actionStateId, {
            goodName,
            characterId: atkState.characterId,
          });
          break;
        }
      }
    }
    openingMoveCounts.set(
      moveLabel,
      (openingMoveCounts.get(moveLabel) ?? 0) + 1,
    );

    if (
      ev.outcome === "ko" ||
      ev.outcome === "reset" ||
      ev.outcome === "reversal"
    ) {
      resolvedNeutral++;
      if (ev.outcome === "ko") koCount++;
      else if (ev.outcome === "reset") resetCount++;
      else if (ev.outcome === "reversal") reversalCount++;
    }
  }

  // Combo metrics (minHits = 2)
  const combosCount = combos.length;
  let sumComboHits = 0;
  let sumComboDmg = 0;
  let maxComboDmg = 0;
  for (const c of combos) {
    sumComboHits += c.hitCount;
    sumComboDmg += c.damageDealt;
    if (c.damageDealt > maxComboDmg) maxComboDmg = c.damageDealt;
  }

  // DI metrics (from di.ts HitDIResult fields; works for any >=2 seated ports)
  const diSampleCount = diHits.length;
  let diActiveCount = 0;
  let diEffSum = 0;
  let diActiveEffSum = 0;
  let diAwayCount = 0;
  let diDispSum = 0;
  for (const h of diHits) {
    diEffSum += h.efficiency;
    diDispSum += h.displacement.distance;
    if (h.inputCount > 0) {
      diActiveCount++;
      diActiveEffSum += h.efficiency;
    }
    if (
      h.relative === "away" ||
      h.relative === "up-away" ||
      h.relative === "down-away"
    ) {
      diAwayCount++;
    }
  }

  // Edgeguard / ledge trap / classified situations / shared recovery validation
  const edgeguardsCount = edgeGuardEvents.filter(
    (e) => e.kind === "situation-entered",
  ).length;
  const ledgetrapsCount = ledgeTrapEvents.filter(
    (e) => e.kind === "ledge-getup-entered",
  ).length;
  const hopelessCount = classifiedSituations.filter(
    (s) => s.category === "hopeless",
  ).length;
  const accidentalSaves = classifiedSituations.filter(
    (s) => s.possibleAccidentalSave,
  ).length;

  let recoveryAttempts: number | null = null;
  let recoveryViolations: number | null = null;
  if (is1v1DreamLand) {
    const valResults: ValidationResult[] = [];
    const valCounts: Record<string, number> = {};
    validateReplayRecoveries(
      replay,
      path.basename(filePath),
      valResults,
      valCounts,
      edgeGuardEvents,
    );
    recoveryAttempts = valCounts.classified ?? 0;
    recoveryViolations = valCounts.wrong ?? 0;
  }

  // Interaction coherence & deaths
  const coh = analyzeCoherenceAndDeaths(replay);

  const row: GameplayProfileRow = {
    file: filePath,
    basename: path.basename(filePath),
    frames: frames.length,
    final_frame: replay.matchEnd.finalFrame,
    duration_min: round(durationMin, 4),
    stage_id: stageId,
    stage: stageId >= 0 ? getStageName(stageId, { goodName }) : "Unknown",
    characters,
    character_ids: characterIds,
    slot_types: slotTypes,
    teams_enabled: Boolean(ms?.teamsEnabled),
    end_reason: replay.matchEnd.endReason,
    good_name: goodName,
    is_remix: goodName.toLowerCase().includes("remix"),

    neutral_per_min: is1v1
      ? durationMin > 0
        ? round(neutralCount / durationMin, 4)
        : 0
      : null,
    neutral_count: is1v1 ? neutralCount : null,
    opening_move_entropy: is1v1
      ? roundOrNull(shannonEntropy(openingMoveCounts))
      : null,
    opening_reason_entropy: is1v1
      ? roundOrNull(shannonEntropy(openingReasonCounts))
      : null,
    neutral_outcome_ko_rate:
      is1v1 && resolvedNeutral > 0 ? round(koCount / resolvedNeutral, 4) : null,
    neutral_outcome_reset_rate:
      is1v1 && resolvedNeutral > 0
        ? round(resetCount / resolvedNeutral, 4)
        : null,
    neutral_outcome_reversal_rate:
      is1v1 && resolvedNeutral > 0
        ? round(reversalCount / resolvedNeutral, 4)
        : null,

    combos_per_min: is1v1
      ? durationMin > 0
        ? round(combosCount / durationMin, 4)
        : 0
      : null,
    combos_count: is1v1 ? combosCount : null,
    kill_combos_count: is1v1 ? killCombos.length : null,
    kill_combos_per_min: is1v1
      ? durationMin > 0
        ? round(killCombos.length / durationMin, 4)
        : 0
      : null,
    mean_combo_hits:
      is1v1 && combosCount > 0 ? round(sumComboHits / combosCount, 4) : null,
    mean_combo_damage:
      is1v1 && combosCount > 0 ? round(sumComboDmg / combosCount, 4) : null,
    max_combo_damage: is1v1 ? round(maxComboDmg, 2) : null,

    di_sample_count: diSampleCount,
    di_active_rate:
      diSampleCount > 0 ? round(diActiveCount / diSampleCount, 4) : null,
    di_mean_efficiency:
      diSampleCount > 0 ? round(diEffSum / diSampleCount, 4) : null,
    di_mean_active_efficiency:
      diActiveCount > 0 ? round(diActiveEffSum / diActiveCount, 4) : null,
    di_away_rate:
      diSampleCount > 0 ? round(diAwayCount / diSampleCount, 4) : null,
    di_mean_displacement:
      diSampleCount > 0 ? round(diDispSum / diSampleCount, 4) : null,

    edgeguards_per_min: is1v1DreamLand
      ? durationMin > 0
        ? round(edgeguardsCount / durationMin, 4)
        : 0
      : null,
    edgeguards_count: is1v1DreamLand ? edgeguardsCount : null,
    ledgetraps_per_min: is1v1DreamLand
      ? durationMin > 0
        ? round(ledgetrapsCount / durationMin, 4)
        : 0
      : null,
    ledgetraps_count: is1v1DreamLand ? ledgetrapsCount : null,
    classified_situations_count: is1v1DreamLand
      ? classifiedSituations.length
      : null,
    hopeless_situations_count: is1v1DreamLand ? hopelessCount : null,
    possible_accidental_saves: is1v1DreamLand ? accidentalSaves : null,
    micro_punishes_count: is1v1 ? microPunishesCount : null,
    micro_punishes_per_min: is1v1
      ? durationMin > 0
        ? round(microPunishesCount / durationMin, 4)
        : 0
      : null,

    recovery_violations: recoveryViolations,
    recovery_attempts: recoveryAttempts,
    offstage_no_recovery_intent: coh.offstageNoRecoveryIntent,
    offstage_no_recovery_intent_rate: roundOrNull(
      coh.offstageNoRecoveryIntentRate,
    ),

    damage_per_min:
      durationMin > 0 ? round(coh.damageTotal / durationMin, 4) : 0,
    damage_total: round(coh.damageTotal, 2),
    stock_losses: coh.stockLosses,
    sd_count: coh.sdCount,
    sd_rate: roundOrNull(coh.sdRate),

    sep_mean: roundOrNull(coh.sepMean, 2),
    sep_median: roundOrNull(coh.sepMedian, 2),
    sep_p90: roundOrNull(coh.sepP90, 2),
    frac_far_2000: roundOrNull(coh.fracFar2000),
    frac_all_idle: roundOrNull(coh.fracAllIdle),
    max_damage_free_gap_f: coh.maxDamageFreeGapF,

    attack_startups: coh.attackStartups,
    aimed_attack_rate: roundOrNull(coh.aimedAttackRate),
    far_whiff_rate: roundOrNull(coh.farWhiffRate),
    attack_connect_rate: roundOrNull(coh.attackConnectRate),
    shield_startups: coh.shieldStartups,
    shield_no_threat_rate: roundOrNull(coh.shieldNoThreatRate),
    coherence_min_window: roundOrNull(coh.coherenceMinWindow),
    coherence_300_min_window: roundOrNull(coh.coherence300MinWindow),
    far_whiff_max_window: roundOrNull(coh.farWhiffMaxWindow),
    tail_far_whiff_rate: roundOrNull(coh.tailFarWhiffRate),
    tail_aimed_attack_rate: roundOrNull(coh.tailAimedAttackRate),
    tail_frac_far_2000: roundOrNull(coh.tailFracFar2000),
    incoherence_score: round(coh.incoherenceScore, 3),
    short_zero_combat_fallback: coh.shortZeroCombatFallback,
    first_incoherent_frame: coh.firstIncoherentFrame,
  };

  return {
    row,
    coherence: coh,
    neutralEvents,
    combos,
    edgeGuardEvents,
    ledgeTrapEvents,
  };
}

export function analyzeReplay(
  replay: Replay,
  filePath: string,
): GameplayProfileRow {
  return analyzeReplayDetailed(replay, filePath).row;
}

// ---------------------------------------------------------------------------
// CLI & parallel worker runner
// ---------------------------------------------------------------------------

interface ManifestItem {
  readonly path: string;
  readonly meta?: Record<string, unknown>;
}

interface IndexedManifestItem extends ManifestItem {
  readonly orderIndex?: number;
}

interface IndexedLineRecord {
  readonly orderIndex: number;
  readonly line: string;
}

function listRmgrFiles(dir: string, recursive: boolean): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      if (recursive) out.push(...listRmgrFiles(full, true));
    } else if (name.toLowerCase().endsWith(".rmgr")) {
      out.push(full);
    }
  }
  return out;
}

async function processItems(
  items: readonly IndexedManifestItem[],
): Promise<{ records: IndexedLineRecord[]; errors: number }> {
  const records: IndexedLineRecord[] = [];
  let errors = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    try {
      const bytes = readFileSync(item.path);
      const replay = await parseReplay(new Uint8Array(bytes));
      if (replay.header.gameFamily !== "smash64" || !replay.matchSettings) {
        errors++;
        continue;
      }
      const row = analyzeReplay(replay, item.path);
      const merged = item.meta ? { ...item.meta, ...row } : row;
      records.push({
        orderIndex: item.orderIndex ?? i,
        line: JSON.stringify(merged),
      });
    } catch (err) {
      errors++;
      console.error(`WARN: skipped ${item.path}: ${(err as Error).message}`);
    }
  }
  return { records, errors };
}

function resolveTsxCommand(scriptPath: string): {
  command: string;
  shell: boolean;
} {
  const binName = process.platform === "win32" ? "tsx.cmd" : "tsx";
  const localBin = path.resolve(
    path.dirname(scriptPath),
    "../node_modules/.bin",
    binName,
  );
  if (existsSync(localBin)) {
    return { command: localBin, shell: process.platform === "win32" };
  }
  return { command: binName, shell: process.platform === "win32" };
}

async function runParallel(
  items: readonly IndexedManifestItem[],
  workers: number,
  outPath: string | null,
  indexedOutput: boolean,
): Promise<void> {
  const t0 = Date.now();
  const actualWorkers = Math.min(workers, Math.max(1, items.length));

  if (actualWorkers <= 1) {
    const { records, errors } = await processItems(items);
    const outLines = indexedOutput
      ? records.map((r) => JSON.stringify(r))
      : records.map((r) => r.line);
    const body = outLines.length > 0 ? outLines.join("\n") + "\n" : "";
    if (outPath) {
      writeFileSync(outPath, body, "utf8");
    } else {
      process.stdout.write(body);
    }
    console.error(
      `Done: ${records.length} rows (${errors} skipped) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
    return;
  }

  const workDir = mkdtempSync(path.join(tmpdir(), "gameplay-profile-"));
  try {
    // Round-robin sharding balances heavy/light files while preserving original order via orderIndex.
    const buckets: IndexedManifestItem[][] = Array.from(
      { length: actualWorkers },
      () => [],
    );
    items.forEach((item, idx) => {
      buckets[idx % actualWorkers]!.push({
        ...item,
        orderIndex: item.orderIndex ?? idx,
      });
    });

    const scriptPath = path.resolve(process.argv[1]!);
    const { command, shell } = resolveTsxCommand(scriptPath);

    const chunkOutPaths: string[] = [];
    const promises = buckets.map((bucket, idx) => {
      const inJson = path.join(workDir, `in-${idx}.json`);
      const outJsonl = path.join(workDir, `out-${idx}.jsonl`);
      chunkOutPaths.push(outJsonl);
      writeFileSync(inJson, JSON.stringify(bucket), "utf8");

      return new Promise<void>((resolve, reject) => {
        const child = spawn(
          command,
          [
            scriptPath,
            "--list",
            inJson,
            "--out",
            outJsonl,
            "--workers",
            "1",
            "--indexed-output",
          ],
          { stdio: ["ignore", "inherit", "inherit"], shell },
        );
        child.on("error", reject);
        child.on("close", (code) => {
          if (code === 0) resolve();
          else reject(new Error(`Worker ${idx} exited with code ${code}`));
        });
      });
    });

    const settled = await Promise.allSettled(promises);
    let failedWorkers = 0;
    settled.forEach((res, idx) => {
      if (res.status === "rejected") {
        failedWorkers++;
        console.error(
          `WARN: worker ${idx} failed: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`,
        );
      }
    });

    const allRecords: IndexedLineRecord[] = [];
    for (const p of chunkOutPaths) {
      if (!existsSync(p)) continue;
      const text = readFileSync(p, "utf8").trim();
      if (text.length === 0) continue;
      for (const raw of text.split("\n")) {
        if (!raw) continue;
        allRecords.push(JSON.parse(raw) as IndexedLineRecord);
      }
    }
    allRecords.sort((a, b) => a.orderIndex - b.orderIndex);

    const body =
      allRecords.length > 0
        ? allRecords.map((r) => r.line).join("\n") + "\n"
        : "";
    if (outPath) {
      writeFileSync(outPath, body, "utf8");
    } else {
      process.stdout.write(body);
    }
    console.error(
      `Merged ${allRecords.length}/${items.length} rows across ${actualWorkers} workers (${failedWorkers} worker errors) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
    if (failedWorkers > 0) {
      process.exitCode = 1;
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dirs: string[] = [];
  const directFiles: string[] = [];
  let listPath: string | null = null;
  let outPath: string | null = null;
  let workers = 1;
  let recursive = false;
  let indexedOutput = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--dir" && args[i + 1]) {
      dirs.push(args[++i]!);
    } else if (a === "--list" && args[i + 1]) {
      listPath = args[++i]!;
    } else if (a === "--out" && args[i + 1]) {
      outPath = args[++i]!;
    } else if (a === "--workers" && args[i + 1]) {
      workers = Math.max(1, parseInt(args[++i]!, 10) || 1);
    } else if (a === "--recursive") {
      recursive = true;
    } else if (a === "--indexed-output") {
      indexedOutput = true;
    } else if (!a.startsWith("--")) {
      directFiles.push(a);
    }
  }

  const items: IndexedManifestItem[] = [];
  if (listPath) {
    const parsed = JSON.parse(
      readFileSync(listPath, "utf8"),
    ) as IndexedManifestItem[];
    items.push(...parsed);
  }
  for (const d of dirs) {
    for (const f of listRmgrFiles(d, recursive)) {
      items.push({ path: f });
    }
  }
  for (const f of directFiles) {
    items.push({ path: f });
  }

  if (items.length === 0) {
    console.error(
      "Usage: npx tsx scripts/gameplayProfile.ts [--dir <dir>] [--list <manifest.json>] [--out <out.jsonl>] [--workers N] [--recursive] [files...]",
    );
    process.exit(1);
  }

  await runParallel(items, workers, outPath, indexedOutput);
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
