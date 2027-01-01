import { devEdition } from "../edition";
import type { PortIndex } from "@hopskipnfall/rmgr";
import { t } from "../i18n.js";
import { characterName, NA_ORIGINAL_12_IDS } from "../lookups.js";
import { characterIconHtml } from "../characterIcons.js";
import type { GameSummary } from "../data/gameSummary.js";
import { createDefaultIdentity, type Identity } from "../data/identity.js";
import type { LoadedReplay } from "../replaySource.js";
import type { PlaylistClip } from "../playlist.js";
import { filterGameSummaries } from "../data/aggregate.js";
import { groupGamesIntoSessions, type SessionGroup } from "../data/session.js";
import { groupAndSortCharacters } from "../library/matchupChipSelector.js";
import {
  navigateToEdgeGuardWorkshop,
  recoveriesHash,
  type EgwFilters,
} from "../router.js";
import {
  extractEdgeGuardSituations,
  filterEdgeGuardSituations,
  applyMirrorDisplay,
  EFFECTIVENESS_TIER_COLOR,
  EFFECTIVENESS_TIER_LABEL,
  EFFECTIVENESS_TIER_ICON,
  type EdgeGuardSituationData,
  type EdgeGuardFilterState,
} from "./edgeGuardData.js";
import type { EdgeGuardEffectivenessTier } from "@hopskipnfall/rmgr-analysis/detectors";
import { EdgeGuardCanvas } from "./edgeGuardCanvas.js";
import { exportSituationsVideo } from "./edgeGuardVideoExport.js";

export class EdgeGuardWorkshopViewController {
  private container: HTMLElement;
  private loadReplay: (summary: GameSummary) => Promise<LoadedReplay>;
  private onJumpToMatch: (clip: PlaylistClip) => void;

  private rules?: string;
  private myChar: number = 0;
  private oppChar: number = 0;
  private summaries: GameSummary[] = [];
  private identity: Identity = createDefaultIdentity();

  // Cache extracted situations by gameId to avoid reloading parsed replays
  private situationCache = new Map<string, EdgeGuardSituationData[]>();
  private allSituations: EdgeGuardSituationData[] = [];
  private filteredSituations: EdgeGuardSituationData[] = [];
  /** For labeling the session filter dropdown - see populateFilterDropdowns(). */
  private sessionsById = new Map<string, SessionGroup>();

  // Filter state
  private filters: EdgeGuardFilterState = {
    jumps: "all",
    opponent: "all",
    session: "all",
    recency: "all",
    sinceDate: undefined,
    outcome: "all",
  };

  private showTrails: boolean = true;
  private mirrorToRight: boolean = false;
  private isExportingVideo: boolean = false;
  private themeObserver: MutationObserver | null = null;

  // Simultaneous playback state
  private isPlaying = false;
  private currentFrame = 0;
  private maxFrames = 0;
  private playbackSpeed = 1.0;
  private animFrameId: number | null = null;
  private lastAnimTime: number = 0;

  private canvas: EdgeGuardCanvas | null = null;
  private loadToken = 0;

  constructor(
    container: HTMLElement,
    loadReplay: (summary: GameSummary) => Promise<LoadedReplay>,
    onJumpToMatch: (clip: PlaylistClip) => void,
  ) {
    this.container = container;
    this.loadReplay = loadReplay;
    this.onJumpToMatch = onJumpToMatch;
  }

  public async render(
    myChar: number,
    oppChar: number,
    summaries: GameSummary[],
    identity: Identity,
    initialFilters?: EgwFilters,
  ): Promise<void> {
    this.rules = initialFilters?.rules;
    this.myChar = myChar;
    this.oppChar = oppChar;
    this.summaries = summaries;
    this.identity = identity;
    this.stopPlayback();
    this.themeObserver?.disconnect();
    document.removeEventListener("keydown", this.handleKeyDown);

    // Initialise filter state from the URL-parsed params.
    // On character-picker change we carry over recency/outcome but reset the
    // matchup-specific ones (jumps, opponent, session), so those come in as
    // undefined here — they'll default to "all".
    this.filters = {
      jumps: initialFilters?.jumps ?? "all",
      outcome: initialFilters?.outcome ?? "all",
      recency: initialFilters?.recency ?? "all",
      sinceDate: initialFilters?.since,
      opponent: initialFilters?.opponent ?? "all",
      session: initialFilters?.session ?? "all",
    };

    const token = ++this.loadToken;

    // 1. Initial shell layout
    this.renderShell();

    // 2. Filter matching games for this matchup
    const matchupGames = filterGameSummaries(summaries, identity, {
      yourCharacterId: myChar,
      oppCharacterId: oppChar,
    }).filter(
      ({ summary }) =>
        !this.rules || (summary.rules ?? "Unknown") === this.rules,
    );

    const sessions = groupGamesIntoSessions(summaries, identity);
    const gameSessionMap = new Map<string, string>();
    this.sessionsById.clear();
    for (const s of sessions) {
      this.sessionsById.set(s.id, s);
      for (const g of s.games) {
        gameSessionMap.set(g.id, s.id);
      }
    }

    const progressBar = this.container.querySelector(
      "#egwProgressBar",
    ) as HTMLElement | null;
    const progressText = this.container.querySelector(
      "#egwProgressText",
    ) as HTMLElement | null;

    // 3. Extract situations from cached or newly loaded replays
    this.allSituations = [];
    const totalGames = matchupGames.length;

    for (let i = 0; i < totalGames; i++) {
      if (token !== this.loadToken) return; // Stale request

      const { summary, yourPort, oppPort } = matchupGames[i]!;

      if (progressText) {
        progressText.textContent = t().edgeGuardWorkshopLoading(
          i + 1,
          totalGames,
        );
      }
      if (progressBar) {
        const pct = Math.round(((i + 1) / Math.max(1, totalGames)) * 100);
        progressBar.style.width = `${pct}%`;
      }

      let cached = this.situationCache.get(summary.id);
      if (!cached) {
        try {
          const loaded = await this.loadReplay(summary);
          if (token !== this.loadToken) return;
          cached = extractEdgeGuardSituations(
            loaded.replay,
            summary,
            yourPort as PortIndex,
            oppPort as PortIndex,
            gameSessionMap.get(summary.id),
          );
          this.situationCache.set(summary.id, cached);
        } catch {
          cached = [];
        }
      }

      this.allSituations.push(...cached);
    }

    if (token !== this.loadToken) return;

    // Hide loading overlay
    const loadingWrap = this.container.querySelector(
      "#egwLoadingWrap",
    ) as HTMLElement | null;
    if (loadingWrap) loadingWrap.style.display = "none";

    // Populate filter options (Opponents, Sessions)
    this.populateFilterDropdowns();

    // Apply filters and draw
    this.applyFilters();
  }

  private renderCharacterSelectOptions(selectedId: number): string {
    const allCharIds = Array.from(
      new Set([
        ...NA_ORIGINAL_12_IDS,
        ...this.summaries.flatMap((s) => s.ports.map((p) => p.characterId)),
      ]),
    );
    const sections = groupAndSortCharacters(allCharIds);
    return sections
      .map(
        (sec) => `
        <optgroup label="${escapeHtml(sec.name)}">
          ${sec.charIds
            .map(
              (id) => `
            <option value="${id}" ${id === selectedId ? "selected" : ""}>
              ${escapeHtml(characterName(id))}
            </option>
          `,
            )
            .join("")}
        </optgroup>
      `,
      )
      .join("");
  }

  private isLightMode(): boolean {
    if (typeof document !== "undefined") {
      const attr = document.documentElement.getAttribute("data-theme");
      if (attr === "light") return true;
      if (attr === "dark") return false;
      if (typeof window !== "undefined" && window.matchMedia) {
        return window.matchMedia("(prefers-color-scheme: light)").matches;
      }
    }
    return false;
  }

  private tierColorFor(tier: EdgeGuardEffectivenessTier): string {
    const c = EFFECTIVENESS_TIER_COLOR[tier];
    return this.isLightMode() ? c.light : c.dark;
  }

  private renderShell(): void {
    const tr = t();
    const f = this.filters;

    // Helper: return "selected" if the condition is true
    const sel = (cond: boolean) => (cond ? "selected" : "");

    this.container.innerHTML = `
      <div class="egw-container">
        <!-- Toolbar: two tight rows instead of a header + a separate filter bar -->
        <div class="egw-toolbar">
          <!-- Row 1: identity, live outcome summary, export -->
          <div class="egw-toolbar-row">
            ${this.rules ? "<small>" + escapeHtml(this.rules) + " rules</small>" : ""}
 <a href="${devEdition ? "#/progress" : "#/"}" class="egw-back-btn" title="${devEdition ? "Progress" : "Library"}">
              &larr;
            </a>

            <div class="egw-picker-control">
              ${characterIconHtml(this.myChar, "egw-char-icon", { showBadge: false })}
              <select id="egwMyCharSelect" class="egw-char-select">
                ${this.renderCharacterSelectOptions(this.myChar)}
              </select>
            </div>

            <button type="button" class="egw-swap-btn" id="egwSwapBtn" title="Swap Matchup">
              &#8644;
            </button>

            <div class="egw-picker-control">
              ${characterIconHtml(this.oppChar, "egw-char-icon", { showBadge: false })}
              <select id="egwOppCharSelect" class="egw-char-select">
                ${this.renderCharacterSelectOptions(this.oppChar)}
              </select>
            </div>

            <span class="egw-toolbar-divider"></span>

            <div class="egw-stats-line">
              <span class="egw-stat-total" id="egwStatTotal">${escapeHtml(tr.edgeGuardWorkshopTotalRecoveries(0))}</span>
              <span class="egw-stats-dot">&middot;</span>
              <span class="egw-stat-success" id="egwStatSuccess">0 (0%)</span> KO
              <span class="egw-stats-dot">&middot;</span>
              <span class="egw-stat-fail" id="egwStatFail">0 (0%)</span> Recovered
            </div>

            <span class="egw-toolbar-spacer"></span>

            <button type="button" class="egw-export-video-btn" id="egwExportVideoBtn">
              ${escapeHtml(tr.edgeGuardWorkshopExportVideo)}
            </button>
          </div>

          <!-- Row 2: filters + display toggles -->
          <div class="egw-toolbar-row egw-toolbar-row-filters">
            <select id="egwFilterJumps" class="egw-select" title="${escapeHtml(tr.edgeGuardWorkshopFilterJumps)}">
              <option value="all" ${sel(f.jumps === "all")}>${escapeHtml(tr.edgeGuardWorkshopAllJumps)}</option>
              <option value="0" ${sel(f.jumps === 0)}>0 Jumps</option>
              <option value="1" ${sel(f.jumps === 1)}>1 Jump</option>
              <option value="2" ${sel(f.jumps === 2)}>2 Jumps</option>
              <option value="3" ${sel(f.jumps === 3)}>3 Jumps</option>
              <option value="4" ${sel(f.jumps === 4)}>4 Jumps</option>
              <option value="5" ${sel(f.jumps === 5)}>5+ Jumps</option>
            </select>

            <select id="egwFilterOpponent" class="egw-select" title="${escapeHtml(tr.edgeGuardWorkshopFilterOpponent)}">
              <option value="all" ${sel(f.opponent === "all")}>${escapeHtml(tr.edgeGuardWorkshopAllOpponents)}</option>
            </select>

            <select id="egwFilterSession" class="egw-select" title="${escapeHtml(tr.edgeGuardWorkshopFilterSession)}">
              <option value="all" ${sel(f.session === "all")}>${escapeHtml(tr.edgeGuardWorkshopAllSessions)}</option>
            </select>

            <select id="egwFilterRecency" class="egw-select" title="${escapeHtml(tr.edgeGuardWorkshopFilterRecency)}">
              <option value="all" ${sel(f.recency === "all")}>${escapeHtml(tr.edgeGuardWorkshopAllTime)}</option>
              <option value="month" ${sel(f.recency === "month")}>${escapeHtml(tr.edgeGuardWorkshopLastMonth)}</option>
              <option value="since" ${sel(f.recency === "since")}>${escapeHtml(tr.edgeGuardWorkshopSinceDate)}</option>
            </select>
            <input
              type="date"
              id="egwSinceDate"
              class="egw-date-input"
              value="${escapeHtml(f.sinceDate ?? "")}"
              style="display: ${f.recency === "since" ? "inline-block" : "none"};"
            />

            <select id="egwFilterOutcome" class="egw-select" title="${escapeHtml(tr.edgeGuardWorkshopFilterOutcome)}">
              <option value="all" ${sel(f.outcome === "all")}>${escapeHtml(tr.edgeGuardWorkshopOutcomeAll)}</option>
              <option value="success" ${sel(f.outcome === "success")}>${escapeHtml(tr.edgeGuardWorkshopOutcomeSuccess)}</option>
              <option value="fail" ${sel(f.outcome === "fail")}>${escapeHtml(tr.edgeGuardWorkshopOutcomeFail)}</option>
            </select>

            <span class="egw-toolbar-spacer"></span>

            <button
              type="button"
              class="egw-toggle-btn ${this.mirrorToRight ? "active" : ""}"
              id="egwMirrorBtn"
              aria-pressed="${this.mirrorToRight ? "true" : "false"}"
              title="${escapeHtml(tr.edgeGuardWorkshopMirrorToRight)}"
            >
              ${escapeHtml(tr.edgeGuardWorkshopMirrorToRight)}
            </button>
            <button
              type="button"
              class="egw-toggle-btn ${this.showTrails ? "active" : ""}"
              id="egwTrailsBtn"
              aria-pressed="${this.showTrails ? "true" : "false"}"
              title="${escapeHtml(tr.edgeGuardWorkshopShowTrails)}"
            >
              ${escapeHtml(tr.edgeGuardWorkshopShowTrails)}
            </button>
          </div>
        </div>

        <!-- Main Body: Replay-Like Stage View & Sidebar -->
        <div class="egw-main-body">
          <!-- Stage Canvas & Playback Bar -->
          <div class="egw-stage-section">
            <div class="egw-canvas-wrap" id="egwCanvasWrap">
              <canvas id="egwCanvas" class="egw-canvas"></canvas>

              <!-- Loading Indicator -->
              <div class="egw-loading-overlay" id="egwLoadingWrap">
                <div class="egw-loading-box">
                  <div class="egw-spinner"></div>
                  <div class="egw-loading-text" id="egwProgressText">Loading replays...</div>
                  <div class="egw-progress-bar-wrap">
                    <div class="egw-progress-bar" id="egwProgressBar" style="width: 0%;"></div>
                  </div>
                </div>
              </div>

              <!-- Tooltip Overlay -->
              <div class="egw-tooltip" id="egwTooltip" style="display: none;"></div>
            </div>

            <!-- Playback Control Bar for Simultaneous Playback -->
            <div class="egw-playback-bar">
              <button type="button" class="egw-play-btn" id="egwPlayBtn">
                <span id="egwPlayIcon">&#9654;</span>
                <span id="egwPlayText">${escapeHtml(tr.edgeGuardWorkshopPlaySimultaneous)}</span>
              </button>

              <input
                type="range"
                id="egwScrubber"
                class="egw-scrubber"
                min="0"
                max="100"
                value="0"
                step="1"
              />

              <div class="egw-frame-counter" id="egwFrameCounter">Frame: 0 / 0 (0.0s)</div>

              <div class="egw-speed-group">
                <button type="button" class="egw-speed-btn" data-speed="0.5">0.5x</button>
                <button type="button" class="egw-speed-btn active" data-speed="1.0">1x</button>
                <button type="button" class="egw-speed-btn" data-speed="2.0">2x</button>
              </div>
            </div>
          </div>

          <!-- Right Sidebar: Scrolling Recovery List -->
          <aside class="egw-sidebar">
            <div class="egw-sidebar-header">
              <h3 class="egw-sidebar-title">
                Edge guards
                <span class="egw-count-badge" id="egwListCount">0</span>
              </h3>
            </div>

            <div class="egw-recovery-list" id="egwRecoveryList">
              <!-- Cards rendered here -->
            </div>
          </aside>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  /** Silently updates the URL to reflect the current filter state without
   * triggering a hashchange / re-render. */
  private updateFiltersInUrl(): void {
    if (typeof history === "undefined") return;
    const hash = recoveriesHash(this.myChar, this.oppChar, {
      rules: this.rules,
      jumps: this.filters.jumps,
      outcome: this.filters.outcome,
      recency: this.filters.recency,
      since: this.filters.sinceDate,
      opponent:
        this.filters.opponent !== "all" ? this.filters.opponent : undefined,
      session:
        this.filters.session !== "all" ? this.filters.session : undefined,
    });
    history.replaceState(null, "", hash);
  }

  private bindEvents(): void {
    const canvasEl = this.container.querySelector(
      "#egwCanvas",
    ) as HTMLCanvasElement;
    if (!canvasEl) return;

    this.canvas = new EdgeGuardCanvas(canvasEl, {
      onHoverSituation: (sit, screenPos) =>
        this.handleCanvasHover(sit, screenPos),
      onSelectSituation: (sit) => this.handleCanvasSelect(sit),
    });
    this.canvas.setIsLight(this.isLightMode());
    this.canvas.setShowTrails(this.showTrails);
    this.canvas.setShowBothSides(!this.mirrorToRight);

    // Auto-sync canvas theme with UI theme changes
    if (
      typeof MutationObserver !== "undefined" &&
      typeof document !== "undefined"
    ) {
      this.themeObserver?.disconnect();
      this.themeObserver = new MutationObserver(() => {
        this.canvas?.setIsLight(this.isLightMode());
      });
      this.themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }

    // Character pickers in header.
    // When switching the matchup we carry recency and outcome across (they are
    // user preferences, not matchup-specific) but reset jumps, opponent, and
    // session since those don't apply to the new character pair.
    const sharedFilters = () => ({
      recency: this.filters.recency,
      since: this.filters.sinceDate,
      outcome: this.filters.outcome,
    });

    const myCharSelect = this.container.querySelector(
      "#egwMyCharSelect",
    ) as HTMLSelectElement | null;
    myCharSelect?.addEventListener("change", () => {
      const newMy = parseInt(myCharSelect.value, 10);
      navigateToEdgeGuardWorkshop(newMy, this.oppChar, sharedFilters());
    });

    const oppCharSelect = this.container.querySelector(
      "#egwOppCharSelect",
    ) as HTMLSelectElement | null;
    oppCharSelect?.addEventListener("change", () => {
      const newOpp = parseInt(oppCharSelect.value, 10);
      navigateToEdgeGuardWorkshop(this.myChar, newOpp, sharedFilters());
    });

    const swapBtn = this.container.querySelector(
      "#egwSwapBtn",
    ) as HTMLButtonElement | null;
    swapBtn?.addEventListener("click", () => {
      navigateToEdgeGuardWorkshop(this.oppChar, this.myChar, sharedFilters());
    });

    // Recenter camera button
    const recenterBtn = this.container.querySelector(
      "#egwRecenterBtn",
    ) as HTMLButtonElement | null;
    recenterBtn?.addEventListener("click", () => {
      this.canvas?.recenterCamera();
    });

    // Window resize observer
    const wrap = this.container.querySelector("#egwCanvasWrap") as HTMLElement;
    if (wrap && window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        this.canvas?.resize();
      });
      ro.observe(wrap);
    }

    // Filter events — update URL silently (replaceState) so the address bar
    // stays in sync without triggering a full re-render.
    const jumpsSelect = this.container.querySelector(
      "#egwFilterJumps",
    ) as HTMLSelectElement;
    jumpsSelect?.addEventListener("change", () => {
      const val = jumpsSelect.value;
      this.filters = {
        ...this.filters,
        jumps: val === "all" ? "all" : parseInt(val, 10),
      };
      this.updateFiltersInUrl();
      this.applyFilters();
    });

    const oppSelect = this.container.querySelector(
      "#egwFilterOpponent",
    ) as HTMLSelectElement;
    oppSelect?.addEventListener("change", () => {
      this.filters = { ...this.filters, opponent: oppSelect.value };
      this.updateFiltersInUrl();
      this.applyFilters();
    });

    const sessionSelect = this.container.querySelector(
      "#egwFilterSession",
    ) as HTMLSelectElement;
    sessionSelect?.addEventListener("change", () => {
      this.filters = { ...this.filters, session: sessionSelect.value };
      this.updateFiltersInUrl();
      this.applyFilters();
    });

    const recencySelect = this.container.querySelector(
      "#egwFilterRecency",
    ) as HTMLSelectElement;
    const sinceDateInput = this.container.querySelector(
      "#egwSinceDate",
    ) as HTMLInputElement;

    recencySelect?.addEventListener("change", () => {
      const val = recencySelect.value as "all" | "month" | "since";
      if (sinceDateInput) {
        sinceDateInput.style.display =
          val === "since" ? "inline-block" : "none";
      }
      this.filters = {
        ...this.filters,
        recency: val,
        sinceDate: sinceDateInput?.value || undefined,
      };
      this.updateFiltersInUrl();
      this.applyFilters();
    });

    sinceDateInput?.addEventListener("change", () => {
      this.filters = {
        ...this.filters,
        sinceDate: sinceDateInput.value || undefined,
      };
      this.updateFiltersInUrl();
      this.applyFilters();
    });

    const outcomeSelect = this.container.querySelector(
      "#egwFilterOutcome",
    ) as HTMLSelectElement;
    outcomeSelect?.addEventListener("change", () => {
      this.filters = {
        ...this.filters,
        outcome: outcomeSelect.value as "all" | "success" | "fail",
      };
      this.updateFiltersInUrl();
      this.applyFilters();
    });

    // Trails toggle
    const trailsBtn = this.container.querySelector(
      "#egwTrailsBtn",
    ) as HTMLButtonElement | null;
    trailsBtn?.addEventListener("click", () => {
      this.showTrails = !this.showTrails;
      trailsBtn.classList.toggle("active", this.showTrails);
      trailsBtn.setAttribute("aria-pressed", String(this.showTrails));
      this.canvas?.setShowTrails(this.showTrails);
    });

    // Mirror-to-right toggle
    const mirrorBtn = this.container.querySelector(
      "#egwMirrorBtn",
    ) as HTMLButtonElement | null;
    mirrorBtn?.addEventListener("click", () => {
      this.mirrorToRight = !this.mirrorToRight;
      mirrorBtn.classList.toggle("active", this.mirrorToRight);
      mirrorBtn.setAttribute("aria-pressed", String(this.mirrorToRight));
      this.canvas?.recenterCamera(!this.mirrorToRight);
      this.applyFilters();
    });

    // Export Video
    const exportVideoBtn = this.container.querySelector(
      "#egwExportVideoBtn",
    ) as HTMLButtonElement | null;
    exportVideoBtn?.addEventListener("click", () => {
      void this.handleExportVideo();
    });

    // Playback bar controls
    const playBtn = this.container.querySelector(
      "#egwPlayBtn",
    ) as HTMLButtonElement;
    playBtn?.addEventListener("click", () => {
      this.togglePlayback();
    });

    const scrubber = this.container.querySelector(
      "#egwScrubber",
    ) as HTMLInputElement;
    scrubber?.addEventListener("input", () => {
      this.pausePlayback();
      this.currentFrame = parseInt(scrubber.value, 10);
      this.updatePlaybackFrameUI();
      this.canvas?.setPlaybackFrame(this.currentFrame);
    });

    const speedButtons = this.container.querySelectorAll(".egw-speed-btn");
    speedButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        speedButtons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.playbackSpeed = parseFloat(
          btn.getAttribute("data-speed") || "1.0",
        );
      });
    });

    // Spacebar toggles play/pause (ignore when focus is on an input/select)
    document.addEventListener("keydown", this.handleKeyDown);
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code !== "Space") return;
    const tag = (e.target as HTMLElement | null)?.tagName ?? "";
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    e.preventDefault();
    this.togglePlayback();
  };

  private populateFilterDropdowns(): void {
    const oppSelect = this.container.querySelector(
      "#egwFilterOpponent",
    ) as HTMLSelectElement | null;
    const sessionSelect = this.container.querySelector(
      "#egwFilterSession",
    ) as HTMLSelectElement | null;

    if (oppSelect) {
      const opps = Array.from(
        new Set(this.allSituations.map((s) => s.opponentName)),
      ).sort();
      for (const opp of opps) {
        const opt = document.createElement("option");
        opt.value = opp;
        opt.textContent = opp;
        oppSelect.appendChild(opt);
      }
    }

    if (sessionSelect) {
      const sessionIdsWithSituations = new Set(
        this.allSituations
          .map((s) => s.sessionId)
          .filter((s): s is string => Boolean(s)),
      );
      // Iterate sessionsById (already newest-first from groupGamesIntoSessions) rather than
      // re-sorting raw session ids, so the dropdown order matches the Search page's.
      for (const session of this.sessionsById.values()) {
        if (!sessionIdsWithSituations.has(session.id)) continue;
        const opt = document.createElement("option");
        opt.value = session.id;
        opt.textContent = `${formatSessionDate(session.startTime)} vs ${session.opponentName || "?"}`;
        sessionSelect.appendChild(opt);
      }
    }
  }

  private applyFilters(): void {
    const filtered = filterEdgeGuardSituations(
      this.allSituations,
      this.filters,
    );
    this.filteredSituations = applyMirrorDisplay(
      filtered,
      this.mirrorToRight,
    ) as EdgeGuardSituationData[];

    // Compute maxFrames for scrubber
    this.maxFrames = this.filteredSituations.reduce(
      (max, sit) => Math.max(max, sit.trajectory.length),
      0,
    );

    const scrubber = this.container.querySelector(
      "#egwScrubber",
    ) as HTMLInputElement | null;
    if (scrubber) {
      scrubber.max = String(Math.max(1, this.maxFrames));
      scrubber.value = String(this.currentFrame);
    }

    this.updateStatsBar();
    this.updatePlaybackFrameUI();
    this.renderRecoveryList();

    this.canvas?.setSituations(this.filteredSituations);
    this.canvas?.resize();
  }

  private updateStatsBar(): void {
    const total = this.filteredSituations.length;
    const successes = this.filteredSituations.filter(
      (s) => s.outcome === "success",
    ).length;
    const fails = total - successes;
    const successPct = total > 0 ? Math.round((successes / total) * 100) : 0;
    const failPct = total > 0 ? 100 - successPct : 0;

    const totalEl = this.container.querySelector("#egwStatTotal");
    const successEl = this.container.querySelector("#egwStatSuccess");
    const failEl = this.container.querySelector("#egwStatFail");

    if (totalEl)
      totalEl.textContent = t().edgeGuardWorkshopTotalRecoveries(total);
    if (successEl) successEl.textContent = `${successes} (${successPct}%)`;
    if (failEl) failEl.textContent = `${fails} (${failPct}%)`;
  }

  private renderRecoveryList(): void {
    const listEl = this.container.querySelector(
      "#egwRecoveryList",
    ) as HTMLElement | null;
    const countBadge = this.container.querySelector(
      "#egwListCount",
    ) as HTMLElement | null;
    if (!listEl) return;

    if (countBadge)
      countBadge.textContent = String(this.filteredSituations.length);

    if (this.filteredSituations.length === 0) {
      listEl.innerHTML = `
        <div class="egw-empty-list">${escapeHtml(t().edgeGuardWorkshopNoRecoveries)}</div>
      `;
      return;
    }

    listEl.innerHTML = "";

    this.filteredSituations.forEach((sit) => {
      const tierColor = this.tierColorFor(sit.effectivenessTier);
      const card = document.createElement("div");
      card.className = "egw-recovery-card";
      card.style.borderLeftColor = tierColor;
      card.setAttribute("data-id", sit.id);

      const xFormatted = Math.round(sit.startX);
      const yFormatted = Math.round(sit.startY);
      // Only show "Mirrored" when the situation is actually being displayed
      // flipped right now (mirrorToRight on AND it started on the left) -
      // with mirrorToRight off, sit.startX already reflects its natural,
      // unflipped position (see applyMirrorDisplay).
      const isCurrentlyMirrored = this.mirrorToRight && sit.wasLeft;
      const mirrorNote = isCurrentlyMirrored
        ? ` <span class="egw-mirrored-tag" title="Recovery started on left (X = ${Math.round(sit.rawStartX)}), mirrored across X=0">Mirrored</span>`
        : "";
      const tierLabel = EFFECTIVENESS_TIER_LABEL[sit.effectivenessTier];
      const hitNote = sit.edgeGuarderWasHit
        ? ` <span class="egw-hit-tag" title="The recovering player landed a hit on the edge-guarder during this situation">hit</span>`
        : "";

      card.innerHTML = `
        <div class="egw-card-header">
          <span class="egw-outcome-badge" style="background: ${tierColor}26; color: ${tierColor}; border-color: ${tierColor}66;">
            ${escapeHtml(tierLabel)}${hitNote}
          </span>
          <span class="egw-card-opp">${escapeHtml(sit.opponentName)}</span>
          <span class="egw-card-date">${escapeHtml(sit.gameDate.split("T")[0] || sit.gameDate)}</span>
        </div>

        <div class="egw-card-details">
          <div class="egw-card-row">
            <span class="egw-detail-label">Entry Pos:</span>
            <span class="egw-detail-val">(${xFormatted}, ${yFormatted})${mirrorNote}</span>
          </div>
          <div class="egw-card-row">
            <span class="egw-detail-label">Jumps:</span>
            <span class="egw-detail-val">${sit.jumpsAtEntry} remaining &middot; ${sit.damageAtEntry}%</span>
          </div>
        </div>

        <div class="egw-card-actions">
          <button type="button" class="egw-jump-btn" title="Jump to this recovery in replay match">
            🎯 ${escapeHtml(t().edgeGuardWorkshopJumpToMatch)}
          </button>
        </div>
      `;

      // Hover card highlights canvas point
      card.addEventListener("mouseenter", () => {
        this.canvas?.setHoveredId(sit.id);
        card.classList.add("card-hovered");
      });
      card.addEventListener("mouseleave", () => {
        this.canvas?.setHoveredId(null);
        card.classList.remove("card-hovered");
      });

      // Click card selects it
      card.addEventListener("click", (e) => {
        const target = e.target as HTMLElement;
        if (target.closest(".egw-jump-btn")) {
          e.stopPropagation();
          this.triggerJumpToMatch(sit);
          return;
        }
        this.canvas?.setSelectedId(sit.id);
      });

      listEl.appendChild(card);
    });
  }

  private handleCanvasHover(
    sit: EdgeGuardSituationData | null,
    screenPos: { x: number; y: number } | null,
  ): void {
    const tooltip = this.container.querySelector(
      "#egwTooltip",
    ) as HTMLElement | null;
    if (!tooltip) return;

    if (!sit || !screenPos) {
      tooltip.style.display = "none";
      return;
    }

    const xFmt = Math.round(sit.startX);
    const yFmt = Math.round(sit.startY);
    const tierColor = this.tierColorFor(sit.effectivenessTier);
    const tierIcon = EFFECTIVENESS_TIER_ICON[sit.effectivenessTier];
    const hitNote = sit.edgeGuarderWasHit
      ? ` <span class="egw-tooltip-hit">(edge-guarder was hit)</span>`
      : "";

    tooltip.innerHTML = `
      <div class="egw-tooltip-title" style="color: ${tierColor};">
        ${tierIcon} ${escapeHtml(EFFECTIVENESS_TIER_LABEL[sit.effectivenessTier])}${hitNote}
      </div>
      <div class="egw-tooltip-line"><strong>Opponent:</strong> ${escapeHtml(sit.opponentName)}</div>
      <div class="egw-tooltip-line"><strong>Position:</strong> (${xFmt}, ${yFmt}) ${this.mirrorToRight && sit.wasLeft ? "(Flipped from Left)" : ""}</div>
      <div class="egw-tooltip-line"><strong>Jumps at entry:</strong> ${sit.jumpsAtEntry}</div>
      <div class="egw-tooltip-line"><strong>Damage:</strong> ${sit.damageAtEntry}% &middot; ${sit.stocksRemaining} stocks</div>
      <div class="egw-tooltip-date">${escapeHtml(sit.gameDate.split("T")[0] || sit.gameDate)}</div>
    `;

    tooltip.style.display = "block";
    const wrap = this.container.querySelector("#egwCanvasWrap") as HTMLElement;
    const wrapRect = wrap?.getBoundingClientRect() || { left: 0, top: 0 };
    const left = screenPos.x - wrapRect.left + 16;
    const top = screenPos.y - wrapRect.top - 16;
    tooltip.style.left = `${Math.max(8, left)}px`;
    tooltip.style.top = `${Math.max(8, top)}px`;
  }

  private handleCanvasSelect(sit: EdgeGuardSituationData): void {
    // Scroll corresponding card in sidebar into view
    const card = this.container.querySelector(
      `.egw-recovery-card[data-id="${sit.id}"]`,
    ) as HTMLElement | null;
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      card.classList.add("card-selected");
      setTimeout(() => card.classList.remove("card-selected"), 1500);
    }
  }

  private triggerJumpToMatch(sit: EdgeGuardSituationData): void {
    const PRE_ROLL_FRAMES = 60;
    const POST_ROLL_FRAMES = 60;
    const clip: PlaylistClip = {
      gameId: sit.gameId,
      startFrameIndex: Math.max(0, sit.startFrameIndex - PRE_ROLL_FRAMES),
      endFrameIndex: sit.endFrameIndex + POST_ROLL_FRAMES,
      label: `${sit.outcome === "success" ? "KO" : "Recovery"} vs ${sit.opponentName}`,
    };
    this.onJumpToMatch(clip);
  }

  // ---------------------------------------------------------------------------
  // Playback loop for simultaneous replay
  // ---------------------------------------------------------------------------

  private togglePlayback(): void {
    if (this.isPlaying) {
      this.pausePlayback();
    } else {
      this.startPlayback();
    }
  }

  private startPlayback(): void {
    if (this.filteredSituations.length === 0) return;
    this.isPlaying = true;
    this.lastAnimTime = performance.now();
    this.updatePlayBtnUI();
    this.animLoop();
  }

  private async handleExportVideo(): Promise<void> {
    if (this.isExportingVideo || !this.canvas || this.maxFrames === 0) return;

    const btn = this.container.querySelector(
      "#egwExportVideoBtn",
    ) as HTMLButtonElement | null;
    if (!btn) return;

    this.pausePlayback();
    const frameToRestore = this.currentFrame;
    this.isExportingVideo = true;
    btn.disabled = true;
    const tr = t();

    try {
      const { blob } = await exportSituationsVideo(this.canvas, {
        maxFrames: this.maxFrames,
        onProgress: (elapsedSeconds, totalSeconds) => {
          btn.textContent = tr.edgeGuardWorkshopExportingVideo(
            elapsedSeconds,
            totalSeconds,
          );
        },
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `edge-guard-${this.myChar}-vs-${this.oppChar}-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      this.isExportingVideo = false;
      btn.disabled = false;
      btn.textContent = tr.edgeGuardWorkshopExportVideo;
      this.currentFrame = frameToRestore;
      this.canvas.setPlaybackFrame(Math.floor(this.currentFrame));
      this.updatePlaybackFrameUI();
    }
  }

  private pausePlayback(): void {
    this.isPlaying = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    this.updatePlayBtnUI();
  }

  public deactivate() {
    this.loadToken++;
    this.pausePlayback();
    this.themeObserver?.disconnect();
    document.removeEventListener("keydown", this.handleKeyDown);
  }

  private stopPlayback(): void {
    this.pausePlayback();
    this.currentFrame = 0;
    this.updatePlaybackFrameUI();
  }

  private animLoop(): void {
    if (!this.isPlaying) return;

    const now = performance.now();
    const dt = (now - this.lastAnimTime) / 1000;
    this.lastAnimTime = now;

    // Advance frames at 60 fps * playbackSpeed
    const frameAdvance = dt * 60 * this.playbackSpeed;
    this.currentFrame += frameAdvance;

    if (this.currentFrame >= this.maxFrames) {
      // Loop back to start
      this.currentFrame = 0;
    }

    const intFrame = Math.floor(this.currentFrame);
    this.canvas?.setPlaybackFrame(intFrame);

    const scrubber = this.container.querySelector(
      "#egwScrubber",
    ) as HTMLInputElement | null;
    if (scrubber) scrubber.value = String(intFrame);

    this.updatePlaybackFrameUI();

    this.animFrameId = requestAnimationFrame(() => this.animLoop());
  }

  private updatePlayBtnUI(): void {
    const playIcon = this.container.querySelector("#egwPlayIcon");
    const playText = this.container.querySelector("#egwPlayText");
    const tr = t();
    if (playIcon)
      playIcon.innerHTML = this.isPlaying ? "&#10074;&#10074;" : "&#9654;";
    if (playText) {
      playText.textContent = this.isPlaying
        ? tr.edgeGuardWorkshopPauseSimultaneous
        : tr.edgeGuardWorkshopPlaySimultaneous;
    }
  }

  private updatePlaybackFrameUI(): void {
    const counter = this.container.querySelector("#egwFrameCounter");
    if (!counter) return;
    const f = Math.floor(this.currentFrame);
    const secs = (f / 60).toFixed(1);
    counter.textContent = `Frame: ${f} / ${this.maxFrames} (${secs}s)`;
  }
}

function escapeHtml(s: string): string {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

/** Matches the session dropdown label format used on the Search page. */
function formatSessionDate(date: Date): string {
  const month = date.toLocaleString("en-US", { month: "short" });
  const day = date.getDate();
  const hours = date.getHours().toString().padStart(2, "0");
  const mins = date.getMinutes().toString().padStart(2, "0");
  return `${month} ${day} ${hours}:${mins}`;
}
