import { useSyncExternalStore } from "react";
import { getPrefs, setPrefs, subscribePrefs, type AccountPrefs } from "./prefs";

export function usePrefs(): { prefs: AccountPrefs; setPrefs: typeof setPrefs } {
  const prefs = useSyncExternalStore(subscribePrefs, getPrefs, getPrefs);
  return { prefs, setPrefs };
}
