// Desync review queue page (review.html). Self-contained: it reuses the
// viewer's StageRenderer, Camera, PlaybackController and ScrubberBar but
// never touches the main app. Labels are persisted by review-server/.
import { getSeatedPorts, type Replay } from "@hopskipnfall/rmgr";
import { Camera } from "../camera.js";
import { characterSize } from "../characterSizes.js";
import { classifyMatchFrames, findStockLossFrames } from "../matchTimeline.js";
import { characterName, stageName } from "../lookups.js";
import { PlaybackController } from "../playback.js";
import { StageRenderer, isCrouchState, isDeadState } from "../renderer.js";
import { loadReplayFromUrl } from "../replaySource.js";
import { ScrubberBar } from "../scrubberBar.js";
import {
  activeLabels,
  agreementCount,
  agrees,
  clampFrame,
  firstUnlabelled,
  formatClock,
  keyAction,
  type LabelLine,
  type LabelValue,
  type QueueEntry,
} from "./reviewState.js";

const $ = <T extends HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

const SPEED_KEY = "rmgr-review-speed";

let queueVersion = "";
let entries: QueueEntry[] = [];
let lines: LabelLine[] = [];
let idx = -1;
let replay: Replay | null = null;
let playback: PlaybackController | null = null;

let camera: Camera;
let loadToken = 0;
let scrubbing = false;
let wasPlaying = false;
let pendingDesync: number | null = null;
let speed = 1;
let busy = false;

const canvas = $<HTMLCanvasElement>("stageCanvas");
const renderer = new StageRenderer(canvas);
camera = new Camera(canvas.width, canvas.height);

function readSpeed(): number {
  try {
    const v = Number(localStorage.getItem(SPEED_KEY));
    return v === 2 || v === 4 ? v : 1;
  } catch {
    return 1;
  }
}

function setSpeed(s: number): void {
  speed = s;
  try {
    localStorage.setItem(SPEED_KEY, String(s));
  } catch {
    /* ignore */
  }
  playback?.setPlaybackSpeed(s);
  document.querySelectorAll<HTMLButtonElement>("button.speed").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.speed) === s);
  });
}

const scrubberBar = new ScrubberBar(
  $("scrubberBar"),
  $<HTMLCanvasElement>("matchTimelineCanvas"),
  $("scrubberThumb"),
  {
    onScrubStart: () => {
      scrubbing = true;
      wasPlaying = playback?.isPlaying ?? false;
      playback?.pause();
    },
    onScrubCancel: () => {
      scrubbing = false;
      if (wasPlaying) playback?.play();
      wasPlaying = false;
    },
    onPreview: (index) => {
      if (scrubbing && index !== null) playback?.seek(index);
    },
    onSeek: (index) => {
      scrubbing = false;
      playback?.seek(index);
      if (wasPlaying) playback?.play();
      wasPlaying = false;
      // Hand keyboard focus back to the page so Left/Right seek by 5 s like
      // everywhere else (a focused scrubber would step 1 frame instead).
      $("scrubberBar").blur();
    },
  },
);

function resizeStage(): void {
  const w = Math.max(240, Math.floor($("stageWrap").clientWidth));
  const h = Math.round(w * 0.6);
  renderer.resize(w, h);
  camera = new Camera(w, h);
  scrubberBar.resize();
  if (replay && playback) drawFrame(playback.currentIndex, true);
}

function playerName(e: QueueEntry, port: number): string {
  const q = e.players.find((p) => p.port === port + 1);
  return q?.name || replay?.matchStart.playerNames[port] || `P${port + 1}`;
}

function drawFrame(index: number, snap: boolean): void {
  if (!replay) return;
  const frame = replay.frames[index];
  if (!frame) return;
  const seated = getSeatedPorts(replay);
  const targets: { x: number; y: number }[] = [];
  for (const port of seated) {
    const post = frame.ports[port]?.state;
    if (!post || isDeadState(post.actionStateId) || post.stocksRemaining < 0)
      continue;
    const size = characterSize(post.characterId);
    const height = size.height * (isCrouchState(post.actionStateId) ? 0.5 : 1);
    const half = size.width / 2;
    targets.push(
      { x: post.positionX - half, y: post.positionY },
      { x: post.positionX + half, y: post.positionY + height },
    );
  }
  camera.update(targets, snap);
  renderer.render(
    camera,
    frame,
    replay.matchSettings?.stageId,
    replay,
    index,
    seated[0] ?? null,
    !(playback?.isPlaying ?? false) && index > 0,
  );
  const e = entries[idx];
  const hud = $("hud");
  hud.innerHTML = "";
  seated.forEach((port) => {
    const st = frame.ports[port]?.state;
    const d = document.createElement("div");
    d.className = "p";
    const n = document.createElement("div");
    n.className = "n";
    n.textContent = e ? playerName(e, port) : `P${port + 1}`; // textContent: exact nick, no markup
    const s = document.createElement("div");
    s.textContent = st
      ? `${Math.round(st.damagePercent)}%  ·  stocks ${Math.max(0, st.stocksRemaining + 1)}`
      : "";
    d.append(n, s);
    hud.append(d);
  });
  $("frameLabel").textContent = `${index} (${formatClock(index)})`;
}

function onFrameChange(index: number, playing: boolean, reason: string): void {
  scrubberBar.setValue(index);
  drawFrame(index, reason !== "tick");
  // While the desync panel is open, the saved frame follows the playhead so
  // seeking to the real onset after pressing D changes what gets saved.
  const dfInput = $<HTMLInputElement>("desyncFrame");
  if (pendingDesync !== null && document.activeElement !== dfInput) {
    dfInput.value = String(index);
  }
  $("playBtn").textContent = playing ? "Pause" : "Play";
}

async function loadEntry(): Promise<void> {
  const token = ++loadToken;
  playback?.pause();
  playback = null;
  replay = null;
  pendingDesync = null;
  $("desyncPanel").hidden = true;
  $<HTMLTextAreaElement>("note").value = "";
  renderProgress();
  const e = entries[idx];
  if (!e) {
    $("status").hidden = false;
    $("status").textContent =
      "Queue finished. Nothing left to label in this batch.";
    $("meta").textContent = "";
    $("hud").innerHTML = "";
    return;
  }
  $("status").hidden = false;
  $("status").textContent = "Loading…";
  try {
    const loaded = await loadReplayFromUrl(
      `/replay/${e.root}/${e.session}/${encodeURIComponent(e.file)}`,
    );
    if (token !== loadToken) return;
    replay = loaded.replay;
  } catch (err) {
    if (token !== loadToken) return;
    $("status").textContent =
      `Could not load replay: ${String(err)}. Press S to skip.`;
    return;
  }
  $("status").hidden = true;
  const r = replay;
  const seated = getSeatedPorts(r);
  // Blind: show who/where, never the checker's verdict, frame counts or sampling reason.
  const sid = r.matchSettings?.stageId;
  const stage =
    sid !== undefined ? stageName(sid, "en") : `stage ${e.stage ?? "?"}`;
  const chars = seated
    .map(
      (p) =>
        `${playerName(e, p)} (${characterName(r.matchSettings?.characterId[p] ?? 0, "en")})`,
    )
    .join(" vs ");
  const meta = $("meta");
  meta.innerHTML = "";
  for (const [k, v] of [
    ["Stage", stage],
    ["Players", chars],
    ["Session", `${e.session} match ${e.match}`],
    ["Length", `${r.frames.length} frames (${formatClock(r.frames.length)})`],
  ] as const) {
    const s = document.createElement("span");
    s.className = "muted";
    const b = document.createElement("b");
    b.textContent = v;
    s.append(`${k}: `, b);
    meta.append(s);
  }
  resizeStage();
  scrubberBar.setRange(Math.max(0, r.frames.length - 1));
  scrubberBar.setValue(0);
  try {
    if (seated.length === 2) {
      scrubberBar.setClassifications(
        classifyMatchFrames(r, seated[0]!, seated[1]!),
        findStockLossFrames(r, seated[0]!, seated[1]!),
      );
    } else scrubberBar.setClassifications([]);
  } catch {
    scrubberBar.setClassifications([]);
  }
  playback = new PlaybackController(r.frames.length, onFrameChange);
  playback.setPlaybackSpeed(speed);
  playback.seekAndPlay(0); // autoplay
}

function renderProgress(): void {
  const act = activeLabels(lines);
  const done = entries.filter((e) => act.has(e.id)).length;
  const { agree, compared } = agreementCount(entries, act);
  $("batch").textContent = queueVersion;
  $("progress").textContent =
    `${done}/${entries.length} labelled` +
    (compared > 0 ? ` · checker agreement ${agree}/${compared}` : "");
  $<HTMLButtonElement>("undoBtn").disabled = lastActiveIndex() < 0;
}

function lastActiveIndex(): number {
  const act = activeLabels(lines);
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]!;
    if (l.type === "label" && act.get(l.id) === l) {
      return entries.findIndex((e) => e.id === l.id);
    }
  }
  return -1;
}

async function post(body: object): Promise<LabelLine> {
  const res = await fetch("/label", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error ?? res.statusText);
  return j.line as LabelLine;
}

function showLast(
  e: QueueEntry,
  label: LabelValue,
  frame: number | null,
): void {
  const box = $("last");
  box.hidden = false;
  box.innerHTML = "";
  const a = agrees(e.verdict, label);
  const head = document.createElement("div");
  const verdictSpan = document.createElement("span");
  verdictSpan.className = a === null ? "muted" : a ? "agree" : "disagree";
  verdictSpan.textContent =
    a === null ? "not compared" : a ? "checker agrees" : "checker disagrees";
  head.append(
    `${e.session} m${e.match}: you said ${label}${frame !== null ? ` (f${frame})` : ""}; checker said `,
    Object.assign(document.createElement("b"), { textContent: e.verdict }),
    " - ",
    verdictSpan,
  );
  const detail = document.createElement("div");
  detail.className = "muted";
  detail.textContent = `frames ${e.frames} vs expected ${e.expected_frames} · rewind ${e.chosen_rewind} · sampled for: ${e.sampled_for.join(", ")}`;
  box.append(head, detail);
  if (e.reasons.length) {
    const ul = document.createElement("ul");
    for (const r of e.reasons) {
      const li = document.createElement("li");
      li.textContent = `${r.code}: ${r.detail}`;
      ul.append(li);
    }
    box.append(ul);
  }
}

async function commit(
  label: LabelValue,
  desyncFrame: number | null,
): Promise<void> {
  const e = entries[idx];
  if (!e || busy) return;
  // A replay that failed to load can still be skipped or marked unsure.
  if (!replay && label !== "skip" && label !== "unsure") return;
  busy = true;
  try {
    const line = await post({
      type: "label",
      id: e.id,
      label,
      desync_frame: desyncFrame,
      note: $<HTMLTextAreaElement>("note").value,
    });
    lines.push(line);
    showLast(e, label, desyncFrame);
    const next = firstUnlabelled(entries, activeLabels(lines));
    idx = next;
    await loadEntry();
  } catch (err) {
    $("status").hidden = false;
    $("status").textContent = `Could not save label: ${String(err)}`;
  } finally {
    busy = false;
  }
}

function doLabel(label: LabelValue): void {
  if (busy) return;
  if (!replay && label !== "skip" && label !== "unsure") return;
  if (label === "desync") {
    if (pendingDesync !== null) {
      confirmDesync();
      return;
    }
    playback?.pause();
    pendingDesync = playback?.currentIndex ?? 0; // captured at the scrub position
    $<HTMLInputElement>("desyncFrame").value = String(pendingDesync);
    $("desyncPanel").hidden = false;
    return;
  }
  pendingDesync = null;
  $("desyncPanel").hidden = true;
  void commit(label, null);
}

function desyncInputFrame(): number {
  const v = Number($<HTMLInputElement>("desyncFrame").value);
  return clampFrame(Number.isFinite(v) ? v : 0, replay?.frames.length ?? 1);
}

function confirmDesync(): void {
  if (pendingDesync === null) return;
  const f = desyncInputFrame();
  pendingDesync = null;
  $("desyncPanel").hidden = true;
  void commit("desync", f);
}

function setDesyncFrame(f: number): void {
  const c = clampFrame(f, replay?.frames.length ?? 1);
  $<HTMLInputElement>("desyncFrame").value = String(c);
  playback?.seek(c);
}

async function undo(): Promise<void> {
  const i = lastActiveIndex();
  if (i < 0 || busy) return;
  busy = true;
  try {
    const line = await post({ type: "retract", id: entries[i]!.id });
    lines.push(line);
    idx = i;
    $("last").hidden = true;
    await loadEntry();
  } catch (err) {
    $("status").hidden = false;
    $("status").textContent = `Could not undo: ${String(err)}`;
  } finally {
    busy = false;
  }
}

function seekBy(delta: number): void {
  if (!playback || !replay) return;
  playback.seek(
    clampFrame(playback.currentIndex + delta, replay.frames.length),
  );
}

function togglePlay(): void {
  if (!playback) return;
  if (playback.isPlaying) playback.pause();
  else playback.play();
}

document.addEventListener("keydown", (ev) => {
  const t = ev.target as HTMLElement | null;
  const action = keyAction({
    key: ev.key,
    shiftKey: ev.shiftKey,
    ctrlKey: ev.ctrlKey,
    metaKey: ev.metaKey,
    altKey: ev.altKey,
    targetTag: t?.tagName,
    targetIsScrubber: t?.id === "scrubberBar",
  });
  if (!action || (ev.repeat && action.kind !== "seek")) return;
  if (action.kind === "confirm" && pendingDesync === null) return;
  if (action.kind === "cancel" && pendingDesync === null) return;
  ev.preventDefault();
  switch (action.kind) {
    case "label":
      doLabel(action.label);
      break;
    case "undo":
      void undo();
      break;
    case "toggle-play":
      togglePlay();
      break;
    case "seek":
      seekBy(action.delta);
      break;
    case "confirm":
      confirmDesync();
      break;
    case "cancel":
      pendingDesync = null;
      $("desyncPanel").hidden = true;
      break;
  }
});

function wire(id: string, fn: () => void): void {
  $(id).addEventListener("click", (ev) => {
    fn();
    (ev.currentTarget as HTMLElement).blur();
  });
}
wire("bGood", () => doLabel("good"));
wire("bDesync", () => doLabel("desync"));
wire("bUnsure", () => doLabel("unsure"));
wire("bSkip", () => doLabel("skip"));
wire("undoBtn", () => void undo());
wire("playBtn", togglePlay);
wire("dfConfirm", confirmDesync);
wire("dfCancel", () => {
  pendingDesync = null;
  $("desyncPanel").hidden = true;
});
wire("dfMinus", () => setDesyncFrame(desyncInputFrame() - 1));
wire("dfPlus", () => setDesyncFrame(desyncInputFrame() + 1));
wire("dfNow", () => setDesyncFrame(playback?.currentIndex ?? 0));
$<HTMLInputElement>("desyncFrame").addEventListener("change", () =>
  setDesyncFrame(desyncInputFrame()),
);
// Shortcuts are off while typing in the field, so Enter/Escape are handled
// here and focus goes back to the page so G/D/U/S keep working.
$<HTMLInputElement>("desyncFrame").addEventListener("keydown", (ev) => {
  if (ev.key !== "Enter" && ev.key !== "Escape") return;
  ev.preventDefault();
  const input = ev.currentTarget as HTMLInputElement;
  if (ev.key === "Enter") {
    setDesyncFrame(desyncInputFrame());
    input.blur();
    confirmDesync();
  } else {
    input.blur();
  }
});
document.querySelectorAll<HTMLButtonElement>("button.speed").forEach((b) =>
  b.addEventListener("click", () => {
    setSpeed(Number(b.dataset.speed));
    b.blur();
  }),
);
window.addEventListener("resize", resizeStage);

async function init(): Promise<void> {
  setSpeed(readSpeed());
  const [q, l] = await Promise.all([
    fetch("/api/queue").then((r) => r.json()),
    fetch("/api/labels").then((r) => r.json()),
  ]);
  queueVersion = q.version;
  entries = q.entries;
  lines = l.lines;
  idx = firstUnlabelled(entries, activeLabels(lines)); // resume
  await loadEntry();
}

// Small hook so headless tests can inspect/drive playback.
(window as unknown as Record<string, unknown>).__review = {
  state: () => ({
    idx,
    entry: entries[idx]?.id ?? null,
    frame: playback?.currentIndex ?? null,
    frames: replay?.frames.length ?? null,
    playing: playback?.isPlaying ?? false,
    pendingDesync,
  }),
};

init().catch((err) => {
  $("status").textContent = `Failed to start: ${String(err)}`;
});
