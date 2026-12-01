import { chromium, expect, test } from "@playwright/test";
import { readFileSync, rmSync } from "node:fs";
import { openConversation, signIn } from "./lib/app.ts";
import { hostileSet } from "./lib/devmail.ts";

const MESSAGE_HOSTS = [
  "evil.test",
  "example.com",
  "example.org",
  "bank.example.com",
  "accounts.example.com",
  "xn--80ak6aa92e.test",
  "xn--pple-43d.test",
  "xn--ypal-43d9g.test",
  "xn--80a1acny.test",
];

test("no host named in a message is looked up before Display images", async () => {
  test.setTimeout(180_000);
  const netLog = test.info().outputPath("netlog.json");
  const browser = await chromium.launch({
    channel: "chromium",
    args: [`--log-net-log=${netLog}`, "--net-log-capture-mode=Default"],
  });
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    const page = await context.newPage();
    await signIn(page);
    const hostile = await hostileSet();
    for (const fixture of hostile.bySlug.values()) {
      await openConversation(page, hostile.labelId, fixture.threadId);
      const frame = page.getByTestId("message-frame").first();
      if ((await frame.count()) > 0) {
        await frame.scrollIntoViewIfNeeded();
        const box = await frame.boundingBox();
        if (box)
          for (let y = box.y + 4; y < Math.min(box.y + box.height, 700); y += 18) await page.mouse.move(box.x + 40, y);
      }
      await page.waitForTimeout(500);
    }
    await page.waitForTimeout(2_000);
    await context.close();
  } finally {
    await browser.close();
  }
  const log = readFileSync(netLog, "utf8");
  rmSync(netLog, { force: true });
  expect(log.includes("localhost"), "the net log recorded this run").toBe(true);
  expect(MESSAGE_HOSTS.filter((host) => log.includes(host))).toEqual([]);
});
