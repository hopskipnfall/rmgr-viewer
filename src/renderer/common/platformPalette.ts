import type { BackgroundTheme } from "./themes.js";

/** The colours a theme builds its platforms from. */
export interface PlatformPalette {
  /** Outer bands, at both ends of their gradient. */
  edge: string;
  /** Outer bands, along the middle of their gradient. */
  middle: string;
  /** The bright band between them. */
  core: string;
}

type Palettes = Record<
  BackgroundTheme,
  { light: PlatformPalette; dark: PlatformPalette }
>;

const PALETTES: Palettes = {
  // Warm amber and tangerine with deep ocean teal by day; golden edges, sunset
  // orange and turquoise at night.
  beach: {
    light: { edge: "#d97706", middle: "#ea580c", core: "#0d9488" },
    dark: { edge: "#fde047", middle: "#f97316", core: "#14b8a6" },
  },
  // Amber, crimson and russet by day; lacquered wood with vermilion and gold
  // trim at night.
  autumn: {
    light: { edge: "#d97706", middle: "#b91c1c", core: "#b45309" },
    dark: { edge: "#fbbf24", middle: "#dc2626", core: "#f59e0b" },
  },
  // Blueprint royal and navy by day; tech cyan and blue at night.
  grid: {
    light: { edge: "#1d4ed8", middle: "#1e3a8a", core: "#2563eb" },
    dark: { edge: "#38bdf8", middle: "#1d4ed8", core: "#93c5fd" },
  },
  // Azure to navy with royal violet by day; cyan to royal blue with aurora
  // purple at night.
  mountain: {
    light: { edge: "#0284c7", middle: "#1e3a8a", core: "#7c3aed" },
    dark: { edge: "#8bcaf0", middle: "#334ba3", core: "#a855f7" },
  },
};

export function platformPalette(
  theme: BackgroundTheme,
  isLight: boolean,
): PlatformPalette {
  return PALETTES[theme][isLight ? "light" : "dark"];
}

/** The outer bands' gradient: edge, middle, middle, edge. */
export function addPaletteStops(
  gradient: CanvasGradient,
  { edge, middle }: PlatformPalette,
): void {
  gradient.addColorStop(0.0, edge);
  gradient.addColorStop(1 / 3, middle);
  gradient.addColorStop(2 / 3, middle);
  gradient.addColorStop(1.0, edge);
}
