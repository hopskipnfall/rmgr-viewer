import { t } from "../i18n.js";
import type { ProjectNotice } from "./projectSync.js";

const HINT_KEY = "rmgr.desktopHintDismissed";

const el = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T | null;

export interface DesktopUiHandlers {
  onRescan(): void;
  onChangeFolder(): void;
}

/** Swaps the web import controls for the desktop Rescan button and library-folder row. */
export function initDesktopUi(handlers: DesktopUiHandlers): void {
  const tr = t();
  const importContainer = el("importContainer");
  if (importContainer) importContainer.hidden = true;

  const rescan = el<HTMLButtonElement>("rescanBtn");
  if (rescan) {
    rescan.hidden = false;
    rescan.textContent = tr.rescan;
    rescan.addEventListener("click", handlers.onRescan);
  }
  const row = el("libraryFolderRow");
  if (row) row.hidden = false;
  const label = el("libraryFolderLabel");
  if (label) label.textContent = tr.libraryFolderLabel;
  const change = el<HTMLButtonElement>("changeFolderBtn");
  if (change) {
    change.textContent = tr.changeFolder;
    change.addEventListener("click", handlers.onChangeFolder);
  }
  const folderBannerBtn = el<HTMLButtonElement>("libFolderBannerBtn");
  if (folderBannerBtn) {
    folderBannerBtn.textContent = tr.changeFolder;
    folderBannerBtn.addEventListener("click", handlers.onChangeFolder);
  }

  let dismissed = false;
  try {
    dismissed = localStorage.getItem(HINT_KEY) === "1";
  } catch {
    // Storage blocked: just show the hint each launch.
  }
  const hint = el("desktopHint");
  if (hint && !dismissed) {
    hint.hidden = false;
    const text = el("desktopHintText");
    if (text) text.textContent = tr.desktopHint;
    const btn = el<HTMLButtonElement>("desktopHintDismissBtn");
    if (btn) {
      btn.textContent = tr.dismiss;
      btn.addEventListener("click", () => {
        hint.hidden = true;
        try {
          localStorage.setItem(HINT_KEY, "1");
        } catch {
          // Ignore.
        }
      });
    }
  }
}

export function setLibraryFolderPath(path: string): void {
  const p = el("libraryFolderPath");
  if (p) p.textContent = path;
}

/** Shows the "Library folder not found" banner for a saved root that vanished. */
export function setFolderMissingBanner(visible: boolean): void {
  const banner = el("libFolderBanner");
  if (!banner) return;
  banner.hidden = !visible;
  const text = el("libFolderBannerText");
  if (text) text.textContent = t().libraryFolderNotFound;
}

/** Banner for project-file problems (newer schema, restored from backup, unreadable). */
export function setProjectNotice(notice: ProjectNotice | null): void {
  const banner = el("projectNotice");
  if (!banner) return;
  banner.hidden = notice === null;
  const text = el("projectNoticeText");
  if (!text || !notice) return;
  const tr = t();
  text.textContent =
    notice.kind === "newer"
      ? tr.projectNewer
      : notice.kind === "unreadable"
        ? tr.projectUnreadable
        : tr.projectRestored.replace("{n}", String(notice.backup));
}

/** Disables Rescan and Change… while a scan/import is running. */
export function setScanning(scanning: boolean): void {
  for (const id of [
    "rescanBtn",
    "changeFolderBtn",
    "libFolderBannerBtn",
    "libStaleBannerBtn",
    "upgradeLibrary",
    "clearLocalDataBtn",
  ]) {
    const btn = el<HTMLButtonElement>(id);
    if (btn) btn.disabled = scanning;
  }
}

let openErrorTimer: ReturnType<typeof setTimeout> | null = null;

/** Surfaces a parse/load error for an OS-opened `.rmgr` file on any view. */
export function showOpenFileError(message: string): void {
  const status = el("libLoadStatus");
  if (status) status.textContent = message;

  let toast = el("desktopOpenErrorToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "desktopOpenErrorToast";
    toast.setAttribute("role", "alert");
    toast.style.position = "fixed";
    toast.style.right = "16px";
    toast.style.bottom = "16px";
    toast.style.zIndex = "9999";
    toast.style.maxWidth = "420px";
    toast.style.padding = "10px 14px";
    toast.style.borderRadius = "8px";
    toast.style.background = "var(--bg-surface, #1e1e24)";
    toast.style.color = "var(--text-primary, #f5f5f5)";
    toast.style.border = "1px solid var(--border-color, #555)";
    toast.style.boxShadow = "0 4px 16px rgba(0, 0, 0, 0.35)";
    toast.style.fontSize = "13px";
    toast.style.cursor = "pointer";
    toast.addEventListener("click", () => {
      toast!.hidden = true;
    });
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.hidden = false;
  if (openErrorTimer) clearTimeout(openErrorTimer);
  openErrorTimer = setTimeout(() => {
    if (toast) toast.hidden = true;
  }, 6000);
}
