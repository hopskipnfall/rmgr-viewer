/** Any fighter in any action state, frame by frame. */
import {
  type Frame,
  type PortIndex,
  type Replay,
  ActionStateId,
  CharacterId,
  getActionStateName,
} from "@hopskipnfall/rmgr";
import { Camera } from "../camera.js";
import { characterIconUrl } from "../characterIcons.js";
import { characterSize } from "../../packages/smash-analysis/src/index.js";
import { getLanguage } from "../i18n.js";
import {
  CHARACTER_NAMES,
  CHARACTER_NAMES_JA,
  characterName,
  getGameDefinitions,
} from "../lookups.js";
import type { BackgroundTheme } from "../renderer.js";
import {
  isFireFoxFlightState,
  isFoxCharacter,
} from "../renderer/common/index.js";
import { CustomDropdown } from "../ui/customDropdown.js";
import {
  CHARACTER_GROUPS,
  COMMON_STATES,
  getCharacterSpecialStates,
  posedStates,
  type StateOption,
} from "./catalog.js";
import {
  chip,
  hex,
  markChip,
  onChip,
  query,
  setPressed,
  type PreviewHost,
  type PreviewSection,
  type Selection,
} from "./section.js";

export type PreviewTheme =
  "grid" | "mountain" | "autumn" | "beach" | "opponent";

const THEMES: { key: PreviewTheme; label: string }[] = [
  { key: "grid", label: "Grid" },
  { key: "mountain", label: "Mountain" },
  { key: "autumn", label: "Autumn" },
  { key: "beach", label: "Beach" },
  { key: "opponent", label: "Opponent" },
];

const CATEGORIES: [string, string][] = [
  ["visualized", "★ Custom effects"],
  ["all", "All"],
  ["special", "Specials"],
  ["movement", "Movement"],
  ["crouch", "Crouch & landing"],
  ["defense", "Defense & shields"],
  ["status", "Status"],
  ["attack", "Attacks"],
];

const ANIMATION_KEY = "rmgr-viewer-animation";

/** A fighter's name in the language the UI isn't using. */
function otherName(id: number): string | undefined {
  return getLanguage() === "ja" ? CHARACTER_NAMES[id] : CHARACTER_NAMES_JA[id];
}

export function characterOptionsHtml(selected?: number): string {
  return CHARACTER_GROUPS.map(
    (group) =>
      `<optgroup label="${group.groupName}">${group.characters
        .map(
          (c) =>
            `<option value="${c.id}" ${c.id === selected ? "selected" : ""}>${characterName(c.id)}</option>`,
        )
        .join("")}</optgroup>`,
  ).join("");
}

/** The searchable fighter list over a native select, where there is a DOM. */
export function characterDropdown(
  select: HTMLSelectElement,
  pick: (value: string) => void,
): CustomDropdown<string> | undefined {
  if (typeof document === "undefined") return undefined;
  if (typeof select.querySelectorAll !== "function") return undefined;
  return CustomDropdown.fromSelect(select, {
    getIconUrl: (v) => (v ? characterIconUrl(Number(v)) : undefined),
    getSublabel: (v) => (v ? otherName(Number(v)) : undefined),
    getBadge: (v) => (v ? hex(Number(v)) : undefined),
    onChange: pick,
  });
}

export class CharacterSection implements PreviewSection {
  characterId: number = CharacterId.CaptainFalcon;
  actionStateId: number = ActionStateId.Idle;
  selectedCategory = "visualized";
  currentTheme: PreviewTheme = "grid";
  compareAllThemes = false;
  flightAngleDeg = 45;
  facing: 1 | -1 = 1;
  skeletonEnabled = false;
  animationEnabled = false;

  private select_!: HTMLSelectElement;
  private dropdown?: CustomDropdown<string>;
  private stateSelect!: HTMLSelectElement;
  private hexInput!: HTMLInputElement;
  private poseRow!: HTMLDivElement;
  private categoryRow!: HTMLDivElement;
  private themeRow!: HTMLDivElement;
  private facingRow!: HTMLDivElement;
  private compareButton!: HTMLButtonElement;
  private noteEl!: HTMLParagraphElement;
  private angleWrap!: HTMLDivElement;

  constructor(private readonly host: PreviewHost) {
    try {
      this.animationEnabled = localStorage.getItem(ANIMATION_KEY) === "true";
    } catch {
      this.animationEnabled = false;
    }
  }

  html(): string {
    return `
      <div class="preview-control-group">
        <span class="preview-control-label">Fighter</span>
        <select id="previewCharSelect" class="preview-select" aria-label="Fighter">${characterOptionsHtml(this.characterId)}</select>
      </div>

      <div class="preview-control-group">
        <span class="preview-control-label">Drawing</span>
        <div class="preview-btn-row">
          <div class="preview-btn-row" id="previewFacingBtns" role="group" aria-label="Facing">
            ${chip('data-facing="-1"', "← Left", this.facing === -1)}
            ${chip('data-facing="1"', "Right →", this.facing === 1)}
          </div>
          ${chip('id="previewSkeletonBtn"', "Skeleton", this.skeletonEnabled)}
          ${chip('id="previewAnimToggleBtn" title="Play animated attacks"', "Animation", this.animationEnabled)}
        </div>
      </div>

      <div class="preview-control-group">
        <span class="preview-control-label">Key poses</span>
        <div id="previewPoseChips" class="preview-btn-row preview-scroll-row"></div>
      </div>

      <div class="preview-control-group">
        <span class="preview-control-label">Action state</span>
        <div class="preview-btn-row" id="previewCategoryBtns" role="group" aria-label="State filter">
          ${CATEGORIES.map(([key, label]) => chip(`data-cat="${key}"`, label, key === this.selectedCategory)).join("")}
        </div>
        <select id="previewStateSelect" class="preview-select" aria-label="Action state"></select>
        <div class="preview-inline">
          <input type="text" id="previewHexInput" class="preview-select preview-mono" aria-label="State id, hex or decimal" placeholder="0x0ee or 238" />
          <button type="button" id="previewApplyHexBtn" class="preview-chip-btn">Apply</button>
        </div>
        <p id="previewStateNote" class="preview-note"></p>
      </div>

      <div class="preview-control-group" id="previewAngleWrap" hidden>
        <span class="preview-control-label">Flight angle</span>
        <div class="preview-slider-row">
          <input type="range" id="previewAngleSlider" min="0" max="360" value="${this.flightAngleDeg}" aria-label="Flight angle in degrees" />
          <span id="previewAngleVal" class="preview-slider-val">${this.flightAngleDeg}°</span>
        </div>
      </div>

      <div class="preview-control-group">
        <span class="preview-control-label">Background theme</span>
        <div class="preview-btn-row" id="previewThemeBtns">
          ${THEMES.map((t) => chip(`data-theme-key="${t.key}"`, t.label, t.key === this.currentTheme)).join("")}
          ${chip('id="previewCompareThemesBtn"', "Compare all", this.compareAllThemes)}
        </div>
      </div>
    `;
  }

  attach(root: HTMLElement): void {
    this.select_ = query(root, "#previewCharSelect");
    this.stateSelect = query(root, "#previewStateSelect");
    this.hexInput = query(root, "#previewHexInput");
    this.poseRow = query(root, "#previewPoseChips");
    this.categoryRow = query(root, "#previewCategoryBtns");
    this.themeRow = query(root, "#previewThemeBtns");
    this.facingRow = query(root, "#previewFacingBtns");
    this.compareButton = query(root, "#previewCompareThemesBtn");
    this.noteEl = query(root, "#previewStateNote");
    this.angleWrap = query(root, "#previewAngleWrap");

    const pickCharacter = (value: string) => {
      this.characterId = Number(value);
      this.populateStates();
      this.changed();
    };
    this.select_.addEventListener("change", () =>
      pickCharacter(this.select_.value),
    );
    this.dropdown = characterDropdown(this.select_, pickCharacter);

    onChip(this.themeRow, "themeKey", (key) => {
      this.currentTheme = key as PreviewTheme;
      this.compareAllThemes = false;
      this.markTheme();
      this.host.render();
    });
    this.compareButton.addEventListener("click", () => {
      this.compareAllThemes = !this.compareAllThemes;
      this.markTheme();
      this.host.render();
    });

    onChip(this.facingRow, "facing", (value) => {
      this.facing = value === "-1" ? -1 : 1;
      markChip(this.facingRow, "facing", value);
      this.host.render();
    });

    const skeleton = query<HTMLButtonElement>(root, "#previewSkeletonBtn");
    skeleton.addEventListener("click", () => {
      this.skeletonEnabled = !this.skeletonEnabled;
      setPressed(skeleton, this.skeletonEnabled);
      this.showPoses();
      markChip(this.poseRow, "state", String(this.actionStateId));
      this.host.render();
    });

    const animation = query<HTMLButtonElement>(root, "#previewAnimToggleBtn");
    animation.addEventListener("click", () => {
      this.animationEnabled = !this.animationEnabled;
      setPressed(animation, this.animationEnabled);
      try {
        localStorage.setItem(ANIMATION_KEY, String(this.animationEnabled));
      } catch {
        // Not remembering the choice is fine.
      }
      this.host.render();
    });

    onChip(this.categoryRow, "cat", (category) => {
      this.selectedCategory = category;
      markChip(this.categoryRow, "cat", category);
      this.populateStates();
    });

    this.stateSelect.addEventListener("change", () => {
      this.actionStateId = Number(this.stateSelect.value);
      this.showState();
      this.changed();
    });

    const applyHex = () => {
      const text = this.hexInput.value.trim();
      const id = parseInt(text, /^0x/i.test(text) ? 16 : 10);
      if (!(id >= 0)) return;
      this.actionStateId = id;
      this.populateStates();
      this.changed();
    };
    query<HTMLButtonElement>(root, "#previewApplyHexBtn").addEventListener(
      "click",
      applyHex,
    );
    this.hexInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") applyHex();
    });

    const slider = query<HTMLInputElement>(root, "#previewAngleSlider");
    const sliderValue = query<HTMLSpanElement>(root, "#previewAngleVal");
    slider.addEventListener("input", () => {
      this.flightAngleDeg = Number(slider.value);
      sliderValue.textContent = `${this.flightAngleDeg}°`;
      this.host.render();
    });

    onChip(this.poseRow, "pose", (value) => {
      const [id, frame] = value.split(":").map(Number);
      this.actionStateId = id!;
      this.populateStates();
      this.changed();
      this.host.showFrame(frame!);
    });

    this.populateStates();
  }

  /** Rebuilds the fighter list, whose names follow the UI language. */
  relabel(): void {
    if (!this.dropdown) return;
    this.dropdown.destroy();
    this.select_.nextElementSibling?.remove();
    this.select_.innerHTML = characterOptionsHtml(this.characterId);
    this.dropdown = characterDropdown(this.select_, (value) => {
      this.characterId = Number(value);
      this.populateStates();
      this.changed();
    });
  }

  selection(): Selection {
    return { id: this.characterId, sub: this.actionStateId };
  }

  select({ id, sub }: Selection): void {
    const known = CHARACTER_GROUPS.some((g) =>
      g.characters.some((c) => c.id === id),
    );
    if (id !== undefined && known) {
      this.characterId = id;
      this.select_.value = String(id);
      this.dropdown?.setValue(String(id), false);
    }
    if (sub !== undefined) this.actionStateId = sub;
    this.populateStates();
  }

  private changed(): void {
    this.host.selectionChanged();
    this.host.render();
  }

  private markTheme(): void {
    markChip(
      this.themeRow,
      "themeKey",
      this.compareAllThemes ? null : this.currentTheme,
    );
    setPressed(this.compareButton, this.compareAllThemes);
  }

  private allStates(): StateOption[] {
    return [...getCharacterSpecialStates(this.characterId), ...COMMON_STATES];
  }

  private populateStates(): void {
    const states = this.allStates();
    let shown = states;
    if (this.selectedCategory === "visualized") {
      shown = states.filter((s) => s.visualized);
    } else if (this.selectedCategory === "status") {
      shown = states.filter(
        (s) => s.category === "damage" || s.id === ActionStateId.ShieldBreakFly,
      );
    } else if (this.selectedCategory !== "all") {
      shown = states.filter((s) => s.category === this.selectedCategory);
    }

    // The current state stays listed whatever the filter.
    if (!shown.some((s) => s.id === this.actionStateId)) {
      shown = [
        states.find((s) => s.id === this.actionStateId) ?? {
          id: this.actionStateId,
          name: getActionStateName(this.actionStateId, {
            characterId: this.characterId,
          }),
          category: "special",
        },
        ...shown,
      ];
    }

    this.stateSelect.innerHTML = shown
      .map(
        (s) =>
          `<option value="${s.id}" ${s.id === this.actionStateId ? "selected" : ""}>${s.visualized ? "★ " : ""}${hex(s.id, 3)} ${s.name}</option>`,
      )
      .join("");

    this.showPoses();
    this.showState();
  }

  /** The quick picks; the skeleton has more poses than the drawings. */
  private showPoses(): void {
    this.poseRow.innerHTML = [
      { id: ActionStateId.Idle as number, name: "Idle", frame: 0 },
      ...posedStates(this.characterId, this.skeletonEnabled),
    ]
      .map((p) =>
        chip(`data-pose="${p.id}:${p.frame}" data-state="${p.id}"`, p.name),
      )
      .join("");
  }

  /** Updates what depends on the chosen state alone. */
  private showState(): void {
    this.hexInput.value = hex(this.actionStateId, 1);
    markChip(this.poseRow, "state", String(this.actionStateId));
    const current = this.allStates().find((s) => s.id === this.actionStateId);
    this.noteEl.textContent = current?.visualizedDesc
      ? `★ ${current.visualizedDesc}`
      : "";
    const foxLike =
      isFoxCharacter(this.characterId) || this.characterId === CharacterId.Wolf;
    this.angleWrap.hidden = !(
      foxLike && isFireFoxFlightState(this.actionStateId)
    );
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { canvas, renderer } = this.host;
    const frame = this.host.frame();
    const defs = getGameDefinitions();
    const name = defs.getCharacterName(this.characterId, "en");
    const nameJa = defs.getCharacterName(this.characterId, "ja");
    const stateName = defs.getActionStateName(
      this.actionStateId,
      "en",
      this.characterId,
    );
    const stateNameJa = defs.getActionStateName(
      this.actionStateId,
      "ja",
      this.characterId,
    );

    // Flight velocity for Fire Fox / Fire Bird.
    const rad = (this.flightAngleDeg * Math.PI) / 180;
    const dx = Math.cos(rad) * 10;
    const dy = Math.sin(rad) * 10;

    const stateData = {
      frame: 1,
      port: 0 as PortIndex,
      positionX: 0,
      positionY: 0,
      facingDirection: this.facing,
      velocityX: dx,
      velocityY: dy,
      damagePercent: 0,
      characterId: this.characterId,
      actionStateId: this.actionStateId,
      actionFrameCounter: frame,
      hurtboxState: 0x00,
      comboHitCount: 0,
      comboDamage: 0,
      hitstunCounter: 0,
      stocksRemaining: 4,
      jumpsRemaining: 1,
      grounded: true,
    };
    const input = {
      frame: 1,
      port: 0,
      stickX: 45 * this.facing,
      stickY: 0,
      buttons: 0,
    };
    const synthFrame = {
      frame: 1,
      ports: { 0: { input, state: stateData } },
    } as unknown as Frame;
    const previousFrame = {
      frame: 0,
      ports: {
        0: {
          input: { ...input, frame: 0, stickX: 0 },
          state: {
            ...stateData,
            frame: 0,
            positionX: -dx,
            positionY: -dy,
            actionFrameCounter: Math.max(0, frame - 1),
          },
        },
      },
    };
    const synthReplay = {
      header: { gameFamily: "smash64", schemaVersion: 1 },
      matchStart: {
        playerNames: [name, "", "", ""],
        slotType: ["human", "empty", "empty", "empty"],
      },
      matchSettings: {
        stageId: 0,
        gameType: 2,
        characterId: [this.characterId, 0, 0, 0],
      },
      frames: [previousFrame, synthFrame],
    } as unknown as Replay;

    renderer.setAnimationEnabled(this.animationEnabled);
    renderer.setSkeletonMode(this.skeletonEnabled);

    const height = characterSize(this.characterId).height;
    const draw = (camera: Camera, span: number, perspective: PortIndex) => {
      camera.update(
        [
          { x: -span * 0.5, y: -span * 0.2 },
          { x: span * 0.5, y: height + span * 0.6 },
        ],
        true,
      );
      renderer.render(
        camera,
        synthFrame,
        undefined,
        synthReplay,
        1,
        perspective,
        true,
      );
    };
    const title = `${hex(this.characterId)} ${name} (${nameJa})`;
    const state = `State ${hex(this.actionStateId, 3)}: ${stateName} (${stateNameJa})`;

    if (!this.compareAllThemes) {
      const background: BackgroundTheme =
        this.currentTheme === "opponent" ? "grid" : this.currentTheme;
      renderer.setBackgroundTheme(background);
      draw(this.host.camera, 400, this.currentTheme === "opponent" ? 1 : 0);
      this.drawAxes(ctx);
      this.host.setBadge(title, `${state} · frame ${frame}`);
      return;
    }

    // Side by side, or two rows of them when too narrow for five.
    const columns = canvas.width < 700 ? 3 : THEMES.length;
    const rows = Math.ceil(THEMES.length / columns);
    const width = canvas.width / columns;
    const cellHeight = canvas.height / rows;
    // The last row may not fill up.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const [i, theme] of THEMES.entries()) {
      ctx.save();
      ctx.translate(
        (i % columns) * width,
        Math.floor(i / columns) * cellHeight,
      );
      ctx.beginPath();
      ctx.rect(0, 0, width, cellHeight);
      ctx.clip();
      renderer.setBackgroundTheme(
        theme.key === "opponent" ? "grid" : theme.key,
      );
      draw(
        new Camera(width, cellHeight),
        420,
        theme.key === "opponent" ? 1 : 0,
      );
      ctx.strokeStyle = "rgba(128, 128, 128, 0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(0, 0, width, cellHeight);
      ctx.stroke();
      ctx.fillStyle = "rgba(15, 17, 23, 0.85)";
      ctx.beginPath();
      ctx.rect(8, cellHeight - 30, width - 16, 22);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(theme.label.toUpperCase(), width / 2, cellHeight - 19);
      ctx.restore();
    }
    // The badge would cover the first cell of a narrow picture.
    if (columns < THEMES.length) this.host.setBadge("", "");
    else this.host.setBadge(title, `${state} · all themes`);
  }

  /** The floor line and centre line through the fighter's position. */
  private drawAxes(ctx: CanvasRenderingContext2D): void {
    const { canvas, camera } = this.host;
    const origin = camera.worldToScreen(0, 0);
    ctx.save();
    ctx.strokeStyle = "rgba(128, 128, 140, 0.55)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(canvas.width, origin.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, canvas.height);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(128, 128, 140, 0.95)";
    ctx.fill();
    ctx.restore();
  }
}
