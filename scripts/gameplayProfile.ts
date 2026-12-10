/**
 * Extracts per-match gameplay profile metrics using rmgr-viewer's real analysis modules
 * (neutralHits, combos, edgeGuard, ledgeTrap, di, recoveryHeuristics, classifiedSituations,
 * microStats) plus interaction coherence and first-incoherent-frame change-point detection.
 *
 * Usage:
 *   npx tsx scripts/gameplayProfile.ts --dir <dir> [--out <file.jsonl>] [--workers 4] [--recursive]
 *   npx tsx scripts/gameplayProfile.ts --list <manifest.json> [--out <file.jsonl>] [--workers 4]
 *   npx tsx scripts/gameplayProfile.ts <file1.rmgr> [file2.rmgr ...] [--out <file.jsonl>]
 */
import {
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
import { computeNeutralHitEvents } from "../src/neutralHits.js";
import { computeCombos } from "../src/combos.js";
import {
  computeEdgeGuardEvents,
  isHitstunState,
  type EdgeGuardEvent,
} from "../src/edgeGuard.js";
import { computeLedgeTrapEvents } from "../src/ledgeTrap.js";
import { extractAllHitsWithDI } from "../src/di.js";
import { classify, SUPPORTED_CHARACTERS } from "../src/recoveryHeuristics.js";
import { computeClassifiedSituations } from "../src/classifiedSituations.js";
import { computeMicroStats } from "../src/microStats.js";
import { DREAM_LAND_STAGE_ID, stageGeometry } from "../src/stageGeometry.js";
import { getAttackInfo } from "../src/renderer/common/attacks.js";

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
  readonly sdCount: number;
  readonly sdRate: number | null;
  readonly offstageFallCount: number;
  readonly offstageNoRecoveryIntent: number;
  readonly offstageNoRecoveryIntentRate: number | null;
  readonly sepMean: number | null;
  readonly sepMedian: number | null;
  readonly sepP90: number | null;
  readonly fracFar2000: number | null;
  readonly fracIdleBoth: number | null;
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
  readonly cusumPeak: number;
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

  // Viewer metrics
  readonly neutral_per_min: number;
  readonly neutral_count: number;
  readonly opening_move_entropy: number | null;
  readonly opening_reason_entropy: number | null;
  readonly neutral_outcome_ko_rate: number | null;
  readonly neutral_outcome_reset_rate: number | null;
  readonly neutral_outcome_reversal_rate: number | null;

  readonly combos_per_min: number;
  readonly combos_count: number;
  readonly kill_combos_count: number;
  readonly kill_combos_per_min: number;
  readonly mean_combo_hits: number | null;
  readonly mean_combo_damage: number | null;
  readonly max_combo_damage: number;

  readonly di_sample_count: number;
  readonly di_active_rate: number | null;
  readonly di_mean_efficiency: number | null;
  readonly di_mean_active_efficiency: number | null;
  readonly di_away_rate: number | null;
  readonly di_mean_displacement: number | null;

  readonly edgeguards_per_min: number;
  readonly edgeguards_count: number;
  readonly ledgetraps_per_min: number;
  readonly ledgetraps_count: number;
  readonly classified_situations_count: number;
  readonly hopeless_situations_count: number;
  readonly possible_accidental_saves: number;
  readonly micro_punishes_count: number;
  readonly micro_punishes_per_min: number;

  readonly recovery_violations: number;
  readonly recovery_attempts: number;
  readonly offstage_no_recovery_intent: number;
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
  readonly frac_idle_both: number | null;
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
  readonly cusum_peak: number;
  readonly first_incoherent_frame: number | null;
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

function getOpponents(
  replay: Replay,
  seated: readonly PortIndex[],
  port: PortIndex,
): PortIndex[] {
  const ms = replay.matchSettings;
  if (ms?.teamsEnabled) {
    const myTeam = ms.portTeam[port];
    return seated.filter((p) => p !== port && ms.portTeam[p] !== myTeam);
  }
  return seated.filter((p) => p !== port);
}

function findNearestAliveOpponent(
  frame: Frame,
  selfState: StateFrame,
  opponents: readonly PortIndex[],
): {
  port: PortIndex;
  state: StateFrame;
  dx: number;
  dy: number;
  dist: number;
} | null {
  let best: {
    port: PortIndex;
    state: StateFrame;
    dx: number;
    dy: number;
    dist: number;
  } | null = null;
  for (const oppPort of opponents) {
    const oppState = frame.ports[oppPort]?.state;
    if (!oppState) continue;
    if (isDeadOrRespawningState(oppState.actionStateId)) continue;
    const dx = oppState.positionX - selfState.positionX;
    const dy = oppState.positionY - selfState.positionY;
    const dist = Math.hypot(dx, dy);
    if (!best || dist < best.dist) {
      best = { port: oppPort, state: oppState, dx, dy, dist };
    }
  }
  return best;
}

/**
 * Computes recoveryValidation.ts-style physics violations using the viewer's
 * real computeEdgeGuardEvents + recoveryHeuristics.classify.
 */
function computeRecoveryValidationCounts(
  replay: Replay,
  edgeGuardEvents: readonly EdgeGuardEvent[],
): { attempts: number; violations: number } {
  if (replay.matchSettings?.stageId !== DREAM_LAND_STAGE_ID) {
    return { attempts: 0, violations: 0 };
  }

  let attempts = 0;
  let violations = 0;

  for (let i = 0; i < edgeGuardEvents.length; i++) {
    const entered = edgeGuardEvents[i]!;
    if (entered.kind !== "situation-entered") continue;
    const resolution = edgeGuardEvents[i + 1];
    if (
      !resolution ||
      (resolution.kind !== "recovery-success" &&
        resolution.kind !== "recovery-failure") ||
      resolution.recoveringPort !== entered.recoveringPort ||
      resolution.edgeGuardingPort !== entered.edgeGuardingPort
    ) {
      continue;
    }

    const recoveringPort = entered.recoveringPort;
    const edgeGuardingPort = entered.edgeGuardingPort;
    const characterId = replay.matchSettings.characterId[recoveringPort];
    if (!SUPPORTED_CHARACTERS.has(characterId)) continue;

    const entryState =
      replay.frames[entered.frameIndex]?.ports[recoveringPort]?.state;
    if (!entryState) continue;

    const predicted = classify(
      characterId,
      entryState.positionX,
      entryState.positionY,
      entryState.velocityX,
      entryState.velocityY,
      entryState.jumpsRemaining,
      entryState.actionStateId,
      entryState.facingDirection,
    );
    if (predicted === null || predicted === "not-implemented") continue;

    attempts++;

    const entryDamage = entryState.damagePercent;
    let damageAssisted = false;
    for (let f = entered.frameIndex; f <= resolution.frameIndex; f++) {
      const post = replay.frames[f]?.ports[recoveringPort]?.state;
      if (post && post.damagePercent > entryDamage) {
        damageAssisted = true;
        break;
      }
    }
    if (damageAssisted) continue;

    let actualOutcome: "ledge" | "stage" | "died" | "opponent-died";
    if (resolution.kind === "recovery-failure") {
      actualOutcome = "died";
    } else {
      const resFrame = replay.frames[resolution.frameIndex];
      const recAtRes = resFrame?.ports[recoveringPort]?.state;
      const egAtRes = resFrame?.ports[edgeGuardingPort]?.state;
      const egAtEntry =
        replay.frames[entered.frameIndex]?.ports[edgeGuardingPort]?.state;
      if (
        egAtRes &&
        egAtEntry &&
        egAtRes.stocksRemaining < egAtEntry.stocksRemaining
      ) {
        actualOutcome = "opponent-died";
      } else if (recAtRes && isLedgeState(recAtRes.actionStateId)) {
        actualOutcome = "ledge";
      } else {
        actualOutcome = "stage";
      }
    }

    const wrongStage =
      predicted !== "reaches-stage" && actualOutcome === "stage";
    const wrongLedge = predicted === "dead" && actualOutcome === "ledge";
    if (wrongStage || wrongLedge) {
      violations++;
    }
  }

  return { attempts, violations };
}

// ---------------------------------------------------------------------------
// Core coherence, separation, death/SD, and first-incoherent-frame analysis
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

interface CusumEvent {
  readonly frameIndex: number;
  readonly frame: number;
  readonly weight: number;
  readonly kind: string;
}

export function analyzeCoherenceAndDeaths(replay: Replay): CoherenceAnalysis {
  const frames = replay.frames;
  const seated = getSeatedPorts(replay);
  const goodName = replay.header.goodName;
  const stageId = replay.matchSettings?.stageId;
  const ground = stageGeometry(stageId)?.find((p) => p.kind === "ground");
  const stageHalfX = ground
    ? Math.max(Math.abs(ground.leftX), Math.abs(ground.rightX))
    : null;

  const annotations: CoherenceAnnotation[] = [];
  const attackSamples: AttackSample[] = [];
  const shieldSamples: ShieldSample[] = [];
  const cusumEvents: CusumEvent[] = [];

  const separations: number[] = [];
  const frameSep: (number | null)[] = new Array(frames.length).fill(null);

  let aliveFrames = 0;
  let far2000Frames = 0;
  let idleBothFrames = 0;

  let damageTotal = 0;
  let stockLosses = 0;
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
  let idleRunTriggered = false;
  let curFarNoDmgRun = 0;
  let farNoDmgStartIdx = -1;
  let farNoDmgTriggered = false;

  // Track frames where any damage occurred for CUSUM coherent evidence
  let lastDamageCusumIdx = -999;

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i]!;
    let anyDamageThisFrame = false;

    // 1. Per-port damage, hitstun, respawn, stock loss, attacks, shields
    const alivePorts: PortIndex[] = [];
    for (const p of seated) {
      const portData = frame.ports[p];
      const state = portData?.state;
      if (!state) continue;

      const prev = prevStateByPort.get(p);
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

      // Track damage / hitstun / capture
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

        // Check offstage no-recovery-intent before death (exclude top blastzone deaths)
        const isTopKO =
          state.actionStateId === ActionStateId.DeadU ||
          state.actionStateId === ActionStateId.ScreenKO ||
          state.actionStateId === ActionStateId.ScreenKOWait;

        let noRecoveryIntent = false;
        let offstageStartIdx = i;
        if (!isTopKO) {
          // Walk backwards through contiguous actionable airborne/offstage run before death
          let stickTowardStageFrames = 0;
          let usedRecoveryJump = false;
          let usedSpecial = false;
          let runEnd = i - 1;
          // Skip trailing dead frames if stock decremented after entering DeadD/DeadS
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
            const offstage =
              stageHalfX !== null
                ? Math.abs(st.positionX) > stageHalfX || st.positionY < -100
                : !st.grounded;
            if (!offstage) break;
            runStart--;
          }
          runStart++;
          offstageStartIdx = runStart;

          if (runEnd >= runStart) {
            const actionableOffstageFrames = runEnd - runStart + 1;
            let minJumps = Infinity;
            let firstJumps = -1;
            for (let k = runStart; k <= runEnd; k++) {
              const pd = frames[k]?.ports[p];
              const st = pd?.state;
              const inp = pd?.input;
              if (!st) continue;
              if (firstJumps === -1) firstJumps = st.jumpsRemaining;
              if (st.jumpsRemaining < minJumps) minJumps = st.jumpsRemaining;
              // Recovery jump used while already falling or mid-offstage (skip initial jump-off frames)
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
              if (st.actionStateId >= 0x0dc) {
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
            cusumEvents.push({
              frameIndex: offstageStartIdx,
              frame: frames[offstageStartIdx]?.frame ?? frame.frame,
              weight: 4.5,
              kind: "no_recovery_sd",
            });
          } else {
            cusumEvents.push({
              frameIndex: i,
              frame: frame.frame,
              weight: 2.5,
              kind: "sd",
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
            cusumEvents.push({
              frameIndex: offstageStartIdx,
              frame: frames[offstageStartIdx]?.frame ?? frame.frame,
              weight: 1.5,
              kind: "no_recovery_after_hit",
            });
          }
        }
      }

      // Interaction coherence: only when self AND nearest opponent are alive (not dead/respawning)
      if (!isDeadOrResp) {
        const opponents = getOpponents(replay, seated, p);
        const nearest = findNearestAliveOpponent(frame, state, opponents);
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
            let inDirection = true;
            if (atkInfo.direction === "forward") {
              inDirection = nearest.dx * state.facingDirection >= -250;
            } else if (atkInfo.direction === "back") {
              inDirection = nearest.dx * -state.facingDirection >= -250;
            }
            const aimed = inDirection && nearest.dist <= 1800;
            const facingAwayFar = !inDirection && nearest.dist > 800;
            const farWhiff = nearest.dist > 2000 || facingAwayFar;

            // Check if this attack connected (opponent took damage/hitstun/shieldstun/capture within 20f)
            let connected = false;
            const oppStartDmg = nearest.state.damagePercent;
            const endLook = Math.min(frames.length - 1, i + 20);
            for (let k = i + 1; k <= endLook; k++) {
              const os = frames[k]?.ports[nearest.port]?.state;
              if (!os) continue;
              if (
                os.damagePercent > oppStartDmg ||
                isHitstunState(os.actionStateId, os.hitstunCounter) ||
                isShieldStunState(os.actionStateId) ||
                isCaptureState(os.actionStateId)
              ) {
                connected = true;
                break;
              }
            }

            attackSamples.push({
              frameIndex: i,
              frame: frame.frame,
              port: p,
              aimed,
              farWhiff,
              connected,
              dist: nearest.dist,
              facingAway: !inDirection,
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
              cusumEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: nearest.dist > 2400 ? 2.0 : 1.5,
                kind: "whiff_far",
              });
            } else if (aimed) {
              cusumEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: connected ? -1.8 : -0.9,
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
            // Check for any nearby projectile/item within 1500 units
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
              cusumEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: nearest.dist > 2200 ? 1.1 : 0.75,
                kind: "shield_no_threat",
              });
            } else {
              cusumEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: -0.4,
                kind: "shield_near",
              });
            }
          }
        }
      }

      prevStateByPort.set(p, state);
    }

    // 2. Pairwise separation & activity across alive opposing ports
    if (alivePorts.length >= 2) {
      let sepSum = 0;
      let sepCount = 0;
      for (const p of alivePorts) {
        const st = frame.ports[p]?.state;
        if (!st) continue;
        const nearest = findNearestAliveOpponent(
          frame,
          st,
          getOpponents(replay, seated, p),
        );
        if (nearest) {
          sepSum += nearest.dist;
          sepCount++;
        }
      }
      if (sepCount > 0) {
        const sep = sepSum / sepCount;
        separations.push(sep);
        frameSep[i] = sep;
        aliveFrames++;
        if (sep > 2000) far2000Frames++;

        // Idle check (all alive ports have neutral stick and zero buttons)
        let allIdle = true;
        for (const p of alivePorts) {
          const inp = frame.ports[p]?.input;
          if (!inp) continue;
          if (
            Math.abs(inp.stickX) > 15 ||
            Math.abs(inp.stickY) > 15 ||
            inp.buttons !== 0
          ) {
            allIdle = false;
            break;
          }
        }
        if (allIdle) {
          idleBothFrames++;
          if (curIdleRun === 0) idleRunStartIdx = i;
          curIdleRun++;
          if (curIdleRun >= 180 && !idleRunTriggered) {
            idleRunTriggered = true;
            cusumEvents.push({
              frameIndex: idleRunStartIdx,
              frame: frames[idleRunStartIdx]?.frame ?? frame.frame,
              weight: 5.0,
              kind: "sustained_idle",
            });
          } else if (curIdleRun > 180 && curIdleRun % 120 === 0) {
            cusumEvents.push({
              frameIndex: i,
              frame: frame.frame,
              weight: 2.5,
              kind: "sustained_idle_cont",
            });
          }
        } else {
          curIdleRun = 0;
          idleRunStartIdx = -1;
          idleRunTriggered = false;
        }

        // Damage-free gap & sustained far-apart with zero damage
        if (anyDamageThisFrame) {
          curDamageFreeAlive = 0;
          curFarNoDmgRun = 0;
          farNoDmgStartIdx = -1;
          farNoDmgTriggered = false;
          if (i - lastDamageCusumIdx >= 15) {
            lastDamageCusumIdx = i;
            cusumEvents.push({
              frameIndex: i,
              frame: frame.frame,
              weight: -1.5,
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
            if (curFarNoDmgRun >= 360 && !farNoDmgTriggered) {
              farNoDmgTriggered = true;
              cusumEvents.push({
                frameIndex: farNoDmgStartIdx,
                frame: frames[farNoDmgStartIdx]?.frame ?? frame.frame,
                weight: 3.5,
                kind: "sustained_far_no_dmg",
              });
            } else if (curFarNoDmgRun > 360 && curFarNoDmgRun % 240 === 0) {
              cusumEvents.push({
                frameIndex: i,
                frame: frame.frame,
                weight: 2.0,
                kind: "sustained_far_no_dmg_cont",
              });
            }
          } else {
            curFarNoDmgRun = 0;
            farNoDmgStartIdx = -1;
            farNoDmgTriggered = false;
          }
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
  const fracIdleBoth = aliveFrames > 0 ? idleBothFrames / aliveFrames : null;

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

  // Windowed coherence (600f windows step 150f for matches >= 1200f; 300f windows step 150f for >= 600f)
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

  // Tail coherence (last min(1200f, 35% of match)) — catches late-match desyncs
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

  // Suffix-MLE change-point detector for permanent desync onset (first_incoherent_frame).
  // A real desync persists to the end of the match, so scanning backward maximizes
  // R(t) = sum_{e >= t} w(e), cleanly ignoring transient mid-game anomalies that recover
  // to normal fighting while pinpointing the onset of the sustained incoherent tail.
  cusumEvents.sort((a, b) => a.frameIndex - b.frameIndex);

  const SUFFIX_THRESHOLD = 9.0;
  let runningSuffix = 0;
  let cusumPeak = 0;
  let bestStartFrame: number | null = null;

  for (let idx = cusumEvents.length - 1; idx >= 0; idx--) {
    const ev = cusumEvents[idx]!;
    runningSuffix += ev.weight;
    if (runningSuffix > cusumPeak) {
      cusumPeak = runningSuffix;
      bestStartFrame = ev.frame;
    }
  }

  let firstIncoherentFrame: number | null =
    cusumPeak >= SUFFIX_THRESHOLD ? bestStartFrame : null;

  // Short completely-frozen or zero-combat-SD match fallback (e.g. 60-720f matches
  // with zero attacks where players never move or immediately SD with 0 damage dealt)
  if (
    firstIncoherentFrame === null &&
    frames.length >= 60 &&
    frames.length <= 720 &&
    attackStartups === 0 &&
    damageTotal === 0 &&
    ((fracIdleBoth !== null && fracIdleBoth >= 0.65) || sdCount >= 1)
  ) {
    const firstSd = annotations.find(
      (a) => a.kind === "SD" || a.kind === "NO_RECOVERY",
    );
    firstIncoherentFrame = firstSd ? firstSd.frame : (frames[0]?.frame ?? 0);
    if (cusumPeak < SUFFIX_THRESHOLD) {
      cusumPeak = SUFFIX_THRESHOLD;
    }
  }

  return {
    annotations,
    damageTotal,
    stockLosses,
    sdCount,
    sdRate: stockLosses > 0 ? sdCount / stockLosses : null,
    offstageFallCount,
    offstageNoRecoveryIntent,
    offstageNoRecoveryIntentRate:
      stockLosses > 0 ? offstageNoRecoveryIntent / stockLosses : null,
    sepMean,
    sepMedian,
    sepP90,
    fracFar2000,
    fracIdleBoth,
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
    cusumPeak,
    firstIncoherentFrame,
  };
}

// ---------------------------------------------------------------------------
// Full per-replay profile
// ---------------------------------------------------------------------------

export function analyzeReplay(
  replay: Replay,
  filePath: string,
): GameplayProfileRow {
  const frames = replay.frames;
  const durationMin = frames.length / 3600;
  const goodName = replay.header.goodName;
  const ms = replay.matchSettings;
  const stageId = ms?.stageId ?? -1;
  const seated = getSeatedPorts(replay);

  const characters = seated.map((p) =>
    ms ? getCharacterName(ms.characterId[p], { goodName }) : "Unknown",
  );
  const characterIds = seated.map((p) => (ms ? ms.characterId[p] : -1));
  const slotTypes = seated.map((p) => replay.matchStart.slotType[p]);

  // 1. Real viewer modules
  const neutralEvents = computeNeutralHitEvents(replay);
  const combos = computeCombos(replay, 2);
  const killCombos = combos.filter((c) => c.hitCount >= 3 && c.killed);
  const edgeGuardEvents = computeEdgeGuardEvents(replay);
  const ledgeTrapEvents = computeLedgeTrapEvents(replay);
  const diHits = extractAllHitsWithDI(replay);
  const classifiedSituations = computeClassifiedSituations(replay);

  let microPunishesCount = 0;
  for (const p of seated) {
    const counts = computeMicroStats(replay, p);
    for (const v of Object.values(counts)) {
      if (typeof v === "number") microPunishesCount += v;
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

    // Determine attacker's opening move name at or just before ev.frameIndex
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

  // DI metrics (from di.ts HitDIResult fields)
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

  // Edgeguard / ledge trap / classified situations / recovery validation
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
  const recVal = computeRecoveryValidationCounts(replay, edgeGuardEvents);

  // Interaction coherence & deaths
  const coh = analyzeCoherenceAndDeaths(replay);

  return {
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

    neutral_per_min: durationMin > 0 ? round(neutralCount / durationMin, 4) : 0,
    neutral_count: neutralCount,
    opening_move_entropy: roundOrNull(shannonEntropy(openingMoveCounts)),
    opening_reason_entropy: roundOrNull(shannonEntropy(openingReasonCounts)),
    neutral_outcome_ko_rate:
      resolvedNeutral > 0 ? round(koCount / resolvedNeutral, 4) : null,
    neutral_outcome_reset_rate:
      resolvedNeutral > 0 ? round(resetCount / resolvedNeutral, 4) : null,
    neutral_outcome_reversal_rate:
      resolvedNeutral > 0 ? round(reversalCount / resolvedNeutral, 4) : null,

    combos_per_min: durationMin > 0 ? round(combosCount / durationMin, 4) : 0,
    combos_count: combosCount,
    kill_combos_count: killCombos.length,
    kill_combos_per_min:
      durationMin > 0 ? round(killCombos.length / durationMin, 4) : 0,
    mean_combo_hits:
      combosCount > 0 ? round(sumComboHits / combosCount, 4) : null,
    mean_combo_damage:
      combosCount > 0 ? round(sumComboDmg / combosCount, 4) : null,
    max_combo_damage: round(maxComboDmg, 2),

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

    edgeguards_per_min:
      durationMin > 0 ? round(edgeguardsCount / durationMin, 4) : 0,
    edgeguards_count: edgeguardsCount,
    ledgetraps_per_min:
      durationMin > 0 ? round(ledgetrapsCount / durationMin, 4) : 0,
    ledgetraps_count: ledgetrapsCount,
    classified_situations_count: classifiedSituations.length,
    hopeless_situations_count: hopelessCount,
    possible_accidental_saves: accidentalSaves,
    micro_punishes_count: microPunishesCount,
    micro_punishes_per_min:
      durationMin > 0 ? round(microPunishesCount / durationMin, 4) : 0,

    recovery_violations: recVal.violations,
    recovery_attempts: recVal.attempts,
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
    frac_idle_both: roundOrNull(coh.fracIdleBoth),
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
    cusum_peak: round(coh.cusumPeak, 3),
    first_incoherent_frame: coh.firstIncoherentFrame,
  };
}

// ---------------------------------------------------------------------------
// CLI & parallel worker runner
// ---------------------------------------------------------------------------

interface ManifestItem {
  readonly path: string;
  readonly meta?: Record<string, unknown>;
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
  items: readonly ManifestItem[],
): Promise<{ lines: string[]; errors: number }> {
  const lines: string[] = [];
  let errors = 0;
  for (const item of items) {
    try {
      const bytes = readFileSync(item.path);
      const replay = await parseReplay(new Uint8Array(bytes));
      if (replay.header.gameFamily !== "smash64" || !replay.matchSettings) {
        errors++;
        continue;
      }
      const row = analyzeReplay(replay, item.path);
      const merged = item.meta ? { ...item.meta, ...row } : row;
      lines.push(JSON.stringify(merged));
    } catch (err) {
      errors++;
      console.error(`WARN: skipped ${item.path}: ${(err as Error).message}`);
    }
  }
  return { lines, errors };
}

async function runParallel(
  items: readonly ManifestItem[],
  workers: number,
  outPath: string | null,
): Promise<void> {
  const t0 = Date.now();
  const actualWorkers = Math.min(workers, Math.max(1, items.length));

  if (actualWorkers <= 1) {
    const { lines, errors } = await processItems(items);
    const body = lines.length > 0 ? lines.join("\n") + "\n" : "";
    if (outPath) {
      writeFileSync(outPath, body, "utf8");
    } else {
      process.stdout.write(body);
    }
    console.error(
      `Done: ${lines.length} rows (${errors} skipped) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
    return;
  }

  const workDir = mkdtempSync(path.join(tmpdir(), "gameplay-profile-"));
  try {
    // Round-robin sharding balances heavy/light files across workers
    const buckets: ManifestItem[][] = Array.from(
      { length: actualWorkers },
      () => [],
    );
    items.forEach((item, idx) => {
      buckets[idx % actualWorkers]!.push(item);
    });

    const scriptPath = path.resolve(process.argv[1]!);
    const tsxBin = path.resolve(
      path.dirname(scriptPath),
      "../node_modules/.bin/tsx",
    );

    const chunkOutPaths: string[] = [];
    const promises = buckets.map((bucket, idx) => {
      const inJson = path.join(workDir, `in-${idx}.json`);
      const outJsonl = path.join(workDir, `out-${idx}.jsonl`);
      chunkOutPaths.push(outJsonl);
      writeFileSync(inJson, JSON.stringify(bucket), "utf8");

      return new Promise<void>((resolve, reject) => {
        const child = spawn(
          tsxBin,
          [scriptPath, "--list", inJson, "--out", outJsonl, "--workers", "1"],
          { stdio: ["ignore", "inherit", "inherit"] },
        );
        child.on("error", reject);
        child.on("close", (code) => {
          if (code === 0) resolve();
          else reject(new Error(`Worker ${idx} exited with code ${code}`));
        });
      });
    });

    await Promise.all(promises);

    const mergedLines: string[] = [];
    for (const p of chunkOutPaths) {
      const text = readFileSync(p, "utf8").trim();
      if (text.length > 0) mergedLines.push(text);
    }
    const body = mergedLines.length > 0 ? mergedLines.join("\n") + "\n" : "";
    if (outPath) {
      writeFileSync(outPath, body, "utf8");
    } else {
      process.stdout.write(body);
    }
    const rowCount = body.length > 0 ? body.trimEnd().split("\n").length : 0;
    console.error(
      `Merged ${rowCount}/${items.length} rows across ${actualWorkers} workers in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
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
    } else if (!a.startsWith("--")) {
      directFiles.push(a);
    }
  }

  const items: ManifestItem[] = [];
  if (listPath) {
    const parsed = JSON.parse(readFileSync(listPath, "utf8")) as ManifestItem[];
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

  await runParallel(items, workers, outPath);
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
