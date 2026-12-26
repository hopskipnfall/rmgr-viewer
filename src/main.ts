import { manageRecording, renderRemoved } from "./desktop/recordingActions";
import { libraryControls } from "./desktop/libraryControls";
import { AnalysisLane } from "./data/analysisLane";
import { review } from "./review/main.js";
import { initLanguage, setLanguage, t, type Language } from "./i18n.js";
import { initAppearance, renderAppearance } from "./appearance";
import {
  navigateToLibrary,
  navigateToMatch,
  navigateToMatchup,
  navigateToSearch,
  navigateToSession,
  onRoute,
  parseRoute,
  type Route,
  type SearchRouteCriteria,
} from "./router.js";
import type { PortIndex } from "@hopskipnfall/rmgr";
import {
  loadReplayFromSource,
  loadReplayFromUrl,
  type LoadedReplay,
} from "./replaySource.js";
import {
  deserializeGameSummary,
  type GameSummary,
  type DemoSummariesFile,
} from "./data/gameSummary.js";
import { DEMO_REPLAY_FILENAMES } from "./data/demoReplayFiles.js";
import { useTemporaryStorage } from "./data/libraryStorage";
import { isTauri } from "@tauri-apps/api/core";
import {
  fromBrowserFile,
  type ReplayFileSource,
} from "./data/replayFileSource.js";
import { importReplayFiles, type ImportProgress } from "./data/importer.js";
import { clearLocalData } from "./data/clearLocalData.js";
import {
  MissingFileCancelledError,
  promptForMissingFile,
} from "./library/missingFilePrompt.js";
import {
  importIntoLibrary,
  loadPersistedLibrary,
  setManualPerspective,
} from "./data/libraryPersistence.js";
import {
  buildProjectFile,
  identityOf,
  mergeProjectFile,
  parseProjectFile,
  ProjectFileError,
  serializeProjectFile,
} from "./data/projectFile.js";
import {
  openLibraryStore,
  type LibraryStore,
  type StoredGame,
} from "./data/libraryStore.js";
import { MatchViewController } from "./match/matchView.js";
import { LibraryViewController } from "./library/libraryView.js";
import { HomeSidebarController } from "./library/homeSidebar.js";
import { MatchupViewController } from "./matchup/matchupView.js";
import { PreviewController } from "./preview/previewPage.js";
import { EdgeGuardWorkshopViewController } from "./workshop/edgeGuardWorkshopView.js";
import {
  createDefaultIdentity,
  matchesAlias,
  resolvePerspectivePort,
  saveIdentity,
} from "./data/identity.js";
import { computeOverallBaseline, type DerivedRates } from "./data/aggregate.js";
import { groupGamesIntoSessions, type SessionGroup } from "./data/session.js";
import type { PlaylistClip } from "./playlist.js";
import { SearchViewController } from "./search/searchView.js";
import { searchCache } from "./search/searchCache.js";
import {
  hasVideoLink,
  loadVideoLink,
  propagateVideoLinkToSession,
  saveVideoLink,
  type VideoLinkData,
} from "./video/youtubeSync.js";
import { migrateUserDataIds } from "./data/idMigration.js";
import { loadMatchNotes, saveMatchNotes, type MatchNote } from "./notes.js";
import { loadSessionComment, saveSessionComment } from "./sessionComments.js";
import {
  getAllMatchupComments,
  saveMatchupCommentByKey,
} from "./matchupComments.js";
import {
  isTobloSfxEnabled,
  playTobloEnabledSfx,
  setTobloSfxEnabled,
} from "./sfx.js";

// DOM Elements
const libraryViewEl = document.getElementById("libraryView") as HTMLDivElement;
const homeShellEl = document.getElementById("homeShell") as HTMLDivElement;
const homeSidebarEl = document.getElementById(
  "librarySidebar",
) as HTMLDivElement;
const previewViewEl = document.getElementById("previewView") as HTMLDivElement;
const matchViewEl = document.getElementById("matchView") as HTMLDivElement;
const searchViewEl = document.getElementById("searchView") as HTMLDivElement;
const matchupViewEl = document.getElementById("matchupView") as HTMLDivElement;
const edgeGuardWorkshopViewEl = document.getElementById(
  "edgeGuardWorkshopView",
) as HTMLDivElement;
const matchFooterEl = document.getElementById("matchFooter") as HTMLElement;
const modalContainerEl = document.getElementById(
  "modalContainer",
) as HTMLDivElement;
const backToLibraryBtn = document.getElementById(
  "backToLibraryBtn",
) as HTMLButtonElement;
const twelveCbPrevMatchBtn = document.getElementById(
  "twelveCbPrevMatchBtn",
) as HTMLButtonElement;
const twelveCbNextMatchBtn = document.getElementById(
  "twelveCbNextMatchBtn",
) as HTMLButtonElement;
const sessionPrevGameBtn = document.getElementById(
  "sessionPrevGameBtn",
) as HTMLButtonElement | null;
const sessionNextGameBtn = document.getElementById(
  "sessionNextGameBtn",
) as HTMLButtonElement | null;
const clearLocalDataBtn = document.getElementById(
  "clearLocalDataBtn",
) as HTMLButtonElement;
const exportProjectBtn = document.getElementById(
  "exportProjectBtn",
) as HTMLButtonElement | null;
const importProjectBtn = document.getElementById(
  "importProjectBtn",
) as HTMLButtonElement | null;
const importProjectInput = document.getElementById(
  "importProjectInput",
) as HTMLInputElement | null;
const projectFileStatus = document.getElementById(
  "projectFileStatus",
) as HTMLElement | null;
const publicViewer = import.meta.env.PROD && !isTauri();
const filePicker = document.getElementById("filePicker") as HTMLInputElement;
const folderPicker = document.getElementById(
  "folderPicker",
) as HTMLInputElement;
const appLoadingScreen = document.getElementById(
  "appLoadingScreen",
) as HTMLDivElement;
const appLoadingProgressBar = document.getElementById(
  "appLoadingProgressBar",
) as HTMLDivElement;
const appLoadingText = document.getElementById(
  "appLoadingText",
) as HTMLDivElement;
const langSelect = document.getElementById("langSelect") as HTMLSelectElement;
const appTitleBtn = document.getElementById("appTitleBtn") as HTMLButtonElement;
const aboutModal = document.getElementById("aboutModal") as HTMLDivElement;
const aboutModalTitle = document.getElementById(
  "aboutModalTitle",
) as HTMLHeadingElement;
const aboutModalDesc = document.getElementById(
  "aboutModalDesc",
) as HTMLParagraphElement;
const aboutAuthorLabel = document.getElementById(
  "aboutAuthorLabel",
) as HTMLSpanElement;
const aboutAuthorLink = document.getElementById(
  "aboutAuthorLink",
) as HTMLAnchorElement;
const aboutGithubLabel = document.getElementById(
  "aboutGithubLabel",
) as HTMLSpanElement;
const aboutModalCloseBtn = document.getElementById(
  "aboutModalCloseBtn",
) as HTMLButtonElement;
const aboutModalFooterCloseBtn = document.getElementById(
  "aboutModalFooterCloseBtn",
) as HTMLButtonElement;
const aboutModalBackdrop = document.getElementById(
  "aboutModalBackdrop",
) as HTMLDivElement;
const aboutTobloSfxCheckbox = document.getElementById(
  "aboutTobloSfxCheckbox",
) as HTMLInputElement;
const aboutTobloSfxLabel = document.getElementById(
  "aboutTobloSfxLabel",
) as HTMLLabelElement;

// Shortcuts modal elements
const shortcutsModal = document.getElementById(
  "shortcutsModal",
) as HTMLDivElement;
const shortcutsModalTitle = document.getElementById(
  "shortcutsModalTitle",
) as HTMLHeadingElement;
const shortcutsModalCloseBtn = document.getElementById(
  "shortcutsModalCloseBtn",
) as HTMLButtonElement;
const shortcutsModalFooterCloseBtn = document.getElementById(
  "shortcutsModalFooterCloseBtn",
) as HTMLButtonElement;
const shortcutsModalBackdrop = document.getElementById(
  "shortcutsModalBackdrop",
) as HTMLDivElement;
const shortcutsPlaybackHeader = document.getElementById(
  "shortcutsPlaybackHeader",
) as HTMLDivElement;
const shortcutsPlayPause = document.getElementById(
  "shortcutsPlayPause",
) as HTMLSpanElement;
const shortcutsJumpBackward = document.getElementById(
  "shortcutsJumpBackward",
) as HTMLSpanElement;
const shortcutsJumpForward = document.getElementById(
  "shortcutsJumpForward",
) as HTMLSpanElement;
const shortcutsStepBackward = document.getElementById(
  "shortcutsStepBackward",
) as HTMLSpanElement;
const shortcutsStepForward = document.getElementById(
  "shortcutsStepForward",
) as HTMLSpanElement;
const shortcutsToggleSidebars = document.getElementById(
  "shortcutsToggleSidebars",
) as HTMLSpanElement;
const shortcutsGeneralHeader = document.getElementById(
  "shortcutsGeneralHeader",
) as HTMLDivElement;
const shortcutsHelp = document.getElementById(
  "shortcutsHelp",
) as HTMLSpanElement;
const shortcutsClose = document.getElementById(
  "shortcutsClose",
) as HTMLSpanElement;

// Controllers
let matchController: MatchViewController;
let libraryController: LibraryViewController;
let homeSidebarController: HomeSidebarController;
let previewController: PreviewController;
let searchController: SearchViewController;
let matchupController: MatchupViewController;
let edgeGuardWorkshopController: EdgeGuardWorkshopViewController;

const DEMO_REPLAY_URLS = DEMO_REPLAY_FILENAMES.map(
  (filename) => `${import.meta.env.BASE_URL}replays/${filename}`,
);

/**
 * Precomputed `GameSummary` data for the bundled demo replays (see
 * `scripts/generateDemoSummaries.ts`), so startup only needs one small JSON
 * fetch instead of downloading and parsing every demo `.rmgr` file. The
 * full `Replay` (frame-by-frame data) for a given demo game is only
 * fetched+parsed lazily, when the user opens that game (§4 below).
 */
const DEMO_SUMMARIES_URL = `${import.meta.env.BASE_URL}replays/demo-summaries.json`;

function updateHeaderTranslations(): void {
  const tr = t();
  backToLibraryBtn.textContent = tr.backToLibrary;
  const navLibraryLink = document.getElementById("navLibraryLink");
  const navSearchLink = document.getElementById("navSearchLink");
  if (navLibraryLink)
    navLibraryLink.textContent = publicViewer ? "Replay viewer" : tr.navLibrary;
  if (navSearchLink) navSearchLink.textContent = tr.navSearch;
  renderStaleBanner();
  if (!clearLocalDataBtn.dataset.sqlite)
    clearLocalDataBtn.textContent = tr.clearLocalData;
  if (exportProjectBtn) exportProjectBtn.textContent = tr.exportProject;
  if (importProjectBtn) importProjectBtn.textContent = tr.importProject;
  // About modal labels
  aboutModalTitle.textContent = tr.aboutTitle;
  aboutModalDesc.textContent = tr.aboutDescription;
  aboutAuthorLabel.textContent = tr.authorLabel;
  aboutAuthorLink.textContent = tr.authorName;
  aboutGithubLabel.textContent = tr.githubLabel;
  aboutTobloSfxLabel.textContent = tr.tobloSfxLabel;
  aboutModalFooterCloseBtn.textContent = tr.close;

  // Shortcuts modal labels
  shortcutsModalTitle.textContent = tr.shortcutsTitle;
  shortcutsPlaybackHeader.textContent = tr.shortcutsPlaybackHeader;
  shortcutsPlayPause.textContent = tr.shortcutsPlayPause;
  shortcutsJumpBackward.textContent = tr.shortcutsJumpBackward;
  shortcutsJumpForward.textContent = tr.shortcutsJumpForward;
  shortcutsStepBackward.textContent = tr.shortcutsStepBackward;
  shortcutsStepForward.textContent = tr.shortcutsStepForward;
  shortcutsToggleSidebars.textContent = tr.shortcutsToggleSidebars;
  shortcutsGeneralHeader.textContent = tr.shortcutsGeneralHeader;
  shortcutsHelp.textContent = tr.shortcutsHelp;
  shortcutsClose.textContent = tr.shortcutsClose;
  shortcutsModalFooterCloseBtn.textContent = tr.close;

  renderAppearance();
}

function applyLanguage(lang: Language): void {
  setLanguage(lang);
  updateHeaderTranslations();
  if (langSelect.value !== lang) {
    langSelect.value = lang;
  }
  updates?.render();
  libraryController?.updateTranslations();
  homeSidebarController?.updateTranslations();
  matchController?.updateStaticTranslations();
  rerenderMatchupIfActive();
}

function rerenderMatchupIfActive(): void {
  if (!currentMatchupRoute) return;
  matchupController.render(
    currentMatchupRoute.myChar,
    currentMatchupRoute.oppChar,
    libraryController.getSummaries(),
    libraryController.getIdentity(),
  );
}

/** IndexedDB-backed cache of every imported game's summary. Null when IndexedDB is unavailable. */
let libraryStore: LibraryStore | null = null;
const analysis = new AnalysisLane();
/** Cached games from an older ANALYSIS_VERSION - kept out of the library until re-imported. */
let staleEntries: StoredGame[] = [];
/**
 * True after a folder import that left stale entries behind: none of the
 * files just imported matched them, so re-importing that folder won't help.
 */
let staleMissingFromImport = false;

/** Set on desktop once the library folder is initialised (see startDesktopLibrary). */
let desktopLibrary: {
  rescan(): Promise<void>;
  refresh(): void;
  analyze(game: GameSummary): void;
  /** True while scanning, indexing or analyzing. */
  busy(): boolean;
  /** Resolves when the work under way has ended. */
  settle(): Promise<unknown>;
} | null = null;
/** Desktop only, and absent from the website's build. */
let updates: Awaited<
  ReturnType<typeof import("./desktop/updates/panel").startUpdates>
> | null = null;
/** A project import saves in steps, then reloads. */
let importingProject = false;
/** Desktop SQLite project (notes, comments, identity, perspectives). Null on web. */
let desktopProject: import("./desktop/sqliteProject").SqliteProject | null =
  null;

/** Notified after every import completes (see promptForMissingFile). */
const importFinishedListeners = new Set<() => void>();

function renderStaleBanner(): void {
  const count = isTauri() ? 0 : staleEntries.length;
  const bannerEl = document.getElementById("libStaleBanner");
  const bannerText = document.getElementById("libStaleBannerText");
  const bannerBtn = document.getElementById("libStaleBannerBtn");
  if (!bannerEl) return;
  bannerEl.hidden = count === 0;
  if (count === 0) return;
  const tr = t();
  if (bannerText)
    bannerText.textContent = staleMissingFromImport
      ? tr.staleBannerNotInFolder(count)
      : tr.staleBanner(count);
  if (bannerBtn) bannerBtn.textContent = tr.reimportFolder;
}

/**
 * Adds freshly imported games to the library. A game already listed (e.g.
 * loaded from the cache after a refresh) is updated in place instead - it
 * gets its source for this session, plus any recomputed stats.
 */
function attachImportedSummaries(imported: GameSummary[]): void {
  const added: GameSummary[] = [];
  const indexed = new Map(
    libraryController.getSummaries().map((g) => [g.id, g]),
  );
  for (const summary of imported) {
    if (desktopProject?.removed.has(summary.id)) continue;
    const existing = indexed.get(summary.id);
    if (existing && !existing.isBundledSample) {
      Object.assign(existing, summary);
    } else {
      added.push(summary);
    }
  }
  if (added.length > 0) {
    libraryController.addSummaries(added);
    homeSidebarController.setData(
      libraryController.getSummaries(),
      libraryController.getIdentity(),
    );
  } else {
    libraryController.render();
  }
}

/**
 * The game the missing-file prompt is waiting on. While set, a picked
 * file/folder is searched for just that game instead of being imported
 * wholesale - parsing a whole folder in the background makes playback of
 * the game being opened stutter.
 */
let missingFileTarget: GameSummary | null = null;

/**
 * Imports only the file(s) in `files` that could be `target`: the cached
 * entry's own path/size/mtime first (fast path, no parsing), otherwise
 * files with the same byte size (a renamed or moved copy). Anything else
 * in the selection is ignored.
 */
async function importMissingFileTarget(
  files: ReplayFileSource[],
  target: GameSummary,
): Promise<void> {
  const all = files.filter((f) => f.name.toLowerCase().endsWith(".rmgr"));
  const entry = libraryStore
    ? (await libraryStore.getAll()).find((e) => e.id === target.id)
    : undefined;
  let candidates: ReplayFileSource[];
  if (entry) {
    const exact = all.filter((f) => {
      const m = f.meta;
      return (
        m.sourcePath === entry.sourcePath &&
        m.size === entry.size &&
        m.lastModified === entry.lastModified
      );
    });
    candidates =
      exact.length > 0 ? exact : all.filter((f) => f.meta.size === entry.size);
  } else {
    candidates = all.filter((f) => f.name === target.sourceName);
  }
  if (candidates.length === 0) {
    // Nothing plausible: let the prompt report "that isn't the file".
    for (const listener of [...importFinishedListeners]) listener();
    return;
  }
  await handleImport(candidates, true);
}

let openRequest = 0;
async function openSingleReplay(files: ReplayFileSource[]) {
  const generation = ++openRequest;
  const report = (text: string) => {
    if (publicViewer && currentMatchSummary) window.alert(text);
    else review.imported(text);
  };
  if (files.length !== 1 || !files[0]!.name.toLowerCase().endsWith(".rmgr")) {
    report("Choose one .rmgr file at a time.");
    return;
  }
  const { games, errors } = await importReplayFiles(
    files,
    undefined,
    undefined,
    true,
  );
  if (generation !== openRequest) return;
  const summary = games[0]?.summary;
  if (!summary) {
    report(errors[0]?.error ?? "Could not open replay.");
    return;
  }
  const existing = libraryController.getSummaryById(summary.id);
  if (existing) existing.source = summary.source;
  else {
    if (publicViewer) {
      standaloneSummaries.clear();
      if (currentMatchSummary?.id !== summary.id) useTemporaryStorage();
      review.imported("");
    }
    standaloneSummaries.set(summary.id, summary);
  }
  if (publicViewer && currentMatchSummary?.id === summary.id)
    await handleRouteChange(parseRoute(location.hash));
  else navigateToMatch(summary.id);
}

function handlePickedFiles(files: ReplayFileSource[]): void {
  if (publicViewer) {
    void openSingleReplay(files);
    return;
  }
  const target = missingFileTarget;
  if (target && !target.source) {
    void importMissingFileTarget(files, target);
  } else {
    void handleImport(files);
  }
}

/** Returns failure count (1 if the whole import threw), attached summaries, and per-file errors. */
async function handleImport(
  files: ReplayFileSource[],
  foreground = false,
  mode: "index" | "analyze" = isTauri() ? "index" : "analyze",
  batch = analysis.batch(),
): Promise<{
  failures: number;
  summaries: GameSummary[];
  errors: import("./data/importer.js").ImportError[];
}> {
  if (!files || files.length === 0) {
    return { failures: 0, summaries: [], errors: [] };
  }
  const background = !foreground && typeof Worker !== "undefined";
  if (isTauri() && !foreground && !background)
    throw new Error("Worker unavailable. Restart to index your folder.");
  let failures: number;
  let summaries: GameSummary[] = [];
  let errors: import("./data/importer.js").ImportError[];

  // Elements are static markup in index.html's #homeShell/#librarySidebar
  // (Task 4 moved this out of LibraryViewController's dynamically-rendered
  // template).
  const libStatusEl = document.getElementById(
    "libLoadStatus",
  ) as HTMLSpanElement | null;
  const libProgressWrap = document.getElementById(
    "libImportProgressWrap",
  ) as HTMLDivElement | null;
  const libProgressBar = document.getElementById(
    "libImportProgressBar",
  ) as HTMLDivElement | null;
  const libProgressText = document.getElementById(
    "libImportProgressText",
  ) as HTMLSpanElement | null;

  if (libStatusEl) libStatusEl.textContent = "";
  if (libProgressWrap) libProgressWrap.hidden = false;
  const tr = t();

  const onProgress = (progress: ImportProgress): void => {
    const pct =
      progress.total > 0
        ? Math.round((progress.loaded / progress.total) * 100)
        : 0;
    review.importProgress(
      progress.loaded,
      progress.total,
      mode === "index" ? "Indexing" : "Analyzing",
    );
    if (libProgressBar)
      libProgressBar.style.setProperty("--progress-pct", `${pct}%`);
    if (libProgressText)
      libProgressText.textContent = tr.importingProgress(
        progress.loaded,
        progress.total,
      );
  };

  try {
    let errorCount: number;
    let duplicateCount = 0;
    if (libraryStore) {
      const result = await importIntoLibrary(
        libraryStore,
        files,
        onProgress,
        // Surfaces already-cached games (e.g. the one the missing-file
        // prompt is waiting on) the moment they're recognized, rather than
        // making that prompt block on parsing the rest of a large folder's
        // genuinely-new files. Harmless to attach again once the full
        // result comes back below - Object.assign onto the same summary
        // twice is a no-op the second time.
        (fastMatched) => {
          if (fastMatched.length > 0) {
            attachImportedSummaries([...fastMatched]);
            for (const listener of [...importFinishedListeners]) listener();
          }
        },
        background
          ? {
              work: batch,
              publish: (batch, added) => {
                migrateUserDataIds(added);
                attachImportedSummaries(batch);
                review.updated();
                for (const listener of [...importFinishedListeners]) listener();
              },
            }
          : undefined,
        mode,
      );
      migrateUserDataIds(result.newIds);
      const replaced = new Set(
        result.newIds.flatMap((e) => (e.previousId ? [e.previousId] : [])),
      );
      if (replaced.size)
        libraryController.setSummaries(
          libraryController.getSummaries().filter((g) => !replaced.has(g.id)),
        );
      staleEntries = result.staleEntries;
      staleMissingFromImport = staleEntries.length > 0;
      summaries = result.summaries;
      errors = result.errors;
      errorCount = result.errors.length;
      duplicateCount = result.duplicateCount;
    } else {
      // No IndexedDB (e.g. a locked-down private window): session-only, as before.
      const result = await importReplayFiles(
        files,
        onProgress,
        background ? batch : undefined,
        mode === "index",
      );
      summaries = result.games.map((g) => g.summary);
      errors = result.errors;
      errorCount = result.errors.length;
    }

    if (background) await analysis.ready();
    attachImportedSummaries(summaries);
    renderStaleBanner();
    failures = errorCount;

    const messages: string[] = [];
    if (errorCount > 0) {
      messages.push(`Skipped ${errorCount} file(s) with errors.`);
    }
    if (duplicateCount > 0) {
      messages.push(tr.importDuplicatesSkipped(duplicateCount));
    }
    if (libStatusEl) libStatusEl.textContent = messages.join(" ");
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    failures = 1;
    errors = [
      {
        fileName: files[0]?.name ?? "replay",
        error: (err as Error).message || String(err),
      },
    ];
    if (libStatusEl)
      libStatusEl.textContent = `Import failed: ${(err as Error).message}`;
  } finally {
    for (const listener of [...importFinishedListeners]) listener();
    review.imported(libStatusEl?.textContent ?? "");
    // A search only covers games loaded this session - refresh it so the
    // newly imported games are included.
    if (!searchViewEl.hidden) {
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
    setTimeout(() => {
      if (libProgressWrap) libProgressWrap.hidden = true;
    }, 1500);
  }
  return { failures, summaries, errors };
}

/**
 * Session-only summaries for OS-opened `.rmgr` files outside the desktop
 * library folder that don't match an existing library game by ID.
 */
const standaloneSummaries = new Map<string, GameSummary>();

let currentMatchSummary: GameSummary | null = null;
let currentMatchupRoute: { myChar: number; oppChar: number } | null = null;

function refreshCurrentMatchSessionSummaries(): void {
  if (!currentMatchSummary || matchViewEl.hidden) return;
  const librarySummary = libraryController.getSummaryById(
    currentMatchSummary.id,
  );
  if (!librarySummary) {
    matchController.setSessionSummaries([currentMatchSummary]);
    return;
  }
  const identity = libraryController.getIdentity();
  const allSummaries = libraryController.getSummaries();
  const ownSession = groupGamesIntoSessions(allSummaries, identity).find(
    (session) => session.games.some((g) => g.id === librarySummary.id),
  );
  matchController.setSessionSummaries(
    ownSession ? [...ownSession.games] : allSummaries,
  );
}

function computeMatchupBaselineForPort(
  summary: GameSummary,
  port: PortIndex,
): DerivedRates | null {
  if (summary.ports.length !== 2) return null;
  const currentIdentity = libraryController.getIdentity();
  if (currentIdentity.aliases.size === 0) {
    return null;
  }

  const targetPort = summary.ports.find((p) => p.port === port);
  if (!targetPort) return null;

  const resolvedYouPort = resolvePerspectivePort(summary, currentIdentity);
  const name = targetPort.playerName?.trim() ?? "";
  const isYou =
    matchesAlias(name, currentIdentity) ||
    (resolvedYouPort !== null && resolvedYouPort === port);

  if (isYou) {
    return computeOverallBaseline(
      libraryController.getSummaries(),
      currentIdentity,
    );
  }

  // When looking from the opponent's perspective, do not show diffs from anyone's average stats
  return null;
}

/** Loads the actual `.rmgr` data for a `GameSummary` - from its bundled file reference, its URL, or (for the very first library-load fallback) the first demo file. Shared by route navigation and by anything that needs a game's full frame data, like a playlist. */
async function loadReplayForSummary(
  summary: GameSummary,
): Promise<LoadedReplay> {
  if (summary.source) {
    try {
      return await loadReplayFromSource(summary.source);
    } catch (err) {
      // On desktop a vanished file falls through to the "not in your library folder" prompt.
      if (!desktopLibrary) throw err;
      summary.source = null;
    }
  } else if (summary.url) {
    return loadReplayFromUrl(summary.url);
  }
  // Loaded from the persistent cache, but its file isn't imported this session.
  // On a refresh of #/match/<id> this runs inside the first route, while the
  // app loading screen is still up - drop it, or it would cover the prompt.
  appLoadingScreen.hidden = true;
  // No playback is possible until the scan can reattach this file. Restore
  // the gate only if the user is still in the same player after the prompt.
  const generation = routeGeneration;
  if (playerRoute) analysis.setPlayback(false);
  const loaded = await promptForMissingFile({
    modalContainer: modalContainerEl,
    summary,
    pickFile: () => {
      missingFileTarget = summary;
      filePicker.click();
    },
    pickFolder: () => {
      missingFileTarget = summary;
      folderPicker.click();
    },
    desktopRescan: desktopLibrary
      ? () => void desktopLibrary?.rescan()
      : undefined,
    onImportFinished: (listener) => {
      importFinishedListeners.add(listener);
      return () => {
        importFinishedListeners.delete(listener);
        if (missingFileTarget === summary) missingFileTarget = null;
      };
    },
  }).finally(() => {
    if (generation === routeGeneration && playerRoute)
      analysis.setPlayback(true);
  });
  if (!loaded || !summary.source) throw new MissingFileCancelledError();
  return loadReplayFromSource(summary.source);
}

/** A playlist queued by e.g. the search view's "play this clip" action, consumed once handleRouteChange() finishes loading its starting clip's game. */
let pendingPlaylistClips: PlaylistClip[] | null = null;
let pendingPlaylistStartIndex = 0;

/**
 * Queues a playlist and navigates to its starting clip's game -
 * handleRouteChange() picks up `pendingPlaylistClips` once that game
 * finishes loading and hands it (plus `startIndex`) to the match view.
 */
function playPlaylistClips(clips: PlaylistClip[], startIndex: number): void {
  if (clips.length === 0) return;
  pendingPlaylistClips = clips;
  pendingPlaylistStartIndex = startIndex;
  navigateToMatch(clips[startIndex]!.gameId);
}

/**
 * The library's "Failed Edge Guards" session button: jumps to the search
 * view, prepopulated to this session and "failure" (i.e. an edge-guard
 * attempt that did NOT kill), for whichever player the current identity
 * resolves to in this session's first game - a representative choice, not
 * a guarantee every game in the session used the exact same display name.
 */
function handleShowFailedEdgeGuards(session: SessionGroup): void {
  const identity = libraryController.getIdentity();
  const firstGame = session.games[0];
  let playerName: string | null = null;
  if (firstGame) {
    const yourPort =
      firstGame.manualPerspectivePort ??
      resolvePerspectivePort(firstGame, identity);
    playerName =
      firstGame.ports.find((p) => p.port === yourPort)?.playerName ?? null;
  }
  navigateToSearch({
    type: "edgeGuards",
    victimName: null,
    minAttacks: null,
    killed: null,
    allowGaps: false,
    result: "failure",
    sessionId: session.id,
    playerName,
    playerCharacterId: null,
    opponentCharacterId: null,
    jumpCount: null,
    startingAreaBox: null,
  });
}

/**
 * Bumped on every handleRouteChange() call and captured locally by each
 * invocation - after its one async gap (loading the replay), a call checks
 * this is still its own generation before touching the match view. Without
 * this, clicking a second playlist clip (or any match) while an earlier
 * one is still loading lets whichever load finishes LAST win, regardless
 * of which the user actually clicked last - the earlier, now-stale load
 * would flash its own clip on screen before the real one takes over.
 */
let routeGeneration = 0;
let playerRoute = false;

/** Highlights the header nav entry matching the route being shown. */
function setCurrentNavLink(id: string, isCurrent: boolean): void {
  const el = document.getElementById(id);
  if (!el) return;
  if (isCurrent) el.setAttribute("aria-current", "page");
  else el.removeAttribute("aria-current");
}

/**
 * What the header's Search link opens: combos in the most recent session.
 * Scoped deliberately - an unscoped search has to load and re-analyze every
 * replay in the library before showing anything.
 */
function defaultSearchCriteria(): SearchRouteCriteria {
  const sessions = groupGamesIntoSessions(
    libraryController.getSummaries(),
    libraryController.getIdentity(),
    "newest",
  );
  return {
    type: "combos",
    victimName: null,
    minAttacks: null,
    killed: null,
    allowGaps: false,
    result: null,
    sessionId: sessions[0]?.id ?? null,
    playerName: null,
    playerCharacterId: null,
    opponentCharacterId: null,
    jumpCount: null,
    startingAreaBox: null,
  };
}

async function handleRouteChange(route: Route): Promise<void> {
  if (publicViewer && route.view !== "preview" && route.view !== "match") {
    if (location.hash && location.hash !== "#/")
      window.history.replaceState(null, "", "#/");
    route = { view: "library" };
  }
  const myRouteGeneration = ++routeGeneration;
  // Suspend imports for the entire player visit, including pauses, seeks and
  // playlist transitions. A missing file still needs a chance to reconnect.
  if (route.view !== "search") searchController.cancelSearch();
  if (route.view !== "edgeGuardWorkshop")
    edgeGuardWorkshopController.deactivate();
  playerRoute =
    route.view === "match" ||
    route.view === "edgeGuardWorkshop" ||
    route.view === "preview";
  analysis.setPlayback(playerRoute);
  updates?.setPlayback(playerRoute);
  const inLibrary = route.view === "library" || route.view === "session";
  const reviewing = inLibrary && location.hash !== "#/settings";
  review.visible(reviewing, route.view === "session" ? route.id : undefined);
  document.body.classList.toggle(
    "rm-settings",
    route.view === "library" && !reviewing,
  );
  setCurrentNavLink("navProgressLink", location.hash === "#/progress");
  setCurrentNavLink("navSettingsLink", location.hash === "#/settings");
  setCurrentNavLink(
    "navLibraryLink",
    reviewing && location.hash !== "#/progress",
  );
  setCurrentNavLink("navSearchLink", route.view === "search");
  if (inLibrary) {
    currentMatchSummary = null;
    currentMatchupRoute = null;
    // Show Library View
    matchController.deactivate();
    previewController?.deactivate();
    matchViewEl.hidden = true;
    matchFooterEl.hidden = true;
    previewViewEl.hidden = true;
    searchViewEl.hidden = true;
    matchupViewEl.hidden = true;
    edgeGuardWorkshopViewEl.hidden = true;
    backToLibraryBtn.hidden = true;

    homeShellEl.hidden = reviewing;
    libraryViewEl.hidden = true;
    homeSidebarController.setSelectedSessionId(null);
    libraryController.render();
  } else if (route.view === "preview") {
    currentMatchSummary = null;
    currentMatchupRoute = null;
    // Show Preview View
    matchController.deactivate();
    matchViewEl.hidden = true;
    matchFooterEl.hidden = true;
    libraryViewEl.hidden = true;
    searchViewEl.hidden = true;
    matchupViewEl.hidden = true;
    edgeGuardWorkshopViewEl.hidden = true;
    // The header nav's Library link covers this; keeping both showed two
    // Library buttons side by side.
    backToLibraryBtn.hidden = true;
    homeShellEl.hidden = true;

    previewController.activate(route.section, {
      id: route.id,
      sub: route.sub,
    });
  } else if (route.view === "search") {
    currentMatchSummary = null;
    currentMatchupRoute = null;
    // Show Search View
    matchController.deactivate();
    previewController?.deactivate();
    matchViewEl.hidden = true;
    matchFooterEl.hidden = true;
    previewViewEl.hidden = true;
    libraryViewEl.hidden = true;
    matchupViewEl.hidden = true;
    edgeGuardWorkshopViewEl.hidden = true;
    // The header nav's Library link covers this; keeping both showed two
    // Library buttons side by side.
    backToLibraryBtn.hidden = true;
    homeShellEl.hidden = true;

    searchViewEl.hidden = false;
    searchController.setData(
      libraryController.getSummaries(),
      libraryController.getIdentity(),
    );
    searchController.setCriteria({
      type: route.type,
      victimName: route.victimName,
      minAttacks: route.minAttacks,
      killed: route.killed,
      allowGaps: route.allowGaps,
      result: route.result,
      sessionId: route.sessionId,
      playerName: route.playerName,
      playerCharacterId: route.playerCharacterId,
      opponentCharacterId: route.opponentCharacterId,
      jumpCount: route.jumpCount,
      startingAreaBox: route.startingAreaBox,
    });
  } else if (route.view === "match") {
    // Show Match View
    currentMatchupRoute = null;
    const librarySummary = libraryController.getSummaryById(route.id);
    const summary = librarySummary ?? standaloneSummaries.get(route.id);
    if (!summary) {
      // Game not found (e.g. reload or invalid ID) — gracefully fallback to library (§6.1)
      navigateToLibrary();
      return;
    }
    currentMatchSummary = summary;

    previewController?.deactivate();
    previewViewEl.hidden = true;
    libraryViewEl.hidden = true;
    searchViewEl.hidden = true;
    matchupViewEl.hidden = true;
    edgeGuardWorkshopViewEl.hidden = true;
    matchViewEl.hidden = false;
    matchFooterEl.hidden = false;
    // The header nav's Library link covers this; keeping both showed two
    // Library buttons side by side.
    backToLibraryBtn.hidden = true;
    homeShellEl.hidden = true;

    try {
      const loaded = await loadReplayForSummary(summary);
      if (myRouteGeneration !== routeGeneration) return; // a newer navigation superseded this one

      analysis.setPlayback(true);
      const identity = libraryController.getIdentity();
      const perspectivePort =
        summary.manualPerspectivePort ??
        resolvePerspectivePort(summary, identity);

      const initialPort: PortIndex =
        perspectivePort !== null
          ? perspectivePort
          : (summary.ports[0]?.port ?? 0);

      const matchupBaseline = computeMatchupBaselineForPort(
        summary,
        initialPort,
      );

      matchController.setIdentity(identity);
      matchController.setCurrentReplayId(summary.id);
      if (librarySummary) {
        // Scope to just this game's own session cluster, not the whole
        // library - propagateVideoLinkToSession's realtime check requires
        // every consecutive pair in the list it's given to look continuous,
        // and unrelated sessions recorded on other days (with their own
        // internal timing quirks) can make that check fail for the entire
        // set, silently falling back to giving every game an identical
        // offset instead of one relative to this session's own timestamps.
        const allSummaries = libraryController.getSummaries();
        const ownSession = groupGamesIntoSessions(allSummaries, identity).find(
          (session) => session.games.some((g) => g.id === summary.id),
        );
        matchController.setSessionSummaries(
          ownSession ? [...ownSession.games] : allSummaries,
        );
      } else {
        matchController.setSessionSummaries([summary]);
      }
      matchController.loadMatch(loaded, initialPort, matchupBaseline);
      matchController.activate();

      // Every normal navigation into a match starts outside any playlist -
      // clear whatever the previous match view left behind (its bar
      // otherwise kept showing after leaving a playlist and opening an
      // unrelated game). Immediately re-armed below if this navigation is
      // actually itself a playlist's starting clip.
      matchController.exitPlaylist();
      review.watch(
        summary,
        pendingPlaylistClips?.[pendingPlaylistStartIndex]?.gameId ===
          summary.id,
      );

      // Pick up a playlist queued by playPlaylistClips() once its starting
      // clip's game finishes loading here - only if this navigation is
      // actually that clip's game, not some unrelated navigation that
      // happened to occur while it was pending.
      if (
        pendingPlaylistClips &&
        pendingPlaylistClips[pendingPlaylistStartIndex]?.gameId === summary.id
      ) {
        matchController.startPlaylist(
          pendingPlaylistClips,
          async (gameId) => {
            const clipSummary = libraryController.getSummaryById(gameId);
            return clipSummary ? loadReplayForSummary(clipSummary) : null;
          },
          pendingPlaylistStartIndex,
        );
        pendingPlaylistClips = null;
      }
    } catch (err) {
      if (err instanceof MissingFileCancelledError) {
        navigateToLibrary();
        return;
      }
      console.error("Failed to load match:", err);
      navigateToLibrary();
    }
  } else if (route.view === "matchup") {
    currentMatchSummary = null;
    currentMatchupRoute = { myChar: route.myChar, oppChar: route.oppChar };
    // Show Matchup View
    matchController.deactivate();
    previewController?.deactivate();
    matchViewEl.hidden = true;
    matchFooterEl.hidden = true;
    previewViewEl.hidden = true;
    libraryViewEl.hidden = true;
    searchViewEl.hidden = true;
    // The header nav's Library link covers this; keeping both showed two
    // Library buttons side by side.
    backToLibraryBtn.hidden = true;
    homeShellEl.hidden = true;

    edgeGuardWorkshopViewEl.hidden = true;
    matchupViewEl.hidden = false;
    matchupController.render(
      route.myChar,
      route.oppChar,
      libraryController.getSummaries(),
      libraryController.getIdentity(),
    );
  } else if (route.view === "edgeGuardWorkshop") {
    currentMatchSummary = null;
    currentMatchupRoute = null;
    // Show Edge Guard Workshop View
    matchController.deactivate();
    previewController?.deactivate();
    matchViewEl.hidden = true;
    matchFooterEl.hidden = true;
    previewViewEl.hidden = true;
    libraryViewEl.hidden = true;
    searchViewEl.hidden = true;
    matchupViewEl.hidden = true;
    backToLibraryBtn.hidden = true;
    homeShellEl.hidden = true;

    edgeGuardWorkshopViewEl.hidden = false;
    edgeGuardWorkshopController.render(
      route.myChar,
      route.oppChar,
      libraryController.getSummaries(),
      libraryController.getIdentity(),
      route.filters,
    );
  }
}

/**
 * Desktop only: wire OS file-open events, resolve the library folder, scan it,
 * and watch it. Plugin code is dynamic-imported so it never enters the web
 * bundle's initial chunk.
 *
 * Resolves once any initial OS-opened `.rmgr` file has been prepared and
 * navigated to (or immediately on a normal launch), while the full library
 * folder scan and watcher continue in the background.
 */
type DesktopStorage = Awaited<
  ReturnType<typeof import("./desktop/desktopStorage").prepareDesktopStorage>
>;
async function startDesktopLibrary(
  mounted: Exclude<DesktopStorage, "standalone">,
): Promise<void> {
  const [folder, adapter, ui, opened] = await Promise.all([
    import("./desktop/libraryFolder.js"),
    import("./desktop/fsAdapter.js"),
    import("./desktop/desktopUi.js"),
    import("./desktop/openedFiles.js"),
  ]);
  const fs = adapter.tauriFs;
  const sync = mounted?.project ?? null;
  desktopProject = sync;
  if (sync) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().onCloseRequested(async (event) => {
      try {
        await sync.flush();
      } catch {
        event.preventDefault();
        window.alert(
          "Changes are still unsaved. Check available disk space and try closing again.",
        );
      }
    });
  }

  /** Re-applies the project's hand-set perspectives (keyed by content hash) to cached games. */
  const applyPerspectives = async (): Promise<void> => {
    if (!sync) return;
    for (const { id, port } of await sync.applyPerspectives()) {
      const summary = libraryController.getSummaryById(id);
      if (summary) summary.manualPerspectivePort = port;
    }
    libraryController.render();
  };
  let stopWatcher: (() => void) | null = null;
  let currentLibraryRoot: string | null = null;

  const prepareRoot = async (): Promise<
    import("./desktop/libraryFolder.js").RootState
  > => {
    stopWatcher?.();
    stopWatcher = null;
    const state = await folder.resolveRoot(fs);
    if (state.root !== (mounted?.root ?? ""))
      throw new Error("Library folder changed. Reopen the app.");
    ui.setLibraryFolderPath(state.root);
    document.getElementById("studyRoot")!.textContent = state.root;
    ui.setFolderMissingBanner(state.kind === "missing");
    if (state.kind !== "ok") {
      currentLibraryRoot = null;
      return state;
    }
    currentLibraryRoot = state.root;
    return state;
  };

  const scanAndWatchRoot = async (root: string): Promise<void> => {
    const scanBatch = analysis.batch();
    // Subscribe before enumeration so files arriving during a long rebuild
    // cannot fall between the scan and watcher. Serialize imports and coalesce
    // bursts so there is never a fan-out of full IndexedDB scans.
    const backlog = new Map<
      string,
      {
        source: ReplayFileSource;
        resolve: () => void;
        reject: (error: unknown) => void;
      }
    >();
    let busy = true;
    let stopped = false;
    async function drain() {
      if (busy || stopped) return;
      busy = true;
      try {
        while (backlog.size && !stopped) {
          await analysis.ready();
          if (scanning) {
            await activeScan;
            continue;
          }
          if (stopped) break;
          const batch = [...backlog.values()];
          backlog.clear();
          try {
            let errors: import("./data/importer").ImportError[] = [];
            await runGuardedScan(async () => {
              controls.begin("Indexing new recordings…");
              const result = await handleImport(
                batch.map((item) => item.source),
              );
              errors = result.errors;
              await analysis.ready();
              await applyPerspectives();
              review.updated();
              refreshCurrentMatchSessionSummaries();
            });
            for (const item of batch) {
              const error = errors.find((e) => e.fileName === item.source.name);
              if (error) item.reject(new Error(error.error));
              else item.resolve();
            }
          } catch (error) {
            for (const item of batch) item.reject(error);
          }
        }
      } finally {
        busy = false;
      }
    }
    const unwatch = await folder
      .startWatcher(
        fs,
        root,
        {
          onSource: (source) =>
            new Promise<void>((resolve, reject) => {
              backlog.set(source.meta.sourcePath, { source, resolve, reject });
              void drain();
            }),
          onRemove: (path) => {
            backlog.get(path)?.resolve();
            backlog.delete(path);
            for (const s of libraryController.getSummaries())
              if (s.source?.meta.sourcePath === path) s.source = null;
            controls.refresh();
          },
          onError: (path, error) =>
            console.warn("Could not import", path, error),
        },
        { ready: () => analysis.ready() },
      )
      .catch((error) => {
        console.warn("Folder watcher unavailable", error);
        return () => {};
      });
    stopWatcher = () => {
      stopped = true;
      unwatch();
      for (const item of backlog.values()) item.resolve();
      backlog.clear();
    };
    try {
      controls.begin("Scanning replay folder…");
      const files = await folder.scanLibrary(fs, root, scanBatch.ready);
      await scanBatch.ready();
      await handleImport(files, false, "index", scanBatch);
      await analysis.ready();
      await applyPerspectives();
      review.updated();
      refreshCurrentMatchSessionSummaries();
    } finally {
      busy = false;
      void drain();
    }
  };

  // Also ends a job left running by an earlier page, before anything here starts.
  const native = mounted
    ? await import("./desktop/nativeAnalysis.js")
    : undefined;
  const useNative = (await native?.attachNativeAnalysis()) ?? false;

  const analyzeGames = async (games: GameSummary[]): Promise<void> => {
    if (!useNative) {
      await handleImport(
        games.map((g) => g.source!),
        false,
        "analyze",
      );
      return;
    }
    const wrap = document.getElementById("libImportProgressWrap");
    const show = (done: number, total: number) => {
      review.importProgress(done, total, "Analyzing");
      document
        .getElementById("libImportProgressBar")
        ?.style.setProperty(
          "--progress-pct",
          `${Math.round((done / total) * 100)}%`,
        );
      const text = document.getElementById("libImportProgressText");
      if (text) text.textContent = t().importingProgress(done, total);
    };
    const status = document.getElementById("libLoadStatus");
    if (status) status.textContent = "";
    if (wrap) wrap.hidden = false;
    show(0, games.length);
    let message = "";
    try {
      const result = await native!.runNativeAnalysis(
        analysis,
        mounted!.repo,
        games,
        {
          find: (id) => libraryController.getSummaryById(id),
          progress: show,
          fallback: async (left, batch) =>
            (
              await handleImport(
                left.map((g) => g.source!),
                false,
                "analyze",
                batch,
              )
            ).errors,
          publish: (summaries) => {
            searchCache.clear();
            attachImportedSummaries(summaries);
            review.updated();
            refreshCurrentMatchSessionSummaries();
          },
        },
      );
      message = native!.nativeResultMessage(result);
    } finally {
      if (status) status.textContent = message;
      review.imported(message);
      if (wrap) wrap.hidden = true;
    }
  };

  const controls = libraryControls(
    analysis,
    () => libraryController.getSummaries(),
    (games) => {
      if (scanning || !games.length) return;
      void runGuardedScan(async () => {
        controls.begin("Analyzing selected recordings…");
        await analyzeGames(games);
      });
    },
  );
  let scanning = false;
  let activeScan: Promise<void> = Promise.resolve();

  const runGuardedScan = (
    body: () => Promise<void>,
    alreadyHoldingGuard = false,
  ): Promise<void> => {
    if (!alreadyHoldingGuard) {
      if (scanning) return activeScan;
      scanning = true;
      ui.setScanning(true);
      review.scanning(true);
    }
    const task = (async () => {
      try {
        await body();
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          console.warn("Library processing failed", err);
          review.imported(
            "Library processing failed. Check the folder and rescan.",
          );
        }
      } finally {
        controls.end();
        scanning = false;
        ui.setScanning(false);
        review.scanning(false);
      }
    })();
    activeScan = task.catch(() => {});
    return task;
  };

  const scanAndWatch = (): Promise<void> =>
    runGuardedScan(async () => {
      const state = await prepareRoot();
      if (state.kind === "ok") {
        await scanAndWatchRoot(state.root);
      }
    });

  const changeFolder = async (): Promise<void> => {
    if (scanning) return;
    const picked = await fs.pickDirectory();
    if (!picked) return;
    await activeScan;
    try {
      await fs.readDir(picked);
      await sync?.flush();
      await fs.saveRoot(picked);
    } catch {
      review.imported(
        "Could not open the selected folder. Check its permissions.",
      );
      return;
    }
    // Resolve a single storage owner before any editor observes the new folder.
    window.location.hash = "#/";
    window.location.reload();
  };

  // Serialize OS open-file batches so warm opens never race with initial root
  // resolution or with each other.
  let openQueue: Promise<void> = Promise.resolve();
  let rootReadyResolve!: () => void;
  const rootReady = new Promise<void>((resolve) => {
    rootReadyResolve = resolve;
  });

  const openFiles = (
    files: readonly import("./desktop/openedFiles.js").OpenedFileInfo[],
    opts: { replaceInitialHash?: boolean } = {},
  ): Promise<void> => {
    if (files.length === 0) return Promise.resolve();
    const task = openQueue.then(async () => {
      await rootReady;
      try {
        const { gameId, errors } = await opened.resolveOpenedReplayFiles(
          files,
          {
            adapter: opened.tauriOpenedFiles,
            getLibraryRoot: () => currentLibraryRoot,
            importLibrarySources: async (sources) => {
              const res = await handleImport(sources, true);
              for (const game of res.summaries) {
                if (sync?.removed.has(game.id))
                  standaloneSummaries.set(game.id, game);
              }
              return { summaries: res.summaries, errors: res.errors };
            },
            getLibrarySummaryById: (id) => libraryController.getSummaryById(id),
            registerStandaloneSummary: (summary) => {
              standaloneSummaries.set(summary.id, summary);
            },
            applyPerspectives,
          },
        );
        if (errors.length > 0) {
          const first = errors[0]!;
          ui.showOpenFileError(t().failedToLoad(first.fileName, first.error));
        }
        if (gameId) {
          const targetHash = `#/match/${encodeURIComponent(gameId)}`;
          if (opts.replaceInitialHash) {
            // Cold start runs before onRoute() is registered: replaceState updates
            // location.hash synchronously without queueing a duplicate hashchange.
            window.history.replaceState(null, "", targetHash);
          } else if (window.location.hash !== targetHash) {
            navigateToMatch(gameId);
          } else if (matchViewEl.hidden || currentMatchSummary?.id !== gameId) {
            void handleRouteChange({ view: "match", id: gameId });
          }
        }
      } catch (err) {
        console.warn("Could not open replay file:", err);
        const firstName = files[0]?.name ?? "replay";
        ui.showOpenFileError(
          t().failedToLoad(
            firstName,
            err instanceof Error ? err.message : String(err),
          ),
        );
      }
    });
    openQueue = task.catch(() => {});
    return task;
  };

  desktopLibrary = {
    busy: () => scanning,
    settle: () => Promise.all([activeScan, openQueue]),
    rescan: scanAndWatch,
    refresh: controls.refresh,
    analyze(game) {
      if (!game.source || scanning) return;
      void runGuardedScan(async () => {
        controls.begin("Analyzing recording…");
        await analyzeGames([game]);
      });
    },
  };
  ui.initDesktopUi({
    onRescan: () => void scanAndWatch(),
    onChangeFolder: () => void changeFolder(),
  });

  // Hold the scanning guard across startup prepareRoot() and the initial scan so
  // Rescan / Change… cannot race with startup root resolution.
  scanning = true;
  ui.setScanning(true);
  review.scanning(true);

  let initialFiles: import("./desktop/openedFiles.js").OpenedFileInfo[] = [];
  try {
    // Subscribe to warm open events BEFORE draining startup files so no event
    // can slip through the gap or be delivered twice.
    await opened.tauriOpenedFiles.onOpenedFiles((files) => {
      void openFiles(files);
    });
    initialFiles = await opened.tauriOpenedFiles.takeOpenedFiles();
  } catch (err) {
    console.warn("Desktop file-open listener unavailable:", err);
  }

  if (initialFiles.length > 0) {
    let state: import("./desktop/libraryFolder.js").RootState | undefined;
    try {
      state = await prepareRoot();
    } catch (err) {
      console.warn("Desktop library folder unavailable:", err);
    } finally {
      rootReadyResolve();
    }
    await openFiles(initialFiles, { replaceInitialHash: true });
    void runGuardedScan(async () => {
      if (state?.kind === "ok") {
        await scanAndWatchRoot(state.root);
      }
    }, true).catch((err) => console.warn("Desktop library scan failed:", err));
  } else {
    void runGuardedScan(async () => {
      let state: import("./desktop/libraryFolder.js").RootState | undefined;
      try {
        state = await prepareRoot();
      } catch (err) {
        console.warn("Desktop library folder unavailable:", err);
      } finally {
        rootReadyResolve();
      }
      if (state?.kind === "ok") {
        await scanAndWatchRoot(state.root);
      }
    }, true).catch((err) => console.warn("Desktop library scan failed:", err));
  }
}

async function init(): Promise<void> {
  if (publicViewer) {
    useTemporaryStorage();
    filePicker.multiple = false;
    folderPicker.disabled = true;
    for (const id of ["navSearchLink", "navSettingsLink", "navProgressLink"])
      document.getElementById(id)!.hidden = true;
  }
  const storage = isTauri()
    ? await (await import("./desktop/desktopStorage")).prepareDesktopStorage()
    : null;
  const standalone = publicViewer || storage === "standalone";
  const mounted = storage && storage !== "standalone" ? storage : null;
  if (isTauri() && !mounted) {
    clearLocalDataBtn.closest("section")!.hidden = true;
    exportProjectBtn?.closest("section")?.setAttribute("hidden", "");
  }
  // 1. Initialize Views
  matchController = new MatchViewController();
  matchController.setOnPerspectiveChanged((newPort) => {
    if (currentMatchSummary) {
      const baseline = computeMatchupBaselineForPort(
        currentMatchSummary,
        newPort,
      );
      matchController.setMatchupBaseline(baseline);
    }
  });
  matchController.setOnViewMatchup((myChar, oppChar) => {
    navigateToMatchup(myChar, oppChar);
  });

  libraryController = new LibraryViewController(
    libraryViewEl,
    (selectedSummary) => {
      navigateToMatch(selectedSummary.id);
    },
    (session) => {
      handleShowFailedEdgeGuards(session);
    },
    (myChar, oppChar) => {
      navigateToMatchup(myChar, oppChar);
    },
  );

  homeSidebarController = new HomeSidebarController(
    homeSidebarEl,
    modalContainerEl,
    libraryController.getIdentity(),
    (identity) => {
      // Demo mode's placeholder identity must never overwrite the user's
      // real saved one (mirrors LibraryViewController.persistIdentity's
      // guard, which owned this write before the identity panel moved
      // into HomeSidebarController).
      if (!libraryController.getIsDemoMode()) {
        saveIdentity(identity);
      }
      libraryController.setIdentity(identity);
      homeSidebarController.setData(libraryController.getSummaries(), identity);
    },
    (sessionId) => navigateToSession(sessionId),
    () => navigateToLibrary(),
  );

  libraryController.setPersistenceHooks({
    identity: (identity) => saveIdentity(identity),
    perspective: (id, port) => {
      if (libraryStore) {
        void setManualPerspective(libraryStore, id, port).then(() =>
          desktopProject?.setPerspective(id, port),
        );
      }
    },
    remove: (id) => {
      if (mounted) {
        void mounted.repo
          .get(id)
          .then((row) => mounted.project.setRemoved(id, row?.sourcePath ?? id))
          .then(() => {
            renderRemoved(
              mounted.project,
              document.getElementById("removedGames")!,
            );
            desktopLibrary?.refresh();
            review.updated();
          })
          .catch((err) => window.alert(String(err)));
      } else if (libraryStore) void libraryStore.delete(id);
    },
  });

  matchupController = new MatchupViewController(
    matchupViewEl,
    (summary) => {
      navigateToMatch(summary.id);
    },
    (summary, port) => {
      libraryController.selectPlayerPerspective(summary, port);
      rerenderMatchupIfActive();
    },
    (id) => {
      libraryController.removeSummary(id);
      homeSidebarController.setData(
        libraryController.getSummaries(),
        libraryController.getIdentity(),
      );
      rerenderMatchupIfActive();
    },
    (session) => {
      handleShowFailedEdgeGuards(session);
    },
  );

  edgeGuardWorkshopController = new EdgeGuardWorkshopViewController(
    edgeGuardWorkshopViewEl,
    loadReplayForSummary,
    (clip) => {
      playPlaylistClips([clip], 0);
    },
  );

  previewController = new PreviewController(previewViewEl);
  searchController = new SearchViewController(
    searchViewEl,
    modalContainerEl,
    loadReplayForSummary,
    (clips, startIndex) => {
      playPlaylistClips(clips, startIndex);
    },
    () => folderPicker.click(),
  );
  // 2. Wire Header controls
  backToLibraryBtn.addEventListener("click", () => {
    navigateToLibrary();
  });

  twelveCbPrevMatchBtn.addEventListener("click", () => {
    const id = twelveCbPrevMatchBtn.dataset.gameId;
    if (id) navigateToMatch(id);
  });

  twelveCbNextMatchBtn.addEventListener("click", () => {
    const id = twelveCbNextMatchBtn.dataset.gameId;
    if (id) navigateToMatch(id);
  });

  // The header's Search link opens the cheapest useful search rather than
  // "failed edge guards across every game", which re-reads the whole library.
  document.getElementById("navSearchLink")?.addEventListener("click", (e) => {
    e.preventDefault();
    navigateToSearch({
      ...defaultSearchCriteria(),
      sessionId: review.sessionId() ?? defaultSearchCriteria().sessionId,
    });
  });

  sessionPrevGameBtn?.addEventListener("click", () => {
    const id = sessionPrevGameBtn.dataset.gameId;
    if (id) navigateToMatch(id);
  });

  sessionNextGameBtn?.addEventListener("click", () => {
    const id = sessionNextGameBtn.dataset.gameId;
    if (id) navigateToMatch(id);
  });

  document
    .getElementById("libStaleBannerBtn")
    ?.addEventListener("click", () => {
      if (desktopLibrary) void desktopLibrary.rescan();
      else folderPicker.click();
    });

  // Import button controls (delegated on homeSidebarEl — elements live inside
  // the persistent #librarySidebar shell, a sibling of libraryViewEl inside
  // #homeShell, not a descendant of it)
  homeSidebarEl.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const importDropdownMenu = document.getElementById(
      "importDropdownMenu",
    ) as HTMLDivElement | null;

    if (target.id === "importBtn" || target.closest("#importBtn")) {
      e.stopPropagation();
      if (importDropdownMenu) {
        importDropdownMenu.hidden = !importDropdownMenu.hidden;
      }
    } else if (target.id === "importFilesBtn") {
      if (importDropdownMenu) importDropdownMenu.hidden = true;
      filePicker.click();
    } else if (target.id === "importFolderBtn") {
      if (importDropdownMenu) importDropdownMenu.hidden = true;
      folderPicker.click();
    } else {
      // Clicks outside the dropdown close it
      if (importDropdownMenu && !importDropdownMenu.contains(target)) {
        importDropdownMenu.hidden = true;
      }
    }
  });

  // Also close the import dropdown on any click outside the library view
  document.addEventListener("click", () => {
    const importDropdownMenu = document.getElementById(
      "importDropdownMenu",
    ) as HTMLDivElement | null;
    if (importDropdownMenu) importDropdownMenu.hidden = true;
  });

  filePicker.addEventListener("change", () => {
    if (filePicker.files) {
      handlePickedFiles([...filePicker.files].map(fromBrowserFile));
      filePicker.value = "";
    }
  });

  folderPicker.addEventListener("change", () => {
    if (folderPicker.files) {
      handlePickedFiles([...folderPicker.files].map(fromBrowserFile));
      folderPicker.value = "";
    }
  });

  // Project export/import: everything the app knows about this library except
  // the replay bytes. Lives here rather than in libraryView because main.ts
  // owns `libraryStore`, alongside Clear local data.
  exportProjectBtn?.addEventListener("click", () => {
    void (async () => {
      if (!libraryStore) return;
      const rows = (await libraryStore.getAll()).filter(
        (g) => !mounted?.project.removed.has(g.id),
      );
      const webExport = () => {
        const videoLinks: Record<string, VideoLinkData> = {};
        const notes: Record<string, MatchNote[]> = {};
        for (const row of rows) {
          const link = loadVideoLink(row.id);
          if (link) videoLinks[row.id] = link;
          const gameNotes = loadMatchNotes(row.id);
          if (gameNotes.length > 0) notes[row.id] = gameNotes;
        }
        const sessions = groupGamesIntoSessions(
          libraryController.getSummaries(),
          libraryController.getIdentity(),
        );
        const sessionComments: Record<string, string> = {};
        for (const session of sessions) {
          const comment = loadSessionComment(session.id);
          if (comment) sessionComments[session.id] = comment;
        }
        const matchupComments = getAllMatchupComments();
        return buildProjectFile(
          rows,
          libraryController.getIdentity(),
          videoLinks,
          notes,
          sessionComments,
          matchupComments,
        );
      };
      const blob = serializeProjectFile(
        mounted ? mounted.project.exportProject(rows) : webExport(),
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rmgr-viewer-project-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      if (projectFileStatus) {
        projectFileStatus.textContent = t().exportProjectDone(rows.length);
      }
    })();
  });

  importProjectBtn?.addEventListener("click", () =>
    importProjectInput?.click(),
  );

  importProjectInput?.addEventListener("change", () => {
    void (async () => {
      const file = importProjectInput.files?.[0];
      if (!file || !libraryStore) return;
      importingProject = true;
      try {
        const parsed = parseProjectFile(await file.text());
        const result = await mergeProjectFile(parsed, libraryStore);
        saveIdentity(identityOf(parsed));
        for (const [id, link] of Object.entries(parsed.videoLinks)) {
          saveVideoLink(id, link);
        }
        for (const [id, gameNotes] of Object.entries(parsed.notes)) {
          saveMatchNotes(id, gameNotes);
        }
        for (const [id, comment] of Object.entries(parsed.sessionComments)) {
          saveSessionComment(id, comment);
        }
        for (const [key, comment] of Object.entries(parsed.matchupComments)) {
          saveMatchupCommentByKey(key, comment);
        }
        if (projectFileStatus) {
          projectFileStatus.textContent = t().importProjectDone(
            result.imported,
            result.pendingRecompute,
          );
        }
        // Reload so the merged library loads through the normal startup path,
        // the same way Clear local data does - delayed briefly so the status
        // message above is actually readable instead of vanishing instantly.
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await mounted?.project.importExtras(parsed);
        window.location.reload();
      } catch (err) {
        if (projectFileStatus) {
          projectFileStatus.textContent =
            err instanceof ProjectFileError
              ? t().importProjectInvalid
              : String(err);
        }
      } finally {
        importingProject = false;
        importProjectInput.value = "";
      }
    })();
  });

  clearLocalDataBtn.addEventListener("click", () => {
    if (mounted) {
      if (
        !window.confirm(
          "Clear cached stats and reindex the recordings in this folder? Your notes, preferences and replay files will stay intact.",
        )
      )
        return;
      void mounted.project
        .flush()
        .then(() => mounted.repo.store.clear())
        .then(() => window.location.reload())
        .catch(() => window.alert("Could not clear cached stats."));
      return;
    }
    if (!window.confirm(t().clearLocalDataConfirm)) return;
    void clearLocalData(libraryStore).finally(() => {
      window.location.hash = "";
      window.location.reload();
    });
  });

  // Drag and Drop support
  window.addEventListener("dragover", (e) => {
    e.preventDefault();
  });

  window.addEventListener("drop", (e) => {
    e.preventDefault();
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      const files = [...e.dataTransfer.files].map(fromBrowserFile);
      if (publicViewer) void openSingleReplay(files);
      else void handleImport(files);
    }
  });

  // Language select dropdown
  langSelect.addEventListener("change", () => {
    const lang = langSelect.value as Language;
    if (lang === "en" || lang === "ja") {
      applyLanguage(lang);
    }
  });

  // About modal
  const openAboutModal = (): void => {
    aboutTobloSfxCheckbox.checked = isTobloSfxEnabled();
    aboutModal.hidden = false;
  };
  const closeAboutModal = (): void => {
    aboutModal.hidden = true;
  };
  appTitleBtn.addEventListener("click", openAboutModal);
  aboutModalCloseBtn.addEventListener("click", closeAboutModal);
  aboutModalFooterCloseBtn.addEventListener("click", closeAboutModal);
  aboutModalBackdrop.addEventListener("click", closeAboutModal);
  aboutTobloSfxCheckbox.addEventListener("change", () => {
    setTobloSfxEnabled(aboutTobloSfxCheckbox.checked);
    playTobloEnabledSfx();
  });

  // Shortcuts modal
  const openShortcutsModal = (): void => {
    shortcutsModal.hidden = false;
  };
  const closeShortcutsModal = (): void => {
    shortcutsModal.hidden = true;
  };
  shortcutsModalCloseBtn.addEventListener("click", closeShortcutsModal);
  shortcutsModalFooterCloseBtn.addEventListener("click", closeShortcutsModal);
  shortcutsModalBackdrop.addEventListener("click", closeShortcutsModal);

  document.addEventListener("keydown", (e) => {
    if (
      e.target instanceof HTMLTextAreaElement ||
      (e.target instanceof HTMLInputElement && e.target.type !== "range")
    ) {
      return;
    }
    if (e.key === "?" || (e.code === "Slash" && e.shiftKey)) {
      e.preventDefault();
      if (shortcutsModal.hidden) {
        openShortcutsModal();
      } else {
        closeShortcutsModal();
      }
    } else if (e.key === "Escape") {
      if (!shortcutsModal.hidden) closeShortcutsModal();
      if (!aboutModal.hidden) closeAboutModal();
    }
  });

  // 3. Initialize Theme & Language (before the demo-seeding progress text below,
  // and before the router's initial route can render anything, so both
  // are localized and styled from the very first frame)
  initAppearance();
  const initialLang = initLanguage();
  applyLanguage(initialLang);
  if (mounted) {
    desktopProject = mounted.project;
    renderRemoved(mounted.project, document.getElementById("removedGames")!);
    clearLocalDataBtn.dataset.sqlite = "true";
    clearLocalDataBtn.textContent = "Rebuild replay index";
    clearLocalDataBtn.closest("section")!.querySelector("p")!.textContent =
      "Rebuild the index and clear cached stats for active games. Archived and removed games, notes, preferences and original recordings stay intact.";
  }

  try {
    libraryStore = publicViewer
      ? null
      : isTauri()
        ? (mounted?.repo.store ?? null)
        : await openLibraryStore();
    const persisted = libraryStore
      ? await loadPersistedLibrary(
          libraryStore,
          mounted
            ? (await mounted.repo.store.readSnapshot()).filter(
                (g) => !mounted.project.removed.has(g.id),
              )
            : undefined,
        )
      : { staleEntries: [], summaries: [] };
    staleEntries = persisted.staleEntries;
    staleMissingFromImport = false;
    if (persisted.summaries.length > 0 || persisted.staleEntries.length > 0) {
      libraryController.addSummaries(persisted.summaries);
      homeSidebarController.setData(
        libraryController.getSummaries(),
        libraryController.getIdentity(),
      );
    }
  } catch (err) {
    console.warn(
      "Persistent library unavailable; imports will only last this session:",
      err,
    );
    libraryStore = null;
  }
  renderStaleBanner();

  review.connect({
    games: () => libraryController.getSummaries(),
    identity: () => libraryController.getIdentity(),
    setPlayer(name) {
      const current = libraryController.getIdentity();
      const identity = matchesAlias(name, current)
        ? current
        : createDefaultIdentity(name);
      if (!libraryController.getIsDemoMode()) saveIdentity(identity);
      libraryController.setIdentity(identity);
      homeSidebarController.setData(libraryController.getSummaries(), identity);
    },
    read: async (summary) => (await loadReplayForSummary(summary)).replay,
    sample: loadSamples,
    desktop: isTauri(),
    archived: (g) => !g.source && !!mounted?.project.archived.has(g.id),
    manage: mounted
      ? async (game) => {
          const project = mounted.project;
          try {
            if (
              !(await manageRecording(project, game, () =>
                desktopLibrary?.analyze(game),
              ))
            )
              return;
            if (project.removed.has(game.id)) {
              const games = libraryController
                .getSummaries()
                .filter((g) => g.id !== game.id);
              libraryController.setSummaries(games);
              homeSidebarController.setData(
                games,
                libraryController.getIdentity(),
              );
              renderRemoved(project, document.getElementById("removedGames")!);
              navigateToLibrary();
            }
            desktopLibrary?.refresh();
            review.updated();
          } catch (err) {
            window.alert(String(err));
          }
        }
      : undefined,
    standalone,
    folder: () =>
      (isTauri()
        ? document.getElementById("changeFolderBtn")
        : folderPicker
      )?.click(),
    files: () => {
      if (!isTauri()) return filePicker.click();
      const picker = document.createElement("input");
      picker.type = "file";
      picker.accept = ".rmgr";
      picker.onchange = () => {
        if (picker.files?.length)
          void openSingleReplay([...picker.files].map(fromBrowserFile));
      };
      picker.click();
    },
    player: matchController,
    search: (sessionId) =>
      navigateToSearch({ ...defaultSearchCriteria(), sessionId }),
  });
  if (isTauri() && !standalone) {
    await startDesktopLibrary(mounted).catch((err) =>
      console.warn("Desktop library folder unavailable:", err),
    );
  }

  // A copied sample URL (or a refresh while watching one) can restore the examples in an empty web
  // library. Never mix sample games into an actual replay library.
  const initialRoute = parseRoute(location.hash);
  if (
    !publicViewer &&
    !isTauri() &&
    (initialRoute.view === "session" || initialRoute.view === "match") &&
    !libraryController.getSummaries().length
  )
    await loadSamples(initialRoute.id);

  // 5. Connect Router. onRoute() fires its callback once synchronously
  // during registration for the current URL (covering a direct
  // #/match/<id> load, not just #/) - keep the loading screen up through
  // that first resolution, whichever branch it takes, then hide it.
  let isFirstRoute = true;
  onRoute((route) => {
    const routePromise = handleRouteChange(route);
    if (isFirstRoute) {
      isFirstRoute = false;
      void routePromise.finally(() => {
        appLoadingScreen.hidden = true;
      });
    }
  });

  // The mode test removes the updater from the website's build altogether.
  if (import.meta.env.MODE !== "pages" && isTauri()) {
    void startDesktopUpdates(mounted)
      .then((started) => {
        updates = started;
        // The route may have changed while it was loading.
        started.setPlayback(playerRoute);
      })
      .catch((err) => console.warn("Updater unavailable:", err));
  }
}

async function startDesktopUpdates(
  mounted: Exclude<DesktopStorage, "standalone">,
) {
  const { startUpdates } = await import("./desktop/updates/panel");
  let failedBefore = 0;
  return startUpdates({
    playing: () => playerRoute,
    idle: () => !playerRoute && !desktopLibrary?.busy(),
    blocker() {
      if (importingProject) return "importing";
      const drafts = document.querySelectorAll<HTMLTextAreaElement>(
        ".note-composer-input",
      );
      return [...drafts].some((d) => d.value !== d.defaultValue)
        ? "draft"
        : undefined;
    },
    async stopAnalysis() {
      failedBefore = mounted?.repo.failures() ?? 0;
      analysis.stop();
      await desktopLibrary?.settle();
    },
    async saveAll() {
      // Text areas that save on blur.
      (document.activeElement as HTMLElement | null)?.blur();
      if (!mounted) return;
      await mounted.repo.settle();
      await mounted.project.flush();
      await mounted.repo.settle();
      if (mounted.repo.failures() !== failedBefore)
        throw new Error("Some changes could not be saved.");
    },
    resume() {
      analysis.resume();
      // Picks up indexing that the stop cut short. Never starts analysis.
      void desktopLibrary?.rescan();
    },
  });
}

/** With a session or game id, loads the samples only if one of them has it. */
async function loadSamples(requestedId?: string) {
  const demoSummaries: GameSummary[] = [];
  appLoadingProgressBar.style.setProperty("--progress-pct", "50%");
  appLoadingText.textContent = t().loadingDemoReplays;
  if (!libraryController.getSummaries().length) {
    try {
      const response = await fetch(DEMO_SUMMARIES_URL);
      if (!response.ok) {
        throw new Error(
          `failed to fetch ${DEMO_SUMMARIES_URL}: ${response.status} ${response.statusText}`,
        );
      }
      const file = (await response.json()) as DemoSummariesFile;
      for (const s of file.games) {
        const summary = deserializeGameSummary(s);
        const url =
          DEMO_REPLAY_URLS[DEMO_REPLAY_FILENAMES.indexOf(s.sourceName)];
        if (!url) {
          console.warn(
            "No demo URL found for precomputed summary:",
            s.sourceName,
          );
          continue;
        }
        summary.isBundledSample = true;
        summary.url = url;
        demoSummaries.push(summary);
      }
    } catch (err) {
      console.warn("Could not load precomputed demo summaries:", err);
    } finally {
      appLoadingProgressBar.style.setProperty("--progress-pct", "100%");
    }
  }

  if (
    requestedId &&
    !demoSummaries.some(
      (g) => g.id === requestedId || `session_${g.id}` === requestedId,
    )
  )
    return;
  if (demoSummaries.length > 0) {
    libraryController.setDemoMode(true);
    homeSidebarController.setDemoMode(true);
    libraryController.setIdentity(createDefaultIdentity("George"));
    libraryController.addSummaries(demoSummaries);
    homeSidebarController.setData(
      libraryController.getSummaries(),
      libraryController.getIdentity(),
    );
  }

  // 3b. Seed the default YouTube sync link for the 12CB session recorded on
  // 2026-08-13: frame 0 of the first file was confirmed to line up with
  // 0:05.80 in the linked video. Propagate it across the rest of that same
  // real-time session (not the unrelated 08-22/08-25 demo files) as a
  // rough estimate so every match in the battle opens already synced.
  // Skip if a visitor already set their own link for this game.
  const TWELVE_CB_VIDEO_ID = "tcMChEWcHZ4";
  const TWELVE_CB_VIDEO_URL = `https://www.youtube.com/watch?v=${TWELVE_CB_VIDEO_ID}`;
  const TWELVE_CB_VIDEO_SOURCE = "20260813-175723-George-Harold.rmgr";
  const twelveCbSourceSummary = demoSummaries.find(
    (s) => s.sourceName === TWELVE_CB_VIDEO_SOURCE,
  );
  const twelveCbSessionGames = demoSummaries.filter((s) =>
    s.sourceName.startsWith("20260813-"),
  );
  if (twelveCbSourceSummary && !hasVideoLink(twelveCbSourceSummary.id)) {
    const linkData: VideoLinkData = {
      videoId: TWELVE_CB_VIDEO_ID,
      url: TWELVE_CB_VIDEO_URL,
      offsetSeconds: 5.8,
      viewMode: "canvas-muted",
    };
    saveVideoLink(twelveCbSourceSummary.id, linkData);
    if (twelveCbSessionGames.length > 1) {
      propagateVideoLinkToSession(
        twelveCbSourceSummary.id,
        linkData,
        twelveCbSessionGames,
      );
    }
  }

  // 3c. Hand-synced exact offsets, replacing the proportional-delta
  // estimate above as they're confirmed against the actual video (which
  // drifts over a session this long - real matches don't run back-to-back
  // at a constant cadence). Extend this map as more are confirmed; existing
  // viewMode preference is preserved.
  const TWELVE_CB_EXACT_OFFSETS: Record<string, number> = {
    "20260813-175723-George-Harold.rmgr": 5.8,
    "20260813-180007-George-Harold.rmgr": 169.95,
    "20260813-180143-George-Harold.rmgr": 266.45,
    "20260813-180226-George-Harold.rmgr": 309.2,
    "20260813-180654-George-Harold.rmgr": 576.92,
    "20260813-181039-George-Harold.rmgr": 802.21,
    "20260813-181154-George-Harold.rmgr": 877.19,
    "20260813-181410-George-Harold.rmgr": 1013.36,
    "20260813-181508-George-Harold.rmgr": 1071.31,
    "20260813-181817-George-Harold.rmgr": 1260.43,
    "20260813-181913-George-Harold.rmgr": 1315.78,
    "20260813-182305-George-Harold.rmgr": 1547.75,
    "20260813-182535-George-Harold.rmgr": 1698.34,
    "20260813-182629-George-Harold.rmgr": 1752.19,
    "20260813-182923-George-Harold.rmgr": 1926.45,
    "20260813-183109-George-Harold.rmgr": 2031.7,
    "20260813-183147-George-Harold.rmgr": 2070.16,
    "20260813-183420-George-Harold.rmgr": 2222.8,
    "20260813-183643-George-Harold.rmgr": 2366.29,
  };
  for (const game of twelveCbSessionGames) {
    const offsetSeconds = TWELVE_CB_EXACT_OFFSETS[game.sourceName];
    if (offsetSeconds === undefined) continue;
    const existing = loadVideoLink(game.id);
    saveVideoLink(game.id, {
      videoId: TWELVE_CB_VIDEO_ID,
      url: TWELVE_CB_VIDEO_URL,
      offsetSeconds,
      viewMode: existing?.viewMode ?? "canvas-muted",
    });
  }
}
void init();
