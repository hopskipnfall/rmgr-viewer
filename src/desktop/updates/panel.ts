// The desktop app's "Application updates" settings section. Loaded only inside the desktop app:
// its markup, text and styles are never part of the website.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getLanguage } from "../../i18n";
import { installUpdate, type InstallSteps } from "./install";
import { scheduleChecks } from "./schedule";
import { STRINGS, type Strings } from "./strings";
import { describeUpdates, type Action, type Snapshot } from "./view";
import "./updates.css";

/** What the rest of the app tells the updater. */
export type UpdatesHost = Pick<
  InstallSteps,
  "blocker" | "stopAnalysis" | "saveAll" | "resume"
> & {
  playing(): boolean;
  /** Nothing is playing and the library is not being worked on. */
  idle(): boolean;
};

const ACTIONS: Action[] = [
  "check",
  "retry",
  "download",
  "install",
  "release",
  "defer",
  "cancel",
];

const create = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
) => {
  const element = document.createElement(tag);
  element.className = className;
  return element;
};

export async function startUpdates(host: UpdatesHost) {
  const section = create("section", "rm settings-only updates");
  section.setAttribute("aria-labelledby", "updatesHeading");
  const heading = create("h2");
  heading.id = "updatesHeading";
  const installed = create("p");
  const checked = create("small");
  const status = create("p");
  status.setAttribute("role", "status");
  const progress = create("progress");
  progress.max = 1;
  const notes = create("pre", "update-notes");
  notes.tabIndex = 0;
  const row = create("div", "rm-row");
  const buttons = new Map<Action, HTMLButtonElement>();
  for (const action of ACTIONS) {
    const button = create("button", "outline");
    button.type = "button";
    button.onclick = () => void act(action);
    buttons.set(action, button);
    row.append(button);
  }
  const label = create("label");
  const automatic = create("input");
  automatic.type = "checkbox";
  const automaticText = create("span");
  label.append(automatic, automaticText);
  const libraries = create("p");
  const other = create("button", "outline");
  other.type = "button";
  const note = create("small");
  note.setAttribute("role", "status");
  section.append(
    heading,
    installed,
    checked,
    status,
    progress,
    notes,
    row,
    label,
    libraries,
    other,
    note,
  );
  document.getElementById("librarySidebarContent")!.append(section);
  const dot = create("span", "update-dot");

  let state: Snapshot | undefined;
  /** The last problem worth telling, as a key so it follows the language. */
  let problem: keyof Strings | undefined;
  const text = (key: keyof Strings) => STRINGS[getLanguage()][key] as string;

  function render() {
    if (!state) return;
    const tr = STRINGS[getLanguage()];
    const view = describeUpdates(state, tr);
    heading.textContent = tr.heading;
    installed.textContent = `${tr[state.edition]} · ${tr.version(state.version)}`;
    checked.hidden = !state.enabled;
    checked.textContent = state.lastChecked
      ? tr.lastChecked(
          new Date(state.lastChecked).toLocaleString(getLanguage()),
        )
      : tr.neverChecked;
    status.textContent = view.status;
    progress.hidden = view.progress === undefined;
    if (view.progress === null) progress.removeAttribute("value");
    else progress.value = view.progress ?? 0;
    notes.hidden = !view.notes;
    notes.textContent = view.notes;
    for (const [action, button] of buttons) {
      button.hidden = !view.actions.includes(action);
      button.textContent =
        action === "download" && view.retryLabel
          ? tr.retryDownload
          : tr[action];
    }
    row.hidden = !view.actions.length;
    label.hidden = !state.enabled;
    automatic.checked = state.automatic;
    automaticText.textContent = tr.automatic;
    libraries.textContent = tr.libraries;
    other.textContent = state.edition === "prod" ? tr.otherProd : tr.otherDev;
    note.textContent = problem ? text(problem) : "";

    const link = document.getElementById("navSettingsLink")!;
    if (state.indicator) {
      dot.title = tr.indicator;
      dot.setAttribute("aria-label", tr.indicator);
      link.append(dot);
    } else dot.remove();
  }

  const show = (next: Snapshot) => {
    state = next;
    render();
  };
  const refresh = async () => show(await invoke<Snapshot>("updater_state"));

  /** Rust publishes every change, so a refused request only needs a fresh look. */
  async function send(command: string, args?: Record<string, unknown>) {
    try {
      await invoke(command, args);
    } catch (error) {
      console.warn(command, error);
    }
    await refresh();
  }

  async function install(offer: number) {
    /** How far it got, to say what went wrong. */
    let stage = "approval" as "approval" | "saving" | "installer";
    try {
      const result = await installUpdate({
        blocker: host.blocker,
        confirm: () =>
          invoke<boolean>("updater_confirm_install", {
            offer,
            japanese: getLanguage() === "ja",
          }),
        block() {
          stage = "saving";
          const dialog = create("dialog", "rm recording-dialog");
          const message = create("p");
          message.textContent = text("installing");
          dialog.append(message);
          dialog.oncancel = (event) => event.preventDefault();
          document.body.append(dialog);
          dialog.showModal();
          return () => dialog.remove();
        },
        stopAnalysis: host.stopAnalysis,
        saveAll: host.saveAll,
        install: () => {
          stage = "installer";
          return invoke("updater_install", { offer });
        },
        resume: host.resume,
      });
      if (result === "draft" || result === "importing") problem = result;
    } catch (error) {
      console.warn("Update not installed", error);
      // A refused approval changes the state itself, so there is nothing to add.
      // TypeScript cannot see the callbacks moving `stage` on.
      const reached = stage as "approval" | "saving" | "installer";
      if (reached !== "approval")
        problem = reached === "saving" ? "saveFailed" : "installFailed";
      // Nothing was installed, so the approval must not be left standing.
      await invoke("updater_cancel").catch(() => {});
    }
    await refresh();
  }

  async function act(action: Action) {
    problem = undefined;
    render();
    const offer = state?.offer?.id;
    switch (action) {
      case "check":
      case "retry":
        return send("updater_check", { manual: true });
      case "download":
        return send("updater_download", { offer });
      case "cancel":
        return send("updater_cancel");
      case "defer":
        return send("updater_defer");
      case "release":
        try {
          await invoke("updater_view_release");
        } catch {
          problem = "openFailed";
          render();
        }
        return;
      case "install":
        if (offer !== undefined) await install(offer);
    }
  }

  automatic.onchange = () =>
    void send("updater_set_automatic", { enabled: automatic.checked });
  other.onclick = async () => {
    problem = undefined;
    try {
      if (!(await invoke<boolean>("updater_other_edition")))
        problem = state?.edition === "prod" ? "noneProd" : "noneDev";
    } catch {
      problem = "openFailed";
    }
    render();
  };

  const setPlayback = (active: boolean) =>
    void invoke("updater_set_playback", { active }).catch((error) =>
      console.warn("Updater playback state", error),
    );

  await listen<Snapshot>("updater-state", (event) => show(event.payload));
  await refresh();
  setPlayback(host.playing());
  scheduleChecks(host.idle, () => {
    // Failures are silent, and Rust refuses a check that is not due.
    void invoke("updater_check", { manual: false }).catch(() => {});
  });

  return { setPlayback, render };
}
