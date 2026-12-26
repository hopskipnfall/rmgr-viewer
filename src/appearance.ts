import { t } from "./i18n";
import { getEffectiveTheme, initTheme, toggleTheme } from "./theme";
import "./appearance.css";

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const SUN = svg(
  '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1m0-14.2L17 7M7 17l-2.1 2.1"/>',
);
const MOON = svg(
  '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
);

const button = document.querySelector<HTMLButtonElement>("#appearance")!;

/** Shows what a click does: the sun while dark, the moon while light. */
export function renderAppearance() {
  const dark = getEffectiveTheme() === "dark";
  const label = dark ? t().themeToggleLight : t().themeToggleDark;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.innerHTML = dark ? SUN : MOON;
}

export function initAppearance() {
  initTheme(renderAppearance);
  button.addEventListener("click", () => {
    toggleTheme();
    renderAppearance();
  });
  // Keep the player's shortcuts from also acting on the key that presses it.
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") event.stopPropagation();
  });
}
