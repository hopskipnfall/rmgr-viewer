/**
 * The developer page at #/preview: what the replay renderer draws, without a
 * replay. It has a section each for fighters, items and stages.
 */
import { StageRenderer } from "../renderer.js";
import { Camera } from "../camera.js";
import { previewHash, type PreviewSectionName } from "../router.js";
import { MAX_FRAME } from "./catalog.js";
import { CharacterSection } from "./characterSection.js";
import { ItemSection } from "./itemSection.js";
import {
  query,
  setPressed,
  type PreviewHost,
  type PreviewSection,
  type Selection,
} from "./section.js";
import { StageSection } from "./stageSection.js";
import "./preview.css";

const TABS: [PreviewSectionName, string][] = [
  ["character", "Characters"],
  ["items", "Items & weapons"],
  ["stage", "Stages"],
];

export class PreviewController {
  section: PreviewSectionName = "character";
  actionFrameCounter = 0;
  isPlaying = false;

  readonly characters: CharacterSection;
  readonly items: ItemSection;
  readonly stages: StageSection;
  private readonly sections: Record<PreviewSectionName, PreviewSection>;

  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: StageRenderer;
  private readonly camera: Camera;
  private animFrameId: number | null = null;
  private active = false;

  private badgeTitle!: HTMLDivElement;
  private badgeSubtitle!: HTMLDivElement;
  private transport!: HTMLDivElement;
  private frameSlider!: HTMLInputElement;
  private frameValue!: HTMLSpanElement;
  private playButton!: HTMLButtonElement;

  constructor(private readonly container: HTMLDivElement) {
    // The canvas and renderer don't exist until the sections have written
    // their controls into the page, so the host reads them when asked.
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const host: PreviewHost = {
      get canvas() {
        return self.canvas;
      },
      get renderer() {
        return self.renderer;
      },
      get camera() {
        return self.camera;
      },
      frame: () => this.actionFrameCounter,
      showFrame: (frame) => {
        this.setPlaying(false);
        this.setFrame(frame);
      },
      setBadge: (title, subtitle) => {
        this.badgeTitle.textContent = title;
        this.badgeSubtitle.textContent = subtitle;
      },
      render: () => this.render(),
      selectionChanged: () => this.writeHash(),
    };

    this.characters = new CharacterSection(host);
    this.items = new ItemSection(host);
    this.stages = new StageSection(host, () => this.section === "stage");
    this.sections = {
      character: this.characters,
      items: this.items,
      stage: this.stages,
    };

    container.innerHTML = this.html();
    this.canvas = query(container, "canvas");
    this.renderer = new StageRenderer(this.canvas);
    this.camera = new Camera(this.canvas.width, this.canvas.height);
    this.attach();
    this.showSection();
  }

  private html(): string {
    return `
      <div class="preview-tabs" id="previewTabs" role="tablist" aria-label="Preview">
        ${TABS.map(([key, label]) => `<button type="button" role="tab" class="preview-tab" id="previewTab-${key}" aria-controls="previewPanel-${key}">${label}</button>`).join("")}
      </div>
      <div class="preview-body">
        <div class="preview-stage-wrap">
          <div class="preview-canvas-container">
            <canvas class="preview-canvas" width="960" height="540" aria-label="Preview picture"></canvas>
            <div class="preview-overlay-badge">
              <div class="preview-overlay-title" id="previewBadgeTitle"></div>
              <div class="preview-overlay-subtitle" id="previewBadgeSubtitle"></div>
            </div>
            <div class="preview-empty" id="previewStageEmpty" hidden></div>
          </div>
          <div class="preview-transport" id="previewTransport" role="group" aria-label="Frame controls">
            <button type="button" id="previewPlayPauseBtn" class="preview-chip-btn">Play</button>
            <button type="button" id="previewStepBackBtn" class="preview-chip-btn" aria-label="Previous frame">‹</button>
            <button type="button" id="previewStepFwdBtn" class="preview-chip-btn" aria-label="Next frame">›</button>
            <input type="range" id="previewFrameSlider" min="0" max="${MAX_FRAME}" value="0" aria-label="Frame" />
            <span id="previewFrameVal" class="preview-slider-val">#0</span>
          </div>
        </div>
        <aside class="preview-sidebar">
          ${TABS.map(([key]) => `<div class="preview-panel" id="previewPanel-${key}" role="tabpanel" aria-labelledby="previewTab-${key}" hidden>${this.sections[key].html()}</div>`).join("")}
        </aside>
      </div>
    `;
  }

  private attach(): void {
    const root = this.container;
    this.badgeTitle = query(root, "#previewBadgeTitle");
    this.badgeSubtitle = query(root, "#previewBadgeSubtitle");
    this.transport = query(root, "#previewTransport");
    this.frameSlider = query(root, "#previewFrameSlider");
    this.frameValue = query(root, "#previewFrameVal");
    this.playButton = query(root, "#previewPlayPauseBtn");

    for (const [i, [key]] of TABS.entries()) {
      const tab = query<HTMLButtonElement>(root, `#previewTab-${key}`);
      tab.addEventListener("click", () => this.switchTo(key));
      tab.addEventListener("keydown", (e) => {
        const move =
          e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!move) return;
        e.preventDefault();
        const [next] = TABS[(i + move + TABS.length) % TABS.length]!;
        this.switchTo(next);
        query<HTMLButtonElement>(root, `#previewTab-${next}`).focus();
      });
    }

    this.frameSlider.addEventListener("input", () =>
      this.setFrame(Number(this.frameSlider.value)),
    );
    this.playButton.addEventListener("click", () =>
      this.setPlaying(!this.isPlaying),
    );
    const step = (delta: number) => {
      const count = MAX_FRAME + 1;
      this.setFrame((this.actionFrameCounter + delta + count) % count);
    };
    query<HTMLButtonElement>(root, "#previewStepBackBtn").addEventListener(
      "click",
      () => step(-1),
    );
    query<HTMLButtonElement>(root, "#previewStepFwdBtn").addEventListener(
      "click",
      () => step(1),
    );

    this.characters.attach(root);
    this.items.attach(root);
    this.stages.attach(root);

    if (typeof ResizeObserver !== "undefined" && this.canvas.parentElement) {
      new ResizeObserver(() => {
        if (this.active) this.render();
      }).observe(this.canvas.parentElement);
    }
    if (typeof MutationObserver !== "undefined") {
      // The light/dark theme and the language are attributes of <html>.
      new MutationObserver((changes) => {
        if (changes.some((c) => c.attributeName === "lang")) {
          this.characters.relabel();
          this.stages.refresh();
        }
        if (this.active) this.render();
      }).observe(document.documentElement, {
        attributeFilter: ["data-theme", "lang"],
      });
    }
  }

  setFrame(frame: number): void {
    this.actionFrameCounter = frame;
    this.frameSlider.value = String(frame);
    this.frameValue.textContent = `#${frame}`;
    this.render();
  }

  setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.playButton.textContent = playing ? "Pause" : "Play";
  }

  switchTo(section: PreviewSectionName): void {
    this.section = section;
    this.showSection();
    this.writeHash();
    this.render();
  }

  private showSection(): void {
    for (const [key] of TABS) {
      const tab = query<HTMLButtonElement>(
        this.container,
        `#previewTab-${key}`,
      );
      const selected = key === this.section;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      tab.classList.toggle("active", selected);
      query<HTMLDivElement>(this.container, `#previewPanel-${key}`).hidden =
        !selected;
    }
    const onStage = this.section === "stage";
    this.transport.hidden = onStage;
    if (!onStage) {
      query<HTMLDivElement>(this.container, "#previewStageEmpty").hidden = true;
    }
    // Only the stage picture responds to keys and drags.
    this.canvas.tabIndex = onStage ? 0 : -1;
    this.canvas.classList.toggle("preview-canvas-pannable", onStage);
    setPressed(this.playButton, false);
  }

  private writeHash(): void {
    if (!this.active || typeof history === "undefined") return;
    const selection: Selection = this.sections[this.section].selection();
    history.replaceState(
      history.state,
      "",
      previewHash(this.section, selection.id, selection.sub),
    );
  }

  /** Shows the page, on the section and selection a link names, if it does. */
  activate(section?: PreviewSectionName, selection: Selection = {}): void {
    this.container.hidden = false;
    this.active = true;
    if (section) {
      this.section = section;
      this.sections[section].select(selection);
      this.showSection();
    }
    this.startAnimationLoop();
    this.render();
  }

  deactivate(): void {
    this.active = false;
    this.container.hidden = true;
    this.stopAnimationLoop();
  }

  private startAnimationLoop(): void {
    this.stopAnimationLoop();
    let lastTime = performance.now();
    const frameDuration = 1000 / 60;

    const tick = (now: number) => {
      if (this.isPlaying && this.section !== "stage") {
        const delta = now - lastTime;
        if (delta >= frameDuration) {
          lastTime = now - (delta % frameDuration);
          this.setFrame((this.actionFrameCounter + 1) % (MAX_FRAME + 1));
        }
      } else {
        lastTime = now;
      }
      this.animFrameId = requestAnimationFrame(tick);
    };
    this.animFrameId = requestAnimationFrame(tick);
  }

  private stopAnimationLoop(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = parent.clientWidth || 960;
    const h = parent.clientHeight || 540;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.camera.resize(w, h);
    }
  }

  render(): void {
    this.resize();
    const ctx = this.canvas.getContext("2d");
    if (ctx) this.sections[this.section].render(ctx);
  }
}
