import { t } from "./i18n";
import {
  getStoredThemePreference,
  initTheme,
  setThemePreference,
} from "./theme";
import "./appearance.css";

const chooser = document.querySelector<HTMLDetailsElement>("#appearance")!;

export function renderAppearance() {
  const tr = t();
  const mode = getStoredThemePreference();
  const modes = {
    system: tr.themeSystem,
    light: tr.themeLight,
    dark: tr.themeDark,
  };
  chooser.innerHTML = `
    <summary aria-label="${tr.themeSelectLabel}"><i aria-hidden="true"></i><span>${tr.themeSelectLabel}</span></summary>
    <div class="appearance-menu">
      <div class="appearance-modes" role="radiogroup" aria-label="${tr.themeLight} / ${tr.themeDark}">
        ${Object.entries(modes)
          .map(
            ([key, label]) => `<label>
          <input type="radio" name="brightness" value="${key}" ${mode === key ? "checked" : ""}>
          <span>${label}</span>
        </label>`,
          )
          .join("")}
      </div>
    </div>`;
}

export function initAppearance() {
  initTheme();
  chooser.addEventListener("change", (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const { value } = event.target;
    if (value === "system" || value === "light" || value === "dark") {
      setThemePreference(value);
    }
  });
  chooser.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape" && chooser.open) {
      chooser.open = false;
      chooser.querySelector("summary")?.focus();
    }
  });
  const dismiss = (event: Event) => {
    if (chooser.open && !chooser.contains(event.target as Node))
      chooser.open = false;
  };
  document.addEventListener("pointerdown", dismiss, true);
  document.addEventListener("focusin", dismiss);
}
