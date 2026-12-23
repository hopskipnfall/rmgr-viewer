/** What the preview page and its sections share. */
import type { Camera } from "../camera.js";
import type { StageRenderer } from "../renderer.js";

export interface Selection {
  /** Fighter id, item link id or stage id. */
  id?: number;
  /** Action state id or item kind. */
  sub?: number;
}

export interface PreviewHost {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: StageRenderer;
  readonly camera: Camera;
  /** The frame controls' current action frame. */
  frame(): number;
  /** Stops playback on `frame`. */
  showFrame(frame: number): void;
  setBadge(title: string, subtitle: string): void;
  render(): void;
  /** Keeps the page's address in step with what is shown. */
  selectionChanged(): void;
}

export interface PreviewSection {
  /** The controls, put in the page's sidebar. */
  html(): string;
  /** Wires the controls up, once they are in the page. */
  attach(root: HTMLElement): void;
  render(ctx: CanvasRenderingContext2D): void;
  selection(): Selection;
  select(selection: Selection): void;
}

export function hex(value: number, digits = 2): string {
  return `0x${value.toString(16).padStart(digits, "0")}`;
}

export function query<T extends Element>(
  root: ParentNode,
  selector: string,
): T {
  return root.querySelector(selector) as T;
}

/** Calls `pick` with data-<key> of whichever chip in `row` is clicked. */
export function onChip(
  row: HTMLElement,
  key: string,
  pick: (value: string) => void,
): void {
  row.addEventListener("click", (event) => {
    const chip = (event.target as HTMLElement).closest<HTMLButtonElement>(
      "button",
    );
    const value = chip?.dataset[key];
    if (value !== undefined) pick(value);
  });
}

export function setPressed(button: Element, pressed: boolean): void {
  button.classList.toggle("active", pressed);
  button.setAttribute("aria-pressed", String(pressed));
}

/** Marks the chip in `row` whose data-<key> is `value`, if any. */
export function markChip(
  row: HTMLElement,
  key: string,
  value: string | null,
): void {
  for (const chip of row.querySelectorAll("button")) {
    setPressed(chip, chip.dataset[key] === value);
  }
}

export function chip(
  attributes: string,
  label: string,
  pressed = false,
): string {
  return `<button type="button" class="preview-chip-btn${pressed ? " active" : ""}" aria-pressed="${pressed}" ${attributes}>${label}</button>`;
}
