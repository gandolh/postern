export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";
export type Density = "default" | "comfortable" | "compact";
export type ReadingPane = "none" | "right" | "below";

export interface DisplaySettings {
  theme: ThemePreference;
  density: Density;
  readingPane: ReadingPane;
}

export const THEMES: readonly ThemePreference[] = ["light", "dark", "system"];
export const DENSITIES: readonly Density[] = ["default", "comfortable", "compact"];
export const READING_PANES: readonly ReadingPane[] = ["none", "right", "below"];

export const DEFAULT_DISPLAY_SETTINGS: Readonly<DisplaySettings> = Object.freeze({
  theme: "light",
  density: "default",
  readingPane: "right",
});

let current: DisplaySettings = { ...DEFAULT_DISPLAY_SETTINGS };
const listeners = new Set<(settings: DisplaySettings) => void>();

export function getDisplaySettings(): DisplaySettings {
  return current;
}

export function setDisplaySettings(patch: Partial<DisplaySettings>): void {
  const next: DisplaySettings = {
    theme: patch.theme !== undefined && THEMES.includes(patch.theme) ? patch.theme : current.theme,
    density: patch.density !== undefined && DENSITIES.includes(patch.density) ? patch.density : current.density,
    readingPane:
      patch.readingPane !== undefined && READING_PANES.includes(patch.readingPane)
        ? patch.readingPane
        : current.readingPane,
  };
  if (next.theme === current.theme && next.density === current.density && next.readingPane === current.readingPane)
    return;
  current = next;
  for (const listener of [...listeners]) listener(current);
}

export function setTheme(theme: ThemePreference): void {
  setDisplaySettings({ theme });
}

export function setDensity(density: Density): void {
  setDisplaySettings({ density });
}

export function setReadingPane(readingPane: ReadingPane): void {
  setDisplaySettings({ readingPane });
}

export function subscribeDisplaySettings(listener: (settings: DisplaySettings) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetDisplaySettings(): void {
  setDisplaySettings(DEFAULT_DISPLAY_SETTINGS);
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

function darkQuery(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(DARK_QUERY)
    : null;
}

export function getSystemTheme(): ResolvedTheme {
  return darkQuery()?.matches ? "dark" : "light";
}

export function subscribeSystemTheme(listener: () => void): () => void {
  const query = darkQuery();
  if (!query) return () => {};
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function resolveTheme(theme: ThemePreference, system: ResolvedTheme = getSystemTheme()): ResolvedTheme {
  return theme === "system" ? system : theme;
}
