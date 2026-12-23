import { openLibraryStore, type StoredGame } from "../data/libraryStore";
import { useLibraryStorage } from "../data/libraryStorage";
import { tauriFs } from "./fsAdapter";
import { resolveRoot } from "./libraryFolder";
import { desktopRepository, lookupLibrary } from "./repository";
import { SqliteProject } from "./sqliteProject";
import {
  legacySnapshot,
  matchRecordings,
  migrationAnnotations,
  stageLibrary,
} from "./migrateLibrary";

const INTENT = "rmgr-sqlite-upgrade";

function promptPanel(title: string) {
  const box = document.createElement("dialog");
  box.className = "rm recording-dialog";
  const heading = document.createElement("h2");
  heading.textContent = title;
  const description = document.createElement("p");
  description.style.whiteSpace = "pre-line";
  const buttons = document.createElement("div");
  buttons.className = "rm-row";
  const cancel = document.createElement("button");
  cancel.className = "outline";
  cancel.textContent = "Cancel";
  const confirm = document.createElement("button");
  confirm.className = "primary";
  confirm.hidden = true;
  buttons.append(cancel, confirm);
  box.append(heading, description, buttons);
  document.body.append(box);
  box.showModal();
  const controller = new AbortController();
  const abort = () => controller.abort();
  cancel.onclick = abort;
  box.oncancel = (event) => {
    event.preventDefault();
    if (!cancel.disabled) abort();
  };
  return {
    description,
    controller,
    cancel,
    remove: () => box.remove(),
    choose(label: string) {
      confirm.hidden = false;
      confirm.textContent = label;
      return new Promise<boolean>((resolve) => {
        if (controller.signal.aborted) return resolve(false);
        controller.signal.addEventListener("abort", () => resolve(false), {
          once: true,
        });
        confirm.onclick = () => {
          confirm.hidden = true;
          resolve(true);
        };
      });
    },
  };
}

// Runs before any project writer, watcher, player or UI editor is initialized.
async function upgrade(root: string) {
  const panel = promptPanel("Upgrade this library");
  const signal = panel.controller.signal;
  try {
    panel.description.textContent = "Reading the saved project…";
    const legacy = await openLibraryStore();
    const snapshot = await legacySnapshot(
      tauriFs,
      root,
      localStorage,
      await legacy.getAll(),
    );
    const games = await matchRecordings(
      tauriFs,
      snapshot,
      signal,
      (n, total) => {
        panel.description.textContent =
          "Checking replay " + n + " of " + total + "…";
      },
    );
    const annotations = migrationAnnotations(snapshot, games);
    const verified = new Set(games.map((g) => g.contentHash));
    const held = snapshot.rows.filter(
      (g) => !verified.has(g.contentHash),
    ).length;
    panel.description.textContent =
      root +
      "\n\n" +
      games.length +
      " verified games · " +
      annotations.length +
      " personal records\n" +
      held +
      " unmatched cache entries kept in recovery only.\n\nA private backup of the old cache and settings, including other folders, will stay on this device. Future edits will be saved here. The old project file will stay as it is. Export a project to transfer your data. Replay files and analysis versions stay unchanged.";
    if (!(await panel.choose("Use SQLite"))) return null;
    panel.description.textContent = "Copying and verifying the library…";
    const id = crypto.randomUUID();
    await stageLibrary(
      desktopRepository(id),
      snapshot,
      games,
      annotations,
      signal,
      () => {
        panel.cancel.disabled = true;
        panel.description.textContent = "Finishing the upgrade…";
      },
    );
    return id;
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  } finally {
    panel.remove();
  }
}

export async function prepareDesktopStorage() {
  let requested: string | null = null;
  try {
    requested = sessionStorage.getItem(INTENT);
    sessionStorage.removeItem(INTENT);
    const state = await resolveRoot(tauriFs);
    if (!state.root) return null;
    let id = await lookupLibrary(state.root);
    if (!id && requested === state.root && state.kind === "ok")
      id = await upgrade(state.root);
    if (!id) return null;
    const repo = desktopRepository(id);
    const items = await repo.readAnnotations();
    const project = new SqliteProject(repo, items, () => {
      window.alert(
        "Could not save library changes. Check available disk space and retry before closing.",
      );
    });
    const games: StoredGame[] = await repo.store.getAll();
    useLibraryStorage(project);
    return { project, repo, root: state.root, games };
  } catch (err) {
    const panel = promptPanel("Could not open the library");
    panel.description.textContent =
      String(err) +
      "\n\nLibrary writes are paused. Check the project and available space, then retry. You can also watch a single replay. Edits in that session are temporary.";
    panel.cancel.textContent = "Watch a replay";
    const retry = await panel.choose("Retry");
    panel.remove();
    if (retry) {
      if (requested) sessionStorage.setItem(INTENT, requested);
      window.location.reload();
    }
    // A recovery session must never leak edits into the old project.
    const scratch = new Map<string, string>();
    useLibraryStorage({
      get length() {
        return scratch.size;
      },
      key: (i) => [...scratch.keys()][i] ?? null,
      getItem: (k) => scratch.get(k) ?? null,
      setItem: (k, v) => {
        scratch.set(k, v);
      },
      removeItem: (k) => {
        scratch.delete(k);
      },
    });
    return "standalone" as const;
  }
}

export function showStorageSettings(
  root: string,
  upgraded: ReturnType<typeof desktopRepository> | undefined,
  flush: () => Promise<void>,
) {
  const section = document.getElementById("libraryStorage")!;
  section.hidden = !root;
  const label = document.getElementById("storageDescription")!;
  const button = document.getElementById("upgradeLibrary") as HTMLButtonElement;
  label.textContent = upgraded
    ? "SQLite · Saved on this device. Export your project before moving to another computer."
    : "Upgrade to SQLite to keep this folder’s games and notes separate. Checking replays can take a few minutes. You can cancel before switching.";
  button.hidden = !!upgraded;
  const backup = document.getElementById("saveRecovery") as HTMLButtonElement;
  backup.hidden = !upgraded;
  if (upgraded)
    backup.onclick = async () => {
      if (
        !window.confirm(
          "This private backup includes the old cache and personal data from all previously opened folders. Save it somewhere safe?",
        )
      )
        return;
      try {
        const data = await upgraded.recovery();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([data], { type: "application/json" }),
        );
        a.download = "rmgr-before-upgrade.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } catch {
        label.textContent = "Could not read the pre-upgrade backup.";
      }
    };
  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      await flush();
      sessionStorage.setItem(INTENT, root);
      window.location.reload();
    } catch {
      button.disabled = false;
      label.textContent =
        "Could not prepare the upgrade. Check available storage.";
    }
  };
}
