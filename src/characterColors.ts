import { VARIANT_TO_BASE_ID } from "../packages/smash-analysis/src/index.js";

export const CHARACTER_ICONIC_COLORS: Readonly<Record<number, string>> = {
  0x00: "#ef4444", // Mario - Red
  0x01: "#2563eb", // Fox - Blue Fox / Royal Blue
  0x02: "#b45309", // Donkey Kong - Amber / Brown
  0x03: "#ea580c", // Samus - Dark Orange / Varia Suit
  0x04: "#22c55e", // Luigi - Green
  0x05: "#16a34a", // Link - Forest Green
  0x06: "#84cc16", // Yoshi - Lime Green
  0x07: "#3b82f6", // Captain Falcon - Blue
  0x08: "#ec4899", // Kirby - Pink
  0x09: "#eab308", // Pikachu - Electric Yellow
  0x0a: "#f472b6", // Jigglypuff - Rose Pink
  0x0b: "#ef4444", // Ness - Red
  0x0c: "#a855f7", // Master Hand - Purple
  0x0d: "#94a3b8", // Metal Mario - Steel
  0x1d: "#0284c7", // Falco - Cyan / Sky Blue
  0x1e: "#581c87", // Ganondorf - Dark Purple
  0x1f: "#65a30d", // Young Link - Kokiri Green
  0x20: "#f8fafc", // Dr. Mario - White Coat
  0x21: "#eab308", // Wario - Yellow
  0x22: "#3b0764", // Dark Samus - Phazon Indigo
  0x26: "#f59e0b", // Lucas - Amber / Orange
  0x34: "#15803d", // Bowser - Forest Green
  0x35: "#7f1d1d", // Giga Bowser - Blood Red
  0x37: "#64748b", // Wolf - Slate Gray
  0x38: "#f97316", // Conker - Squirrel Orange
  0x39: "#c084fc", // Mewtwo - Psychic Purple
  0x3a: "#2563eb", // Marth - Royal Blue
  0x3b: "#0284c7", // Sonic - Cobalt Blue
  0x3e: "#6366f1", // Sheik - Indigo
  0x3f: "#06b6d4", // Marina - Cyan
  0x40: "#dc2626", // King Dedede - Regal Red
  0x44: "#b45309", // Banjo - Honey Bear Brown
  0x48: "#ea580c", // Crash - Bandicoot Orange
  0x49: "#f472b6", // Peach - Princess Pink
  0x4a: "#dc2626", // Roy - Crimson Fire
};

export function getCharacterIconicColor(characterId: number): string {
  const resolvedId = VARIANT_TO_BASE_ID[characterId] ?? characterId;
  return CHARACTER_ICONIC_COLORS[resolvedId] ?? "#3b82f6";
}
