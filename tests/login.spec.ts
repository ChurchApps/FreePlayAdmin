import { test, expect } from "@playwright/test";

test.describe("Login", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("renders light even when dark mode is saved", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("freeplay-theme-mode", "dark"));
    await page.goto("/login");
    await expect(page.locator("#login-page")).toBeVisible();
    await expect(page.locator("body")).not.toHaveClass(/dark-theme/);
  });

  test("ignores a token in the query string and removes it from the address", async ({ page }) => {
    const sent: string[] = [];
    page.on("request", (req) => {
      if (req.isNavigationRequest()) return;
      const seen = (req.postData() || "") + req.url() + (req.headers()["authorization"] || "");
      if (seen.includes("query-token-not-used")) sent.push(req.url());
    });
    await page.goto("/login?returnUrl=%2Fscreens&jwt=query-token-not-used");
    await expect(page.locator("#login-page")).toBeVisible();
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get("jwt")).toBeNull();
    expect(new URL(page.url()).searchParams.get("returnUrl")).toBe("/screens");
    expect(sent).toEqual([]);
  });
});
