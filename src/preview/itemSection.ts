/** Items and projectiles, one at a time or all at once. */
import type { Frame, ItemUpdate, Replay } from "@hopskipnfall/rmgr";
import { CharacterId, ItemLinkId, ITKind, WPKind } from "@hopskipnfall/rmgr";
import { ITEM_CATALOG, type ItemCatalogEntry } from "./itemCatalog.js";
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

/** The kind the renderer draws a detonation for. */
const EXPLOSION_KIND = 0xfe;

function isBomb(item: ItemCatalogEntry): boolean {
  if (item.linkId === ItemLinkId.Weapon) return item.kind === WPKind.SamusBomb;
  return (
    item.kind === ITKind.Bomb ||
    item.kind === ITKind.BobOmb ||
    item.kind === ITKind.RTTFBomb ||
    item.kind === ITKind.MotionSensorBomb
  );
}

export class ItemSection implements PreviewSection {
  itemViewMode: "single" | "grid" = "single";
  itemCategoryFilter: "all" | "weapon" | "item" = "all";
  selectedItemIndex = 0;
  isLuigiFireball = false;
  isBombDetonating = false;

  private itemSelect!: HTMLSelectElement;
  private viewRow!: HTMLDivElement;
  private categoryRow!: HTMLDivElement;
  private selectGroup!: HTMLDivElement;
  private luigiWrap!: HTMLDivElement;
  private detonateWrap!: HTMLDivElement;
  private noteEl!: HTMLParagraphElement;

  constructor(private readonly host: PreviewHost) {}

  html(): string {
    return `
      <div class="preview-control-group">
        <span class="preview-control-label">View</span>
        <div class="preview-btn-row" id="previewItemViewBtns">
          ${chip('data-view="single"', "One at a time", this.itemViewMode === "single")}
          ${chip('data-view="grid"', "Show all", this.itemViewMode === "grid")}
        </div>
      </div>
      <div class="preview-control-group">
        <span class="preview-control-label">Catalog</span>
        <div class="preview-btn-row" id="previewItemCatBtns">
          ${chip('data-icat="all"', `All (${ITEM_CATALOG.length})`, true)}
          ${chip('data-icat="weapon"', "Weapons & projectiles")}
          ${chip('data-icat="item"', "Items & hazards")}
        </div>
      </div>
      <div class="preview-control-group" id="previewItemSelectGroup">
        <span class="preview-control-label">Item or weapon</span>
        <select id="previewItemSelect" class="preview-select" aria-label="Item or weapon"></select>
        <p id="previewItemNote" class="preview-note"></p>
      </div>
      <div id="previewItemLuigiWrap" hidden>
        <label class="preview-check"><input type="checkbox" id="previewItemLuigiCheck" /> Luigi's green fireball</label>
      </div>
      <div id="previewItemDetonateWrap" hidden>
        <label class="preview-check"><input type="checkbox" id="previewItemDetonateCheck" /> Detonate on a loop (fuse, then blast)</label>
      </div>
    `;
  }

  attach(root: HTMLElement): void {
    this.itemSelect = query(root, "#previewItemSelect");
    this.viewRow = query(root, "#previewItemViewBtns");
    this.categoryRow = query(root, "#previewItemCatBtns");
    this.selectGroup = query(root, "#previewItemSelectGroup");
    this.luigiWrap = query(root, "#previewItemLuigiWrap");
    this.detonateWrap = query(root, "#previewItemDetonateWrap");
    this.noteEl = query(root, "#previewItemNote");

    onChip(this.viewRow, "view", (view) => {
      this.itemViewMode = view === "grid" ? "grid" : "single";
      markChip(this.viewRow, "view", view);
      this.showItem();
      this.host.render();
    });
    onChip(this.categoryRow, "icat", (category) => {
      this.itemCategoryFilter = category as "all" | "weapon" | "item";
      markChip(this.categoryRow, "icat", category);
      this.selectedItemIndex = 0;
      this.populate();
      this.changed();
    });
    this.itemSelect.addEventListener("change", () => {
      this.selectedItemIndex = Number(this.itemSelect.value);
      this.showItem();
      this.changed();
    });

    const luigi = query<HTMLInputElement>(root, "#previewItemLuigiCheck");
    luigi.addEventListener("change", () => {
      this.isLuigiFireball = luigi.checked;
      this.host.render();
    });
    const detonate = query<HTMLInputElement>(root, "#previewItemDetonateCheck");
    detonate.addEventListener("change", () => {
      this.isBombDetonating = detonate.checked;
      this.host.render();
    });

    this.populate();
  }

  selection(): Selection {
    const item = this.selected();
    return item ? { id: item.linkId, sub: item.kind } : {};
  }

  select({ id, sub }: Selection): void {
    const item = ITEM_CATALOG.find((i) => i.linkId === id && i.kind === sub);
    if (!item) return;
    this.itemCategoryFilter = "all";
    markChip(this.categoryRow, "icat", "all");
    this.selectedItemIndex = ITEM_CATALOG.indexOf(item);
    this.populate();
  }

  private changed(): void {
    this.host.selectionChanged();
    this.host.render();
  }

  private filtered(): ItemCatalogEntry[] {
    return this.itemCategoryFilter === "all"
      ? ITEM_CATALOG
      : ITEM_CATALOG.filter((i) => i.category === this.itemCategoryFilter);
  }

  private selected(): ItemCatalogEntry | undefined {
    const items = this.filtered();
    return items[this.selectedItemIndex] ?? items[0];
  }

  private populate(): void {
    this.itemSelect.innerHTML = this.filtered()
      .map(
        (item, i) =>
          `<option value="${i}" ${i === this.selectedItemIndex ? "selected" : ""}>${hex(item.kind)} ${item.name} (${item.category})</option>`,
      )
      .join("");
    this.showItem();
  }

  private showItem(): void {
    const item = this.selected();
    const single = this.itemViewMode === "single";
    this.selectGroup.hidden = !single;
    this.luigiWrap.hidden = !(
      item?.linkId === ItemLinkId.Weapon && item.kind === WPKind.Fireball
    );
    this.detonateWrap.hidden = !(single && item && isBomb(item));
    this.noteEl.textContent = item?.description ?? "";
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { renderer, camera } = this.host;
    const frame = this.host.frame();
    const items = this.filtered();
    const synthReplay = {
      header: { gameFamily: "smash64", schemaVersion: 1 },
      matchStart: {
        playerNames: ["Player", "", "", ""],
        slotType: ["human", "empty", "empty", "empty"],
      },
      matchSettings: {
        stageId: 0,
        gameType: 2,
        // Whose fireball it is decides its colour.
        characterId: [
          this.isLuigiFireball ? CharacterId.Luigi : CharacterId.Mario,
          0,
          0,
          0,
        ],
      },
      frames: [],
    } as unknown as Replay;

    const draw = (updates: ItemUpdate[], labelled: boolean) => {
      const synthFrame: Frame = { frame: 1, ports: {}, items: updates };
      renderer.setBackgroundTheme("grid");
      // The renderer names items only while paused.
      renderer.render(
        camera,
        synthFrame,
        undefined,
        synthReplay,
        1,
        0,
        labelled,
      );
    };

    if (this.itemViewMode === "grid") {
      const narrow = this.host.canvas.width < 600;
      const columns = narrow ? 5 : 6;
      const rows = Math.ceil(items.length / columns);
      // World units to the pixel, which sets how large the items are drawn.
      const units = narrow ? 5 : 3;
      const width = this.host.canvas.width * units;
      const height = this.host.canvas.height * units;
      const stepX = width / columns;
      const stepY = height / (rows + 1.5);
      // Looking a little high leaves room for the badge above the first row.
      camera.showRect({ centerX: 0, centerY: stepY * 0.35, width, height });
      draw(
        items.map((item, i) => ({
          kind: item.kind,
          linkId: item.linkId,
          positionX: ((i % columns) - (columns - 1) / 2) * stepX,
          // Neighbours sit at different heights so long names don't collide.
          positionY:
            ((rows - 1) / 2 - Math.floor(i / columns)) * stepY -
            (i % 2) * stepY * 0.35,
          positionZ: 0,
          objectAddress: 0x80200000 + i * 0x100,
          frame,
        })),
        // No room for names on a narrow screen.
        !narrow,
      );
      // A badge would cover the first of them.
      this.host.setBadge("", "");
      return;
    }

    const item = this.selected();
    if (!item) return;
    const loop = frame % 60;
    const exploding = isBomb(item) && this.isBombDetonating && loop >= 36;
    camera.update(
      [
        { x: -90, y: -90 },
        { x: 90, y: 90 },
      ],
      true,
    );
    draw(
      [
        {
          kind: exploding ? EXPLOSION_KIND : item.kind,
          linkId: exploding ? ItemLinkId.Item : item.linkId,
          positionX: 0,
          positionY: 0,
          positionZ: 0,
          objectAddress: 0x80200000,
          frame: exploding ? loop - 36 : frame,
        },
      ],
      true,
    );
    this.drawOrigin(ctx);
    this.host.setBadge(
      item.name,
      `Kind ${hex(item.kind)} · link ${item.linkId} · ${exploding ? `blast +${loop - 36}f` : `frame ${frame}`}${item.customShape ? "" : " · plain marker"}`,
    );
  }

  private drawOrigin(ctx: CanvasRenderingContext2D): void {
    const { canvas, camera } = this.host;
    const origin = camera.worldToScreen(0, 0);
    ctx.save();
    ctx.strokeStyle = "rgba(128, 128, 140, 0.55)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(canvas.width, origin.y);
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, canvas.height);
    ctx.stroke();
    ctx.restore();
  }
}
