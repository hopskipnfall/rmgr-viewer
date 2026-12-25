import { t } from "../i18n.js";
import { stageName } from "../lookups.js";
import { characterIconHtml } from "../characterIcons.js";
import type { GameSummary } from "../data/gameSummary.js";
import {
  type Identity,
  matchesAlias,
  resolvePerspectivePort,
  resolveOpponentPort,
} from "../data/identity.js";
import { hasVideoLink } from "../video/youtubeSync.js";
import { supportsNeutralAnalysis } from "@hopskipnfall/rmgr-analysis";
import { edgeGuardEffectivenessGrade } from "@hopskipnfall/rmgr-analysis/detectors";
import { groupGamesIntoSessions, type SessionGroup } from "../data/session.js";

function formatDuration(frames: number): string {
  const totalSecs = Math.floor(frames / 60);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatDate(date: Date): string {
  const month = date.toLocaleString("en-US", { month: "short" });
  const day = date.getDate();
  const hours = date.getHours().toString().padStart(2, "0");
  const mins = date.getMinutes().toString().padStart(2, "0");
  return `${month} ${day} ${hours}:${mins}`;
}

/** Time of day only - rows inside a session get their date from the session header. */
function formatTime(date: Date): string {
  const hours = date.getHours().toString().padStart(2, "0");
  const mins = date.getMinutes().toString().padStart(2, "0");
  return `${hours}:${mins}`;
}

/**
 * What every game in a session has in common. Shown once in the session
 * header and left out of each (compact) row. A null field varies within
 * the session, so rows show it.
 */
interface SessionContext {
  stageId: number | null;
  matchup: { yourChar: number; oppChar: number } | null;
  opponentName: string | null;
}

function computeSessionContext(
  games: readonly GameSummary[],
  identity: Identity,
): SessionContext {
  const first = games[0];
  const stageId =
    first && games.every((g) => g.stageId === first.stageId)
      ? first.stageId
      : null;

  const sides = games.map((g) => {
    if (g.ports.length !== 2) return null;
    const yourPort = resolvePerspectivePort(g, identity);
    if (yourPort === null) return null;
    const oppPort = resolveOpponentPort(g, yourPort);
    const you = g.ports.find((p) => p.port === yourPort);
    const opp = g.ports.find((p) => p.port === oppPort);
    if (!you || !opp) return null;
    return {
      yourChar: you.characterId,
      oppChar: opp.characterId,
      oppName: opp.playerName || `P${opp.port + 1}`,
    };
  });

  const s0 = sides[0];
  if (!s0 || sides.some((s) => s === null)) {
    return { stageId, matchup: null, opponentName: null };
  }
  const resolved = sides as NonNullable<(typeof sides)[number]>[];
  const sameMatchup = resolved.every(
    (s) => s.yourChar === s0.yourChar && s.oppChar === s0.oppChar,
  );
  const sameOpponent = resolved.every((s) => s.oppName === s0.oppName);
  return {
    stageId,
    matchup: sameMatchup
      ? { yourChar: s0.yourChar, oppChar: s0.oppChar }
      : null,
    opponentName: sameOpponent ? s0.oppName : null,
  };
}

/** A game from a lobby you were in, but that you sat out (e.g. two others played while you watched). */
function isWatchedGame(summary: GameSummary, identity: Identity): boolean {
  if (identity.aliases.size === 0) return false;
  if (summary.ports.some((p) => matchesAlias(p.playerName, identity))) {
    return false;
  }
  return (summary.lobbyNames ?? []).some((n) => matchesAlias(n, identity));
}

/**
 * Games inside a session always read in play order, earliest first, whatever
 * the list's sort order is - the sort orders the *sessions*. Matches how
 * games within a 12-character battle are already listed.
 */
function chronological(games: readonly GameSummary[]): GameSummary[] {
  return [...games].sort(
    (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
  );
}

export class GameList {
  private container: HTMLElement;
  private sortOrder: "newest" | "oldest" = "newest";
  private groupBySession = true;
  /** When set, the list is just this one session's body (12CB sections + standalone games), with no session header. */
  private singleSession: SessionGroup | null = null;
  private showGroupToggle = true;
  /**
   * Sessions the user expanded (true) or collapsed (false) this page load.
   * Any other session follows the default: only the most recent is open.
   */
  private sessionExpandedOverrides = new Map<string, boolean>();

  private onSortChanged: (sort: "newest" | "oldest") => void;
  private onSelectGame: (summary: GameSummary) => void;
  private onManualPerspectiveSet: (
    summary: GameSummary,
    port: 0 | 1 | 2 | 3,
  ) => void;
  private onRemoveGame: (id: string) => void;
  private onShowFailedEdgeGuards: (session: SessionGroup) => void;

  constructor(
    container: HTMLElement,
    onSortChanged: (sort: "newest" | "oldest") => void,
    onSelectGame: (summary: GameSummary) => void,
    onManualPerspectiveSet: (summary: GameSummary, port: 0 | 1 | 2 | 3) => void,
    onRemoveGame: (id: string) => void,
    onShowFailedEdgeGuards: (session: SessionGroup) => void,
  ) {
    this.container = container;
    this.onSortChanged = onSortChanged;
    this.onSelectGame = onSelectGame;
    this.onManualPerspectiveSet = onManualPerspectiveSet;
    this.onRemoveGame = onRemoveGame;
    this.onShowFailedEdgeGuards = onShowFailedEdgeGuards;
  }

  public setSortOrder(sort: "newest" | "oldest"): void {
    this.sortOrder = sort;
  }

  public setGroupBySession(group: boolean): void {
    this.groupBySession = group;
  }

  public setSingleSession(session: SessionGroup | null): void {
    this.singleSession = session;
  }

  public setShowGroupToggle(show: boolean): void {
    this.showGroupToggle = show;
  }

  public render(
    summaries: GameSummary[],
    identity: Identity,
    filteredCount: number,
  ): void {
    const tr = t();

    // Sort summaries
    const sorted = [...summaries].sort((a, b) => {
      const timeA = a.recordedAt.getTime();
      const timeB = b.recordedAt.getTime();
      return this.sortOrder === "newest" ? timeB - timeA : timeA - timeB;
    });

    const sessions = this.groupBySession
      ? groupGamesIntoSessions(summaries, identity, this.sortOrder)
      : [];

    let rowsHtml: string;
    if (sorted.length === 0) {
      rowsHtml = `<div class="game-list-empty">${escapeHtml(tr.noGamesMatched)}</div>`;
    } else if (this.singleSession) {
      rowsHtml = this.renderSessionBody(
        this.singleSession,
        identity,
        sorted.length === 1,
        computeSessionContext(this.singleSession.games, identity),
      );
    } else if (this.groupBySession) {
      const mostRecentId = sessions.reduce<SessionGroup | null>(
        (latest, s) => (!latest || s.startTime > latest.startTime ? s : latest),
        null,
      )?.id;
      rowsHtml = sessions
        .map((session) =>
          this.renderSessionGroup(
            session,
            identity,
            summaries.length === 1,
            session.id === mostRecentId,
          ),
        )
        .join("");
    } else {
      rowsHtml = sorted
        .map((summary) =>
          this.renderGameRow(summary, identity, sorted.length === 1),
        )
        .join("");
    }

    const listHeader = this.groupBySession
      ? tr.sessionsListHeader(sessions.length)
      : tr.gamesListHeader(filteredCount);

    this.container.innerHTML = `
      <div class="game-list-header">
        <h3>${escapeHtml(listHeader)}</h3>
        <div class="game-list-controls">
          ${
            this.showGroupToggle
              ? `<select id="gameGroupSelect" aria-label="${escapeHtml(tr.groupBySession)}">
            <option value="session" ${this.groupBySession ? "selected" : ""}>
              ${escapeHtml(tr.groupBySession)}
            </option>
            <option value="flat" ${!this.groupBySession ? "selected" : ""}>
              ${escapeHtml(tr.flatList)}
            </option>
          </select>`
              : ""
          }
          <select id="gameSortSelect" aria-label="${escapeHtml(tr.sortNewestFirst)}">
            <option value="newest" ${this.sortOrder === "newest" ? "selected" : ""}>
              ${escapeHtml(tr.sortNewestFirst)}
            </option>
            <option value="oldest" ${this.sortOrder === "oldest" ? "selected" : ""}>
              ${escapeHtml(tr.sortOldestFirst)}
            </option>
          </select>
        </div>
      </div>

      <div class="game-list-rows">
        ${rowsHtml}
      </div>
    `;

    const groupSelect = this.container.querySelector(
      "#gameGroupSelect",
    ) as HTMLSelectElement;
    groupSelect?.addEventListener("change", () => {
      this.groupBySession = groupSelect.value === "session";
      this.render(summaries, identity, filteredCount);
    });

    const sortSelect = this.container.querySelector(
      "#gameSortSelect",
    ) as HTMLSelectElement;
    sortSelect?.addEventListener("change", () => {
      this.sortOrder = sortSelect.value as "newest" | "oldest";
      this.onSortChanged(this.sortOrder);
    });

    // Session accordion headers
    const sessionHeaders =
      this.container.querySelectorAll<HTMLElement>(".session-header");
    sessionHeaders.forEach((header) => {
      header.addEventListener("click", () => {
        const groupEl = header.closest<HTMLElement>(".session-group");
        if (!groupEl) return;
        const sessionId = groupEl.dataset.sessionId;
        if (!sessionId) return;

        const expand = groupEl.classList.contains("collapsed");
        this.sessionExpandedOverrides.set(sessionId, expand);
        groupEl.classList.toggle("collapsed", !expand);
        header.setAttribute("aria-expanded", String(expand));
      });
    });

    // Session-details links: the header row toggles expand/collapse, so the
    // link must not also toggle it on its way out.
    this.container
      .querySelectorAll<HTMLElement>(".session-details-link")
      .forEach((link) => {
        link.addEventListener("click", (e) => e.stopPropagation());
      });

    // Attach row click, inline button, and remove button event listeners
    const rows = this.container.querySelectorAll<HTMLElement>(".game-row");
    rows.forEach((row) => {
      const id = row.dataset.id;
      const summary = summaries.find((s) => s.id === id);
      if (!summary) return;

      row.addEventListener("click", () => {
        this.onSelectGame(summary);
      });

      // Remove game button
      const removeBtn =
        row.querySelector<HTMLButtonElement>(".remove-game-btn");
      removeBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        this.onRemoveGame(summary.id);
      });

      // Inline manual perspective buttons
      const inlineBtns = row.querySelectorAll<HTMLButtonElement>(
        ".inline-perspective-btn",
      );
      inlineBtns.forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const port = Number(btn.dataset.port) as 0 | 1 | 2 | 3;
          this.onManualPerspectiveSet(summary, port);
        });
      });
    });
  }

  private renderSessionGroup(
    session: SessionGroup,
    identity: Identity,
    isSingleGame: boolean = false,
    isMostRecent: boolean = false,
  ): string {
    const tr = t();
    const isCollapsed = !(
      this.sessionExpandedOverrides.get(session.id) ?? isMostRecent
    );
    const context = computeSessionContext(session.games, identity);
    const dateStr = formatDate(session.startTime);
    const duration = formatDuration(session.totalDurationFrames);

    const sessionTitle = session.opponentName
      ? tr.sessionVs(session.opponentName)
      : tr.sessionSoloGame;

    const recordClass =
      session.wins > session.losses
        ? "record-positive"
        : session.losses > session.wins
          ? "record-negative"
          : "";

    const hasRecord = session.wins > 0 || session.losses > 0;
    const recordPill = hasRecord
      ? `<span class="session-stat-pill ${recordClass}">${escapeHtml(tr.sessionRecord(session.wins, session.losses))}</span>`
      : "";

    const battles = session.twelveCharacterBattles || [];
    let twelveCbPill = "";
    if (battles.length > 0) {
      const cbWins = battles.filter((b) => b.winner === "you").length;
      const cbLosses = battles.filter((b) => b.winner === "opponent").length;
      const label =
        cbWins > 0 || cbLosses > 0
          ? tr.session12CbRecord(cbWins, cbLosses)
          : `${tr.twelveCharacterBattleShort} (${battles.length})`;
      twelveCbPill = `<span class="session-stat-pill session-12cb-pill" title="${escapeHtml(tr.twelveCharacterBattleTitle)}">⚔️ ${escapeHtml(label)}</span>`;
    }

    const videoBadge = session.hasVideo
      ? `<span class="session-video-badge" title="${escapeHtml(tr.sessionVideoAttached)}">🎬 ${escapeHtml(tr.youtubeVideoTitle)}</span>`
      : "";

    const bodyHtml = this.renderSessionBody(
      session,
      identity,
      isSingleGame,
      context,
    );

    return `
      <div class="session-group${isCollapsed ? " collapsed" : ""}" data-session-id="${escapeHtml(session.id)}">
        <div class="session-header" role="button" tabindex="0" aria-expanded="${!isCollapsed}">
          <div class="session-header-left">
            <span class="session-chevron">▼</span>
            <div class="session-title">
              ${escapeHtml(sessionTitle)}
            </div>
            <span class="meta-dot">·</span>
            <span class="session-date">${escapeHtml(dateStr)}</span>
            ${
              context.matchup
                ? `<span class="meta-dot">·</span><span class="session-matchup">${characterIconHtml(context.matchup.yourChar)}<span class="vs-label">vs</span>${characterIconHtml(context.matchup.oppChar)}</span>`
                : ""
            }
            ${
              context.stageId !== null
                ? `<span class="meta-dot">·</span><span class="session-stage">${escapeHtml(stageName(context.stageId))}</span>`
                : ""
            }
          </div>
          <div class="session-header-right">
            <span class="session-stat-pill">${escapeHtml(tr.sessionGamesCount(session.games.length))}</span>
            ${recordPill}
            ${twelveCbPill}
            <span class="session-duration">⏱ ${duration}</span>
            ${videoBadge}
            <a
              class="session-details-link"
              href="#/session/${encodeURIComponent(session.id)}"
              >${escapeHtml(tr.viewSession)} →</a
            >
          </div>
        </div>
        <div class="session-body">
          ${bodyHtml}
        </div>
      </div>
    `;
  }

  /**
   * The rows inside a session: each 12-character battle as its own section
   * (games in play order), then any standalone games.
   */
  private renderSessionBody(
    session: SessionGroup,
    identity: Identity,
    isSingleGame: boolean,
    context: SessionContext,
  ): string {
    const tr = t();
    const battles = session.twelveCharacterBattles || [];
    if (battles.length > 0) {
      const cbGameIds = new Set<string>();
      battles.forEach((b) => b.games.forEach((g) => cbGameIds.add(g.id)));

      // Sort battles according to session sortOrder (by battle startTime)
      const sortedBattles = [...battles].sort((a, b) => {
        const diff = a.startTime.getTime() - b.startTime.getTime();
        return this.sortOrder === "newest" ? -diff : diff;
      });

      const sectionParts: string[] = [];

      for (const b of sortedBattles) {
        // Games within a 12CB are ALWAYS listed in chronological order
        const battleGames = [...b.games].sort(
          (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
        );

        let outcomeText: string;
        if (b.winner === "you") {
          outcomeText = tr.twelveCbWon(
            b.winnerRemainingCharacters,
            b.winnerRemainingStocks,
          );
        } else if (b.winner === "opponent") {
          outcomeText = tr.twelveCbLost(
            b.winnerRemainingCharacters,
            b.winnerRemainingStocks,
          );
        } else {
          outcomeText = b.winnerName;
        }

        const outcomeClass =
          b.winner === "you"
            ? "outcome-win"
            : b.winner === "opponent"
              ? "outcome-loss"
              : "";

        const battleRowsHtml = battleGames
          .map((bg, gIdx) =>
            this.renderGameRow(
              bg,
              identity,
              isSingleGame,
              tr.twelveCbMatchIndex(gIdx + 1, battleGames.length),
              context,
            ),
          )
          .join("");

        sectionParts.push(`
          <div class="twelve-cb-section">
            <div class="twelve-cb-section-header">
              <div class="twelve-cb-section-left">
                <span class="twelve-cb-section-icon">⚔️</span>
                <span class="twelve-cb-section-title">${escapeHtml(tr.twelveCharacterBattleTitle)}</span>
                <span class="meta-dot">·</span>
                <span class="twelve-cb-games-count">${escapeHtml(tr.sessionGamesCount(b.games.length))}</span>
              </div>
              <div class="twelve-cb-section-right">
                <span class="twelve-cb-outcome-pill ${outcomeClass}">${escapeHtml(outcomeText)}</span>
              </div>
            </div>
            <div class="twelve-cb-games-list">
              ${battleRowsHtml}
            </div>
          </div>
        `);
      }

      // Standalone games not in a 12CB (if any)
      const standaloneGames = chronological(
        session.games.filter((g) => !cbGameIds.has(g.id)),
      );
      if (standaloneGames.length > 0) {
        const standaloneRowsHtml = standaloneGames
          .map((g) =>
            this.renderGameRow(g, identity, isSingleGame, "", context),
          )
          .join("");
        sectionParts.push(standaloneRowsHtml);
      }

      return sectionParts.join("");
    } else {
      return chronological(session.games)
        .map((g) => this.renderGameRow(g, identity, isSingleGame, "", context))
        .join("");
    }
  }

  private renderGameRow(
    summary: GameSummary,
    identity: Identity,
    isSingleGame: boolean = false,
    extraBadge: string = "",
    /** Set when rendered inside a session: renders the compact one-line row. */
    context: SessionContext | null = null,
  ): string {
    const tr = t();
    const is2Player = summary.ports.length === 2;
    const stage = stageName(summary.stageId);
    const dateStr = formatDate(summary.recordedAt);
    const duration = formatDuration(summary.frameCount);
    const pulseClass = isSingleGame ? "single-game-pulse" : "";
    const hasVideo = hasVideoLink(summary.id);
    const videoBadge = hasVideo
      ? `<span class="game-video-badge" title="${escapeHtml(tr.videoAttachedBadge)}">🎬</span>`
      : "";

    if (!is2Player) {
      return `
        <div class="game-row unsupported ${pulseClass}" data-id="${summary.id}">
          <div class="game-row-header">
            <div class="game-row-meta">
              <span class="game-date">${escapeHtml(dateStr)}</span>
              <span class="meta-dot">·</span>
              <span class="game-stage">${escapeHtml(stage)}</span>
              <span class="meta-dot">·</span>
              <span class="game-duration">${duration}</span>
              ${videoBadge ? `<span class="meta-dot">·</span>${videoBadge}` : ""}
              <span class="unsupported-badge">${escapeHtml(tr.notSupportedPlayers)}</span>
            </div>
            <div class="game-row-players">
              ${summary.ports.map((p) => `${escapeHtml(p.playerName || `P${p.port + 1}`)} ${characterIconHtml(p.characterId)}`).join(" vs ")}
            </div>
            <div class="game-row-actions">
              <button class="remove-game-btn" title="${escapeHtml(tr.removeGame)}">✕</button>
              <span class="drill-in-arrow">›</span>
            </div>
          </div>
        </div>
      `;
    }

    const yourPort = resolvePerspectivePort(summary, identity);
    const isAmbiguous = yourPort === null;

    if (isAmbiguous && isWatchedGame(summary, identity)) {
      // You sat this one out: show who played, dimmed, with no "which
      // player are you?" chooser. Not counted in your stats (aggregate.ts
      // already skips games you didn't play).
      const [p0, p1] = summary.ports as [
        (typeof summary.ports)[number],
        (typeof summary.ports)[number],
      ];
      const entry = (p: typeof p0) =>
        `<span class="player-entry"><strong class="player-name">${escapeHtml(p.playerName || `P${p.port + 1}`)}</strong> <span class="char-label">${characterIconHtml(p.characterId)}</span></span>`;
      return `
        <div class="game-row watched ${context ? "compact" : ""} ${pulseClass}" data-id="${summary.id}">
          <div class="game-row-header">
            <div class="game-row-meta">
              <span class="game-date">${escapeHtml(context ? formatTime(summary.recordedAt) : dateStr)}</span>
              <span class="meta-dot">·</span>
              <span class="game-duration">${duration}</span>
              ${!context || context.stageId === null ? `<span class="meta-dot">·</span><span class="game-stage">${escapeHtml(stage)}</span>` : ""}
              ${extraBadge ? `<span class="meta-dot">·</span>${extraBadge}` : ""}
              ${videoBadge ? `<span class="meta-dot">·</span>${videoBadge}` : ""}
            </div>
            <div class="game-row-main">
              <div class="game-row-players">
                ${entry(p0)}
                <span class="vs-label">vs</span>
                ${entry(p1)}
              </div>
              <span class="watched-badge" title="${escapeHtml(tr.gameWatchedTooltip)}">${escapeHtml(tr.gameWatched)}</span>
            </div>
            <div class="game-row-actions">
              <button class="remove-game-btn" title="${escapeHtml(tr.removeGame)}">✕</button>
              <span class="drill-in-arrow">›</span>
            </div>
          </div>
        </div>
      `;
    }

    if (isAmbiguous) {
      const port0 = summary.ports[0]!;
      const port1 = summary.ports[1]!;

      const label0 = port0.playerName || `P${port0.port + 1}`;
      const label1 = port1.playerName || `P${port1.port + 1}`;

      return `
        <div class="game-row ambiguous ${pulseClass}" data-id="${summary.id}">
          <div class="game-row-header">
            <div class="game-row-meta">
              ${videoBadge}
              <span class="ambiguous-badge">⚠</span>
              <span class="game-date">${escapeHtml(dateStr)}</span>
              <span class="meta-dot">·</span>
              <span class="game-stage">${escapeHtml(stage)}</span>
              <span class="meta-dot">·</span>
              <span class="game-duration">${duration}</span>
            </div>
            <div class="game-row-players">
              <button class="inline-perspective-btn choose-btn" data-port="${port0.port}">
                ${escapeHtml(tr.imPlayer(label0))} <span class="char-label">${characterIconHtml(port0.characterId)}</span>
              </button>
              <span class="vs-label">vs</span>
              <button class="inline-perspective-btn choose-btn" data-port="${port1.port}">
                ${escapeHtml(tr.imPlayer(label1))} <span class="char-label">${characterIconHtml(port1.characterId)}</span>
              </button>
            </div>
            <div class="game-row-actions">
              <button class="remove-game-btn" title="${escapeHtml(tr.removeGame)}">✕</button>
              <span class="drill-in-arrow">›</span>
            </div>
          </div>
        </div>
      `;
    }

    const oppPort = resolveOpponentPort(summary, yourPort)!;
    const yourP = summary.ports.find((p) => p.port === yourPort)!;
    const oppP = summary.ports.find((p) => p.port === oppPort)!;

    const oppName = oppP.playerName || `P${oppP.port + 1}`;

    const hasStocks = yourP.finalStocks >= 0 && oppP.finalStocks >= 0;
    const yourWon = hasStocks && yourP.finalStocks > oppP.finalStocks;
    const yourLost = hasStocks && oppP.finalStocks > yourP.finalStocks;
    const oppWon = yourLost;
    const oppLost = yourWon;

    const stats = summary.statsByPort[yourPort];
    const statChips: string[] = [];
    const comboChips: string[] = [];

    if (stats) {
      if (stats.recoverySituations > 0) {
        const pct = Math.round(
          (stats.recoverySuccesses / stats.recoverySituations) * 100,
        );
        statChips.push(
          `<span class="game-stat-chip"><span class="chip-label">Rec</span> ${pct}% (${stats.recoverySuccesses}/${stats.recoverySituations})</span>`,
        );
      }
      if (stats.edgeGuardEffectivenessCount > 0) {
        const avg =
          stats.edgeGuardEffectivenessSum / stats.edgeGuardEffectivenessCount;
        const grade = edgeGuardEffectivenessGrade(avg);
        statChips.push(
          `<span class="game-stat-chip"><span class="chip-label">EG</span> ${grade} (${stats.edgeGuardEffectivenessCount})</span>`,
        );
      }
      if (stats.ledgeGetupSituations > 0) {
        const pct = Math.round(
          (stats.ledgeGetupSuccesses / stats.ledgeGetupSituations) * 100,
        );
        statChips.push(
          `<span class="game-stat-chip"><span class="chip-label">Getup</span> ${pct}% (${stats.ledgeGetupSuccesses}/${stats.ledgeGetupSituations})</span>`,
        );
      }
      if (stats.stocksTaken > 0 && supportsNeutralAnalysis(summary.stageId)) {
        const hitsPerStock = (
          stats.neutralHitsLanded / stats.stocksTaken
        ).toFixed(1);
        statChips.push(
          `<span class="game-stat-chip"><span class="chip-label">Neutral</span> ${hitsPerStock}/st.</span>`,
        );
      }
      if (stats.combosList && stats.combosList.length > 0) {
        stats.combosList.forEach((c) => {
          comboChips.push(
            `<span class="game-stat-chip combo-chip"><span class="chip-label">${c.hitCount} hits</span> ${c.startDamage}% → ${c.endDamage}% <span class="chip-ko">KO</span></span>`,
          );
        });
      } else if (stats.killCombos && stats.killCombos > 0) {
        comboChips.push(
          `<span class="game-stat-chip combo-chip"><span class="chip-label">Combos</span> ${stats.killCombos}</span>`,
        );
      }
    }

    const winnerStocks = Math.max(yourP.finalStocks, oppP.finalStocks);
    const stocksDetail =
      yourP.finalStocks >= 0 && oppP.finalStocks >= 0
        ? `<span class="detail-stocks">${escapeHtml(tr.finalStocksDetail(winnerStocks))}</span>`
        : "";

    const hasSupplementary =
      Boolean(stocksDetail) || statChips.length > 0 || comboChips.length > 0;

    const unevenTag = summary.isUnevenStockStart
      ? `<span class="uneven-stocks-badge" title="${escapeHtml(tr.unevenStocksTooltip(yourP.startStocks ?? 4, oppP.startStocks ?? 4))}">${escapeHtml(tr.unevenStocksBadge)}</span>`
      : "";

    if (context) {
      // Compact session row: one line of time/length, result and stat
      // chips. Stage, matchup and opponent appear only if they vary within
      // the session (otherwise the session header shows them once).
      const winnerClass = (won: boolean, lost: boolean) =>
        won ? "winner" : lost ? "loser" : "";
      const showOpponent = context.opponentName === null;
      let playersHtml = "";
      if (context.matchup === null) {
        playersHtml = `
          <div class="game-row-players">
            <span class="player-entry ${winnerClass(yourWon, yourLost)}">
              <strong class="char-name">${characterIconHtml(yourP.characterId)}</strong>
            </span>
            <span class="vs-label">vs</span>
            <span class="player-entry ${winnerClass(oppWon, oppLost)}">
              ${showOpponent ? `<strong class="player-name">${escapeHtml(oppName)}</strong>` : ""}
              <span class="char-label">${characterIconHtml(oppP.characterId)}</span>
            </span>
          </div>`;
      } else if (showOpponent) {
        playersHtml = `
          <div class="game-row-players">
            <span class="player-entry ${winnerClass(oppWon, oppLost)}">
              <strong class="player-name">${escapeHtml(oppName)}</strong>
            </span>
          </div>`;
      }

      const resultHtml =
        yourWon || yourLost
          ? `<span class="game-result ${yourWon ? "result-win" : "result-loss"}" title="${escapeHtml(tr.finalStocksDetail(winnerStocks))}">${escapeHtml(yourWon ? tr.gameResultWin(winnerStocks) : tr.gameResultLoss(winnerStocks))}</span>`
          : "";

      return `
      <div class="game-row compact ${pulseClass} ${yourWon ? "row-won" : yourLost ? "row-lost" : ""}" data-id="${summary.id}">
        <div class="game-row-header">
          <div class="game-row-meta">
            <span class="game-date">${escapeHtml(formatTime(summary.recordedAt))}</span>
            <span class="meta-dot">·</span>
            <span class="game-duration">${duration}</span>
            ${context.stageId === null ? `<span class="meta-dot">·</span><span class="game-stage">${escapeHtml(stage)}</span>` : ""}
            ${extraBadge ? `<span class="meta-dot">·</span>${extraBadge}` : ""}
            ${videoBadge ? `<span class="meta-dot">·</span>${videoBadge}` : ""}
            ${unevenTag ? `<span class="meta-dot">·</span>${unevenTag}` : ""}
          </div>
          <div class="game-row-main">
            ${playersHtml}
            ${resultHtml}
            ${statChips.length > 0 ? `<div class="game-stat-chips">${statChips.join("")}</div>` : ""}
          </div>
          <div class="game-row-actions">
            <button class="remove-game-btn" title="${escapeHtml(tr.removeGame)}">✕</button>
            <span class="drill-in-arrow">›</span>
          </div>
        </div>
        ${
          comboChips.length > 0
            ? `
        <div class="game-row-body">
          <div class="game-row-combos">
            <span class="combos-lead-label">Kill Combos:</span>
            <div class="game-stat-chips">${comboChips.join("")}</div>
          </div>
        </div>`
            : ""
        }
      </div>
    `;
    }

    return `
      <div class="game-row ${pulseClass} ${yourWon ? "row-won" : yourLost ? "row-lost" : ""}" data-id="${summary.id}">
        <div class="game-row-header">
          <div class="game-row-meta">
            <span class="game-date">${escapeHtml(dateStr)}</span>
            <span class="meta-dot">·</span>
            <span class="game-stage">${escapeHtml(stage)}</span>
            <span class="meta-dot">·</span>
            <span class="game-duration">${duration}</span>
            ${extraBadge ? `<span class="meta-dot">·</span>${extraBadge}` : ""}
            ${videoBadge ? `<span class="meta-dot">·</span>${videoBadge}` : ""}
            ${unevenTag ? `<span class="meta-dot">·</span>${unevenTag}` : ""}
          </div>
          <div class="game-row-players">
            <span class="player-entry ${yourWon ? "winner" : yourLost ? "loser" : ""}">
              <strong class="char-name">${characterIconHtml(yourP.characterId)}</strong>
            </span>
            <span class="vs-label">vs</span>
            <span class="player-entry ${oppWon ? "winner" : oppLost ? "loser" : ""}">
              <strong class="player-name">${escapeHtml(oppName)}</strong>
              <span class="char-label">${characterIconHtml(oppP.characterId)}</span>
            </span>
          </div>
          <div class="game-row-actions">
            <button class="remove-game-btn" title="${escapeHtml(tr.removeGame)}">✕</button>
            <span class="drill-in-arrow">›</span>
          </div>
        </div>
        ${
          hasSupplementary
            ? `
          <div class="game-row-body">
            <div class="game-row-stats">
              ${stocksDetail}
              ${stocksDetail && statChips.length > 0 ? `<span class="detail-divider">·</span>` : ""}
              ${statChips.length > 0 ? `<div class="game-stat-chips">${statChips.join("")}</div>` : ""}
            </div>
            ${
              comboChips.length > 0
                ? `
              <div class="game-row-combos">
                <span class="combos-lead-label">Kill Combos:</span>
                <div class="game-stat-chips">${comboChips.join("")}</div>
              </div>
            `
                : ""
            }
          </div>
        `
            : ""
        }
      </div>
    `;
  }
}

function escapeHtml(s: string): string {
  if (typeof document !== "undefined") {
    const div = document.createElement("div");
    div.textContent = s;
    return div.innerHTML;
  }
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
