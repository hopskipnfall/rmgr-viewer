import type { GameSummary } from "../data/gameSummary";
import { navigateToMatch } from "../router";
import type { Library } from "./shared";

type Action = { label: string; run: () => void; disabled?: boolean };

let active:
  | { trigger: HTMLButtonElement; close: (restore?: boolean) => void }
  | undefined;

export function closeGameMenu() {
  active?.close();
}

export function showGameMenu(
  trigger: HTMLButtonElement,
  game: GameSummary,
  lib: Library,
  correct: () => void,
  scanning: () => boolean,
  matchup:
    | { summary: string; progress?: () => void; workshop?: () => void }
    | undefined,
  pointer?: MouseEvent,
) {
  const same = active?.trigger === trigger;
  closeGameMenu();
  if (same && !pointer) return;

  const actions: Action[] = [];
  if (!lib.archived?.(game))
    actions.push({ label: "Watch game", run: () => navigateToMatch(game.id) });
  if (game.ports.length === 2)
    actions.push({ label: "Choose your player…", run: correct });
  if (lib.editNames)
    actions.push({
      label: "Edit player names…",
      run: () => lib.editNames?.([game]),
    });
  if (lib.manage)
    actions.push({
      label: "Manage replay…",
      disabled: scanning(),
      run: () => {
        if (!scanning()) lib.manage?.(game);
      },
    });
  const groupStart = actions.length;
  if (matchup) {
    if (matchup.progress)
      actions.push({ label: "Matchup progress", run: matchup.progress });
    if (matchup.workshop)
      actions.push({ label: "Edge guards", run: matchup.workshop });
  }
  const menu = document.createElement("div");
  menu.className = "rm game-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", trigger.getAttribute("aria-label")!);
  const listeners = new AbortController();
  const { signal } = listeners;
  function close(restore = false) {
    listeners.abort();
    menu.remove();
    trigger.setAttribute("aria-expanded", "false");
    active = undefined;
    if (restore) trigger.focus({ preventScroll: true });
  }
  active = { trigger, close };
  trigger.setAttribute("aria-expanded", "true");
  const items = actions
    .map(({ label, run, disabled }, index) => {
      if (matchup && index === groupStart) {
        const summary = document.createElement("div");
        summary.className = "game-menu-summary";
        summary.innerHTML = matchup.summary;
        menu.append(summary);
      }
      const item = document.createElement("button");
      item.type = "button";
      item.setAttribute("role", "menuitem");
      item.tabIndex = -1;
      item.textContent = label;
      item.disabled = !!disabled;
      item.onclick = () => {
        close(true);
        run();
      };
      menu.append(item);
      return item;
    })
    .filter((item) => !item.disabled);
  document.body.append(menu);
  const rect = trigger.getBoundingClientRect();
  const x = pointer?.clientX ?? rect.right - menu.offsetWidth;
  const y = pointer?.clientY ?? rect.bottom + 4;
  const above = (pointer?.clientY ?? rect.top) - menu.offsetHeight - 4;
  menu.style.left =
    Math.max(6, Math.min(x, innerWidth - menu.offsetWidth - 6)) + "px";
  menu.style.top =
    Math.max(6, y + menu.offsetHeight + 6 > innerHeight ? above : y) + "px";
  items[0]?.focus({ preventScroll: true });
  menu.onkeydown = (event) => {
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    event.stopPropagation();
    switch (event.key) {
      case "Escape":
        close(true);
        break;
      case "Tab":
        close(true);
        return;
      case "ArrowDown":
        items[(index + 1) % items.length]?.focus();
        break;
      case "ArrowUp":
        items[(index + items.length - 1) % items.length]?.focus();
        break;
      case "Home":
        items[0]?.focus();
        break;
      case "End":
        items[items.length - 1]?.focus();
        break;
      default:
        return;
    }
    event.preventDefault();
  };
  const dismiss = (e: Event) => {
    if (!menu.contains(e.target as Node) && !trigger.contains(e.target as Node))
      close();
  };
  document.addEventListener("pointerdown", dismiss, { capture: true, signal });
  document.addEventListener("focusin", dismiss, { signal });
  window.addEventListener("resize", closeGameMenu, { signal });
  window.addEventListener("blur", closeGameMenu, { signal });
  document.addEventListener(
    "scroll",
    (e) => {
      if (e.target !== menu) close();
    },
    { capture: true, signal },
  );
}
