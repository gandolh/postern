type DurationToken = "--duration-fast" | "--duration-pane" | "--duration-exit" | "--duration-row" | "--duration-normal";
type EaseToken = "--ease-out" | "--ease-in";

export function motionOk(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (typeof Element.prototype.animate !== "function") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function canTransition(): boolean {
  return motionOk() && typeof document.startViewTransition === "function";
}

let transitions = 0;
let active: ViewTransition | null = null;

export function skipTransition(): void {
  active?.skipTransition();
}

export function withTransition(update: () => void, name: string): void {
  if (!canTransition()) {
    update();
    return;
  }
  const root = document.documentElement;
  const mine = ++transitions;
  root.dataset["viewTransition"] = name;
  const done = () => {
    if (mine !== transitions) return;
    delete root.dataset["viewTransition"];
    active = null;
  };
  try {
    const transition = document.startViewTransition(update);
    active = transition;
    transition.finished.then(done, done);
    transition.updateCallbackDone.catch(() => undefined);
  } catch {
    done();
    update();
  }
}

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function ms(name: DurationToken): number {
  const value = token(name);
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return 0;
  return value.endsWith("ms") ? n : n * 1000;
}

function play(
  el: Element,
  keyframes: Keyframe[],
  duration: DurationToken,
  easing: EaseToken,
  fill: FillMode = "none",
): Animation | null {
  if (!motionOk()) return null;
  return el.animate(keyframes, { duration: ms(duration), easing: token(easing) || "ease", fill });
}

export function fadeIn(el: Element | null, duration: DurationToken): void {
  if (el) play(el, [{ opacity: 0 }, { opacity: 1 }], duration, "--ease-out");
}

export function pop(el: Element | null): void {
  if (el) play(el, [{ scale: "1" }, { scale: "1.25" }, { scale: "1" }], "--duration-normal", "--ease-out");
}

export function retract(el: HTMLElement, to: string, done: () => void): (() => void) | null {
  const from = el.style.transform;
  el.style.transform = to;
  const animation = play(el, [{ transform: from }, { transform: to }], "--duration-exit", "--ease-out");
  if (!animation) return null;
  animation.finished.then(done, () => undefined);
  return () => animation.cancel();
}

export interface RowChanges {
  left: ReadonlySet<string>;
  appeared: ReadonlySet<string>;
}

export function rowChanges(before: readonly string[], after: readonly string[]): RowChanges {
  const was = new Set(before);
  const now = new Set(after);
  return {
    left: new Set(before.filter((id) => !now.has(id))),
    appeared: new Set(after.filter((id, i) => !was.has(id) && i < before.length)),
  };
}

export interface RowPlace {
  el: HTMLElement;
  top: number;
  height: number;
}

const slides = new WeakMap<Element, Animation>();

function shiftOf(el: Element): number {
  const value = getComputedStyle(el).translate;
  if (!value || value === "none") return 0;
  return parseFloat(value.split(" ")[1] ?? "0") || 0;
}

export function flip(before: ReadonlyMap<string, RowPlace>, after: ReadonlyMap<string, RowPlace>): void {
  if (!motionOk()) return;
  for (const [id, now] of after) {
    const was = before.get(id);
    if (!was) continue;
    const running = slides.get(now.el);
    const from = was.top + (running ? shiftOf(now.el) : 0);
    running?.cancel();
    slides.delete(now.el);
    const delta = from - now.top;
    if (Math.abs(delta) < 1) continue;
    const animation = play(
      now.el,
      [{ translate: `0 ${delta}px` }, { translate: "0 0" }],
      "--duration-normal",
      "--ease-out",
    );
    if (animation) slides.set(now.el, animation);
  }
}

export function collapse(host: HTMLElement, row: RowPlace): void {
  if (!motionOk()) return;
  const ghost = document.createElement("div");
  const copy = row.el.cloneNode(true) as HTMLElement;
  for (const el of [copy, ...copy.querySelectorAll("*")]) {
    for (const name of ["id", "role", "tabindex", "draggable", "aria-rowindex", "data-row-id"])
      el.removeAttribute(name);
  }
  copy.style.translate = "";
  ghost.append(copy);
  ghost.setAttribute("inert", "");
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "absolute",
    insetInline: "0",
    top: `${row.top}px`,
    height: `${row.height}px`,
    overflow: "hidden",
    pointerEvents: "none",
  });
  host.append(ghost);
  const animation = play(
    ghost,
    [
      { height: `${row.height}px`, opacity: 1 },
      { height: "0px", opacity: 0 },
    ],
    "--duration-row",
    "--ease-in",
    "forwards",
  );
  if (!animation) {
    ghost.remove();
    return;
  }
  animation.finished.then(
    () => ghost.remove(),
    () => ghost.remove(),
  );
}

export function appear(el: HTMLElement): void {
  play(
    el,
    [
      { opacity: 0, translate: "0 -8px" },
      { opacity: 1, translate: "0 0" },
    ],
    "--duration-row",
    "--ease-out",
  );
}
