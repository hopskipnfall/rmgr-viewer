import { describe, it, expect, vi, beforeAll } from "vitest";
import { setLanguage } from "./i18n";
import { THEME_STORAGE_KEY } from "./theme";

const button = Object.assign(new EventTarget(), {
  innerHTML: "",
  title: "",
  attributes: new Map<string, string>(),
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  },
});
const store = new Map<string, string>();
let osLight = false;
const osListeners: (() => void)[] = [];
const label = () => button.attributes.get("aria-label");

describe("dark/light button", () => {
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
      documentElement: { setAttribute: () => {} },
      querySelector: (selector: string) =>
        selector === "#appearance" ? button : null,
    });
    const appearance = await import("./appearance");
    renderAppearance = appearance.renderAppearance;
    appearance.initAppearance();
  });

  it("follows the OS until clicked, then stores the other theme", () => {
    expect(label()).toBe("Switch to light mode");
    osLight = true;
    osListeners.forEach((listener) => listener());
    expect(label()).toBe("Switch to dark mode");
    expect(store.has(THEME_STORAGE_KEY)).toBe(false);

    button.dispatchEvent(new Event("click"));
    expect(store.get(THEME_STORAGE_KEY)).toBe("dark");
    expect(label()).toBe("Switch to light mode");
    expect(button.title).toBe(label());

    button.dispatchEvent(new Event("click"));
    expect(store.get(THEME_STORAGE_KEY)).toBe("light");
  });

  it("relabels in Japanese", () => {
    setLanguage("ja");
    renderAppearance();
    expect(label()).toBe("ダークモードに切り替え");
    setLanguage("en");
  });
});
