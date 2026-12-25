export type Blocker = "draft" | "importing";

export interface InstallSteps {
  /** A reason not to start: unsaved typing, or an operation that has to finish. */
  blocker(): Blocker | undefined;
  /** Asks "Install and restart". */
  confirm(): Promise<boolean>;
  /** Stops all input. Returns the way back. */
  block(): () => void;
  /** Lets the file being analyzed finish and saves what is done. */
  stopAnalysis(): Promise<void>;
  /** Rejects if anything could not be saved. */
  saveAll(): Promise<void>;
  install(): Promise<void>;
  /** Picks work back up after a failure. */
  resume(): void;
}

/** Nothing is installed unless every save before it succeeded. */
export async function installUpdate(
  steps: InstallSteps,
): Promise<"installing" | "cancelled" | Blocker> {
  const early = steps.blocker();
  if (early) return early;
  if (!(await steps.confirm())) return "cancelled";
  const late = steps.blocker();
  if (late) return late;
  const unblock = steps.block();
  try {
    await steps.stopAnalysis();
    await steps.saveAll();
    await steps.install();
    return "installing";
  } catch (error) {
    steps.resume();
    unblock();
    throw error;
  }
}
