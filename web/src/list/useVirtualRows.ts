import { useCallback, useLayoutEffect, useMemo, useState, type RefObject } from "react";
import { useDisplaySettings } from "../theme";

export interface VirtualRows {
  rowHeight: number;
  start: number;
  end: number;
  first: number;
  last: number;
  totalHeight: number;
  startOffset: number;
  scrollToIndex(index: number): void;
}

const FALLBACK_VIEWPORT = 800;
const FALLBACK_ROW = 48;
const NONE: ReadonlyMap<number, number> = new Map();

function indexAt(offsets: readonly number[], y: number): number {
  let lo = 0;
  let hi = offsets.length - 2;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((offsets[mid + 1] as number) <= y) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo);
}

export function useVirtualRows(
  scrollRef: RefObject<HTMLElement | null>,
  probeRef: RefObject<HTMLElement | null>,
  groupRef: RefObject<HTMLElement | null>,
  count: number,
  overscan = 8,
): VirtualRows {
  const { density } = useDisplaySettings();
  const [rowHeight, setRowHeight] = useState(FALLBACK_ROW);
  const [viewport, setViewport] = useState({ top: 0, height: 0 });
  const [measured, setMeasured] = useState<{ density: string; map: ReadonlyMap<number, number> }>(() => ({
    density,
    map: new Map(),
  }));
  const heights = measured.density === density ? measured.map : NONE;

  useLayoutEffect(() => {
    const measure = () => {
      const h = probeRef.current?.getBoundingClientRect().height ?? 0;
      if (h > 0) setRowHeight(h);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [probeRef, density]);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const measure = () => {
      let next: Map<number, number> | null = null;
      for (const child of Array.from(group.children)) {
        const index = Number((child as HTMLElement).getAttribute("aria-rowindex")) - 1;
        const h = (child as HTMLElement).getBoundingClientRect().height;
        if (!(index >= 0) || !(h > 0)) continue;
        if (Math.abs((heights.get(index) ?? -1) - h) < 0.5) continue;
        next ??= new Map(heights);
        next.set(index, h);
      }
      if (next) setMeasured({ density, map: next });
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(group);
    return () => observer?.disconnect();
  });

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () =>
      setViewport((v) =>
        v.top === el.scrollTop && v.height === el.clientHeight ? v : { top: el.scrollTop, height: el.clientHeight },
      );
    update();
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      observer?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [scrollRef]);

  const offsets = useMemo(() => {
    const out: number[] = new Array<number>(count + 1);
    let y = 0;
    for (let i = 0; i < count; i++) {
      out[i] = y;
      y += heights.get(i) ?? rowHeight;
    }
    out[count] = y;
    return out;
  }, [count, heights, rowHeight]);

  const height = viewport.height || FALLBACK_VIEWPORT;
  const first = count === 0 ? 0 : Math.min(count, indexAt(offsets, viewport.top));
  const last = count === 0 ? 0 : Math.min(count, indexAt(offsets, viewport.top + height) + 1);
  const start = Math.max(0, first - overscan);
  const end = Math.min(count, last + overscan);

  const scrollToIndex = useCallback(
    (index: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const top = offsets[Math.min(index, count)] ?? 0;
      const bottom = offsets[Math.min(index + 1, count)] ?? top;
      if (top < el.scrollTop) el.scrollTop = top;
      else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
    },
    [scrollRef, offsets, count],
  );

  return {
    rowHeight,
    start,
    end,
    first,
    last,
    totalHeight: offsets[count] ?? 0,
    startOffset: offsets[start] ?? 0,
    scrollToIndex,
  };
}
