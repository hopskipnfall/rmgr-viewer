import { navigateToMatch, navigateToEdgeGuardWorkshop } from "../router";
import { loadMatchNotes } from "../notes";
import { resolveIdentity } from "../data/identity";
import type { GameSummary } from "../data/gameSummary";
import { stageGeometry } from "@hopskipnfall/rmgr-analysis/drawing";
import { supportsNeutralAnalysis } from "@hopskipnfall/rmgr-analysis";
import { t } from "../i18n";
import "./player.css";
import { analyze, format, sessionsFor, type Entry, type Moment } from "./model";
import {
  choices,
  markChoice,
  marks,
  habitSummary,
  el,
  esc,
  btn,
  select,
  time,
  day,
  clock,
  char,
  fighterLabel,
  icon,
  formatBadge,
  wire,
  type Library,
} from "./shared";
import type { Replay } from "@hopskipnfall/rmgr";

const filters = [
  "I got hit in neutral",
  "My opponent made it back",
  "I missed my recovery",
  "I opened them up",
  "All edge guards",
  "All recoveries",
  "Ledge traps",
  "Ledge getups",
  "My notes",
  "Under a side platform",
  "All neutral openings",
];
type Point = {
  game: GameSummary;
  at: number;
  start: number;
  end: number;
  text: string;
  entry: Entry;
};
function positions(r: Replay, e: Entry): Moment[] {
  const platforms = stageGeometry(e.game.stageId)?.slice(1, 3) ?? [];
  const found: Moment[] = [];
  let last = -100;
  r.frames.forEach((f, i) => {
    const a = f.ports[e.me.port]?.state,
      b = f.ports[e.opp.port]?.state;
    if (
      !a?.grounded ||
      !b ||
      Math.abs(a.positionY) > 1 ||
      !platforms.some(
        (p) =>
          a.positionX >= p.leftX &&
          a.positionX <= p.rightX &&
          b.positionX >= p.leftX &&
          b.positionX <= p.rightX &&
          b.positionY >= p.y - 1,
      )
    )
      return;
    if (i - last > 30)
      found.push({
        frame: i,
        end: i + 120,
        category: "Neutral",
        success: null,
        detail: a.positionX < 0 ? "Left platform" : "Right platform",
      });
    last = i;
  });
  return found;
}
function matching(m: Moment, index: number) {
  switch (index) {
    case 10:
      return m.category === "Neutral";
    case 0:
      return m.category === "Neutral" && m.success === false;
    case 1:
      return m.category === "Edge guard" && m.success === false;
    case 2:
      return m.category === "Recovery" && m.success === false;
    case 3:
      return m.category === "Neutral" && m.success;
    default:
      return (
        m.category ===
        ["Edge guard", "Recovery", "Ledge trap", "Ledge getup"][index - 4]
      );
  }
}
export function createPlayer(
  lib: Library,
  all: () => Entry[],
  games: () => GameSummary[],
  setCurrent: (g: GameSummary) => void,
  correct: (g: GameSummary) => void,
) {
  const player = lib.player,
    bar = el("watchBar"),
    panel = el("reviewList");
  const stage = el("stageWrap");
  let hideTimer: number | undefined;
  const playlist = el("playlistBar");
  function hideTools() {
    window.clearTimeout(hideTimer);
    stage.classList.remove("playback-controls-visible");
  }
  function revealTools(event?: PointerEvent) {
    // A direct click on the collapsed playlist must not move its target.
    if (
      event &&
      playlist.contains(event.target as Node) &&
      !stage.classList.contains("playback-controls-visible")
    )
      return;
    stage.classList.add("playback-controls-visible");
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!playlist.matches(":hover")) hideTools();
    }, 1800);
  }
  stage.addEventListener("pointermove", revealTools);
  stage.addEventListener("pointerdown", revealTools);
  stage.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") hideTools();
  });
  let game: GameSummary,
    rows: Entry[] = [],
    points: Point[] = [],
    picked: Point | undefined,
    filter = 0,
    reason = "",
    loop = false,
    open = false,
    token = 0,
    pending: Point | undefined,
    loading = false,
    missing = 0;
  // Files opened from the OS don't necessarily belong to a library or session.
  let localEntry: Entry | undefined;
  const identityEntry = () => all().find((e) => e.game.id === game?.id);
  const current = () => localEntry ?? identityEntry();
  const sessionIndex = () => games().findIndex((g) => g.id === game.id);
  const localOnly = () => sessionIndex() < 0 || !!localEntry;
  function localPerspective(g: GameSummary, index?: number) {
    const copy =
      index === undefined
        ? g
        : { ...g, manualPerspectivePort: g.ports[index]?.port };
    const entry = sessionsFor([copy], lib.identity())[0]?.entries[0];
    return entry ? { ...entry, game: g } : undefined;
  }
  const transport = () => player.transport;
  const cache = new WeakMap<
    GameSummary,
    { source: GameSummary["source"]; port: number; moments: Moment[] }
  >();
  function spectatorControls(spectating: boolean) {
    const widget = el("perspectiveWidget");
    widget.hidden = !spectating || game.ports.length !== 2;
    if (widget.hidden) return;
    const toggle = el("perspectiveToggle");
    toggle.innerHTML = game.ports
      .map(
        (p) =>
          `<button type="button" aria-pressed="${player.viewingPort === p.port}">${icon(p.characterId)}<span>${esc(p.playerName || "P" + (p.port + 1))}</span></button>`,
      )
      .join("");
    const buttons = toggle.querySelectorAll("button");
    buttons.forEach((button, i) => {
      button.onclick = () => {
        player.selectPerspective(game.ports[i]!.port);
        buttons.forEach((b, j) =>
          b.setAttribute(
            "aria-pressed",
            String(player.viewingPort === game.ports[j]!.port),
          ),
        );
      };
    });
  }
  function toolbar() {
    const i = sessionIndex();
    const e = identityEntry();
    const group = games();
    const { kind } = resolveIdentity(game, lib.identity());
    spectatorControls(kind === "neither" || kind === "satOut");
    const askIdentity =
      !e &&
      game.ports.length === 2 &&
      kind === "unknown" &&
      lib.games().some(({ id }) => id === game.id);
    const opponent =
      e?.opp.playerName ||
      game.ports.map((p) => p.playerName || "P" + (p.port + 1)).join(" vs. ");
    const gameNav =
      i >= 0 && group.length > 1
        ? `<div class="watch-games">
       <button data-rm="previousGame" aria-label="Previous game" title="Previous game" ${!i ? "disabled" : ""}>‹</button>
       <span>Game ${i + 1} / ${group.length}</span>
       <button data-rm="nextGame" aria-label="Next game" title="Next game" ${i + 1 >= group.length ? "disabled" : ""}>›</button>
       </div>`
        : "";
    bar.innerHTML = `<div class="watch-context">${gameNav}
       <div class="watch-title"><b>${fighterLabel(game, e, true)}</b>
        <small>${esc(opponent)} · ${day(game.recordedAt)} · ${clock(game.recordedAt)}${format(game) === "Other" ? "" : " · " + formatBadge(game)}</small>
       </div></div>
      <div class="watch-tools">
       ${askIdentity ? '<button type="button" data-rm="correctPlayer" aria-haspopup="dialog">Which player are you?</button>' : ""}
       <button data-rm="inspect" aria-controls="sidebar" title="Game statistics, inputs and settings">Inspect</button>
       <button data-rm="neutral" aria-controls="neutralSidebar" title="Neutral openings and notes">Neutral</button>
      </div>`;
    revealTools();
    syncSidebarButtons();
  }
  function syncSidebarButtons() {
    const neutral = bar.querySelector<HTMLButtonElement>('[data-rm="neutral"]');
    if (neutral) {
      neutral.disabled = el("neutralHitsWidget").hidden;
      neutral.title = neutral.disabled
        ? "No neutral openings or notes in this game"
        : "Neutral openings and notes";
    }
    for (const node of bar.querySelectorAll("[aria-controls]")) {
      node.setAttribute(
        "aria-expanded",
        String(!el(node.getAttribute("aria-controls")!).hidden),
      );
    }
  }
  // Sidebar controls can also be toggled by keyboard and from within the panels.
  const observer = new MutationObserver(syncSidebarButtons);
  for (const id of ["sidebar", "neutralSidebar", "neutralHitsWidget"])
    observer.observe(el(id), { attributes: true, attributeFilter: ["hidden"] });
  function practice(e: Entry, at: number) {
    const choice = marks(e)[at];
    return `<b>What did you do?</b><div class="rm-choices">${choices.map((label, i) => btn("mark:" + i, label, i === choice ? "active" : "outline")).join("")}</div><small>${habitSummary(rows)} · Unclear excluded</small>`;
  }
  function scope(e: Entry) {
    const options = ["This game", "This session", "This matchup in session"];
    const multi = rows.some((x) => x.session.id !== e.session.id);
    if (multi) options.push("Selected sessions");
    const idx = multi
      ? 3
      : rows.length <= 1
        ? 0
        : rows.every((x) => x.pair === e.pair)
          ? 2
          : 1;
    return select("reviewScope", "Games", options, idx);
  }
  function choosePlayer() {
    if (game.ports.length !== 2)
      return "<p>Focused review needs a two-player game.</p>";
    return `<label for="reviewPlayer">Review as</label>
      ${select("reviewPlayer", "Review as", ["Choose a player", ...game.ports.map((p) => `${p.playerName || "P" + (p.port + 1)} · ${char(p.characterId)}`)], 0)}
      <small>Changes this review view.</small>`;
  }
  function eventList() {
    if (loading) return btn("cancel", "Cancel");
    const warning = missing
      ? `<p>${missing} ${missing === 1 ? "recording is" : "recordings are"} unavailable. Reconnect the folder in Library.</p>`
      : "";
    if (!points.length) {
      // Notes (question 8) don't depend on the stage.
      const empty =
        filter === 8 || supportsNeutralAnalysis(game.stageId)
          ? "No matching moments. Try another question or game."
          : t().neutralAnalysisDreamLandOnly;
      return warning || `<p>${empty}</p>`;
    }
    return (
      warning +
      points
        .map((m, i) => {
          const heading =
            rows.length > 1 && points[i - 1]?.game !== m.game
              ? `<div class="rm-group"><small>Game ${m.entry.number} · ${day(m.game.recordedAt)}</small>${fighterLabel(m.game, m.entry)}</div>`
              : "";
          const label = filter === 8 ? m.text : m.text.replaceAll("-", " ");
          return (
            heading +
            btn(
              "point:" + i,
              `<time>${time(m.at)}</time><span>${esc(label)}</span>`,
              "event",
            )
          );
        })
        .join("")
    );
  }
  function updateSelection() {
    const idx = picked ? points.indexOf(picked) : -1;
    const count = loading
      ? "Reading…"
      : idx < 0
        ? points.length + " moments"
        : idx + 1 + " / " + points.length;
    el("momentCount").textContent = count;
    const active = panel.querySelector(".event.active");
    active?.classList.remove("active");
    active?.removeAttribute("aria-current");
    const selected = panel.querySelector(`[data-rm="point:${idx}"]`);
    selected?.classList.add("active");
    selected?.setAttribute("aria-current", "true");
    el("momentActions").hidden = !picked;
    const loopBtn = el("momentLoop");
    loopBtn.setAttribute("aria-pressed", String(loop));
    loopBtn.textContent = loop ? "Loop on" : "Loop";
    el("reviewPractice").innerHTML =
      filter === 9 && picked ? practice(picked.entry, picked.at) : "";
    selected?.scrollIntoView({ block: "nearest" });
  }
  function drawer() {
    panel.hidden = !open;
    const e = current();
    if (open && !e) {
      panel.innerHTML = `<div class="rm-controls">${choosePlayer()}</div>`;
    } else if (open && e) {
      const disabled = loading || !points.length ? "disabled" : "";
      panel.innerHTML = `<div class="rm-controls">
        ${select("question", "Review question", filters, filter)}
        ${localOnly() ? "" : scope(e)}
        ${reason ? btn("clearReason", esc(reason.replaceAll("-", " ")) + " ×", "active") : ""}
        ${filter === 9 ? "<small>Dream Land positions. Check whether you could act.</small>" : ""}
        ${!localOnly() && [1, 4].includes(filter) ? btn("workshop", "Explore recovery paths →", "link") : ""}
        <div class="moment-nav">
          <button data-rm="prev" title="Previous moment ([)" aria-keyshortcuts="[" ${disabled}>‹ Prev</button>
          <span id="momentCount" aria-live="polite"></span>
          <button data-rm="next" title="Next moment (])" aria-keyshortcuts="]" ${disabled}>Next ›</button>
        </div>
        <div id="momentActions">
          <button data-rm="replay" title="Replay this moment">Replay</button>
          <button data-rm="loop" id="momentLoop">Loop</button>
          <button data-rm="continue" title="Close review and continue playing">Continue game</button>
        </div>
        <div id="reviewPractice"></div>
      </div>
      <div class="rm-events">${eventList()}</div>`;
      updateSelection();
    }
    if (open)
      panel
        .querySelector(".rm-controls")
        ?.insertAdjacentHTML(
          "afterbegin",
          '<div class="moment-heading">Moments<button data-rm="closeMoments" aria-label="Close moments" title="Close moments (Esc)">×</button></div>',
        );
    player.resizeStageCanvas();
  }
  function seek(p: Point, newGame = false) {
    picked = p;
    player.exitPlaylist();
    if (newGame) {
      toolbar();
      drawer();
    } else updateSelection();
    transport()?.seekAndPlay(p.start);
  }
  function go(p: Point) {
    if (
      game?.id === p.game.id &&
      player.activeGameId === p.game.id &&
      !bar.hidden
    )
      seek(p);
    else {
      pending = p;
      navigateToMatch(p.game.id);
    }
  }
  const dialog = el("reviewLoading") as HTMLDialogElement;
  const message = el("reviewMessage");
  const folder = el("reconnectFolder");
  const available = el("reviewAvailable");
  let reconnecting = false;
  function showReviewStatus(title: string, text: string, reconnect = false) {
    reconnecting = reconnect;
    el("reviewTitle").textContent = title;
    message.textContent = text;
    folder.hidden = !reconnect;
    available.hidden = !reconnect || !points.length;
    available.textContent =
      "Review " +
      points.length +
      " available " +
      (points.length === 1 ? "moment" : "moments");
    el("cancelReview").textContent = loading || reconnect ? "Cancel" : "Close";
    if (!dialog.open) dialog.showModal();
    if (reconnect) folder.focus();
  }
  folder.textContent = lib.desktop ? "Rescan folder" : "Open folder";
  folder.onclick = () => (lib.desktop ? el("rescanBtn").click() : lib.folder());
  available.onclick = () => {
    reconnecting = false;
    dialog.close();
    go(points[0]!);
  };
  dialog.oncancel = cancel;

  async function find(set: Entry[], kind: number, jump: boolean, why = "") {
    const run = ++token;
    rows = set;
    filter = kind;
    reason = why;
    points = [];
    picked = undefined;
    missing = 0;
    loading = true;
    open = true;
    loop = false;
    if (!bar.hidden) {
      // A deliberate session scan reads other files. Keep that work out of playback.
      if (set.length > 1) transport()?.pause();
      player.exitPlaylist();
      player.setLeftSidebarCollapsed(true);
      toolbar();
      drawer();
    }
    if (jump) showReviewStatus(filters[kind]!, "Finding moments…");
    let failed = 0;
    for (const [i, e] of set.entries()) {
      if (run !== token) return;
      const g = e.game;
      if (jump)
        message.textContent =
          "Finding moments · " + (i + 1) + " / " + set.length;
      const push = (at: number, end: number, text: string) =>
        points.push({
          entry: e,
          game: g,
          at,
          start: Math.max(0, at - 120),
          end: Math.min(g.frameCount - 1, end + 60),
          text,
        });
      if (kind === 8) {
        for (const n of loadMatchNotes(g.id))
          push(n.frameIndex, n.frameIndex + 120, n.text);
        continue;
      }
      let hit = cache.get(g);
      const active = player.activeGameId === g.id ? player.activeReplay : null;
      if (!active && !g.source) {
        missing++;
        continue;
      }
      try {
        let moments: Moment[];
        if (
          kind === 9 ||
          !hit ||
          hit.port !== e.me.port ||
          hit.source !== g.source
        ) {
          const r = active ?? (await lib.read(g));
          if (run !== token) return;
          if (kind === 9) moments = positions(r, e);
          else {
            moments = analyze(r, e.me.port);
            hit = { port: e.me.port, source: g.source, moments };
            cache.set(g, hit);
          }
        } else moments = hit.moments;
        for (const m of moments)
          if ((kind === 9 || matching(m, kind)) && (!why || m.detail === why))
            push(
              m.frame,
              m.end,
              kind === 10
                ? (m.success ? "Created · " : "Conceded · ") + m.detail
                : m.detail,
            );
      } catch (error) {
        if (run !== token) return;
        console.warn("Failed to review recording", g.sourceName, error);
        failed++;
        missing++;
      }
    }
    if (run !== token) return;
    loading = false;
    if (!jump) return drawer();
    if (missing) {
      const explanation = failed
        ? "Some recordings could not be read. Check the files and try again."
        : "Your library remembers the counts. To jump to the timestamps, reopen the recording folder.";
      showReviewStatus(
        "Reconnect recordings",
        explanation + " Missing " + missing + " of " + set.length + " games.",
        true,
      );
    } else if (points.length) {
      dialog.close();
      go(points[0]!);
    } else
      showReviewStatus(
        filters[kind]!,
        "No matching moments found in these games.",
      );
  }
  function cancel() {
    token++;
    loading = false;
    reconnecting = false;
    dialog.close();
    if (!bar.hidden) drawer();
  }
  el("cancelReview").onclick = cancel;
  function release() {
    picked = undefined;
    loop = false;
    player.exitPlaylist();
  }
  function act(cmd: string, i: number) {
    const group = games(),
      at = sessionIndex();
    switch (cmd) {
      case "correctPlayer":
        correct(game);
        break;
      case "closeMoments":
        token++;
        loading = false;
        release();
        open = false;
        drawer();
        break;
      case "mark":
        if (picked?.entry) {
          markChoice(picked.entry, picked.at, i);
          updateSelection();
        }
        break;
      case "point":
        go(points[i]!);
        break;
      case "next":
      case "prev": {
        if (loading || !points.length) return;
        const idx = picked ? points.indexOf(picked) : -1;
        go(
          points[
            (idx < 0
              ? cmd === "next"
                ? 0
                : points.length - 1
              : idx + (cmd === "next" ? 1 : -1) + points.length) % points.length
          ]!,
        );
        break;
      }
      case "replay":
        if (picked) transport()?.seekAndPlay(picked.start);
        break;
      case "loop":
        loop = !loop;
        if (loop && picked) transport()?.seekAndPlay(picked.start);
        updateSelection();
        break;
      case "continue":
        release();
        open = false;
        drawer();
        toolbar();
        transport()?.play();
        break;
      case "inspect":
        player.toggleInspector();
        break;
      case "neutral":
        if (open) {
          token++;
          loading = false;
          release();
        }
        open = false;
        drawer();
        player.toggleNeutral();
        break;
      case "previousGame":
      case "nextGame":
        if (at >= 0)
          navigateToMatch(group[at + (cmd === "nextGame" ? 1 : -1)]!.id);
        break;
      case "cancel":
        cancel();
        break;
      case "workshop": {
        const e = current();
        if (e)
          navigateToEdgeGuardWorkshop(e.me.characterId, e.opp.characterId, {
            session: e.session.id,
            rules: e.game.rules ?? "Unknown",
          });
        break;
      }
      case "clearReason":
        void find(rows, filter, false);
        break;
    }
  }
  wire(bar, act);
  wire(panel, act);
  panel.onchange = (ev) => {
    const t = ev.target as HTMLSelectElement,
      e = current();
    if (t.id === "reviewPlayer" && +t.value > 0) {
      localEntry = localPerspective(game, +t.value - 1);
      if (localEntry) void find([localEntry], 0, false);
      return;
    }
    if (!e) return;
    if (t.id === "question") {
      void find(rows, +t.value, false);
      return;
    }
    const same = all().filter((x) => x.session.id === e.session.id);
    void find(
      +t.value === 0
        ? [e]
        : +t.value === 1
          ? same
          : same.filter((x) => x.pair === e.pair),
      filter,
      false,
      reason,
    );
  };
  document.addEventListener(
    "keydown",
    (event) => {
      if (
        !open ||
        bar.hidden ||
        event.defaultPrevented ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        (event.target instanceof HTMLElement &&
          event.target.closest("input,textarea,select,[contenteditable]")) ||
        document.querySelector(
          "dialog[open],#modalContainer:not([hidden]),#aboutModal:not([hidden]),#shortcutsModal:not([hidden])",
        )
      )
        return;
      const command =
        event.key === "["
          ? "prev"
          : event.key === "]"
            ? "next"
            : event.key === "Escape"
              ? "closeMoments"
              : null;
      if (!command) return;
      event.preventDefault();
      act(command, 0);
    },
    { capture: true },
  );
  let ended: Point | undefined;
  player.onReviewTick = (index) => {
    if (!picked) return;
    if (index < picked.end) {
      ended = undefined;
      return;
    }
    // Stop once on arrival. A second Play (or a scrub past it) resumes the game.
    if (ended === picked || index > picked.end + 12) {
      picked = undefined;
      loop = false;
      updateSelection();
    } else if (loop) transport()?.seek(picked.start);
    else {
      ended = picked;
      transport()?.pause();
    }
  };
  player.onPlaylistChange = () => {
    const g = lib.games().find((x) => x.id === player.activeGameId);
    if (g) {
      game = g;
      localEntry = undefined;
      setCurrent(g);
      picked = undefined;
      toolbar();
    }
  };
  return {
    find,
    refreshIdentity(g: GameSummary) {
      if (bar.hidden || game?.id !== g.id) return;
      game = g;
      localEntry = undefined;
      toolbar();
      if (open) {
        const entry = current();
        void find(entry ? [entry] : [], filter, false, reason);
      }
    },
    importProgress(n: number, total: number) {
      if (reconnecting && total)
        message.textContent = "Reading recordings · " + n + " / " + total;
    },
    resumeReview() {
      if (!reconnecting) return;
      // Imports can rebuild sessions. Keep the games from the original selection.
      const byId = new Map(all().map((e) => [e.game.id, e]));
      void find(
        rows.map((e) => byId.get(e.game.id) ?? e),
        filter,
        true,
        reason,
      );
    },
    hide(reset: boolean) {
      if (reset) pending = undefined;
      hideTools();
      bar.hidden = true;
      panel.hidden = true;
      token++;
      loading = false;
      reconnecting = false;
      dialog.close();
    },
    mount(g: GameSummary, playlist: boolean) {
      game = g;
      localEntry = undefined;
      setCurrent(g);
      if (sessionIndex() < 0) localEntry = localPerspective(g);
      bar.hidden = false;
      player.setLeftSidebarCollapsed(true);
      player.setRightSidebarCollapsed(true);
      const p = pending;
      pending = undefined;
      if (p?.game.id === g.id) seek(p, true);
      else {
        open = false;
        points = [];
        filter = 0;
        picked = undefined;
        loop = false;
        toolbar();
        drawer();
        if (!playlist) transport()?.play();
      }
    },
  };
}
