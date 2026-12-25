import type { InputViewMode } from "@hopskipnfall/rmgr-analysis/detectors";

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
