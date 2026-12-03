// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  appear,
  collapse,
  fadeIn,
  flip,
  motionOk,
  pop,
  retract,
  rowChanges,
  withTransition,
  type RowPlace,
} from "./motion";

type Animate = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => Animation;

function reduced(on: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: on && query.includes("reduce") }));
}

function fakeAnimate(): ReturnType<typeof vi.fn<Animate>> {
  const animate = vi.fn<Animate>(() => {
    const finished = new Promise<Animation>(() => {});
    return { finished, cancel: vi.fn() } as unknown as Animation;
  });
  Element.prototype.animate = animate;
  return animate;
}

function place(id: string, top: number): [string, RowPlace] {
  const el = document.createElement("div");
  el.dataset["rowId"] = id;
  return [id, { el, top, height: 72 }];
}

beforeEach(() => {
  reduced(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete (Element.prototype as Partial<Element>).animate;
  delete (document as Partial<Document>).startViewTransition;
  delete document.documentElement.dataset["viewTransition"];
  document.body.replaceChildren();
});

describe("motionOk", () => {
  it("is false without the Web Animations API, as in jsdom", () => {
    expect(motionOk()).toBe(false);
  });

  it("is false under reduced motion", () => {
    fakeAnimate();
    reduced(true);
    expect(motionOk()).toBe(false);
  });

  it("is true with the API and no reduced motion", () => {
    fakeAnimate();
    expect(motionOk()).toBe(true);
  });
});

describe("withTransition", () => {
  it("runs the update at once where startViewTransition is missing", () => {
    fakeAnimate();
    const update = vi.fn();
    withTransition(update, "open");
    expect(update).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset["viewTransition"]).toBeUndefined();
  });

  it("runs the update at once under reduced motion", () => {
    fakeAnimate();
    reduced(true);
    const start = vi.fn();
    document.startViewTransition = start;
    const update = vi.fn();
    withTransition(update, "open");
    expect(update).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
  });

  it("hands the update to the browser and names the transition until it ends", async () => {
    fakeAnimate();
    let end = () => {};
    const finished = new Promise<undefined>((resolve) => {
      end = () => resolve(undefined);
    });
    const start = vi.fn((update: () => void) => {
      update();
      return { finished, updateCallbackDone: Promise.resolve(), skipTransition: vi.fn() };
    });
    document.startViewTransition = start as unknown as Document["startViewTransition"];
    const update = vi.fn();
    withTransition(update, "back");
    expect(start).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset["viewTransition"]).toBe("back");
    end();
    await finished;
    await Promise.resolve();
    expect(document.documentElement.dataset["viewTransition"]).toBeUndefined();
  });

  it("falls back to the update when the browser refuses to start", () => {
    fakeAnimate();
    document.startViewTransition = () => {
      throw new Error("no");
    };
    const update = vi.fn();
    withTransition(update, "open");
    expect(update).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset["viewTransition"]).toBeUndefined();
  });
});

describe("the helpers without motion", () => {
  it("animate nothing under reduced motion", () => {
    const animate = fakeAnimate();
    reduced(true);
    const el = document.createElement("div");
    const host = document.createElement("div");
    document.body.append(host);
    fadeIn(el, "--duration-fast");
    pop(el);
    appear(el);
    flip(new Map([place("a", 0)]), new Map([place("a", 72)]));
    collapse(host, place("b", 72)[1]);
    expect(retract(el, "translate(0, 0)", () => {})).toBeNull();
    expect(animate).not.toHaveBeenCalled();
    expect(host.childElementCount).toBe(0);
  });
});

describe("rowChanges", () => {
  it("finds a row that left and one that came in among the rows already loaded", () => {
    const { left, appeared } = rowChanges(["a", "b", "c", "d"], ["n", "a", "c", "d"]);
    expect([...left]).toEqual(["b"]);
    expect([...appeared]).toEqual(["n"]);
  });

  it("does not count rows a page load added at the end as new", () => {
    const { left, appeared } = rowChanges(["a", "b"], ["a", "b", "c", "d"]);
    expect(left.size).toBe(0);
    expect(appeared.size).toBe(0);
  });

  it("does not count a reorder", () => {
    const { left, appeared } = rowChanges(["a", "b", "c"], ["c", "a", "b"]);
    expect(left.size + appeared.size).toBe(0);
  });
});

describe("flip", () => {
  it("slides rows that were placed before, and skips a row new to the DOM", () => {
    const animate = fakeAnimate();
    vi.stubGlobal("getComputedStyle", () => ({ translate: "none", getPropertyValue: () => "200ms" }));
    const [, kept] = place("kept", 144);
    const [, scrolledIn] = place("in", 216);
    const [, still] = place("still", 0);
    flip(
      new Map([
        ["kept", { ...kept, top: 216 }],
        ["still", still],
      ]),
      new Map([
        ["kept", kept],
        ["in", scrolledIn],
        ["still", still],
      ]),
    );
    expect(animate).toHaveBeenCalledOnce();
    expect(animate.mock.contexts[0]).toBe(kept.el);
    expect(animate.mock.calls[0]?.[0]).toEqual([{ translate: "0 72px" }, { translate: "0 0" }]);
  });
});

describe("collapse", () => {
  it("puts an inert copy of the row at its old place, without the row's identity", () => {
    fakeAnimate();
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "180ms" }));
    const host = document.createElement("div");
    document.body.append(host);
    const [, row] = place("gone", 144);
    row.el.setAttribute("role", "row");
    row.el.setAttribute("aria-rowindex", "3");
    row.el.tabIndex = 0;
    row.el.innerHTML = '<span id="x" role="gridcell">Subject</span>';
    collapse(host, row);
    const ghost = host.firstElementChild as HTMLElement;
    expect(ghost.hasAttribute("inert")).toBe(true);
    expect(ghost.getAttribute("aria-hidden")).toBe("true");
    expect(ghost.style.top).toBe("144px");
    expect(ghost.textContent).toBe("Subject");
    expect(ghost.querySelector("[data-row-id], [role], [id], [tabindex], [aria-rowindex]")).toBeNull();
  });
});
