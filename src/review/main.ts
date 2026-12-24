import { libraryStorage } from "../data/libraryStorage";
import { INDEX_ONLY, ANALYSIS_VERSION } from "../data/analysisVersion";
import type { GameSummary } from "../data/gameSummary";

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
  categories,
  history,
  pairing,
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
import { createPlayer } from "./player";
import "./style.css";

const host = el("study"),
  app = el("studyContent"),
  status = el("studyStatus");
let lib: Library,
  player: ReturnType<typeof createPlayer>,
  sessions: Session[] = [],
  session: Session,
  entries: Entry[] = [],
  entry: Entry;
let sessionLink: string | undefined;
let missingSession = false;
const expanded = new Set<string>();
let lastWatched = "";
let opponent = "",
  mode = 0,
  trend = 0,
  preferred = "",
  progressID = "",
  reasons: string[] = [];
const progressPage = () => location.hash === "#/progress";
const sessionGames = () => session?.group.games.slice().reverse() ?? [];
const pinKey = (e: Entry) =>
  "rmgr-viewer-pin-" +
  JSON.stringify([
    !!e.game.isBundledSample,
    lib.identity().displayName,
    e.me.characterId,
  ]);
const isPinned = (e: Entry) => !!libraryStorage().getItem(pinKey(e));
function pairs(rows: Entry[]) {
  const first = new Map<string, Entry>();
  for (const e of rows) if (!first.has(e.pair)) first.set(e.pair, e);
  return [...first.values()].sort(
    (a, b) => Number(isPinned(b)) - Number(isPinned(a)),
  );
}
function sync() {
  sessions = sessionsFor(lib.games(), lib.identity());
  entries = sessions.flatMap((s) => s.entries);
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
  if (!session) return;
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
const imports = () =>
  lib.standalone
    ? btn("files", "Open replay", "primary")
    : btn("folder", lib.desktop ? "Choose folder" : "Open folder", "primary") +
      (lib.desktop
        ? el("studyRoot").textContent
          ? btn("rescan", "Rescan", "outline")
          : btn("files", "Open replay", "outline")
        : btn("files", "Select files", "outline"));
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
  <p>For sessions, saved notes and progress over time,<br><a class="link" href="https://github.com/hopskipnfall/rmgr-viewer/releases">get the desktop app →</a></p></div>`;

  return `<div class="welcome">${platformArt}
 <div class="eyebrow">Smash 64 · Replay library</div><h1>Watch your matches</h1>
 <p>${lib.standalone ? "Library storage is unavailable. Changes will last only for this session." : lib.desktop ? "Choose the folder where RMG-K saves your .rmgr files.<br>We’ll index games for playback. You decide when to analyze them." : "Open your .rmgr folder to browse sessions, replay games<br>and jump to the moments you want to study."}</p>
 <div class="rm-row">${imports()}</div>${lib.standalone ? "" : btn("sample", "Explore sample sessions →", "link")}</div>`;
}
function identity() {
  const frequency = new Map<string, number>();
  for (const g of lib.games())
    for (const p of g.ports)
      if (p.playerName)
        frequency.set(p.playerName, (frequency.get(p.playerName) ?? 0) + 1);
  return select(
    "rmIdentity",
    "Your player tag",
    [
      "Choose your tag",
      ...[...frequency.keys()].sort(
        (a, b) => frequency.get(b)! - frequency.get(a)!,
      ),
    ],
    0,
  );
}
function sessionList() {
  return sessions
    .map((s, i) => {
      const g = s.group;
      const pics = [
        ...new Set(g.games.flatMap((x) => x.ports.map((p) => p.characterId))),
      ].slice(0, 4);
      const current = !missingSession && s === session;
      return `<a href="${sessionHash(g.id)}" class="session${current ? " active" : ""}" data-rm="session:${i}" ${current && sessionLink ? 'aria-current="page"' : ""}>
        <small>${day(g.startTime)} · ${clock(g.startTime)}</small><b>${esc(g.opponentName || "Local games")}</b><div class="rm-row">${pics.map(icon).join("")}<small class="push">${count(g.games.length)}</small></div></a>`;
    })
    .join("");
}
function gameRow(g: GameSummary, i: number) {
  const e = session.entries.find((x) => x.game === g),
    ports = e ? [e.me, e.opp] : g.ports;
  const notes = loadMatchNotes(g.id).length;
  const archived = lib.archived?.(g);
  const manage =
    lib.manage && !g.isBundledSample
      ? `<button class="manageGame" data-rm="manage:${i}" aria-label="Manage replay for game ${i + 1}" title="Manage replay">•••</button>`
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
  const metadata = `<small class="gameMeta">${clock(g.recordedAt)}${state}${archived ? " · Archived · stats only" : ""}${notes ? " · " + count(notes, "note") : ""} ${playLabel}</small>`;
  const banner =
    ports.length === 2
      ? figures(ports[0]!.characterId, ports[1]!.characterId)
      : "";
  const play = btn(
    "game:" + i,
    `<time>${String(i + 1).padStart(2, "0")}</time><div><div class="rm-row fighters">${ports.map((p, i) => `<span class="rm-fighter">${icon(p.characterId)}${esc(char(p.characterId))}${e && i === 0 ? '<span class="rm-you">You</span>' : ""}</span>`).join("<small>vs.</small>")}</div>${metadata}</div><span class="stageName">${esc(stageName(g.stageId))}</span>${formatBadge(g)}<time>${time(g.frameCount)}</time><small>${e ? result(e) : "–"}</small><span class="playmark">${archived ? "ⓘ" : "▶"}</span>`,
    "game",
  );
  if (!e) return `<div class="gameRow">${play}${banner}${manage}</div>`;
  const show = expanded.has(g.id);
  return `<div class="gameRow">${play}${banner}
    <button class="matchupToggle" data-rm="details:${i}" aria-expanded="${show}" aria-controls="matchup-${i}" aria-label="Matchup details for game ${i + 1}">Matchup</button>${manage}
    <div class="matchupDetails rm-row" id="matchup-${i}" ${show ? "" : "hidden"}>${show ? matchupDetails(e, i) : ""}</div>
  </div>`;
}
function matchupDetails(e: Entry, i: number) {
  const subset = session.entries.filter((x) => x.pair === e.pair);
  return `<span>${count(subset.length)} this session</span><span>Neutral ${rate(subset, 0)}</span><div class="rm-row push">${btn("progress:" + i, "Progress →", "link")}${subset.some(playable) ? btn("workshop:" + i, "Edge guards →", "link") : ""}</div>`;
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
function sessionBody() {
  const g = session.group,
    rows = session.entries.filter(playable),
    games = sessionGames();
  const endsNextDay = day(g.startTime) !== day(g.endTime);
  const duration =
    g.totalDurationFrames < 1800
      ? "Under 1 min"
      : Math.round(g.totalDurationFrames / 3600) + " min";
  return `<div class="rm-row sessionHero"><div><div class="eyebrow">${day(g.startTime)} · ${clock(g.startTime)}–${endsNextDay ? day(g.endTime) + " · " : ""}${clock(g.endTime)}</div><h1>${esc(g.opponentName || "Local games")}</h1><small>${count(games.length)} · ${duration} played ${session.entries.length ? " · " + record(session.entries) : ""}${g.twelveCharacterBattles?.length ? " · 12 Character Battle" : ""}</small></div><div class="push">${games.some((game) => !lib.archived?.(game)) ? btn("search", "Find clips", "outline") : ""}</div></div>
 <div class="rm-row heading"><h2>Games</h2><small>${games.every((game) => lib.archived?.(game)) ? "Archived recordings" : "Choose a game to watch"}</small></div>
 <div class="gameTable" tabindex="0" role="region" aria-label="Session games">${games.map(gameRow).join("")}</div>
 ${
   rows.length
     ? `<div class="rm-row heading"><h2>Review session</h2><small>${count(rows.length)} as ${esc(lib.identity().displayName || "selected player")}</small></div>${shortcuts(rows)}`
     : session.entries.length
       ? "<p>Restore the recordings to review moments from this session.</p>"
       : `<div class="rm-row heading">${identity()}<small>Choose your tag for personal review, or watch any game above.</small></div>`
 }
 ${note("Session notes", loadSessionComment(g.id))}`;
}
const allSessions = '<a class="all-sessions" href="#/">← All sessions</a>';
function library() {
  return `<div class="library-layout"><aside class="sessions"><h2>Sessions</h2><div id="rmSessions">${sessionList()}</div></aside>
 <section class="sheet" id="rmSession">${sessionLink ? allSessions : ""}${missingSession ? "<h1>Session unavailable</h1><p>Open the replay folder containing this session or choose another session.</p>" : sessionBody()}</section></div>`;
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
    return (
      '<div class="sheet"><h1>Progress</h1><p>Choose your player tag to see your matchups.</p>' +
      identity() +
      "</div>"
    );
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
  const heading = `<div class="rm-row rm-progress-title"><h1>Progress</h1>${select(
    "rmMatchup",
    "Matchup",
    pairs(entries).map(pairing),
    pairs(entries).findIndex((e) => e.pair === entry.pair),
  )}${btn("pin", isPinned(entry) ? "★ Pinned" : "☆ Pin " + char(entry.me.characterId), "link")}
 <div class="rm-row push">${select("rmOpponent", "Opponent", ["All opponents", ...opponents()], opponents().indexOf(opponent) + 1)}${select("rmMode", "Comparison", ["Latest vs. previous five", "Last five vs. five before", "Latest vs. all earlier"], mode)}</div></div>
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
    '[data-rm="folder"],[data-rm="rescan"],[data-rm^="manage:"]',
  )) {
    b.disabled = scanning;
    if (b.dataset.rm === "rescan")
      b.textContent = scanning ? "Scanning…" : "Rescan";
  }
}
function render() {
  if (host.hidden) return;
  const empty = !sessions.length;
  host.classList.toggle("missing-session", missingSession);
  app.innerHTML = empty
    ? `${sessionLink ? allSessions : ""}${welcome()}`
    : `<div class="rm-wrap">${progressPage() ? "" : `<div class="rm-row rm-top"><small>${lib.games()[0]?.isBundledSample ? "Sample library · " : ""}${count(sessions.length, "session")} · ${count(lib.games().length)}${lib.identity().displayName ? " · " + esc(lib.identity().displayName) : ""}</small><div class="rm-row push">${imports()}</div></div>`}${progressPage() ? progress() : library()}</div>`;
  scanButtons();
}
function act(cmd: string, i: number) {
  switch (cmd) {
    case "sample":
      status.textContent = "Loading sample sessions…";
      void lib.sample().then(() => {
        status.textContent = lib.games().length
          ? ""
          : "Could not load samples.";
        sync();
        render();
      });
      return;
    case "folder":
      lib.folder();
      return;
    case "files":
      lib.files();
      return;
    case "rescan":
      el("rescanBtn").click();
      return;
    case "manage":
    case "game": {
      const game = sessionGames()[i]!;
      if (cmd === "manage" || lib.archived?.(game)) {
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
    case "details": {
      const panel = el("matchup-" + i);
      const toggle = panel.previousElementSibling!;
      panel.hidden = !panel.hidden;
      toggle.setAttribute("aria-expanded", String(!panel.hidden));
      const e = session.entries.find((x) => x.number === i + 1)!;
      if (!panel.hidden) {
        expanded.add(e.game.id);
        panel.innerHTML = matchupDetails(e, i);
        panel.parentElement!.scrollIntoView({ block: "nearest" });
      } else expanded.delete(e.game.id);
      return;
    }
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
      const k = pinKey(entry);
      if (isPinned(entry)) libraryStorage().removeItem(k);
      else libraryStorage().setItem(k, "1");
      break;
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
  const table = app.querySelector(".gameTable")?.scrollTop ?? 0;
  const scroll = host.scrollTop;
  const note = app.querySelector<HTMLTextAreaElement>("#rmNote");
  const editing = note && note === document.activeElement;
  const prev = progressPage() ? entry?.pair : session?.group.id;
  if (session && (editing || table || expanded.size))
    preferred = session.group.id;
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
  const list = el("rmSessions");
  if (list) list.scrollTop = side;
  const games = app.querySelector(".gameTable");
  if (games) games.scrollTop = table;
  host.scrollTop = scroll;
}
export const review = {
  connect(library: Library) {
    lib = library;
    player = createPlayer(
      lib,
      () => entries,
      () => sessionGames().filter((g) => !lib.archived?.(g)),
      selectSession,
    );
    wire(app, act);
    app.oninput = (e) => {
      const t = e.target as HTMLInputElement;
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
      const t = e.target as HTMLSelectElement,
        i = +t.value;
      status.textContent = "";
      switch (t.id) {
        case "rmIdentity":
          if (i) {
            lib.setPlayer(t.selectedOptions[0]!.text);
            sync();
          }
          break;
        case "rmMatchup":
          entry = pairs(entries)[i]!;
          progressID = entry.pair;
          opponent = "";
          break;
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
      const games = app.querySelector<HTMLElement>(".gameTable");
      if (last && games)
        games.scrollTop =
          last.getBoundingClientRect().top -
          games.getBoundingClientRect().top -
          games.clientHeight / 2;
      host.scrollTop = 0;
      app
        .querySelector(".session.active")
        ?.scrollIntoView({ block: "nearest" });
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
