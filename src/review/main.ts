import { devEdition } from "../edition";
import { matchupControls, mountPickers } from "./progressPickers";
import { libraryStorage } from "../data/libraryStorage";
import { INDEX_ONLY, ANALYSIS_VERSION } from "../data/analysisVersion";
import type { GameSummary } from "../data/gameSummary";
import {
  extractAllPlayerNames,
  normalizeName,
  resolveIdentity,
} from "../data/identity";

import { stageName } from "../lookups";
import { t } from "../i18n";
import { supportsNeutralAnalysis } from "@hopskipnfall/rmgr-analysis";
import { loadSessionComment, saveSessionComment } from "../sessionComments";
import { loadMatchupComment, saveMatchupComment } from "../matchupComments";
import { loadMatchNotes } from "../notes";
import {
  navigateToMatch,
  navigateToEdgeGuardWorkshop,
  sessionHash,
} from "../router";
import { aggregateFilteredGames } from "../data/aggregate";
import {
  format,
  categories,
  history,
  periods,
  record,
  result,
  sessionsFor,
  totals,
  type Entry,
  type Session,
} from "./model";
import {
  formatBadge,
  habitSummary,
  btn,
  el,
  esc,
  day,
  clock,
  icon,
  time,
  char,
  count,
  select,
  wire,
  type Library,
} from "./shared";
import { closeGameMenu, showGameMenu } from "./gameMenu";
import { createPlayer } from "./player";
import {
  addNames,
  createIdentityDialogs,
  nameOptions,
  participationLabels,
  suggestedNameLimit,
} from "./identity";
import { identityGroups } from "./identityGroups";
import { migratePins, pinKey } from "./pins";
import "./style.css";

const host = el("study"),
  app = el("studyContent"),
  status = el("studyStatus");
let lib: Library,
  player: ReturnType<typeof createPlayer>,
  identityDialogs: ReturnType<typeof createIdentityDialogs>,
  sessions: Session[] = [],
  session: Session,
  entries: Entry[] = [],
  entry: Entry;
let sessionLink: string | undefined;
let missingSession = false;
let pending = [] as ReturnType<typeof identityGroups>;
let suggestions = [] as ReturnType<typeof extractAllPlayerNames>;
const onboardingKey = "rmgr-viewer-identity-onboarding-complete";
const selectedNames = new Set<string>();
let nameSearch = "";
let namesExpanded = false;
let onboardingComplete = false;

let lastWatched = "";
let opponent = "",
  mode = 0,
  trend = 0,
  preferred = "",
  progressID = "",
  reasons: string[] = [];
const progressPage = () => devEdition && location.hash === "#/progress";
const sessionGames = () => session?.group.games.slice().reverse() ?? [];
const isPinned = (e: Entry) =>
  !!libraryStorage().getItem(pinKey(e.me.characterId));
function pairs(rows: Entry[]) {
  const first = new Map<string, Entry>();
  for (const e of rows) {
    const previous = first.get(e.pair);
    if (!previous || previous.game.recordedAt < e.game.recordedAt)
      first.set(e.pair, e);
  }
  return [...first.values()].sort(
    (a, b) =>
      Number(isPinned(b)) - Number(isPinned(a)) ||
      b.game.recordedAt.getTime() - a.game.recordedAt.getTime(),
  );
}
let pinsMigrated = false;
function sync() {
  const games = lib.games(),
    identity = lib.identity();
  sessions = sessionsFor(games, identity);
  entries = sessions.flatMap((s) => s.entries);
  if (entries.length && !pinsMigrated) {
    migratePins();
    pinsMigrated = true;
  }
  if (!lib.standalone && !onboardingComplete && identity.aliases.size)
    finishOnboarding();
  pending = lib.standalone ? [] : identityGroups(sessions, identity);
  suggestions =
    !lib.standalone && !onboardingComplete && !identity.aliases.size
      ? extractAllPlayerNames(games)
      : [];
  // A session is keyed by its earliest game. An earlier recording can
  // arrive during a scan, so existing links also match that game by ID.
  const target = sessionLink ?? preferred;
  const selected = target
    ? (sessions.find((s) => s.group.id === target) ??
      sessions.find((s) =>
        s.group.games.some((g) => `session_${g.id}` === target),
      ))
    : undefined;
  missingSession = !!sessionLink && !selected;
  session = selected ?? sessions[0]!;
  if (selected) preferred = selected.group.id;
  entry = entries.find((e) => e.pair === progressID) ?? pairs(entries)[0]!;
  if (entry && !opponents().includes(opponent)) opponent = "";
}
function selectSession(g: GameSummary) {
  if (!sessions.length) sync();
  const selected = sessions.find((s) =>
    s.group.games.some((x) => x.id === g.id),
  );
  if (selected) {
    lastWatched = g.id;
    session = selected;
    preferred = session.group.id;
    const me = session.entries.find((e) => e.game === g);
    if (me) progressID = me.pair;
  }
}
// The three paths are schematic. Actual moments always come from the replay.
const platformArt = `<svg class="stage-art" viewBox="0 0 460 188" fill="none" aria-hidden="true">
 <g stroke="currentColor" stroke-width="1.5">
  <path opacity=".42" d="M36 141h388M230 4v172" stroke-dasharray="3 6"/>
  <path d="M65 141h330l-24 14h-282z" fill="currentColor" opacity=".12"/>
  <path stroke-width="4" d="M65 141h330M90 81h67m146 0h67M196 32h68"/>
  <path class="guide" d="M99 134Q166 -36 241 124" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 9"/>
  <circle cx="101" cy="129" r="5"/><circle cx="132" cy="71" r="6"/>
  <circle cx="227" cy="96" r="9" fill="currentColor"/>
 </g>
 <g stroke="var(--rm-warm)" stroke-width="2">
  <path d="M259 103Q301 0 412 47" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 9"/>
  <circle cx="259" cy="103" r="10" fill="var(--rm-warm)"/>
  <path d="M403 37l12 11-14 4"/>
 </g>
 <path stroke="var(--text)" stroke-linecap="round" stroke-width="2" d="M243 93l3-13m3 14 7-7m-14 22-1 12m-4-13-7 5"/>
 <path stroke="currentColor" d="M56 55V41h14m320 0h14v14M56 154v14h14m320 0h14v-14" opacity=".45"/>
</svg>`;
let scanning = false;
// The library asks only for a folder. Single files are for when there is no
// library to put them in (the public website, or storage that won't open).
function imports() {
  if (lib.standalone) return btn("files", "Open replay", "primary");
  if (lib.desktop && lib.folderConfigured)
    return btn("rescan", "Rescan", "outline");
  if (sessions.length) return "";
  return btn(
    "folder",
    lib.desktop ? "Choose folder" : "Open folder",
    "primary",
  );
}
// The scene is decoration. Reuse the renderer's drawings and leave all
// matchup and result text in the game list.
function figures(left: number, right: number) {
  const a = icon(left),
    b = icon(right);
  if (!a || !b) return "";
  return `<div class="gameArt" aria-hidden="true">${a}<span>vs</span>${b}</div>`;
}

function welcome() {
  if (lib.standalone && !lib.desktop)
    return `<div class="welcome">${platformArt}
  <div class="eyebrow">Smash 64 · Replay viewer</div><h1>Watch a replay</h1>
  <p>Open or drop one .rmgr file to watch and review it here.<br>Your recording stays on this device. Changes last for this replay only.</p>
  <div class="rm-row">${imports()}</div>
  <p>For sessions and saved notes,<br><a class="link" href="https://github.com/hopskipnfall/rmgr-viewer/releases">get the desktop app →</a></p></div>`;

  if (lib.folderConfigured)
    return `<div class="welcome">${platformArt}
      <h1>No games yet</h1>
      <p>New recordings will appear here. To change your replay folder, open <a class="link" href="#/settings">Settings</a>.</p>
      <div class="rm-row">${imports()}</div></div>`;
  return `<div class="welcome">${platformArt}
 <div class="eyebrow">Smash 64 · Replay library</div><h1>Watch your matches</h1>
 <p>${lib.standalone ? "Library storage is unavailable. Changes will last only for this session." : lib.desktop ? "Choose the folder where RMG-K saves your .rmgr files.<br>We’ll index games for playback. You decide when to analyze them." : "Open your .rmgr folder to browse sessions, replay games<br>and jump to the moments you want to study."}</p>
 <div class="rm-row">${imports()}</div></div>`;
}
const onboardingSelection = () =>
  suggestions
    .map(({ name }) => name)
    .filter((name) => selectedNames.has(normalizeName(name)));
const selectedLabel = () => `${onboardingSelection().length} selected`;

function nameToggleLabel() {
  return namesExpanded
    ? "Show fewer"
    : `Show all ${count(suggestions.length, "name")}`;
}
function refreshNames() {
  const names = el("identityNames");
  names.scrollTop = 0;
  names.innerHTML = nameOptions(
    suggestions,
    selectedNames,
    nameSearch,
    namesExpanded,
  );
  const toggle = el("identityToggle");
  if (toggle) {
    toggle.hidden = !!nameSearch.trim();
    toggle.textContent = nameToggleLabel();
    toggle.setAttribute("aria-expanded", String(namesExpanded));
  }
}
function onboarding() {
  return `<section class="sheet identity-onboarding" aria-labelledby="onboarding-title">
    <h2 id="onboarding-title">Which names are yours?</h2>
    <p>Select all the in-game names you play under to identify your games.</p>
    <div class="rm-row"><label class="identity-search"><span class="identity-sr">Search player names</span><input type="search" id="identitySearch" placeholder="Search player names" value="${esc(nameSearch)}" aria-controls="identityNames"></label>
    ${suggestions.length > suggestedNameLimit ? `<button type="button" class="link" id="identityToggle" data-rm="toggleNames" aria-expanded="${namesExpanded}" aria-controls="identityNames" ${nameSearch.trim() ? "hidden" : ""}>${nameToggleLabel()}</button>` : ""}</div>
    <div id="identityNames" class="identity-names">${nameOptions(suggestions, selectedNames, nameSearch, namesExpanded)}</div>
    <div class="rm-row identity-actions"><small id="identitySelected" role="status">${selectedLabel()}</small><button class="push" type="button" data-rm="skipIdentity">Skip for now</button><button class="primary" type="button" data-rm="saveIdentity" ${onboardingSelection().length ? "" : "disabled"}>Save names</button></div>
  </section>`;
}
function finishOnboarding() {
  onboardingComplete = true;
  try {
    localStorage.setItem(onboardingKey, "1");
  } catch {
    // Keep the card dismissed for this run if storage is unavailable.
  }
  selectedNames.clear();
  nameSearch = "";
  namesExpanded = false;
}
function correctGame(game: GameSummary) {
  const group = sessions.find(({ group }) =>
    group.games.some(({ id }) => id === game.id),
  );
  if (group) identityDialogs.correction(game, group.group.games);
}
function sessionList() {
  const identity = lib.identity();
  return sessions
    .map((s, i) => {
      const g = s.group;
      const pics = [
        ...new Set(g.games.flatMap((x) => x.ports.map((p) => p.characterId))),
      ].slice(0, 4);
      const current = !missingSession && s === session;
      return `<a href="${sessionHash(g.id)}" class="session${current ? " active" : ""}" data-rm="session:${i}" ${current && sessionLink ? 'aria-current="page"' : ""}>
        <div class="rm-row session-time"><small>${day(g.startTime)} · ${clock(g.startTime)}</small>${participationLabels(g.games, identity)}</div><b>${esc(g.opponentName || "Local games")}</b><div class="rm-row">${pics.map(icon).join("")}<small class="push">${count(g.games.length)}</small></div></a>`;
    })
    .join("");
}
function gameRow(g: GameSummary, i: number) {
  const e = session.entries.find((x) => x.game === g),
    ports = e ? [e.me, e.opp] : g.ports;
  const notes = loadMatchNotes(g.id).length;
  const archived = lib.archived?.(g);
  const manage =
    lib.manage || lib.editNames || g.ports.length === 2
      ? `<button type="button" class="manageGame" data-rm="gameOptions:${i}" aria-label="Options for game ${i + 1}" title="Game options" aria-haspopup="menu" aria-expanded="false">•••</button>`
      : "";
  const playLabel =
    lastWatched === g.id ? '<span class="watched">Last viewed</span>' : "";
  const state =
    g.analysisVersion === INDEX_ONLY
      ? " · Not analyzed"
      : g.analysisVersion !== undefined &&
          g.analysisVersion !== ANALYSIS_VERSION
        ? " · Stats v" + g.analysisVersion
        : "";
  const identityStatus = e ? "" : participationLabels([g], lib.identity());
  const metadata = `<small class="gameMeta">${clock(g.recordedAt)}${state} ${identityStatus}${archived ? " · Archived · stats only" : ""}${notes ? " · " + count(notes, "note") : ""} ${playLabel}</small>`;
  const banner =
    ports.length === 2
      ? figures(ports[0]!.characterId, ports[1]!.characterId)
      : "";
  const play = btn(
    "game:" + i,
    `<time>${String(i + 1).padStart(2, "0")}</time><div><div class="rm-row fighters">${ports.map((p, i) => `<span class="rm-fighter">${icon(p.characterId)}${esc(char(p.characterId))}${e && i === 0 ? '<span class="rm-you">You</span>' : ""}</span>`).join("<small>vs.</small>")}</div>${metadata}</div><span class="stageName">${esc(stageName(g.stageId))}</span>${format(g) === "Other" ? '<span aria-hidden="true"></span>' : formatBadge(g)}<time>${time(g.frameCount)}</time><small>${e ? result(e) : "–"}</small><span class="playmark">${archived ? "ⓘ" : "▶"}</span>`,
    "game",
  );
  return `<div class="gameRow">${play}${banner}${manage}</div>`;
}
const questions = [
  "I got hit in neutral",
  "My opponent made it back",
  "I missed my recovery",
];
function shortcuts(rows: Entry[]) {
  // A freshly detected queue might not agree with a historical summary.
  // Offer an explicit, uncached review instead of displaying misleading counts.
  if (
    rows.some(
      ({ game }) =>
        game.analysisVersion !== undefined &&
        game.analysisVersion !== ANALYSIS_VERSION,
    )
  ) {
    return (
      '<small>Find moments on demand without replacing saved stats.</small><div class="shortcuts">' +
      questions
        .map((q, i) => btn("review:" + i, esc(q) + " →", "shortcut"))
        .join("") +
      "</div>"
    );
  }
  if (!rows.some((e) => supportsNeutralAnalysis(e.game.stageId)))
    return `<p>${t().neutralAnalysisDreamLandOnly}</p>`;
  const n = categories.slice(0, 3).map((c) => {
    const t = totals(rows, c);
    return t.count - t.wins;
  });
  return `<div class="shortcuts">${questions
    .map((q, i) => {
      const label = `<span>${q}</span><b>${n[i]} ${n[i] ? '<i aria-hidden="true">→</i>' : ""}</b>`;
      return n[i]
        ? btn("review:" + i, label, "shortcut")
        : `<div class="shortcut">${label}</div>`;
    })
    .join("")}</div>`;
}
function note(label: string, value: string) {
  return `<label class="rm-note">${label}<textarea id="rmNote" placeholder="${progressPage() ? "What will you try next session?" : "What do you want to remember?"}" rows="2">${esc(value)}</textarea></label><small id="noteStatus"></small>`;
}
function sessionIdentityGroups() {
  return lib.standalone ? [] : identityGroups([session], lib.identity());
}
function sessionBody() {
  const g = session.group,
    rows = session.entries.filter(playable),
    games = sessionGames();
  const playerLink = identityReviewLink(true);
  const names = new Set(rows.map((row) => row.me.playerName.trim()));
  const playedAs = names.size === 1 && rows[0]?.me.playerName.trim();
  const endsNextDay = day(g.startTime) !== day(g.endTime);
  const duration =
    g.totalDurationFrames < 1800
      ? "Under 1 min"
      : Math.round(g.totalDurationFrames / 3600) + " min";
  return `<div class="rm-row sessionHero"><div><div class="eyebrow">${day(g.startTime)} · ${clock(g.startTime)}–${endsNextDay ? day(g.endTime) + " · " : ""}${clock(g.endTime)}</div><h1>${esc(g.opponentName || "Local games")}</h1><small>${count(games.length)} · ${duration} played ${session.entries.length ? " · " + record(session.entries) : ""}${g.twelveCharacterBattles?.length ? " · 12 Character Battle" : ""}</small></div><div class="rm-row push">${lib.editNames ? btn("editNames", "Edit names", "link") : ""}${games.some((game) => !lib.archived?.(game)) ? btn("search", "Find clips", "outline") : ""}</div></div>
 <div class="rm-row heading"><h2>Games</h2>${playerLink || `<small>${games.every((game) => lib.archived?.(game)) ? "Archived recordings" : "Choose a game to watch"}</small>`}</div>
 <div class="gameTable" role="region" aria-label="Session games">${games.map(gameRow).join("")}</div>
 ${note("Session notes", loadSessionComment(g.id))}
 ${
   rows.length
     ? `<div class="rm-row heading"><h2>Review session</h2><small>${count(rows.length)}${playedAs ? " as " + esc(playedAs) : ""}</small></div>${shortcuts(rows)}`
     : session.entries.length
       ? "<p>Restore the recordings to review moments from this session.</p>"
       : ""
 }`;
}
const allSessions = '<a class="all-sessions" href="#/">← All sessions</a>';
function identityReviewLink(inSession = false) {
  const groups = inSession ? sessionIdentityGroups() : pending;
  const total = groups.reduce((n, g) => n + g.games.length, 0);
  if (!total) return "";
  return `<button type="button" class="link identity-review-link" data-rm="${inSession ? "sessionIdentity" : "reviewIdentity"}" aria-haspopup="dialog">Which player are you? <small>${count(total)} ${inSession ? "in this session" : "in your library"}</small></button>`;
}
function library() {
  const reviewLink = suggestions.length ? "" : identityReviewLink();
  return `${!sessionLink && suggestions.length ? onboarding() : ""}<div class="library-layout"><aside class="sessions"><h2>Sessions</h2>${reviewLink}<div id="rmSessions">${sessionList()}</div></aside>
 <section class="sheet" id="rmSession">${sessionLink ? allSessions : ""}${missingSession ? '<h1>Session unavailable</h1><p>Choose another session or check your replay folder in <a class="link" href="#/settings">Settings</a>.</p>' : sessionBody()}</section></div>`;
}
const opponents = () => [
  ...new Set(
    entries.filter((e) => e.pair === entry.pair).map((e) => e.opp.playerName),
  ),
];
const groups = () => history(sessions, entry.pair, opponent);
const playable = (e: Entry) => !lib.archived?.(e.game);
const selected = () => periods(groups(), mode)[0].filter(playable);
const titles = [
  "Neutral Score",
  "Recoveries stopped",
  "Successful recoveries",
  "Ledge traps won",
  "Successful ledge getups",
];
const rate = (rows: Entry[], i: number) => {
  const t = totals(rows, categories[i]!);
  return t.rate === null
    ? "—"
    : `<b>${t.rate}%</b> <small>${t.wins}/${t.count}</small>`;
};
function progress() {
  if (!entry)
    return `<div class="sheet"><h1>Progress</h1><p>${pending.length ? "Choose which player you are to see your progress here." : "Your progress will appear when your games are in the library."}</p>${identityReviewLink()}</div>`;
  const list = groups(),
    [recent, previous] = periods(list, mode);
  const stats = aggregateFilteredGames(
    recent.map((e) => ({
      summary: e.game,
      yourPort: e.me.port,
      oppPort: e.opp.port,
    })),
  );
  const won = stats.openingsWonByReason,
    lost = stats.openingsLostByReason;
  reasons = [...new Set([...Object.keys(won), ...Object.keys(lost)])];
  const by = (data: Record<string, number | undefined>, k: string) =>
    data[k] ?? 0;
  reasons = reasons.filter((k) => by(won, k) || by(lost, k));
  reasons.sort((a, b) => by(lost, b) - by(lost, a) || by(won, b) - by(won, a));
  const available = recent.filter(playable).length;
  const openingLink = (action: string, label: string) =>
    available ? btn(action, label, "link") : `<span>${label}</span>`;
  const cell = (n: number, action: string) =>
    n ? openingLink(action, String(n)) : "—";
  const share =
    stats.openingShare === null ? null : Math.round(stats.openingShare);
  const comparison = previous.length
    ? count(new Set(previous.map((e) => e.session)).size, "session")
    : "No earlier games";
  const heading = `<div class="rm-row rm-progress-title"><h1>Progress</h1>${matchupControls(pairs(entries), entry)}</div>
 <div class="rm-row progress-filters">${identityReviewLink()}<div class="rm-row push">${select("rmOpponent", "Opponent", ["All opponents", ...opponents()], opponents().indexOf(opponent) + 1)}${select("rmMode", "Comparison", ["Latest vs. previous five", "Last five vs. five before", "Latest vs. all earlier"], mode)}</div></div>
`;
  if (entry.game.analysisVersion === INDEX_ONLY)
    return (
      heading +
      '<section class="sheet"><h2>Ready to watch</h2><p>Analyze these games to see your Progress. You can still review moments from the session.</p></section>'
    );
  if (!list.flat().some((e) => supportsNeutralAnalysis(e.game.stageId)))
    return (
      heading +
      `<section class="sheet"><p>${t().neutralAnalysisDreamLandOnly}</p>${note("Practice focus", loadMatchupComment(entry.me.characterId, entry.opp.characterId))}</section>`
    );
  return (
    heading +
    `<div class="progress-layout"><section class="sheet">

 <div class="eyebrow">${count(recent.length)} · ${count(new Set(recent.map((e) => e.session)).size, "session")} · ${esc(lib.identity().displayName)}</div>
 <div class="rm-row score-heading"><h2>Neutral Score</h2><div class="score push">${share === null ? "—" : share + "%"}</div></div>
 <small>Share of detected openings you initiated. ${entry.game.analysisVersion !== undefined && entry.game.analysisVersion !== ANALYSIS_VERSION ? "Historical counts. Reviewing moments uses today’s detectors." : ""}</small>
 ${share === null ? "" : `<div class="shareTrack" aria-hidden="true"><div style="width:${share}%"></div></div>`}
 <div class="rm-row openingTotals">${openingLink("created", stats.openingsWon + " created")}${openingLink("conceded", stats.openingsLost + " conceded")}</div>
 <small class="playHint">${available === recent.length ? "Select a count to watch those openings." : available ? "Counts include archived games. Playback skips those games." : "Archived stats · Restore recordings for playback."}</small>
 <div class="breakdown"><small>Opening context</small><small>Created</small><small>Conceded</small></div>
 ${reasons.map((r, i) => `<div class="breakdown"><span>${esc(r.replaceAll("-", " "))}</span><span>${cell(by(won, r), "won:" + i)}</span><span>${cell(by(lost, r), "lost:" + i)}</span></div>`).join("")}
 <p>${stats.damagePerOpening?.toFixed(1) ?? "—"} damage per opening · ${stats.openingsConvertedToKill} led to a KO</p>
 <details><summary>Game results</summary>${record(recent)} · ${stats.winRatePct === null ? "—" : Math.round(stats.winRatePct) + "% wins"}</details></section>
 <section class="sheet"><h2>Session trends</h2>
 <p class="comparison">${previous.length ? `Comparing ${count(recent.length)} with ${count(previous.length)} from ${comparison}.` : "No earlier sessions for this matchup yet."}</p>
 <div class="metric"><small>Situation</small><small>${mode === 1 ? "Recent" : "Latest"}</small><small>Earlier</small></div>
 ${categories.map((_, i) => `<div class="metric">${btn("trend:" + i, titles[i]!, trend === i ? "active" : "")}<span>${rate(recent, i)}</span><span>${rate(previous, i)}</span></div>`).join("")}
 <h3>${titles[trend]} by session</h3><div class="historyList">${list
   .map((set, i) => {
     const g = set[0]!.session,
       t = totals(set, categories[trend]!);
     return `<div class="rm-history"><span>${day(g.startTime)} · ${clock(g.startTime)}<small>${esc(g.opponentName)} · ${count(set.length)}</small></span><div class="track"><div style="width:${t.rate ?? 0}%"></div></div><span>${rate(set, trend)}</span>${!set.some(playable) ? "Archived" : t.count ? btn("past:" + i, "Watch", "link") : "—"}</div>`;
   })
   .join("")}</div>
 ${note("Practice focus", loadMatchupComment(entry.me.characterId, entry.opp.characterId))}
 <div class="practice"><h3>Under a side platform · Dream Land</h3>
 <small>Review positions with your opponent above you. Log your own choice to track how often you moved inward.</small>
 <div class="metric"><small>Recent</small><span>${habitSummary(recent)}</span></div>
 <div class="metric"><small>Earlier</small><span>${habitSummary(previous)}</span></div>
 <div class="rm-row">${available ? btn("position", "Review positions", "outline") : ""}${list.some((set) => set.some(playable)) ? btn("workshop", "Edge guard workshop →", "link") : ""}</div></div>
 </section></div>`
  );
}
function scanButtons() {
  if (!lib.desktop) return;
  for (const b of app.querySelectorAll<HTMLButtonElement>(
    '[data-rm="folder"],[data-rm="rescan"]',
  )) {
    b.disabled = scanning;
    if (b.dataset.rm === "rescan")
      b.textContent = scanning ? "Scanning…" : "Rescan";
  }
}
let clearPickers: (() => void) | undefined;
function render() {
  clearPickers?.();
  clearPickers = undefined;
  closeGameMenu();
  if (host.hidden) return;
  const empty = !sessions.length;
  host.classList.toggle("missing-session", missingSession);
  app.innerHTML = empty
    ? `${sessionLink ? allSessions : ""}${welcome()}`
    : `<div class="rm-wrap">${progressPage() ? "" : `<div class="rm-row rm-top"><small>${count(sessions.length, "session")} · ${count(lib.games().length)}</small><div class="rm-row push">${imports()}</div></div>`}${progressPage() ? progress() : library()}</div>`;
  if (app.querySelector("#rmMe")) {
    clearPickers = mountPickers(
      app,
      pairs(entries),
      entry,
      isPinned,
      (next) => {
        entry = next;
        progressID = next.pair;
        opponent = "";
        render();
      },
    );
  }
  scanButtons();
}
function openGameMenu(trigger: HTMLButtonElement, pointer?: MouseEvent) {
  const index = Number(trigger.dataset.rm?.split(":")[1]);
  const game = sessionGames()[index];
  if (!game) return;
  const entry = session.entries.find((x) => x.game === game);
  const subset = entry
    ? session.entries.filter((x) => x.pair === entry.pair)
    : [];
  showGameMenu(
    trigger,
    game,
    lib,
    () => correctGame(game),
    () => scanning,
    entry
      ? {
          summary: `${count(subset.length)} this session<br>Neutral ${rate(subset, 0)}`,
          progress: devEdition ? () => act("progress", index) : undefined,
          workshop: subset.some(playable)
            ? () => act("workshop", index)
            : undefined,
        }
      : undefined,
    pointer,
  );
}
function act(cmd: string, i: number) {
  switch (cmd) {
    case "folder":
      lib.folder();
      return;
    case "files":
      lib.files();
      return;
    case "rescan":
      el("rescanBtn").click();
      return;
    case "editNames":
      lib.editNames?.(sessionGames());
      return;
    case "sessionIdentity": {
      const groups = sessionIdentityGroups();
      if (groups.length === 1)
        identityDialogs.correction(
          groups[0]!.games[0]!,
          session.group.games,
          "session",
        );
      else if (groups.length) identityDialogs.review(groups, "session");
      return;
    }
    case "reviewIdentity":
      if (pending.length) identityDialogs.review(pending);
      return;
    case "toggleNames":
      namesExpanded = !namesExpanded;
      refreshNames();
      return;
    case "skipIdentity":
    case "saveIdentity": {
      if (cmd === "saveIdentity") {
        const names = onboardingSelection();
        if (!names.length) return;
        try {
          lib.setIdentity(addNames(lib.identity(), names));
        } catch {
          status.textContent = "Could not save your names. Try again.";
          return;
        }
      }
      status.textContent = "";
      finishOnboarding();
      refreshLibrary();
      app
        .querySelector<HTMLElement>(".identity-review-link, .session.active")
        ?.focus();
      return;
    }
    case "gameOptions": {
      const trigger = app.querySelector<HTMLButtonElement>(
        `[data-rm="gameOptions:${i}"]`,
      );
      if (trigger) openGameMenu(trigger);
      return;
    }
    case "game": {
      const game = sessionGames()[i]!;
      if (lib.archived?.(game)) {
        if (!scanning) lib.manage?.(game);
      } else navigateToMatch(game.id);
      return;
    }
    case "search":
      lib.search(session.group.id);
      return;
    case "review":
      void player.find(session.entries.filter(playable), i, true);
      return;
    case "workshop":
    case "progress": {
      const e = progressPage()
        ? entry
        : session.entries.find((x) => x.number === i + 1)!;
      progressID = e.pair;
      if (!progressPage()) opponent = "";
      if (cmd === "progress") location.hash = "#/progress";
      else
        navigateToEdgeGuardWorkshop(e.me.characterId, e.opp.characterId, {
          rules: e.game.rules ?? "Unknown",
          ...(progressPage()
            ? { opponent: opponent || undefined }
            : { session: session.group.id }),
        });
      return;
    }
    case "pin": {
      const k = pinKey(entry.me.characterId);
      if (isPinned(entry)) libraryStorage().removeItem(k);
      else libraryStorage().setItem(k, "1");
      render();
      app
        .querySelector<HTMLButtonElement>("#rmMe button")
        ?.focus({ preventScroll: true });
      return;
    }
    case "trend":
      trend = i;
      break;
    case "won":
    case "lost":
    case "created":
    case "conceded":
      void player.find(
        selected(),
        cmd === "won" || cmd === "created" ? 3 : 0,
        true,
        reasons[i],
      );
      return;
    case "past":
      void player.find(
        groups()[i]!.filter(playable),
        [10, 4, 5, 6, 7][trend]!,
        true,
      );
      return;
    case "position":
      void player.find(selected(), 9, true);
      return;
  }
  render();
}
// New games can appear while the player is reading a session or typing a note.
// Keep the selected session and scroll positions across each imported batch.
function refreshLibrary() {
  if (host.hidden) return;
  const side = el("rmSessions")?.scrollTop ?? 0;
  const scroll = host.scrollTop;
  const note = app.querySelector<HTMLTextAreaElement>("#rmNote");
  const editing = note && note === document.activeElement;
  const search = app.querySelector<HTMLInputElement>("#identitySearch");
  const searching = search && search === document.activeElement;
  const namesScroll = app.querySelector("#identityNames")?.scrollTop;
  const prev = progressPage() ? entry?.pair : session?.group.id;
  if (session && (editing || scroll)) preferred = session.group.id;
  if (progressPage() && entry) progressID = entry.pair;
  sync();
  render();
  const same = prev === (progressPage() ? entry?.pair : session?.group.id);
  const next = app.querySelector<HTMLTextAreaElement>("#rmNote");
  if (editing && same && next) {
    const { selectionStart, selectionEnd, scrollTop } = note;
    next.replaceWith(note);
    note.focus({ preventScroll: true });
    note.setSelectionRange(selectionStart, selectionEnd);
    note.scrollTop = scrollTop;
    el("noteStatus").textContent = "Saved locally";
  }
  const nextSearch = app.querySelector<HTMLInputElement>("#identitySearch");
  if (searching && nextSearch) {
    nextSearch.replaceWith(search);
    search.focus({ preventScroll: true });
  }
  const names = app.querySelector("#identityNames");
  if (names && namesScroll) names.scrollTop = namesScroll;
  const list = el("rmSessions");
  if (list) list.scrollTop = side;
  host.scrollTop = scroll;
}
export const review = {
  connect(library: Library) {
    lib = library;
    pinsMigrated = false;
    try {
      onboardingComplete = localStorage.getItem(onboardingKey) === "1";
    } catch {
      // Keep working if local storage is unavailable.
    }
    selectedNames.clear();
    nameSearch = "";
    namesExpanded = false;
    identityDialogs = createIdentityDialogs(
      lib,
      refreshLibrary,
      (game, choice) => {
        const command = (document.activeElement as HTMLElement | null)?.dataset
          .rm;
        if (!host.hidden) refreshLibrary();
        else sync();
        if (
          host.hidden &&
          !el("watchBar").hidden &&
          lib.player.activeGameId === game.id
        ) {
          const latest = lib.games().find(({ id }) => id === game.id) ?? game;
          const resolved = resolveIdentity(latest, lib.identity());
          if (resolved.kind === "me" && resolved.port === choice)
            lib.player.selectPerspective(resolved.port);
          player.refreshIdentity(latest);
        }
        if (command) {
          const root = host.hidden ? el("watchBar") : app;
          (
            root.querySelector<HTMLElement>(`[data-rm="${command}"]`) ??
            root.querySelector<HTMLElement>(".session.active")
          )?.focus({ preventScroll: true });
        }
      },
    );
    player = createPlayer(
      lib,
      () => entries,
      () => sessionGames().filter((g) => !lib.archived?.(g)),
      selectSession,
      correctGame,
    );
    wire(app, act);
    app.oncontextmenu = (event) => {
      const target = event.target as Element;

      const trigger = target
        .closest(".gameRow")
        ?.querySelector<HTMLButtonElement>(".manageGame");
      if (!trigger) return;
      event.preventDefault();
      openGameMenu(trigger, event.clientX || event.clientY ? event : undefined);
    };
    app.oninput = (e) => {
      const t = e.target as HTMLInputElement;
      if (t.id === "identitySearch") {
        nameSearch = t.value;
        refreshNames();
        return;
      }
      if (t.id === "rmNote") {
        if (progressPage())
          saveMatchupComment(
            entry.me.characterId,
            entry.opp.characterId,
            t.value,
          );
        else saveSessionComment(session.group.id, t.value);
        el("noteStatus").textContent = "Saved locally";
      }
    };
    app.onchange = (e) => {
      const input = e.target as HTMLInputElement;
      if (input.dataset.player !== undefined) {
        const name = normalizeName(input.dataset.player);
        if (input.checked) selectedNames.add(name);
        else selectedNames.delete(name);
        el("identitySelected").textContent = selectedLabel();
        const save = app.querySelector<HTMLButtonElement>(
          '[data-rm="saveIdentity"]',
        )!;
        save.disabled = !onboardingSelection().length;
        return;
      }
      const t = e.target as HTMLSelectElement,
        i = +t.value;
      status.textContent = "";
      switch (t.id) {
        case "rmMode":
          mode = i;
          break;
        case "rmOpponent":
          opponent = opponents()[i - 1] ?? "";
          break;
        default:
          return;
      }
      render();
    };
  },
  updated: refreshLibrary,
  scanning(active: boolean) {
    scanning = active;
    scanButtons();
  },
  visible(show: boolean, id?: string) {
    closeGameMenu();
    if (!show) {
      clearPickers?.();
      clearPickers = undefined;
    }
    sessionLink = id;
    host.classList.toggle("session-detail", !!id);
    player.hide(show);
    host.hidden = !show;
    if (show) {
      status.textContent = "";
      sync();
      render();
      const last = app
        .querySelector<HTMLElement>(".watched")
        ?.closest<HTMLElement>(".gameRow");
      host.scrollTop = 0;
      app
        .querySelector(".session.active")
        ?.scrollIntoView({ block: "nearest" });
      if (
        last &&
        last.getBoundingClientRect().bottom >
          host.getBoundingClientRect().bottom
      )
        last.scrollIntoView({ block: "center" });
    }
  },
  sessionId: () => (missingSession ? undefined : session?.group.id),
  watch(g: GameSummary, playlist: boolean) {
    sync();
    player.mount(g, playlist);
  },
  importProgress(n: number, total: number, task = "Importing") {
    player.importProgress(n, total);
    status.textContent = total ? task + " " + n + " / " + total : "";
  },
  imported(message: string) {
    status.textContent = message;
    if (!host.hidden) {
      refreshLibrary();
      player.resumeReview();
    }
  },
};
