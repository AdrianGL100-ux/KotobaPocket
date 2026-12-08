// Visual personalisation. Lives in localStorage (per device, not synced) so it
// can be applied before React renders and the first paint already has the theme.

export type ThemeId = "yoru" | "washi" | "matcha" | "sakura" | "manga";
export type JpFont = "gothic" | "mincho";
export type Pattern = "on" | "off";
export type JpScale = "s" | "m" | "l";
export type Motion = "full" | "soft" | "off";

export interface Appearance {
  theme: ThemeId;
  jpFont: JpFont;
  pattern: Pattern;
  jpScale: JpScale;
  motion: Motion;
  name: string;
  hanko: string;
}

export interface ThemeInfo {
  id: ThemeId;
  kanji: string;
  name: string;
  hint: string;
  bar: string; // browser theme-color
}

export const THEMES: ThemeInfo[] = [
  { id: "yoru", kanji: "夜", name: "Yoru", hint: "Tokio de noche, neón rosa", bar: "#11142b" },
  { id: "washi", kanji: "和紙", name: "Washi", hint: "Papel, tinta sumi y sello rojo", bar: "#e9e2d2" },
  { id: "matcha", kanji: "抹茶", name: "Matcha", hint: "Verde té y oro, tranquilo", bar: "#141d17" },
  { id: "sakura", kanji: "桜", name: "Sakura", hint: "Claro, ciruela y flor de cerezo", bar: "#fbeef2" },
  { id: "manga", kanji: "漫画", name: "Manga", hint: "Blanco y negro, trama y viñetas", bar: "#f4f3ee" },
];

const KEY = "kp-appearance";
export const DEFAULT_APPEARANCE: Appearance = { theme: "yoru", jpFont: "gothic", pattern: "on", jpScale: "m", motion: "full", name: "", hanko: "学" };

export function getAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_APPEARANCE, ...(JSON.parse(raw) as Partial<Appearance>) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_APPEARANCE };
}

export function applyAppearance(a: Appearance = getAppearance()): void {
  const el = document.documentElement;
  el.dataset.theme = a.theme;
  el.dataset.jpfont = a.jpFont;
  el.dataset.pattern = a.pattern;
  el.dataset.jpscale = a.jpScale;
  el.dataset.motion = a.motion;
  const bar = THEMES.find((t) => t.id === a.theme)?.bar ?? "#11142b";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
}

export function saveAppearance(patch: Partial<Appearance>): Appearance {
  const next = { ...getAppearance(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(next));
  applyAppearance(next);
  window.dispatchEvent(new Event("kp-appearance"));
  return next;
}

/** Up to 3 characters for the personal seal; falls back to 学. */
export function cleanHanko(s: string): string {
  return [...s.trim()].slice(0, 3).join("") || "学";
}
