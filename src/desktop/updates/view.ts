import type { Strings } from "./strings";

/** Mirrors `Snapshot` in src-tauri/updater-core. */
export interface Snapshot {
  edition: "prod" | "dev";
  version: string;
  enabled: boolean;
  delivery: "inApp" | "manual";
  automatic: boolean;
  lastChecked: number | null;
  activity:
    | { kind: "idle" | "checking" | "installing" }
    | { kind: "downloading"; received: number; total: number | null };
  notice:
    | "upToDate"
    | "noRelease"
    | "checkFailed"
    | "offline"
    | "cancelled"
    | "downloadFailed"
    | "installFailed"
    | null;
  offer: { id: number; version: string; notes: string } | null;
  ready: boolean;
  indicator: boolean;
}

export type Action =
  "check" | "retry" | "download" | "install" | "release" | "defer" | "cancel";

export interface UpdatesView {
  status: string;
  /** Shown in this order. */
  actions: Action[];
  /** The download button reads "Retry download". */
  retryLabel: boolean;
  /** Undefined hides the bar. Null is a download of unknown length. */
  progress: number | null | undefined;
  notes: string | null;
}

export function describeUpdates(s: Snapshot, tr: Strings): UpdatesView {
  const view: UpdatesView = {
    status: "",
    actions: [],
    retryLabel: false,
    progress: undefined,
    notes: s.offer?.notes ?? null,
  };
  if (!s.enabled) return { ...view, status: tr.unavailable };
  if (s.activity.kind === "checking") return { ...view, status: tr.checking };
  if (s.activity.kind === "installing")
    return { ...view, status: tr.installing };
  if (s.activity.kind === "downloading") {
    const { received, total } = s.activity;
    const progress = total ? Math.min(1, received / total) : null;
    return {
      ...view,
      status:
        tr.downloading +
        (progress === null ? "" : ` ${Math.floor(progress * 100)}%`),
      actions: ["cancel"],
      progress,
    };
  }

  const checkFailed =
    s.notice === "noRelease" ||
    s.notice === "checkFailed" ||
    s.notice === "offline";
  const installFailed =
    s.notice === "downloadFailed" || s.notice === "installFailed";
  view.status = s.notice
    ? tr[s.notice]
    : s.offer
      ? s.ready
        ? tr.ready(s.offer.version)
        : tr.available(s.offer.version)
      : "";
  view.actions = [checkFailed ? "retry" : "check"];
  if (!s.offer) return view;
  if (s.delivery === "manual") view.actions.push("release");
  else {
    view.actions.push(s.ready ? "install" : "download");
    view.retryLabel = s.notice === "downloadFailed";
    if (installFailed) view.actions.push("release");
  }
  if (s.indicator && !installFailed) view.actions.push("defer");
  return view;
}
