/**
 * Compact text timeline dumper for manual/agent gameplay inspection (Phase B).
 *
 * Uses rmgr-viewer's real analysis modules (neutralHits, combos, edgeGuard, ledgeTrap)
 * and Phase A's gameplayProfile metrics/coherence annotations.
 *
 * Usage:
 *   npx tsx scripts/dumpTimeline.ts <rmgr-path> [--blind] [--step 30] [--out <path>]
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  ButtonBit,
  getActionStateName,
  getCharacterName,
  getSeatedPorts,
  getStageName,
  hasButton,
  isDeadOrRespawningState,
  parseReplay,
  type Frame,
  type InputFrame,
  type PortIndex,
  type Replay,
  type StateFrame,
} from "@hopskipnfall/rmgr";
import { computeNeutralHitEvents } from "../src/neutralHits.js";
import { computeCombos } from "../src/combos.js";
import { computeEdgeGuardEvents } from "../src/edgeGuard.js";
import { computeLedgeTrapEvents } from "../src/ledgeTrap.js";
import { analyzeCoherenceAndDeaths, analyzeReplay } from "./gameplayProfile.js";

const BUTTON_LABELS: ReadonlyArray<readonly [number, string]> = [
  [ButtonBit.A, "A"],
  [ButtonBit.B, "B"],
  [ButtonBit.Z, "Z"],
  [ButtonBit.R, "R"],
  [ButtonBit.L, "L"],
  [ButtonBit.Start, "S"],
  [ButtonBit.CUp, "CU"],
  [ButtonBit.CDown, "CD"],
  [ButtonBit.CLeft, "CL"],
  [ButtonBit.CRight, "CR"],
  [ButtonBit.DUp, "DU"],
  [ButtonBit.DDown, "DD"],
  [ButtonBit.DLeft, "DL"],
  [ButtonBit.DRight, "DR"],
];

function formatInput(inp: InputFrame | undefined): string {
  if (!inp) return "no-in";
  const sx = inp.stickX >= 0 ? `+${inp.stickX}` : `${inp.stickX}`;
  const sy = inp.stickY >= 0 ? `+${inp.stickY}` : `${inp.stickY}`;
  const btns: string[] = [];
  for (const [bit, label] of BUTTON_LABELS) {
    if (hasButton(inp.buttons, bit)) btns.push(label);
  }
  return btns.length > 0 ? `(${sx},${sy})[${btns.join("+")}]` : `(${sx},${sy})`;
}

function formatPlayerState(
  port: PortIndex,
  state: StateFrame | undefined,
  inp: InputFrame | undefined,
  goodName: string,
): string {
  if (!state) return `P${port + 1} (absent)`;
  const x = Math.round(state.positionX);
  const y = Math.round(state.positionY);
  const face = state.facingDirection >= 0 ? "R" : "L";
  const action = getActionStateName(state.actionStateId, {
    goodName,
    characterId: state.characterId,
  });
  const dmg = `${Math.round(state.damagePercent)}%`;
  const stk = `${Math.max(0, state.stocksRemaining + 1)}stk`;
  const ctrl = formatInput(inp);
  return `P${port + 1} (${x},${y} ${face} ${action} ${dmg} ${stk} ${ctrl})`;
}

function pairDistanceStr(
  frame: Frame,
  seated: readonly PortIndex[],
  teamsEnabled: boolean,
  portTeam: readonly number[],
): string {
  const alive: PortIndex[] = [];
  for (const p of seated) {
    const st = frame.ports[p]?.state;
    if (st && !isDeadOrRespawningState(st.actionStateId)) {
      alive.push(p);
    }
  }
  if (alive.length < 2) return "dist=n/a";
  if (seated.length === 2) {
    const a = frame.ports[alive[0]!]!.state!;
    const b = frame.ports[alive[1]!]!.state!;
    return `dist=${Math.round(Math.hypot(a.positionX - b.positionX, a.positionY - b.positionY))}`;
  }
  let minD = Infinity;
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const pi = alive[i]!;
      const pj = alive[j]!;
      if (teamsEnabled && portTeam[pi] === portTeam[pj]) continue;
      const a = frame.ports[pi]!.state!;
      const b = frame.ports[pj]!.state!;
      const d = Math.hypot(
        a.positionX - b.positionX,
        a.positionY - b.positionY,
      );
      if (d < minD) minD = d;
    }
  }
  return Number.isFinite(minD) ? `dist=${Math.round(minD)}` : "dist=n/a";
}

interface TimelineEvent {
  readonly frameIndex: number;
  readonly frame: number;
  readonly tag: string;
  readonly text: string;
  readonly forceStateRow: boolean;
}

function pctStr(v: number | null): string {
  return v === null ? "n/a" : `${(v * 100).toFixed(1)}%`;
}

function numStr(v: number | null, digits = 1): string {
  return v === null ? "n/a" : v.toFixed(digits);
}

export function formatTimeline(
  replay: Replay,
  filePath: string,
  options: { blind?: boolean; step?: number } = {},
): string {
  const blind = Boolean(options.blind);
  const step = Math.max(1, options.step ?? 30);
  const frames = replay.frames;
  const goodName = replay.header.goodName;
  const ms = replay.matchSettings;
  const seated = getSeatedPorts(replay);
  const teamsEnabled = Boolean(ms?.teamsEnabled);
  const portTeam = ms?.portTeam ?? [0, 1, 2, 3];

  const profile = analyzeReplay(replay, filePath);
  const coh = analyzeCoherenceAndDeaths(replay);
  const neutralEvents = computeNeutralHitEvents(replay);
  const combos = computeCombos(replay, 2);
  const edgeGuardEvents = computeEdgeGuardEvents(replay);
  const ledgeTrapEvents = computeLedgeTrapEvents(replay);

  // Starting stocks from frame 0 (stocksRemaining is 0-based in RMGR, so +1 for human display)
  const startStocks = seated.map((p) => {
    const s0 = frames[0]?.ports[p]?.state?.stocksRemaining;
    if (s0 !== undefined) return Math.max(0, s0 + 1);
    return ms ? ms.stockCountSetting + 1 : 0;
  });

  const stageLabel =
    ms !== null ? getStageName(ms.stageId, { goodName }) : "Unknown";
  const playerDesc = seated
    .map((p, idx) => {
      const charName = ms
        ? getCharacterName(ms.characterId[p], { goodName })
        : "Unknown";
      const slot = replay.matchStart.slotType[p];
      const slotTag = slot === "human" ? "" : ` [${slot.toUpperCase()}]`;
      return `P${p + 1}=${charName}${slotTag} (${startStocks[idx]}stk)`;
    })
    .join(" vs ");

  const lines: string[] = [];
  lines.push("=== MATCH TIMELINE ===");
  if (!blind) {
    lines.push(`File: ${path.basename(filePath)}`);
  }
  lines.push(`Stage: ${stageLabel}`);
  lines.push(`Players: ${playerDesc}`);
  lines.push(
    `Length: ${frames.length}f (${(frames.length / 60).toFixed(1)}s) | End: ${replay.matchEnd.endReason}`,
  );
  lines.push("");

  // Collect all inline events
  const events: TimelineEvent[] = [];

  for (const ev of neutralEvents) {
    const outcome = ev.outcome ?? "open";
    const hits = ev.totalHitsLanded ?? 1;
    const dmg = Math.round(ev.totalDamageDealt ?? 0);
    events.push({
      frameIndex: ev.frameIndex,
      frame: ev.frame,
      tag: "NEUTRAL",
      text: `P${ev.attackerPort + 1}->P${ev.victimPort + 1} ${ev.hitType}/${ev.reason} (${hits}h, ${dmg}% -> ${outcome})`,
      forceStateRow: false,
    });
  }

  for (const c of combos) {
    const killTag = c.killed ? " KILL" : "";
    events.push({
      frameIndex: c.startFrameIndex,
      frame: c.startFrame,
      tag: "COMBO",
      text: `P${c.attackerPort + 1}->P${c.victimPort + 1} ${c.hitCount}hits ${Math.round(c.damageDealt)}% (${Math.round(c.startDamage)}->${Math.round(c.endDamage)}%${killTag}, f${c.startFrame}..f${c.comboEndFrame})`,
      forceStateRow: false,
    });
  }

  for (const eg of edgeGuardEvents) {
    const label =
      eg.kind === "situation-entered"
        ? `P${eg.recoveringPort + 1} offstage (vs P${eg.edgeGuardingPort + 1})`
        : eg.kind === "recovery-success"
          ? `P${eg.recoveringPort + 1} recovered`
          : `P${eg.recoveringPort + 1} failed recovery`;
    events.push({
      frameIndex: eg.frameIndex,
      frame: eg.frame,
      tag: "EDGEGUARD",
      text: label,
      forceStateRow: false,
    });
  }

  for (const lt of ledgeTrapEvents) {
    const label =
      lt.kind === "ledge-getup-entered"
        ? `P${lt.ledgePort + 1} on ledge (${Math.round(lt.damageAtEntry)}%)`
        : lt.kind === "ledge-getup-success"
          ? `P${lt.ledgePort + 1} escaped ledge`
          : `P${lt.ledgePort + 1} trapped/hit on ledge`;
    events.push({
      frameIndex: lt.frameIndex,
      frame: lt.frame,
      tag: "LEDGETRAP",
      text: label,
      forceStateRow: false,
    });
  }

  for (const ann of coh.annotations) {
    events.push({
      frameIndex: ann.frameIndex,
      frame: ann.frame,
      tag: ann.kind,
      text: ann.detail,
      forceStateRow:
        ann.kind === "KO" || ann.kind === "SD" || ann.kind === "NO_RECOVERY",
    });
  }

  events.sort((a, b) => a.frameIndex - b.frameIndex);

  // Build sorted list of state-row frame indices: every `step` frames + last frame + forceStateRow frames
  const rowIndicesSet = new Set<number>();
  for (let i = 0; i < frames.length; i += step) rowIndicesSet.add(i);
  if (frames.length > 0) rowIndicesSet.add(frames.length - 1);
  for (const ev of events) {
    if (
      ev.forceStateRow &&
      ev.frameIndex >= 0 &&
      ev.frameIndex < frames.length
    ) {
      rowIndicesSet.add(ev.frameIndex);
    }
  }
  const rowIndices = [...rowIndicesSet].sort((a, b) => a - b);

  // Interleave state rows and inline event annotations cleanly
  let evIdx = 0;
  for (let r = 0; r < rowIndices.length; r++) {
    const idx = rowIndices[r]!;
    const nextIdx =
      r + 1 < rowIndices.length ? rowIndices[r + 1]! : frames.length;
    const frame = frames[idx]!;
    const fStr = String(frame.frame).padStart(5, "0");
    const secStr = (frame.frame / 60).toFixed(1).padStart(5, " ");
    const playerCols = seated
      .map((p) =>
        formatPlayerState(
          p,
          frame.ports[p]?.state,
          frame.ports[p]?.input,
          goodName,
        ),
      )
      .join(" | ");
    const distCol = pairDistanceStr(frame, seated, teamsEnabled, portTeam);
    lines.push(`f=${fStr} (${secStr}s): ${playerCols} | ${distCol}`);

    // Emit events occurring in [idx, nextIdx)
    const bucket: TimelineEvent[] = [];
    while (evIdx < events.length && events[evIdx]!.frameIndex < nextIdx) {
      bucket.push(events[evIdx]!);
      evIdx++;
    }
    if (bucket.length > 0) {
      // Group verbose WHIFF_FAR / SHIELD_NO_THREAT if >2 occur in one step, then sort strictly chronologically
      const whiffs = bucket.filter((e) => e.tag === "WHIFF_FAR");
      const shields = bucket.filter((e) => e.tag === "SHIELD_NO_THREAT");
      const others = bucket.filter(
        (e) => e.tag !== "WHIFF_FAR" && e.tag !== "SHIELD_NO_THREAT",
      );

      const rendered: Array<{ frame: number; line: string }> = [];
      for (const e of others) {
        rendered.push({
          frame: e.frame,
          line: `  f=${String(e.frame).padStart(5, "0")} [${e.tag}] ${e.text}`,
        });
      }
      if (whiffs.length <= 2) {
        for (const e of whiffs) {
          rendered.push({
            frame: e.frame,
            line: `  f=${String(e.frame).padStart(5, "0")} [${e.tag}] ${e.text}`,
          });
        }
      } else {
        const first = whiffs[0]!;
        const last = whiffs[whiffs.length - 1]!;
        rendered.push({
          frame: first.frame,
          line: `  f=${String(first.frame).padStart(5, "0")}..${last.frame} [WHIFF_FAR x${whiffs.length}] ${first.text}; ...`,
        });
      }
      if (shields.length <= 2) {
        for (const e of shields) {
          rendered.push({
            frame: e.frame,
            line: `  f=${String(e.frame).padStart(5, "0")} [${e.tag}] ${e.text}`,
          });
        }
      } else {
        const first = shields[0]!;
        const last = shields[shields.length - 1]!;
        rendered.push({
          frame: first.frame,
          line: `  f=${String(first.frame).padStart(5, "0")}..${last.frame} [SHIELD_NO_THREAT x${shields.length}] ${first.text}; ...`,
        });
      }
      rendered.sort((a, b) => a.frame - b.frame);
      for (const rItem of rendered) {
        lines.push(rItem.line);
      }
    }
  }

  // Compact neutral gameplay summary footer (NO checker verdicts)
  lines.push("");
  lines.push("=== SUMMARY STATS ===");
  lines.push(
    `Neutral: ${profile.neutral_count} (${numStr(profile.neutral_per_min)}/min, entropy=${numStr(profile.opening_move_entropy, 2)}, KO=${pctStr(profile.neutral_outcome_ko_rate)}, reset=${pctStr(profile.neutral_outcome_reset_rate)}, rev=${pctStr(profile.neutral_outcome_reversal_rate)})`,
  );
  lines.push(
    `Combos (2+h): ${profile.combos_count} (${numStr(profile.combos_per_min)}/min, meanHits=${numStr(profile.mean_combo_hits, 2)}, meanDmg=${numStr(profile.mean_combo_damage, 1)}%, maxDmg=${profile.max_combo_damage}%, killCombos=${profile.kill_combos_count})`,
  );
  lines.push(
    `Damage & Stocks: ${profile.damage_total}% (${numStr(profile.damage_per_min)}%/min) | stockLosses=${profile.stock_losses} | SDs=${profile.sd_count} (${pctStr(profile.sd_rate)}) | noRecoveryIntent=${profile.offstage_no_recovery_intent} | maxDmgFreeGap=${profile.max_damage_free_gap_f}f`,
  );
  lines.push(
    `Situations & DI: edgeguards=${profile.edgeguards_count} (${numStr(profile.edgeguards_per_min)}/min) | ledgetraps=${profile.ledgetraps_count} (${numStr(profile.ledgetraps_per_min)}/min) | recViolations=${profile.recovery_violations}/${profile.recovery_attempts} | DI samples=${profile.di_sample_count} (active=${pctStr(profile.di_active_rate)}, eff=${numStr(profile.di_mean_efficiency, 1)}%)`,
  );
  lines.push(
    `Spacing: sep median=${numStr(profile.sep_median, 0)} mean=${numStr(profile.sep_mean, 0)} p90=${numStr(profile.sep_p90, 0)} | far>2000=${pctStr(profile.frac_far_2000)} | tailFar>2000=${pctStr(profile.tail_frac_far_2000)} | bothIdle=${pctStr(profile.frac_idle_both)}`,
  );
  lines.push(
    `Coherence: attacks=${profile.attack_startups} aimed=${pctStr(profile.aimed_attack_rate)} farWhiff=${pctStr(profile.far_whiff_rate)} connect=${pctStr(profile.attack_connect_rate)} | shields=${profile.shield_startups} noThreat=${pctStr(profile.shield_no_threat_rate)} | min600fCoh=${pctStr(profile.coherence_min_window)} max600fFarWhiff=${pctStr(profile.far_whiff_max_window)} tailFarWhiff=${pctStr(profile.tail_far_whiff_rate)}`,
  );
  if (!blind) {
    lines.push(
      `ChangePoint: cusumPeak=${profile.cusum_peak} | firstIncoherentFrame=${profile.first_incoherent_frame ?? "none"}`,
    );
  }

  return lines.join("\n") + "\n";
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let rmgrPath: string | null = null;
  let blind = false;
  let step = 30;
  let outPath: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--blind") {
      blind = true;
    } else if (a === "--step" && args[i + 1]) {
      step = Math.max(1, parseInt(args[++i]!, 10) || 30);
    } else if (a === "--out" && args[i + 1]) {
      outPath = args[++i]!;
    } else if (!a.startsWith("--") && !rmgrPath) {
      rmgrPath = a;
    }
  }

  if (!rmgrPath) {
    console.error(
      "Usage: npx tsx scripts/dumpTimeline.ts <rmgr-path> [--blind] [--step 30] [--out <path>]",
    );
    process.exit(1);
  }

  const bytes = readFileSync(rmgrPath);
  const replay = await parseReplay(new Uint8Array(bytes));
  const text = formatTimeline(replay, rmgrPath, { blind, step });

  if (outPath) {
    writeFileSync(outPath, text, "utf8");
  } else {
    process.stdout.write(text);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
