import { getSeatedPorts, type Replay } from "@hopskipnfall/rmgr";
import { readReplay } from "@hopskipnfall/rmgr-analysis";
import { Camera } from "../camera";
import { OriginalCameraSimulator } from "../originalCamera";
import { PlaybackController } from "../playback";
import { StageRenderer } from "../renderer";
import { PortHud } from "../match/portHud";
import { playbackOverlay } from "../match/playbackOverlay";
import { characterIconUrl } from "../characterIcons";
import { characterName, stageName } from "../lookups";
import { fetchReplay } from "./embedSource";
import "./player.css";

const time = (frame: number) =>
  Math.floor(frame / 3600) +
  ":" +
  String(Math.floor(frame / 60) % 60).padStart(2, "0");

export function createPlayer() {
  const root = document.querySelector<HTMLElement>("#player")!;
  root.innerHTML = `<div class="embed-stage"><canvas aria-label="Replay stage"></canvas>
 <div class="embed-overlay" hidden><div class="embed-title"></div></div></div>
 <div class="playerStatus" role="status"></div>
 <div class="transport">
 <button data-action="play" aria-label="Play"><svg viewBox="0 0 20 20"><path d="M4 2v16l14-8Z"/></svg></button>
 <button data-action="previous" aria-label="Previous frame"><svg viewBox="0 0 20 20"><path d="M3 3h2v14H3zM17 3v14L6 10z"/></svg></button>
 <button data-action="next" aria-label="Next frame"><svg viewBox="0 0 20 20"><path d="M15 3h2v14h-2zM3 3v14l11-7z"/></svg></button>
 <span class="elapsed"></span><input aria-label="Replay frame" type="range" min="0" value="0" step="1">
 <span class="duration"></span>
 <button data-action="speed" aria-label="Playback speed">1×</button>
 <button data-action="expand" aria-label="Toggle fullscreen"><svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="2" d="M2 8V2h6m4 0h6v6m0 4v6h-6m-4 0H2v-6"/></svg></button>
 </div>`;
  const canvas = root.querySelector("canvas")!;
  const stageElement = root.querySelector<HTMLElement>(".embed-stage")!;
  const overlay = root.querySelector<HTMLElement>(".embed-overlay")!;
  const heading = root.querySelector<HTMLElement>(".embed-title")!;
  const { revealTools, hideTools } = playbackOverlay(stageElement);
  const hud = new PortHud(overlay);
  const renderer = new StageRenderer(canvas, { portHud: true });
  renderer.setAppTheme("dark");
  renderer.setBackgroundTheme("grid");
  renderer.setMagnifierEnabled(true);
  renderer.setAnimationMode(true);
  const camera = new Camera(1, 1);
  const bar = root.querySelector<HTMLElement>(".transport")!;
  const status = root.querySelector<HTMLElement>(".playerStatus")!;
  const scrub = root.querySelector("input")!;
  const elapsed = root.querySelector<HTMLElement>(".elapsed")!;
  const duration = root.querySelector<HTMLElement>(".duration")!;
  const button = (name: string) =>
    root.querySelector<HTMLButtonElement>(`[data-action="${name}"]`)!;
  const play = button("play");
  const speed = button("speed");
  let active: { replay: Replay; view: OriginalCameraSimulator } | undefined;
  let pending: AbortController | undefined;
  function draw(i: number, playing = controls.isPlaying, tick = false) {
    if (!active) return;
    const { view, replay } = active;
    camera.showRect(view.viewAt(i));
    renderer.render(
      camera,
      replay.frames[i],
      replay.matchSettings?.stageId,
      replay,
      i,
      null,
      !playing,
    );
    hud.update(replay.frames[i], tick, i, renderer.visibleGaps);
  }
  const controls = new PlaybackController(0, (i, playing, reason) => {
    draw(i, playing, reason === "tick");
    scrub.value = String(i);
    const label = time(i);
    if (elapsed.textContent !== label) elapsed.textContent = label;
    if (play.getAttribute("aria-label") !== (playing ? "Pause" : "Play")) {
      play.setAttribute("aria-label", playing ? "Pause" : "Play");
      play
        .querySelector("path")!
        .setAttribute(
          "d",
          playing ? "M4 3h4v14H4zm8 0h4v14h-4z" : "M4 2v16l14-8Z",
        );
    }
  });
  const resize = () => {
    const px = Math.min(window.devicePixelRatio || 1, 2);
    renderer.resize(
      Math.max(1, Math.round(canvas.clientWidth * px)),
      Math.max(1, Math.round(canvas.clientHeight * px)),
      px,
    );
    camera.resize(
      canvas.width,
      canvas.height,
      hud.cameraInsets(canvas.width, canvas.height, px),
    );
    renderer.invalidateBackground();
    draw(controls.currentIndex);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  play.onclick = () => controls.toggle();
  canvas.onclick = () => {
    root.focus({ preventScroll: true });
    controls.toggle();
  };
  button("previous").onclick = () => controls.stepBackward();
  button("next").onclick = () => controls.stepForward();
  scrub.oninput = () => {
    controls.pause();
    controls.seek(Number(scrub.value));
  };
  speed.onclick = () => {
    const rate =
      controls.playbackSpeed === 0.25 ? 1 : controls.playbackSpeed / 2;
    controls.setPlaybackSpeed(rate);
    speed.textContent = rate + "×";
  };
  const expand = button("expand");
  expand.hidden = !document.fullscreenEnabled;
  expand.onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await root.requestFullscreen();
  };
  root.onkeydown = (event) => {
    if (!active || event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case " ":
        if (event.target instanceof HTMLButtonElement) return;
        controls.toggle();
        break;
      case "ArrowLeft":
        controls.jumpBackwardAnimated(60);
        break;
      case "ArrowRight":
        controls.jumpForwardAnimated(60);
        break;
      case ",":
        controls.stepBackward();
        break;
      case ".":
        controls.stepForward();
        break;
      default:
        return;
    }
    event.preventDefault();
  };
  // Start the sample when it first comes into view. Remember a manual pause
  // across scrolling, tab changes and fullscreen transitions.
  let autoplay = false;
  let resume = false;
  let visible = false;
  function syncVisibility() {
    if (document.hidden || (autoplay && !visible)) {
      if (autoplay && controls.isPlaying) resume = true;
      controls.pause();
    } else if (active && resume) {
      resume = false;
      controls.play();
    }
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      visible = !!entry && entry.intersectionRatio >= 0.25;
      syncVisibility();
    },
    { threshold: 0.25 },
  );
  document.addEventListener("visibilitychange", syncVisibility);
  return async function load(
    source: File | string,
    options: { autoplay?: boolean } = {},
  ) {
    observer.disconnect();
    resume = false;
    autoplay = false;
    pending?.abort();
    const request = new AbortController();
    pending = request;
    controls.pause();
    active = undefined;
    hideTools();
    overlay.hidden = true;
    bar.hidden = true;
    status.hidden = false;
    status.textContent = "Opening replay…";
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    const timeout = setTimeout(() => request.abort(), 30000);
    try {
      const file =
        typeof source === "string"
          ? await fetchReplay(source, request.signal)
          : source;
      const replay = await readReplay(new Uint8Array(await file.arrayBuffer()));
      if (pending !== request) return;
      if (request.signal.aborted) throw new Error("Timed out");
      if (!replay.frames.length) throw new Error("No playable frames");
      const ports = getSeatedPorts(replay);
      const names = ports.map(
        (p) => replay.matchStart.playerNames[p] || "P" + (p + 1),
      );
      const stage = replay.matchSettings?.stageId;
      const title =
        names.join(" vs. ") + (stage != null ? " · " + stageName(stage) : "");
      active = { replay, view: new OriginalCameraSimulator(replay) };
      hud.load(replay, ports, null);
      heading.replaceChildren();
      ports.forEach((port, index) => {
        if (index) heading.append(" vs. ");
        const id = replay.frames[0]?.ports[port]?.state?.characterId;
        const icon = id == null ? undefined : characterIconUrl(id);
        if (icon && id != null) {
          const image = new Image();
          image.src = icon;
          image.alt = characterName(id);
          heading.append(image);
        }
        const name = document.createElement("b");
        name.textContent = names[index]!;
        heading.append(name);
      });
      if (stage != null) {
        const location = document.createElement("span");
        location.textContent = stageName(stage);
        heading.append(location);
      }
      overlay.hidden = false;
      status.hidden = true;
      bar.hidden = false;
      duration.textContent = time(replay.frames.length - 1);
      scrub.max = String(replay.frames.length - 1);
      controls.setFrameCount(replay.frames.length, 0, 0);
      canvas.setAttribute("aria-label", title);
      resize();
      revealTools();
      if (options.autoplay) {
        autoplay = true;
        resume = true;
        visible = false;
        observer.observe(root);
      }
    } catch (e) {
      if (pending !== request) return;
      active = undefined;
      overlay.hidden = true;
      bar.hidden = true;
      status.hidden = false;
      status.textContent = request.signal.aborted
        ? "Replay request timed out."
        : e instanceof TypeError && typeof source === "string"
          ? "Unable to open replay. Check the URL and the file host’s CORS settings."
          : "Could not play this recording. " +
            (e instanceof Error ? e.message : "Check the .rmgr file.");
    } finally {
      clearTimeout(timeout);
    }
  };
}
