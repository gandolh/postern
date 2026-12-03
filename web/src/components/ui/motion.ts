const ENTER_EXIT = "motion-safe:transition-[opacity,transform,scale] motion-safe:ease-out data-ending-style:ease-in";

export const DIALOG_POPUP = [
  ENTER_EXIT,
  "motion-safe:duration-(--duration-normal) motion-safe:data-ending-style:duration-(--duration-fast)",
  "data-starting-style:scale-97 data-starting-style:opacity-0 data-ending-style:scale-97 data-ending-style:opacity-0",
].join(" ");

export const DIALOG_BACKDROP = [
  "motion-safe:transition-opacity motion-safe:duration-(--duration-normal) motion-safe:ease-out",
  "motion-safe:data-ending-style:duration-(--duration-fast) data-ending-style:ease-in",
  "data-starting-style:opacity-0 data-ending-style:opacity-0",
].join(" ");

export const MENU_POPUP = [
  ENTER_EXIT,
  "origin-(--transform-origin) motion-safe:duration-(--duration-menu-in) motion-safe:data-ending-style:duration-(--duration-menu-out)",
  "data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0",
].join(" ");

export const TOAST_ROOT = [
  "motion-safe:transition-[opacity,translate] motion-safe:duration-(--duration-normal) motion-safe:ease-out",
  "motion-safe:data-ending-style:duration-(--duration-exit) data-ending-style:ease-in",
  "data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:translate-y-2 data-ending-style:opacity-0",
].join(" ");

export const PRESS =
  "motion-safe:not-disabled:not-aria-disabled:active:scale-97 [transition-duration:var(--duration-press),var(--duration-fast),var(--duration-fast),var(--duration-fast)]";

export const COMPOSE_EXIT_MS = 160;

export const COMPOSE_EXIT =
  "motion-safe:transition-[opacity,translate] motion-safe:duration-(--duration-exit) motion-safe:ease-in data-closing:translate-y-3 data-closing:opacity-0";

export function leaveAnimated(dialog: HTMLElement, identity: string): void {
  if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const parent = dialog.parentNode;
  if (!parent) return;
  const ghost = dialog.cloneNode(true) as HTMLElement;
  for (const el of [ghost, ...ghost.querySelectorAll("[id]")]) el.removeAttribute("id");
  for (const el of ghost.querySelectorAll("iframe, script")) el.remove();
  ghost.classList.remove("motion-safe:animate-compose-in");
  ghost.classList.add(...COMPOSE_EXIT.split(" "));
  ghost.removeAttribute(identity);
  ghost.setAttribute("inert", "");
  ghost.setAttribute("aria-hidden", "true");
  ghost.setAttribute("data-leaving", "");
  parent.insertBefore(ghost, dialog);
  void ghost.offsetHeight;
  ghost.setAttribute("data-closing", "");
  window.setTimeout(() => ghost.remove(), COMPOSE_EXIT_MS);
}
