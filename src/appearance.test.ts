import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { setLanguage } from "./i18n";
import { THEME_STORAGE_KEY } from "./theme";

const select = Object.assign(new EventTarget(), {
  value: "",
  options: ["system", "light", "dark"].map((value) => ({
    value,
    textContent: "",
  })),
  setAttribute: vi.fn(),
});
const store = new Map<string, string>();
let osLight = false;
const osListeners: (() => void)[] = [];
const setDocumentAttribute = vi.fn();

describe("appearance selector", () => {
  let renderAppearance: () => void;

  beforeAll(async () => {
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    vi.stubGlobal("window", {
      matchMedia: (query: string) => ({
        get matches() {
          return query.includes("light") === osLight;
        },
        addEventListener: (_: string, listener: () => void) =>
          osListeners.push(listener),
        removeEventListener: () => {},
      }),
    });
    vi.stubGlobal("document", {
      documentElement: { setAttribute: setDocumentAttribute },
      querySelector: (selector: string) =>
        selector === "#appearance" ? select : null,
    });
    const appearance = await import("./appearance");
    renderAppearance = appearance.renderAppearance;
    appearance.initAppearance();
  });

  afterAll(() => {
    setLanguage("en");
    vi.unstubAllGlobals();
  });

  it("lets the user override and return to live OS appearance", () => {
    function changeOsAppearance(light: boolean) {
      osLight = light;
      osListeners.forEach((listener) => listener());
    }

    function chooseAppearance(value: string) {
      select.value = value;
      select.dispatchEvent(new Event("change"));
      expect(store.get(THEME_STORAGE_KEY)).toBe(value);
      expect(select.value).toBe(value);
    }

    expect(select.value).toBe("system");
    expect(setDocumentAttribute).toHaveBeenLastCalledWith("data-theme", "dark");

    changeOsAppearance(true);
    expect(select.value).toBe("system");
    expect(store.has(THEME_STORAGE_KEY)).toBe(false);
    expect(setDocumentAttribute).toHaveBeenLastCalledWith(
      "data-theme",
      "light",
    );

    chooseAppearance("dark");
    expect(setDocumentAttribute).toHaveBeenLastCalledWith("data-theme", "dark");
    changeOsAppearance(false);
    changeOsAppearance(true);
    expect(select.value).toBe("dark");
    expect(setDocumentAttribute).toHaveBeenLastCalledWith("data-theme", "dark");

    chooseAppearance("light");
    expect(setDocumentAttribute).toHaveBeenLastCalledWith(
      "data-theme",
      "light",
    );

    chooseAppearance("system");
    changeOsAppearance(false);
    expect(select.value).toBe("system");
    expect(setDocumentAttribute).toHaveBeenLastCalledWith("data-theme", "dark");
  });

  it("localizes the control and its options", () => {
    setLanguage("en");
    renderAppearance();
    expect(select.setAttribute).toHaveBeenLastCalledWith(
      "aria-label",
      "Appearance",
    );
    expect(select.options.map((option) => option.textContent)).toEqual([
      "System",
      "Light",
      "Dark",
    ]);

    setLanguage("ja");
    renderAppearance();
    expect(select.setAttribute).toHaveBeenLastCalledWith("aria-label", "外観");
    expect(select.options.map((option) => option.textContent)).toEqual([
      "システム設定",
      "ライト",
      "ダーク",
    ]);
  });

  it("keeps key presses out of shortcuts while allowing native behavior", () => {
    const event = new Event("keydown", { bubbles: true, cancelable: true });
    const stopPropagation = vi.spyOn(event, "stopPropagation");
    select.dispatchEvent(event);
    expect(stopPropagation).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(false);
  });
});
