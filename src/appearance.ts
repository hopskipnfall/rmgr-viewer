import { t } from "./i18n";
import {
  getStoredThemePreference,
  initTheme,
  setThemePreference,
} from "./theme";
import "./appearance.css";

const select = document.querySelector<HTMLSelectElement>("#appearance")!;

export function renderAppearance() {
  const { appearance, themeSystem, themeLight, themeDark } = t();
  const labels = { system: themeSystem, light: themeLight, dark: themeDark };
  select.title = appearance;
  select.setAttribute("aria-label", appearance);
  for (const option of Array.from(select.options)) {
    const value = option.value;
    if (value === "system" || value === "light" || value === "dark") {
      option.textContent = labels[value];
    }
  }
  select.value = getStoredThemePreference();
}

export function initAppearance() {
  initTheme(renderAppearance);
  select.addEventListener("change", () => {
    const value = select.value;
    if (value === "system" || value === "light" || value === "dark") {
      setThemePreference(value);
      renderAppearance();
    }
  });
  // Preserve native select behavior while keeping its keys out of player shortcuts.
  select.addEventListener("keydown", (event) => event.stopPropagation());
}
