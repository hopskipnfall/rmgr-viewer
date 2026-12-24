import { INDEX_ONLY } from "../data/analysisVersion";
import type { GameSummary } from "../data/gameSummary";
import type { SqliteProject } from "./sqliteProject";

export async function manageRecording(
  project: SqliteProject,
  game: GameSummary,
  analyze: () => void,
) {
  const { id, source } = game;
  const name =
    source?.meta.sourcePath ?? project.archived.get(id) ?? game.sourceName;
  const dialog = document.createElement("dialog");
  dialog.className = "rm recording-dialog";
  const archived = !source && project.archived.has(id);
  const hasStats = Object.values(game.statsByPort).some(Boolean);
  dialog.innerHTML = `<form method="dialog">
 <h2>${archived ? "Archived replay" : "Manage replay"}</h2><p></p>
 <div class="recording-actions">
 <button class="outline" value="remove">Remove from library<small>Hide this game across scans. Restore it in Settings. Leave the file untouched.</small></button>
 ${
   source
     ? `${hasStats ? `<button class="outline" value="archive">Archive replay<small>Move the file to Trash. Keep saved stats and notes in your library.</small></button>` : game.analysisVersion === INDEX_ONLY && game.ports.length === 2 ? `<button class="outline" value="analyze">Analyze this game<small>Save stats first to enable archiving.</small></button>` : ""}
 <button class="outline" value="delete">Move to Trash and remove<small>Hide this game and move its file to Trash.</small></button>
 <small>Emptying Trash frees disk space. Playback and reanalysis require the original file.</small>`
     : ""
 }
 <button value="cancel" autofocus>Cancel</button></div></form>`;
  dialog.querySelector("p")!.textContent =
    name +
    (source
      ? ""
      : " — Restore the original file to the replay folder and rescan to watch or reanalyze this game.");
  document.body.append(dialog);
  await new Promise<void>((resolve) => {
    dialog.onclose = () => resolve();
    dialog.showModal();
  });
  dialog.remove();
  switch (dialog.returnValue) {
    case "analyze":
      analyze();
      return false;
    case "remove":
      await project.setRemoved(id, name);
      return true;
    case "archive":
    case "delete":
      if (!(await project.trash(id, name, dialog.returnValue === "archive")))
        return false;
      game.source = null;
      return true;
    default:
      return false;
  }
}

export function renderRemoved(project: SqliteProject, section: HTMLElement) {
  section.hidden = !project.removed.size;
  const list = section.querySelector("details")!;
  list.replaceChildren();
  const label = document.createElement("summary");
  label.textContent = `Removed games (${project.removed.size})`;
  list.append(label);
  for (const [id, name] of project.removed) {
    const row = document.createElement("div");
    row.className = "removed-game";
    const button = document.createElement("button");
    button.className = "outline";
    button.textContent = "Restore";
    button.onclick = async () => {
      button.disabled = true;
      try {
        await project.setRemoved(id, null);
        window.location.reload();
      } catch (error) {
        window.alert(String(error));
        button.disabled = false;
      }
    };
    row.append(name, button);
    list.append(row);
  }
}
