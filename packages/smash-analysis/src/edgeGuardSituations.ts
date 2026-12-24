import {
  isDeadOrRespawningState,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";
import {
  hasDreamLandLayout,
  supportsNeutralAnalysis,
} from "./stageGeometry.js";
import { computeEdgeGuardEvents, isHitstunState } from "./edgeGuard.js";
import { classify, SUPPORTED_CHARACTERS } from "./recoveryHeuristics.js";
import {
  computeClassifiedSituations,
  edgeGuardEffectivenessTier,
  type EdgeGuardEffectivenessTier,
} from "./classifiedSituations.js";

export interface RecoveryTrajectoryPoint {
  readonly relFrame: number;
  readonly x: number;
  readonly y: number;
  readonly facing: number;
  readonly actionStateId: number;
  readonly isAirborne: boolean;
  readonly inHitstun: boolean;
}

/** One finished edge-guard situation with the recovering player's path through it. */
export interface EdgeGuardSituation {
  readonly startFrameIndex: number;
  readonly endFrameIndex: number;
  /** "success" = the edge guard succeeded (opponent KO'd), "fail" = opponent recovered. */
  readonly outcome: "success" | "fail";
  /** Effectiveness tier from classifiedSituations.ts's scoring model - a finer-grained read than
   * `outcome` alone. Falls back to a plain kill/no-damage split derived from `outcome` if no
   * ClassifiedSituation could be matched for this entry. */
  readonly effectivenessTier: EdgeGuardEffectivenessTier;
  readonly edgeGuarderWasHit: boolean;
  readonly startX: number;
  readonly startY: number;
  readonly jumpsAtEntry: number;
  readonly stocksRemaining: number;
  readonly damageAtEntry: number;
  readonly trajectory: RecoveryTrajectoryPoint[];
}

/**
 * The finished situations where `edgeGuardingPort` guards `recoveringPort`, leaving out
 * those where the recovering player was already dead at entry. Positions are as recorded.
 */
export function findEdgeGuardSituations(
  replay: Replay,
  edgeGuardingPort: PortIndex,
  recoveringPort: PortIndex,
): EdgeGuardSituation[] {
  if (!supportsNeutralAnalysis(replay.matchSettings?.stageId)) {
    return [];
  }

  const events = computeEdgeGuardEvents(replay);
  if (events.length === 0) return [];

  // Keyed by enteredFrameIndex, which uniquely identifies a situation (they
  // never overlap - see edgeGuard.ts's own doc comment). Both this and
  // `events` above derive from the same computeEdgeGuardEvents(replay) call,
  // so every situation built below should find a match here.
  const classifiedByEnteredFrame = new Map(
    computeClassifiedSituations(replay).map((c) => [c.enteredFrameIndex, c]),
  );

  const situations: EdgeGuardSituation[] = [];
  // Track the most recent open situation entered by the opponent
  let openSituation: {
    startFrameIndex: number;
    recoveringPort: PortIndex;
    edgeGuardingPort: PortIndex;
  } | null = null;

  for (const event of events) {
    if (event.kind === "situation-entered") {
      // We are analyzing situations where the opponent is recovering and we are edge-guarding
      if (
        event.recoveringPort === recoveringPort &&
        event.edgeGuardingPort === edgeGuardingPort
      ) {
        openSituation = {
          startFrameIndex: event.frameIndex,
          recoveringPort: event.recoveringPort,
          edgeGuardingPort: event.edgeGuardingPort,
        };
      }
    } else if (
      (event.kind === "recovery-failure" ||
        event.kind === "recovery-success") &&
      openSituation !== null
    ) {
      if (
        event.recoveringPort === openSituation.recoveringPort &&
        event.edgeGuardingPort === openSituation.edgeGuardingPort
      ) {
        const startFrame = replay.frames[openSituation.startFrameIndex];
        const recoveringState = startFrame?.ports[recoveringPort]?.state;
        if (recoveringState) {
          // Skip situations where the recovering player was already dead/dying at entry —
          // these are not genuine edge-guard opportunities.
          if (isDeadOrRespawningState(recoveringState.actionStateId)) {
            openSituation = null;
            continue;
          }
          // Also skip situations where the recovery heuristic already classifies the player as
          // dead at the entry frame (e.g. they are falling below the blast zone but not yet in a
          // dead action state). "dead-if-ledge-occupied" is treated as recoverable for workshop
          // purposes (the edge guard is what makes it dead, which is the point of this page).
          if (SUPPORTED_CHARACTERS.has(recoveringState.characterId)) {
            const entryVerdict = classify(
              recoveringState.characterId,
              recoveringState.positionX,
              recoveringState.positionY,
              recoveringState.velocityX,
              recoveringState.velocityY,
              recoveringState.jumpsRemaining ?? 0,
              recoveringState.actionStateId,
              recoveringState.facingDirection as 1 | -1,
              hasDreamLandLayout(replay.matchSettings?.stageId),
            );
            if (entryVerdict === "dead") {
              openSituation = null;
              continue;
            }
          }
          const startX = recoveringState.positionX;
          const startY = recoveringState.positionY;
          let jumpsAtEntry = recoveringState.jumpsRemaining ?? 0;
          // If the player consumed a jump on or upon entering this frame (e.g. buffering an aerial jump
          // out of hitstun where frame f-1 had jumps remaining but frame f consumed it), attribute the
          // available jump to the recovery entry state.
          if (openSituation.startFrameIndex > 0) {
            const prevFrame = replay.frames[openSituation.startFrameIndex - 1];
            const prevState = prevFrame?.ports[recoveringPort]?.state;
            if (
              prevState &&
              !prevState.grounded &&
              prevState.jumpsRemaining !== undefined &&
              prevState.jumpsRemaining > jumpsAtEntry
            ) {
              jumpsAtEntry = prevState.jumpsRemaining;
            }
          }
          const stocksRemaining = recoveringState.stocksRemaining ?? 0;
          const damageAtEntry = recoveringState.damagePercent ?? 0;
          // In edge-guarding perspective:
          // recovery-failure means opponent died -> our edge guard SUCCEEDED
          // recovery-success means opponent survived -> our edge guard FAILED
          const outcome: "success" | "fail" =
            event.kind === "recovery-failure" ? "success" : "fail";

          const classified = classifiedByEnteredFrame.get(
            openSituation.startFrameIndex,
          );
          const effectivenessTier: EdgeGuardEffectivenessTier = classified
            ? edgeGuardEffectivenessTier(classified)
            : outcome === "success"
              ? "kill"
              : "no-damage";
          const edgeGuarderWasHit = classified?.edgeGuarderWasHit ?? false;

          const endFrameIndex = Math.max(
            openSituation.startFrameIndex,
            event.frameIndex,
          );

          // Build trajectory slice
          const trajectory: RecoveryTrajectoryPoint[] = [];
          for (let f = openSituation.startFrameIndex; f <= endFrameIndex; f++) {
            const frame = replay.frames[f];
            const portState = frame?.ports[recoveringPort]?.state;
            if (portState) {
              const rx = portState.positionX;
              const ry = portState.positionY;
              const facingDir = portState.facingDirection;
              trajectory.push({
                relFrame: f - openSituation.startFrameIndex,
                x: rx,
                y: ry,
                facing: facingDir,
                actionStateId: portState.actionStateId,
                isAirborne: !portState.grounded,
                inHitstun: isHitstunState(
                  portState.actionStateId,
                  portState.hitstunCounter,
                ),
              });
            }
          }

          situations.push({
            startFrameIndex: openSituation.startFrameIndex,
            endFrameIndex,
            outcome,
            effectivenessTier,
            edgeGuarderWasHit,
            startX,
            startY,
            jumpsAtEntry,
            stocksRemaining,
            damageAtEntry,
            trajectory,
          });
        }
        openSituation = null;
      }
    }
  }

  return situations;
}
