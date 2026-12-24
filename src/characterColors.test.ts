import { describe, expect, it } from "vitest";
import { getCharacterIconicColor } from "./characterColors.js";

describe("getCharacterIconicColor", () => {
  it("returns iconic colors for characters and their variants", () => {
    expect(getCharacterIconicColor(0x00)).toBe("#ef4444");
    expect(getCharacterIconicColor(0x0e)).toBe("#ef4444");
    expect(getCharacterIconicColor(0x01)).toBe("#2563eb");
    expect(getCharacterIconicColor(0x0a)).toBe("#f472b6");
    expect(getCharacterIconicColor(0x07)).toBe("#3b82f6");
    expect(getCharacterIconicColor(0x09)).toBe("#eab308");
  });
});
