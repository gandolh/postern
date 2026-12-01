import { expect, type BrowserContext, type ConsoleMessage, type Page, type Request } from "@playwright/test";
import { address, password, type AccountName } from "./devmail.ts";
import { APP_URL, isPosternUrl } from "./env.ts";

export const MESSAGE_FRAME_SANDBOX = "allow-popups allow-popups-to-escape-sandbox";

export const CANARY = "__POSTERN_PWNED";

export async function watchCspViolations(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const w = window as unknown as { __cspViolations?: string[] };
    w.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      w.__cspViolations?.push(`${e.effectiveDirective} blocked ${e.blockedURI || "(inline)"} in ${e.documentURI}`);
    });
  });
}

export async function cspViolations(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []);
}

export interface Recording {
  requests: Request[];
  console: ConsoleMessage[];
  pageErrors: string[];
  popups: Page[];
  topNavigations: string[];
  foreignRequests(): string[];
  cspConsole(): string[];
  stop(): void;
}

export function record(page: Page): Recording {
  const requests: Request[] = [];
  const consoleMessages: ConsoleMessage[] = [];
  const pageErrors: string[] = [];
  const popups: Page[] = [];
  const topNavigations: string[] = [];
  const onRequest = (r: Request) => requests.push(r);
  const onConsole = (m: ConsoleMessage) => consoleMessages.push(m);
  const onError = (e: Error) => pageErrors.push(e.message);
  const onPage = (p: Page) => popups.push(p);
  const onNav = (frame: { parentFrame(): unknown; url(): string }) => {
    if (frame.parentFrame() === null) topNavigations.push(frame.url());
  };
  page.on("request", onRequest);
  page.on("console", onConsole);
  page.on("pageerror", onError);
  page.on("framenavigated", onNav);
  page.context().on("page", onPage);
  return {
    requests,
    console: consoleMessages,
    pageErrors,
    popups,
    topNavigations,
    foreignRequests: () => requests.map((r) => r.url()).filter((u) => !isPosternUrl(u)),
    cspConsole: () =>
      consoleMessages
        .map((m) => m.text())
        .filter((t) => /Content Security Policy|Refused to (load|apply|execute|frame|connect|create)/i.test(t)),
    stop: () => {
      page.off("request", onRequest);
      page.off("console", onConsole);
      page.off("pageerror", onError);
      page.off("framenavigated", onNav);
      page.context().off("page", onPage);
    },
  };
}

export async function stubOutsideWorld(context: BrowserContext): Promise<void> {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64",
  );
  await context.route(
    (url) => url.protocol !== "data:" && url.protocol !== "blob:" && !isPosternUrl(url.href),
    async (route) => {
      const request = route.request();
      if (request.isNavigationRequest()) {
        await route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<!doctype html><title>Outside Postern</title><p>A page outside Postern.</p>",
        });
      } else if (new URL(request.url()).hostname === "track.evil.test") {
        await route.fulfill({ status: 200, contentType: "image/png", body: png });
      } else {
        await route.fulfill({ status: 404, body: "" });
      }
    },
  );
}

export async function signIn(page: Page, who: AccountName = "alice"): Promise<void> {
  await page.goto(APP_URL);
  await page.locator("input[name=username]").fill(address(who));
  const field = page.locator("input[name=password]");
  await field.fill(password(who));
  try {
    await page.locator("button[type=submit]").click();
    await expect(page.getByRole("button", { name: "Main menu" })).toBeVisible({ timeout: 20_000 });
  } catch (err) {
    await field.fill("", { timeout: 2_000 }).catch(() => undefined);
    throw err;
  }
}

export async function watchPasswordField(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __posternSawPassword: boolean };
    w.__posternSawPassword = false;
    new MutationObserver(() => {
      if (document.querySelector("input[name=password]")) w.__posternSawPassword = true;
    }).observe(document, { subtree: true, childList: true });
  });
}

export function sawPasswordField(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as { __posternSawPassword?: boolean }).__posternSawPassword === true);
}

export function keptSession(
  page: Page,
): Promise<{ refreshToken: string; username: string; lastActivity: number } | null> {
  return page.evaluate(() => {
    const raw = sessionStorage.getItem("postern.session");
    return raw ? (JSON.parse(raw) as { refreshToken: string; username: string; lastActivity: number }) : null;
  });
}

export async function goTo(page: Page, hash: string): Promise<void> {
  await page.evaluate((h) => {
    window.location.hash = h;
  }, hash);
}

export async function openConversation(page: Page, labelId: string, threadId: string): Promise<void> {
  await goTo(page, `#label/${encodeURIComponent(labelId)}/${encodeURIComponent(threadId)}`);
  await expect(page.locator("h1#conv-subject")).toBeVisible();
}

export function canary(page: Page): Promise<unknown> {
  return page.evaluate((name) => (window as unknown as Record<string, unknown>)[name], CANARY);
}

export function appHtmlWithoutSrcdoc(page: Page): Promise<string> {
  return page.evaluate(() => {
    const copy = document.documentElement.cloneNode(true) as HTMLElement;
    for (const frame of Array.from(copy.querySelectorAll("iframe"))) frame.removeAttribute("srcdoc");
    return copy.outerHTML;
  });
}
