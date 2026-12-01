import { useEffect } from "react";
import { useJmap } from "../auth";
import { useLabelsStore } from "../labels/useLabels";
import { SnoozeSync } from "./wake";

export function SnoozeHost() {
  const client = useJmap();
  const labels = useLabelsStore();
  useEffect(() => {
    if (typeof client.request !== "function") return;
    const sync = new SnoozeSync(client, labels);
    sync.start();
    return () => sync.stop();
  }, [client, labels]);
  return null;
}
