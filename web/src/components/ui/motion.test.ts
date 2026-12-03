// @vitest-environment jsdom

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COMPOSE_EXIT_MS, leaveAnimated } from "./motion";

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

describe("motion classes", () => {
  it("set no duration or easing outside the tokens", () => {
    const root = join(import.meta.dirname, "..", "..");
    const bad: string[] = [];
    for (const file of sources(root)) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/(?:^|[\s"'`:])((?:duration|ease)-(?:[1-9]\d*|\[[^\]]*\]))(?=[\s"'`]|$)/g))
        bad.push(`${file}: ${match[1]}`);
      for (const match of text.matchAll(/transition-duration:([^\]"]*)/g))
        if (!/^(var\(--duration-[a-z-]+\),?)+$/.test(match[1] ?? "")) bad.push(`${file}: ${match[0]}`);
    }
    expect(bad).toEqual([]);
  });
});

describe("the compose window's exit", () => {
  function mount() {
    const host = document.createElement("div");
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    dialog.setAttribute("data-compose-key", "k1");
    dialog.id = "x";
    dialog.className = "motion-safe:animate-compose-in";
    dialog.textContent = "Draft body";
    host.append(dialog);
    document.body.append(host);
    return { host, dialog };
  }

  it("keeps an inert copy for the exit, then removes it", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const { host, dialog } = mount();
    leaveAnimated(dialog, "data-compose-key");
    dialog.remove();
    const ghost = host.querySelector<HTMLElement>("[data-leaving]");
    expect(ghost?.textContent).toBe("Draft body");
    expect(ghost?.hasAttribute("data-closing")).toBe(true);
    expect(ghost?.hasAttribute("inert")).toBe(true);
    expect(ghost?.hasAttribute("data-compose-key")).toBe(false);
    expect(ghost?.id).toBe("");
    vi.advanceTimersByTime(COMPOSE_EXIT_MS - 1);
    expect(host.querySelector("[data-leaving]")).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(host.querySelector("[data-leaving]")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("leaves at once under reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { host, dialog } = mount();
    leaveAnimated(dialog, "data-compose-key");
    expect(host.querySelector("[data-leaving]")).toBeNull();
    vi.unstubAllGlobals();
  });
});
