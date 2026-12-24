/** Any stage, drawn by the replay renderer, with optional guides. */
import { ActionStateId, type PortIndex } from "@hopskipnfall/rmgr";
import { Camera } from "../camera.js";
import { getLanguage } from "../i18n.js";
import { stageName } from "../lookups.js";
import type { BackgroundTheme } from "../renderer.js";
import { drawPlayer } from "../renderer/characters/characterRenderer.js";
import { stageBlastZone } from "../../packages/smash-analysis/src/index.js";
import { stageData } from "../stageShape.js";
import { CustomDropdown } from "../ui/customDropdown.js";
import { characterDropdown, characterOptionsHtml } from "./characterSection.js";
import {
  chip,
  hex,
  markChip,
  onChip,
  query,
  type PreviewHost,
  type PreviewSection,
  type Selection,
} from "./section.js";
import {
  cameraBounds,
  dropPoint,
  ledgePoints,
  listStages,
  standPoint,
  viewRect,
  type Bounds,
  type Point,
  type StageEntry,
  type ViewPreset,
} from "./stageModel.js";

export type Overlay = "blast" | "camera" | "ledges" | "pointer";

const OVERLAYS: [Overlay, string][] = [
  ["blast", "Blast zone"],
  ["camera", "Camera bounds"],
  ["ledges", "Ledges"],
  ["pointer", "Coordinates under the pointer"],
];

const THEMES: [BackgroundTheme, string][] = [
  ["grid", "Grid"],
  ["mountain", "Mountain"],
  ["autumn", "Autumn"],
  ["beach", "Beach"],
];

const GROUP_LABELS = { original: "Original", remix: "Smash Remix" } as const;

const ZOOM_STEP = Camera.ZOOM_STEP_FACTOR;

/** A stage's name in the UI language and in the other one. */
function names(id: number): { label: string; other: string } {
  return {
    label: stageName(id),
    other: stageName(id, getLanguage() === "ja" ? "en" : "ja"),
  };
}

export class StageSection implements PreviewSection {
  stageId: number = 6;
  preset: ViewPreset = "fit";
  theme: BackgroundTheme = "grid";
  readonly overlays = new Set<Overlay>();
  fighterId: number | null = null;

  private stages: StageEntry[] = listStages();
  private view = new Camera(960, 540);
  /** True once the user has panned or zoomed away from the preset. */
  private moved = false;
  private fighterAt: Point | undefined;
  private pointer: Point | undefined;
  private dropdown?: CustomDropdown<number>;

  private pickerEl!: HTMLDivElement;
  private viewRow!: HTMLDivElement;
  private themeRow!: HTMLDivElement;
  private infoEl!: HTMLDListElement;
  private emptyEl!: HTMLDivElement;
  private fighterSelect!: HTMLSelectElement;
  private fighterDropdown?: CustomDropdown<string>;

  constructor(
    private readonly host: PreviewHost,
    private readonly isShown: () => boolean,
  ) {}

  html(): string {
    return `
      <div class="preview-control-group">
        <span class="preview-control-label">Stage</span>
        <div class="preview-inline">
          <button type="button" id="previewStagePrevBtn" class="preview-chip-btn" aria-label="Previous stage">‹</button>
          <div id="previewStagePicker" class="preview-grow"></div>
          <button type="button" id="previewStageNextBtn" class="preview-chip-btn" aria-label="Next stage">›</button>
        </div>
      </div>
      <div class="preview-control-group">
        <span class="preview-control-label">View</span>
        <div class="preview-btn-row" id="previewStageViewBtns">
          ${chip('data-preset="fit"', "Whole blast zone", this.preset === "fit")}
          ${chip('data-preset="close"', "Close-up", this.preset === "close")}
          <button type="button" id="previewZoomOutBtn" class="preview-chip-btn" aria-label="Zoom out">−</button>
          <button type="button" id="previewZoomInBtn" class="preview-chip-btn" aria-label="Zoom in">+</button>
        </div>
        <p class="preview-note">Drag to pan and scroll or pinch to zoom. With the picture focused, use the arrow keys, + and −, or 0 to reset.</p>
      </div>
      <fieldset class="preview-control-group preview-fieldset">
        <legend class="preview-control-label">Overlays</legend>
        ${OVERLAYS.map(([key, label]) => `<label class="preview-check"><input type="checkbox" id="previewOverlay-${key}" /> ${label}</label>`).join("")}
      </fieldset>
      <div class="preview-control-group">
        <span class="preview-control-label">Fighter for scale</span>
        <select id="previewScaleSelect" class="preview-select" aria-label="Fighter for scale"><optgroup label="No fighter"><option value="">None</option></optgroup>${characterOptionsHtml()}</select>
        <p class="preview-note">Click the stage to move them.</p>
      </div>
      <div class="preview-control-group">
        <span class="preview-control-label">Background theme</span>
        <div class="preview-btn-row" id="previewStageThemeBtns">
          ${THEMES.map(([key, label]) => chip(`data-theme-key="${key}"`, label, key === this.theme)).join("")}
        </div>
      </div>
      <dl id="previewStageInfo" class="preview-info-card"></dl>
    `;
  }

  /** `emptyEl` is the message laid over the picture for a stage with no data. */
  attach(root: HTMLElement): void {
    this.pickerEl = query(root, "#previewStagePicker");
    this.viewRow = query(root, "#previewStageViewBtns");
    this.themeRow = query(root, "#previewStageThemeBtns");
    this.infoEl = query(root, "#previewStageInfo");
    this.emptyEl = query(root, "#previewStageEmpty");
    this.fighterSelect = query(root, "#previewScaleSelect");

    onChip(this.viewRow, "preset", (preset) =>
      this.setPreset(preset === "close" ? "close" : "fit"),
    );
    onChip(this.themeRow, "themeKey", (key) => {
      this.theme = key as BackgroundTheme;
      markChip(this.themeRow, "themeKey", key);
      this.host.render();
    });
    const on = (id: string, run: () => void) =>
      query<HTMLButtonElement>(root, id).addEventListener("click", run);
    on("#previewZoomInBtn", () => this.zoom(ZOOM_STEP));
    on("#previewZoomOutBtn", () => this.zoom(1 / ZOOM_STEP));
    on("#previewStagePrevBtn", () => this.step(-1));
    on("#previewStageNextBtn", () => this.step(1));

    for (const [key] of OVERLAYS) {
      const box = query<HTMLInputElement>(root, `#previewOverlay-${key}`);
      box.addEventListener("change", () => {
        this.setOverlay(key, box.checked);
      });
    }

    const pickFighter = (value: string) => this.setFighter(value);
    this.fighterSelect.addEventListener("change", () =>
      pickFighter(this.fighterSelect.value),
    );
    this.fighterDropdown = characterDropdown(this.fighterSelect, pickFighter);

    this.attachCanvas(this.host.canvas);
    this.refresh();
  }

  /** Rebuilds the stage list, for new data or a change of language. */
  refresh(): void {
    this.stages = listStages();
    if (typeof document !== "undefined") {
      this.dropdown?.destroy();
      this.dropdown = new CustomDropdown<number>(this.pickerEl, {
        searchable: true,
        searchPlaceholder: "Search stages…",
        ariaLabel: "Stage",
        selectedValue: this.stageId,
        groups: (["original", "remix"] as const).map((group) => ({
          groupName: GROUP_LABELS[group],
          options: this.stages
            .filter((s) => s.group === group)
            .map((s) => {
              const { label, other } = names(s.id);
              return {
                value: s.id,
                label,
                sublabel: [
                  other === label ? "" : other,
                  s.hasData ? "" : "no data",
                ]
                  .filter(Boolean)
                  .join(" · "),
                badge: hex(s.id),
              };
            }),
        })),
        onChange: (id) => this.setStage(id),
      });
    }
    this.showInfo();
  }

  selection(): Selection {
    return { id: this.stageId };
  }

  select({ id }: Selection): void {
    if (id === undefined || id === this.stageId) return;
    this.stageId = id;
    this.moved = false;
    this.fighterAt = undefined;
    this.pointer = undefined;
    this.dropdown?.setValue(id, false);
    this.showInfo();
  }

  setStage(id: number): void {
    this.select({ id });
    this.host.selectionChanged();
    this.host.render();
  }

  setPreset(preset: ViewPreset): void {
    this.preset = preset;
    this.moved = false;
    markChip(this.viewRow, "preset", preset);
    this.host.render();
  }

  setOverlay(overlay: Overlay, shown: boolean): void {
    if (shown) this.overlays.add(overlay);
    else this.overlays.delete(overlay);
    this.host.render();
  }

  setFighter(value: string): void {
    this.fighterId = value === "" ? null : Number(value);
    this.fighterDropdown?.setValue(value, false);
    this.host.render();
  }

  zoom(factor: number, x?: number, y?: number): void {
    const { width, height } = this.host.canvas;
    this.view.zoomAtScreenPoint(factor, x ?? width / 2, y ?? height / 2);
    this.moved = true;
    this.host.render();
  }

  private step(delta: number): void {
    const at = this.stages.findIndex((s) => s.id === this.stageId);
    const count = this.stages.length;
    const next = this.stages[(Math.max(at, 0) + delta + count) % count];
    if (next) this.setStage(next.id);
  }

  private attachCanvas(canvas: HTMLCanvasElement): void {
    const pointers = new Map<number, Point>();
    let dragged = 0;
    let pinched = false;
    const at = (e: MouseEvent): Point => {
      const box = canvas.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };

    canvas.addEventListener("pointerdown", (e) => {
      if (!this.isShown()) return;
      if (pointers.size === 0) {
        dragged = 0;
        pinched = false;
      }
      pointers.set(e.pointerId, at(e));
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!this.isShown()) return;
      const now = at(e);
      const before = pointers.get(e.pointerId);
      this.pointer = this.view.screenToWorld(now.x, now.y);
      if (!before) {
        if (this.overlays.has("pointer")) this.host.render();
        return;
      }
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      pointers.set(e.pointerId, now);
      dragged += Math.hypot(now.x - before.x, now.y - before.y);
      if (other) {
        pinched = true;
        const spread = Math.hypot(before.x - other.x, before.y - other.y);
        if (spread > 0) {
          this.view.zoomAtScreenPoint(
            Math.hypot(now.x - other.x, now.y - other.y) / spread,
            (now.x + other.x) / 2,
            (now.y + other.y) / 2,
          );
        }
      } else if (dragged > 4) {
        this.view.panByScreenDelta(now.x - before.x, now.y - before.y);
      } else return;
      this.moved = true;
      this.host.render();
    });
    const release = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId) || !this.isShown()) return;
      if (e.type !== "pointerup" || pinched || dragged > 4) return;
      if (this.fighterId === null) return;
      const { x, y } = at(e);
      this.fighterAt = dropPoint(this.stageId, this.view.screenToWorld(x, y));
      this.host.render();
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("pointerleave", () => {
      if (!this.isShown() || !this.pointer) return;
      this.pointer = undefined;
      this.host.render();
    });
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (!this.isShown()) return;
        e.preventDefault();
        const { x, y } = at(e);
        this.zoom(Math.exp(-e.deltaY * 0.0015), x, y);
      },
      { passive: false },
    );
    canvas.addEventListener("keydown", (e) => {
      if (!this.isShown() || e.ctrlKey || e.metaKey || e.altKey) return;
      const pans: Record<string, [number, number]> = {
        ArrowLeft: [-0.1, 0],
        ArrowRight: [0.1, 0],
        ArrowUp: [0, 0.1],
        ArrowDown: [0, -0.1],
      };
      const pan = pans[e.key];
      if (pan) {
        this.view.panByViewFraction(...pan);
        this.moved = true;
        this.host.render();
      } else if (e.key === "+" || e.key === "=") this.zoom(ZOOM_STEP);
      else if (e.key === "-") this.zoom(1 / ZOOM_STEP);
      else if (e.key === "0") this.setPreset(this.preset);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
  }

  private showInfo(): void {
    const entry = this.stages.find((s) => s.id === this.stageId);
    const blast = stageBlastZone(this.stageId);
    const bounds = cameraBounds(this.stageId);
    const row = (label: string, value: string) =>
      `<div class="preview-info-row"><dt>${label}</dt><dd>${value}</dd></div>`;
    const box = (b: Bounds) =>
      `x ${b.leftX} to ${b.rightX}<br />y ${b.bottomY} to ${b.topY}`;
    this.infoEl.innerHTML =
      row(
        "Stage",
        `${hex(this.stageId)} · ${GROUP_LABELS[entry?.group ?? "remix"]}`,
      ) +
      (blast ? row("Blast zone", box(blast)) : "") +
      (bounds ? row("Camera bounds", box(bounds)) : "") +
      (entry?.hasData && !stageData(this.stageId)?.lines.length
        ? row("Shape", "Only moving parts, which aren't drawn")
        : "");
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { canvas, renderer } = this.host;
    const { label, other } = names(this.stageId);
    const rect = viewRect(this.stageId, this.preset);
    this.host.setBadge(label, other === label ? "" : other);
    this.emptyEl.hidden = Boolean(rect);
    if (!rect) {
      this.emptyEl.textContent = `No geometry for ${label} yet.`;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const view = this.view;
    view.resize(canvas.width, canvas.height);
    if (!this.moved) {
      view.unlockView();
      view.showRect(rect);
      view.lockView();
    }
    renderer.setBackgroundTheme(this.theme);
    renderer.render(view, undefined, this.stageId, null, 0);
    this.drawFighter(ctx);
    this.drawOverlays(ctx);
  }

  private drawFighter(ctx: CanvasRenderingContext2D): void {
    if (this.fighterId === null) return;
    this.fighterAt ??= standPoint(this.stageId);
    const at = this.fighterAt;
    if (!at) return;
    drawPlayer(
      ctx,
      this.theme,
      this.host.renderer.isLightMode(),
      // Only asked for by the labels, which are left out.
      () => null,
      () => 0,
      () => null,
      this.view,
      0 as PortIndex,
      {
        positionX: at.x,
        positionY: at.y,
        facingDirection: at.x > 0 ? -1 : 1,
        damagePercent: 0,
        characterId: this.fighterId,
        actionStateId: ActionStateId.Idle,
        actionFrameCounter: 0,
        stocksRemaining: 4,
        jumpsRemaining: 1,
      },
      0 as PortIndex,
      null,
      0,
      false,
      null,
      true,
      null,
      undefined,
      undefined,
      false,
      false,
      true,
    );
  }

  private drawOverlays(ctx: CanvasRenderingContext2D): void {
    const view = this.view;
    ctx.save();
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textBaseline = "middle";

    /** Text on a dark pill, kept inside the picture. */
    const label = (text: string, x: number, y: number, color: string) => {
      const { width, height } = this.host.canvas;
      const w = ctx.measureText(text).width + 10;
      const left = Math.max(2, Math.min(width - w - 2, x));
      const top = Math.max(2, Math.min(height - 20, y - 9));
      ctx.fillStyle = "rgba(10, 12, 18, 0.85)";
      ctx.fillRect(left, top, w, 18);
      ctx.fillStyle = color;
      ctx.fillText(text, left + 5, top + 9);
    };

    const outline = (
      bounds: Bounds,
      name: string,
      color: string,
      text: string,
    ) => {
      const a = view.worldToScreen(bounds.leftX, bounds.topY);
      const b = view.worldToScreen(bounds.rightX, bounds.bottomY);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      label(
        `${name}: x ${bounds.leftX} / ${bounds.rightX}, y ${bounds.bottomY} / ${bounds.topY}`,
        a.x + 4,
        a.y + 13,
        text,
      );
    };

    const blast = stageBlastZone(this.stageId);
    if (blast && this.overlays.has("blast")) {
      outline(blast, "Blast", "#ef4444", "#fca5a5");
    }
    const bounds = cameraBounds(this.stageId);
    if (bounds && this.overlays.has("camera")) {
      outline(bounds, "Camera", "#f59e0b", "#fcd34d");
    }
    if (this.overlays.has("ledges")) {
      for (const ledge of ledgePoints(this.stageId)) {
        const { x, y } = view.worldToScreen(ledge.x, ledge.y);
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#22c55e";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#052e16";
        ctx.stroke();
        label(`${ledge.x}, ${ledge.y}`, x - 30, y + 20, "#86efac");
      }
    }
    if (this.pointer && this.overlays.has("pointer")) {
      const { x, y } = view.worldToScreen(this.pointer.x, this.pointer.y);
      label(
        `x ${Math.round(this.pointer.x)}, y ${Math.round(this.pointer.y)}`,
        x + 12,
        y - 14,
        "#ffffff",
      );
    }
    ctx.restore();
  }
}
