import { useEffect } from "react";
import { useAccount } from "../auth";
import { setPrefsAccount } from "./prefs";

export function PrefsHost() {
  const { username } = useAccount();
  useEffect(() => {
    setPrefsAccount(username);
  }, [username]);
  return null;
}
