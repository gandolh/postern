// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import {
  formatRoute,
  getRoute,
  INBOX,
  isCanonicalHash,
  isMailRoute,
  navigate,
  parseRoute,
  routeMotion,
  sameList,
  subscribeRoute,
  withConversation,
  withoutConversation,
  type Route,
} from "./router";

const ROUTES: Route[] = [
  { kind: "system", view: "inbox" },
  { kind: "system", view: "starred" },
  { kind: "system", view: "sent" },
  { kind: "system", view: "drafts" },
  { kind: "system", view: "spam" },
  { kind: "system", view: "trash" },
  { kind: "system", view: "all" },
  { kind: "system", view: "inbox", conversationId: "Tabc123" },
  { kind: "system", view: "spam", conversationId: "T-_x" },
  { kind: "label", labelId: "i" },
  { kind: "label", labelId: "i", conversationId: "T9" },
  { kind: "label", labelId: "weird/id #%?" },
  { kind: "search", query: "from:bob has:attachment" },
  { kind: "search", query: 'subject:"a/b" 100% #tag ?x' },
  { kind: "search", query: "café ✉", conversationId: "T7" },
  { kind: "settings", section: "general" },
  { kind: "settings", section: "filters" },
  { kind: "contacts" },
  { kind: "scheduled" },
  { kind: "system", view: "snoozed" },
  { kind: "system", view: "snoozed", conversationId: "T3" },
  { kind: "system", view: "inbox", conversationId: "T1", messageId: "M2" },
  { kind: "label", labelId: "i", conversationId: "T9", messageId: "M-_9" },
  { kind: "search", query: "café ✉", conversationId: "T7", messageId: "M7" },
];

describe("parseRoute and formatRoute", () => {
  it.each(ROUTES.map((r) => [formatRoute(r), r] as const))("round-trips %s", (hash, route) => {
    expect(hash.startsWith("#")).toBe(true);
    expect(parseRoute(hash)).toEqual(route);
    expect(formatRoute(parseRoute(hash))).toBe(hash);
    expect(isCanonicalHash(hash)).toBe(true);
  });

  it("writes Gmail's hashes", () => {
    expect(formatRoute({ kind: "system", view: "inbox" })).toBe("#inbox");
    expect(formatRoute({ kind: "system", view: "all" })).toBe("#all");
    expect(formatRoute({ kind: "label", labelId: "i" })).toBe("#label/i");
    expect(formatRoute({ kind: "system", view: "inbox", conversationId: "T1" })).toBe("#inbox/T1");
    expect(formatRoute({ kind: "label", labelId: "i", conversationId: "T1" })).toBe("#label/i/T1");
    expect(formatRoute({ kind: "search", query: "a b/c" })).toBe("#search/a%20b%2Fc");
    expect(formatRoute({ kind: "settings", section: "general" })).toBe("#settings/general");
    expect(formatRoute({ kind: "contacts" })).toBe("#contacts");
    expect(formatRoute({ kind: "scheduled" })).toBe("#scheduled");
  });

  it("parses without the leading #", () => {
    expect(parseRoute("label/i/T2")).toEqual({ kind: "label", labelId: "i", conversationId: "T2" });
  });

  it("reads #settings alone as the general section", () => {
    expect(parseRoute("#settings")).toEqual({ kind: "settings", section: "general" });
    expect(parseRoute("#settings/")).toEqual({ kind: "settings", section: "general" });
    expect(isCanonicalHash("#settings")).toBe(false);
  });

  it.each([
    "",
    "#",
    "#bogus",
    "#Inbox",
    "#inbox/",
    "#inbox/a/b/c",
    "#inbox/a/",
    "#inbox/a/%E0%A4%A",
    "#label",
    "#label/",
    "#label/i/T1/M1/extra",
    "#search",
    "#search/",
    "#search/%20%20",
    "#search/%E0%A4%A",
    "#label/%E0%A4%A",
    "#inbox/%E0%A4%A",
    "#settings/a/b",
    "#contacts/x",
    "#scheduled/x",
    "#main",
  ])("sends %j to the Inbox", (hash) => {
    expect(parseRoute(hash)).toEqual(INBOX);
    expect(isCanonicalHash(hash)).toBe(hash === "#inbox");
  });
});

describe("conversation helpers", () => {
  it("opens and closes a conversation on the same list", () => {
    const list = { kind: "label", labelId: "i" } as const;
    const open = withConversation(list, "T1");
    expect(open).toEqual({ kind: "label", labelId: "i", conversationId: "T1" });
    expect(withoutConversation(open)).toEqual(list);
    expect("conversationId" in withoutConversation(open)).toBe(false);
    expect(sameList(open, list)).toBe(true);
    expect(sameList(open, { kind: "label", labelId: "j" })).toBe(false);
    expect(sameList({ kind: "contacts" }, { kind: "contacts" })).toBe(false);
  });

  it("opens one message of a conversation alone, and drops it with the conversation", () => {
    const list = { kind: "system", view: "inbox" } as const;
    const one = withConversation(list, "T1", "M2");
    expect(one).toEqual({ kind: "system", view: "inbox", conversationId: "T1", messageId: "M2" });
    expect(formatRoute(one)).toBe("#inbox/T1/M2");
    expect(withConversation(one, "T3")).toEqual({ kind: "system", view: "inbox", conversationId: "T3" });
    expect(withoutConversation(one)).toEqual(list);
    expect("messageId" in withoutConversation(one)).toBe(false);
    expect(sameList(one, withConversation(list, "T1"))).toBe(true);
  });

  it("slides only between a list and a conversation on that list", () => {
    const inbox = { kind: "system", view: "inbox" } as const;
    const open = withConversation(inbox, "T1");
    expect(routeMotion(inbox, open)).toBe("open");
    expect(routeMotion(open, inbox)).toBe("back");
    expect(routeMotion(withConversation(inbox, "T1", "M2"), inbox)).toBe("back");
    expect(routeMotion(open, withConversation(inbox, "T2"))).toBeNull();
    expect(routeMotion(inbox, withConversation({ kind: "system", view: "sent" }, "T1"))).toBeNull();
    expect(routeMotion(open, { kind: "settings", section: "general" })).toBeNull();
    expect(routeMotion(inbox, inbox)).toBeNull();
  });

  it("knows which routes show conversations", () => {
    expect(isMailRoute({ kind: "system", view: "trash" })).toBe(true);
    expect(isMailRoute({ kind: "search", query: "x" })).toBe(true);
    expect(isMailRoute({ kind: "settings", section: "general" })).toBe(false);
    expect(isMailRoute({ kind: "contacts" })).toBe(false);
  });
});

describe("navigate", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "#inbox");
  });

  it("pushes a history entry, and the route follows", async () => {
    window.history.replaceState(null, "", "#inbox");
    const before = window.history.length;
    navigate({ kind: "system", view: "sent" });
    expect(window.location.hash).toBe("#sent");
    expect(window.history.length).toBe(before + 1);
    expect(getRoute()).toEqual({ kind: "system", view: "sent" });
  });

  it("replaces without a new entry, and tells subscribers", () => {
    window.history.replaceState(null, "", "#bogus");
    const before = window.history.length;
    let calls = 0;
    const unsubscribe = subscribeRoute(() => calls++);
    navigate(INBOX, { replace: true });
    unsubscribe();
    expect(window.location.hash).toBe("#inbox");
    expect(window.history.length).toBe(before);
    expect(calls).toBe(1);
  });

  it("does nothing when already there", () => {
    window.history.replaceState(null, "", "#drafts");
    const before = window.history.length;
    navigate({ kind: "system", view: "drafts" });
    expect(window.history.length).toBe(before);
  });

  it("returns the same route object until the hash changes", () => {
    window.history.replaceState(null, "", "#label/i");
    expect(getRoute()).toBe(getRoute());
  });
});
