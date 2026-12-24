import { useLibraryStorage } from "../data/libraryStorage";
import { tauriFs } from "./fsAdapter";
import { resolveRoot } from "./libraryFolder";
import { openDesktopRepository } from "./repository";
import { SqliteProject } from "./sqliteProject";

// Before folder selection and during standalone playback, never read from or
// write into the old webview library.
function useTemporaryStorage() {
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
}

export async function prepareDesktopStorage() {
  useTemporaryStorage();
  try {
    const { root } = await resolveRoot(tauriFs);
    if (!root) return null;
    const repo = await openDesktopRepository(root);
    const items = await repo.readAnnotations();
    const project = new SqliteProject(repo, items, () => {
      window.alert(
        "Could not save library changes. Check available disk space and retry before closing.",
      );
    });
    const games = await repo.store.getAll();
    useLibraryStorage(project);
    return { project, repo, root, games };
  } catch (err) {
    const box = document.createElement("dialog");
    box.className = "rm recording-dialog";
    box.innerHTML =
      '<form method="dialog"><h2>Could not open the library</h2><p></p><div class="rm-row"><button class="outline" value="watch">Watch a replay</button><button class="primary" value="retry">Retry</button></div></form>';
    box.querySelector("p")!.textContent =
      String(err) + " You can watch a single replay without saving changes.";
    document.body.append(box);
    await new Promise<void>((resolve) => {
      box.onclose = () => resolve();
      box.showModal();
    });
    box.remove();
    if (box.returnValue === "retry") window.location.reload();
    return "standalone" as const;
  }
}
