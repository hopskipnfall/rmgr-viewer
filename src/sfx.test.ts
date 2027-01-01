import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock("./edition");
  vi.resetModules();
});

it.each([false, true])(
  "gates Toblo URL and session overrides with devEdition=%s",
  async (devEdition) => {
    vi.doMock("./edition", () => ({ devEdition }));
    vi.stubGlobal("window", { location: { search: "?s=t" } });
    const sfx = await import("./sfx");
    expect(sfx.isTobloSfxEnabled()).toBe(devEdition);
    sfx.setTobloSfxEnabled(false);
    expect(sfx.isTobloSfxEnabled()).toBe(false);
    sfx.setTobloSfxEnabled(true);
    expect(sfx.isTobloSfxEnabled()).toBe(devEdition);
  },
);
