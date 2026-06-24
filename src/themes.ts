// Seasonal color themes. Aniketh's About-Me clock leaned creative with
// seasonal palettes, so the Practice Studio carries the same idea: the
// theme defaults to the current season and can be cycled by hand.

export interface Theme {
  key: SeasonKey;
  name: string;
  glyph: string;
  bg: string; // app background
  panel: string; // panel fill
  border: string; // panel borders
  text: string; // primary text
  dim: string; // secondary text
  accent: string; // downbeat / headline (the "1")
  beat: string; // off-beats
  idle: string; // unlit beat cell
  good: string; // streak / recording highlight
}

export type SeasonKey = "spring" | "summer" | "autumn" | "winter";

export const THEMES: Record<SeasonKey, Theme> = {
  spring: {
    key: "spring",
    name: "Spring",
    glyph: "❀",
    bg: "#0e1411",
    panel: "#15201a",
    border: "#3f6b4f",
    text: "#eaf6ec",
    dim: "#7fa389",
    accent: "#ff8fb1",
    beat: "#8fd694",
    idle: "#2a3a30",
    good: "#ffd166",
  },
  summer: {
    key: "summer",
    name: "Summer",
    glyph: "☀",
    bg: "#0d1417",
    panel: "#102025",
    border: "#2f7d8a",
    text: "#eafcff",
    dim: "#6fa7b0",
    accent: "#ff6b6b",
    beat: "#4ecdc4",
    idle: "#1e333a",
    good: "#ffe066",
  },
  autumn: {
    key: "autumn",
    name: "Autumn",
    glyph: "🍂",
    bg: "#140f0a",
    panel: "#201810",
    border: "#8a5a2f",
    text: "#fbeede",
    dim: "#b08d6a",
    accent: "#e8772e",
    beat: "#d9a441",
    idle: "#3a2c1c",
    good: "#f4d35e",
  },
  winter: {
    key: "winter",
    name: "Winter",
    glyph: "❄",
    bg: "#0b1016",
    panel: "#101822",
    border: "#3a6ea5",
    text: "#eef4fb",
    dim: "#8197b0",
    accent: "#7cc7ff",
    beat: "#9bc1bc",
    idle: "#1d2735",
    good: "#cfe8ff",
  },
};

export const SEASON_ORDER: SeasonKey[] = [
  "spring",
  "summer",
  "autumn",
  "winter",
];

/** Northern-hemisphere season for a given month (0 = January). */
export function seasonForMonth(month: number): SeasonKey {
  if (month >= 2 && month <= 4) return "spring";
  if (month >= 5 && month <= 7) return "summer";
  if (month >= 8 && month <= 10) return "autumn";
  return "winter";
}

export function nextSeason(key: SeasonKey): SeasonKey {
  const i = SEASON_ORDER.indexOf(key);
  return SEASON_ORDER[(i + 1) % SEASON_ORDER.length]!;
}
