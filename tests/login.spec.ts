import { test, expect } from "@playwright/test";

test.describe("Login", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("renders light even when dark mode is saved", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("freeplay-theme-mode", "dark"));
    await page.goto("/login");
    await expect(page.locator("#login-page")).toBeVisible();
    await expect(page.locator("body")).not.toHaveClass(/dark-theme/);
  });
});
