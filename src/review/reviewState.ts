// Pure logic for the desync review queue (review.html). No DOM.

export type LabelValue = "good" | "desync" | "unsure" | "skip";

export interface QueueEntry {
  id: string;
  root: string;
  session: string;
  match: number;
  file: string;
  frames: number | null;
  expected_frames: number | null;
  length_diff: number | null;
  verdict: string;
  reasons: { code: string; level: string | null; detail: string }[];
  reason_codes: string[];
  chosen_rewind: number | null;
  opening_sds: unknown;
  characters: (number | null)[] | null;
  stage: number | null;
  players: { port: number; name: string }[];
  sampled_for: string[];
}

export interface LabelLine {
  ts: string;
  type: "label" | "retract";
  id: string;
  label?: LabelValue;
  desync_frame?: number | null;
  note?: string;
  queue_version?: string;
}

/** Latest non-retracted label per entry id (a retraction clears the entry). */
export function activeLabels(
  lines: readonly LabelLine[],
): Map<string, LabelLine> {
  const m = new Map<string, LabelLine>();
  for (const l of lines) {
    if (l.type === "retract") m.delete(l.id);
    else if (l.type === "label") m.set(l.id, l);
  }
  return m;
}

/** First entry with no active label (resume point); -1 when the queue is done. */
export function firstUnlabelled(
  entries: readonly QueueEntry[],
  active: ReadonlyMap<string, LabelLine>,
): number {
  return entries.findIndex((e) => !active.has(e.id));
}

/** Does the checker's verdict agree with the user's label? null = not comparable. */
export function agrees(verdict: string, label: LabelValue): boolean | null {
  if (label !== "good" && label !== "desync") return null;
  const checkerSaysOk = verdict === "ok";
  return label === "good" ? checkerSaysOk : !checkerSaysOk;
}

export function agreementCount(
  entries: readonly QueueEntry[],
  active: ReadonlyMap<string, LabelLine>,
): { agree: number; compared: number } {
  let agree = 0;
  let compared = 0;
  for (const e of entries) {
    const l = active.get(e.id);
    if (!l?.label) continue;
    const a = agrees(e.verdict, l.label);
    if (a === null) continue;
    compared++;
    if (a) agree++;
  }
  return { agree, compared };
}

export type KeyAction =
  | { kind: "label"; label: LabelValue }
  | { kind: "undo" }
  | { kind: "toggle-play" }
  | { kind: "seek"; delta: number }
  | { kind: "confirm" }
  | { kind: "cancel" };

export interface KeyLike {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  /** Tag name of the focused element, if any. */
  targetTag?: string;
  /** True when focus is in the scrubber bar, which handles its own arrows. */
  targetIsScrubber?: boolean;
}

const FRAMES_PER_SECOND = 60;

/**
 * Map a keypress to an action. Shortcuts are disabled while typing in a text
 * field/textarea/select. Arrow keys seek: Left/Right = 5 s, Shift = 1 frame,
 * Up/Down = 30 s. G/D/U/S never clash with these.
 */
export function keyAction(k: KeyLike): KeyAction | null {
  const tag = (k.targetTag ?? "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return null;
  if (k.ctrlKey || k.metaKey || k.altKey) return null;
  switch (k.key) {
    case "g":
    case "G":
      return { kind: "label", label: "good" };
    case "d":
    case "D":
      return { kind: "label", label: "desync" };
    case "u":
    case "U":
      return { kind: "label", label: "unsure" };
    case "s":
    case "S":
      return { kind: "label", label: "skip" };
    case "z":
    case "Z":
      return { kind: "undo" };
    case " ":
      return { kind: "toggle-play" };
    case "Enter":
      return { kind: "confirm" };
    case "Escape":
      return { kind: "cancel" };
  }
  const step = k.shiftKey ? 1 : 5 * FRAMES_PER_SECOND;
  if (k.key === "ArrowLeft" || k.key === "ArrowRight") {
    if (k.targetIsScrubber) return null; // ScrubberBar steps 1 frame itself
    return { kind: "seek", delta: k.key === "ArrowLeft" ? -step : step };
  }
  if (k.key === "ArrowUp")
    return { kind: "seek", delta: 30 * FRAMES_PER_SECOND };
  if (k.key === "ArrowDown")
    return { kind: "seek", delta: -30 * FRAMES_PER_SECOND };
  return null;
}

export function clampFrame(n: number, frameCount: number): number {
  return Math.max(0, Math.min(Math.max(0, frameCount - 1), Math.round(n)));
}

export function formatClock(frame: number): string {
  const s = Math.floor(frame / FRAMES_PER_SECOND);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
