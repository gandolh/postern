import { JmapUnauthorizedError } from "@postern/jmap";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export interface SavedState {
  note: ReactNode;
  save: (write: () => Promise<unknown>) => Promise<boolean>;
}

export function useSaved(): SavedState {
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const save = useCallback(async (write: () => Promise<unknown>) => {
    if (timer.current) clearTimeout(timer.current);
    try {
      await write();
      setFailed(false);
      setText("Saved");
      timer.current = setTimeout(() => setText(""), 2500);
      return true;
    } catch (error) {
      if (error instanceof JmapUnauthorizedError) return false;
      setFailed(true);
      setText(`Could not save: ${error instanceof Error ? error.message : "unknown error"}`);
      return false;
    }
  }, []);

  const note = (
    <p
      className="m-0 min-h-[1.5em] text-text-muted data-[failed=true]:text-danger"
      role="status"
      data-failed={failed ? "true" : undefined}
    >
      {text}
    </p>
  );
  return { note, save };
}
