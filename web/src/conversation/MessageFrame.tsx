import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { estimateFrameHeight } from "../render/measure";
import type { SanitizedHtml } from "../render/sanitize";
import { buildSrcdoc, MESSAGE_FRAME_SANDBOX } from "../render/srcdoc";
import { Button } from "../components/ui/Button";

export interface MessageFrameProps {
  clean: SanitizedHtml;
  foldQuote: boolean;
  theme: "light" | "dark";
  allowRemote: boolean;
  title: string;
}

function subscribeViewport(listener: () => void): () => void {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
}

const viewportHeight = () => window.innerHeight;

export function frameCap(viewport: number): number {
  return Math.max(480, Math.round(viewport * 1.5));
}

export function MessageFrame({ clean, foldQuote, theme, allowRemote, title }: MessageFrameProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [full, setFull] = useState(false);
  const viewport = useSyncExternalStore(subscribeViewport, viewportHeight, () => 800);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (typeof ResizeObserver === "undefined") {
      setWidth(Math.round(el.clientWidth));
      return;
    }
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setWidth((prev) => (Math.abs(prev - w) >= 8 ? Math.round(w) : prev));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const estimate = useMemo(
    () => (width > 0 ? estimateFrameHeight(clean.body, { width, foldQuote }) : 160),
    [clean, width, foldQuote],
  );
  const cap = frameCap(viewport);
  const capped = !full && estimate > cap;
  const height = capped ? cap : estimate;
  const srcdoc = useMemo(
    () => buildSrcdoc(clean, { foldQuote, theme, allowRemote }),
    [clean, foldQuote, theme, allowRemote],
  );

  return (
    <>
      <div ref={wrapRef} className="min-h-12 resize-y overflow-hidden rounded-md" style={{ height }}>
        <iframe
          data-testid="message-frame"
          className="block size-full bg-transparent [color-scheme:normal]"
          sandbox={MESSAGE_FRAME_SANDBOX}
          srcDoc={srcdoc}
          title={title}
          referrerPolicy="no-referrer"
        />
      </div>
      {capped ? (
        <Button variant="quiet" type="button" className="mt-2" onClick={() => setFull(true)}>
          Show full message
        </Button>
      ) : null}
    </>
  );
}
