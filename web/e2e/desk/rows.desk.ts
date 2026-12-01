import { expect, test } from "@playwright/test";
import { openDesk } from "./stub.ts";

for (const [width, height] of [
  [1280, 800],
  [1440, 900],
  [390, 844],
  [360, 800],
] as const) {
  test(`whole rows at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openDesk(page);
    await page.goto("/#inbox");
    await page.locator("[data-row-id]").first().waitFor();
    await page.waitForTimeout(300);
    const whole = await page.evaluate(() => {
      const body = document.querySelector("[data-testid=list-body]") as HTMLElement;
      const top = body.getBoundingClientRect().top;
      const bar = document.querySelector("nav[aria-label='Mail shortcuts']")?.getBoundingClientRect().top;
      const bottom = Math.min(body.getBoundingClientRect().bottom, bar ?? Infinity);
      return Array.from(document.querySelectorAll("[data-row-id]")).filter((row) => {
        const r = row.getBoundingClientRect();
        return r.top >= top - 1 && r.bottom <= bottom + 1;
      }).length;
    });
    test.info().annotations.push({ type: "rows", description: String(whole) });
    console.log(`${width}x${height}: ${whole} whole rows`);
    expect(whole).toBeGreaterThan(3);
  });
}
