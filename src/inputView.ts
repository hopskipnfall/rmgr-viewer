import {
  deriveProcessedInput,
  getRemixCssDebugMenuValue,
  inputKind,
  RemixCssDebugMenuItem,
  type ControllerInput,
  type InputFrame,
  type PortIndex,
  type Replay,
} from "@hopskipnfall/rmgr";

/**
 * Which controller-input representation the pad display shows.
 * - "raw": what the pad sent (the recorded value on `familyVersion` 6+).
 * - "applied": the input the game applied to the fighter, derived from raw
 *   (R also sets A|Z, stick clamped to +-80, halved under the half-stick
 *   flag). See docs/RMGR_SPEC.md §4.2.
 */
export type InputViewMode = "raw" | "applied";

export const INPUT_VIEW_STORAGE_KEY = "rmgr-viewer-input-view";

export function getStoredInputViewMode(): InputViewMode {
  try {
    if (typeof localStorage === "undefined") return "raw";
    const stored = localStorage.getItem(INPUT_VIEW_STORAGE_KEY);
    if (stored === "raw" || stored === "applied") return stored;
  } catch {
    // Ignore localStorage access errors
  }
  return "raw";
}

export function storeInputViewMode(mode: InputViewMode): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(INPUT_VIEW_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore localStorage write error
  }
}

/** Why the displayed value is not exactly what the mode name promises. */
export type InputNote =
  /** Raw mode, but the file only holds the game's processed input for this frame (older files). */
  | "processed-source"
  /** Applied mode, but the derivation is not valid for this port (Remix DpadControl/DpadFunctions). */
  | "applied-unavailable";

export interface DisplayedInput {
  readonly input: InputFrame | undefined;
  readonly note: InputNote | null;
  /** True for a CPU port showing a recorded pad (not the AI's output). */
  readonly cpuPadOnly: boolean;
}

/** How much of a replay's input is recorded raw. */
export type RawCoverage = "full" | "partial" | "none";

/**
 * "full": every frame is raw (`familyVersion` 6+, core-only files). "partial":
 * only the pre-match frames are raw (`familyVersion` 4-5). "none": nothing is
 * raw (`familyVersion` <= 3).
 */
export function rawCoverage(replay: Replay): RawCoverage {
  if (inputKind(replay, 1) === "raw") return "full";
  if (inputKind(replay, 0) === "raw") return "partial";
  return "none";
}

/**
 * True when `deriveProcessedInput` reproduces the game's input for this port:
 * Remix `DpadControl` and `DpadFunctions` must both be 0 (always true on
 * vanilla and 19XXTE, where the settings are absent). Unknown settings count
 * as 0.
 */
export function isAppliedInputDerivable(
  replay: Replay,
  port: PortIndex,
): boolean {
  const remix = replay.remixSettings;
  const dpadControl =
    getRemixCssDebugMenuValue(remix, RemixCssDebugMenuItem.DpadControl, port) ??
    0;
  const dpadFunctions =
    getRemixCssDebugMenuValue(
      remix,
      RemixCssDebugMenuItem.DpadFunctions,
      port,
    ) ?? 0;
  return dpadControl === 0 && dpadFunctions === 0;
}

/** True for a CPU port, whose pad is not what drives its fighter. */
export function isCpuPort(replay: Replay, port: PortIndex): boolean {
  return replay.matchStart.slotType[port] === "cpu";
}

/**
 * Picks the input representation to show for one port on one frame.
 * `recorded` is the `InputFrame` stored in the replay for that frame.
 */
export function selectDisplayedInput(
  replay: Replay,
  recorded: InputFrame | undefined,
  mode: InputViewMode,
): DisplayedInput {
  if (!recorded) return { input: undefined, note: null, cpuPadOnly: false };
  const kind = inputKind(replay, recorded.frame);
  // A processed CPU frame holds the AI's output, so only raw frames lack it.
  const cpuPadOnly = kind === "raw" && isCpuPort(replay, recorded.port);
  if (mode === "raw") {
    return {
      input: recorded,
      note: kind === "processed" ? "processed-source" : null,
      cpuPadOnly,
    };
  }
  // Applied mode.
  if (kind === "processed") {
    return { input: recorded, note: null, cpuPadOnly };
  }
  if (!isAppliedInputDerivable(replay, recorded.port)) {
    return { input: recorded, note: "applied-unavailable", cpuPadOnly };
  }
  const derived: ControllerInput = deriveProcessedInput(
    recorded,
    replay.matchSettings?.backupErrorFlags ?? 0,
  );
  return { input: { ...recorded, ...derived }, note: null, cpuPadOnly };
}
