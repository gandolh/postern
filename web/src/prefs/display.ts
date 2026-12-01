import {
  DEFAULT_DISPLAY_SETTINGS,
  getDisplaySettings,
  setDisplaySettings,
  subscribeDisplaySettings,
  type DisplaySettings,
} from "../theme/displaySettings";
import { isRecord, readRaw, writeRaw } from "./storage";

export const DISPLAY_KEY = "postern.display";
export const DISPLAY_VERSION = 1;

let started = false;

export function loadDisplaySettings(): Partial<DisplaySettings> {
  const raw = readRaw(DISPLAY_KEY);
  if (!isRecord(raw) || raw["version"] !== DISPLAY_VERSION) return {};
  return {
    theme: raw["theme"] as DisplaySettings["theme"],
    density: raw["density"] as DisplaySettings["density"],
    readingPane: raw["readingPane"] as DisplaySettings["readingPane"],
  };
}

export function saveDisplaySettings(settings: DisplaySettings = getDisplaySettings()): void {
  writeRaw(DISPLAY_KEY, { version: DISPLAY_VERSION, ...settings });
}

export function startDisplayPersistence(): void {
  if (started) return;
  started = true;
  setDisplaySettings(loadDisplaySettings());
  subscribeDisplaySettings(saveDisplaySettings);
}

export { DEFAULT_DISPLAY_SETTINGS };
