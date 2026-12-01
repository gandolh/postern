import { useSyncExternalStore } from "react";
import {
  getDisplaySettings,
  getSystemTheme,
  resolveTheme,
  setDensity,
  setReadingPane,
  setTheme,
  subscribeDisplaySettings,
  subscribeSystemTheme,
  type DisplaySettings,
  type ResolvedTheme,
} from "./displaySettings";

export interface ThemeState extends DisplaySettings {
  resolvedTheme: ResolvedTheme;
  setTheme: typeof setTheme;
  setDensity: typeof setDensity;
  setReadingPane: typeof setReadingPane;
}

export function useDisplaySettings(): DisplaySettings {
  return useSyncExternalStore(subscribeDisplaySettings, getDisplaySettings, getDisplaySettings);
}

export function useSystemTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribeSystemTheme, getSystemTheme, () => "light" as const);
}

export function useTheme(): ThemeState {
  const settings = useDisplaySettings();
  const system = useSystemTheme();
  return { ...settings, resolvedTheme: resolveTheme(settings.theme, system), setTheme, setDensity, setReadingPane };
}
