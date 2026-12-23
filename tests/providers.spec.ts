import { fileURLToPath } from "node:url";
import { providersTest as test, expect } from "./helpers/test-fixtures";

test.describe("Providers", () => {
  test("lists connected and available providers", async ({ page }) => {
    await expect(page.locator("#page-header-title")).toHaveText("Providers");
    await expect(page.getByRole("heading", { name: "Connected" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Available" })).toBeVisible();

    const rows = page.locator("[data-testid^='provider-row-']");
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeGreaterThanOrEqual(5);

    await expect(page.getByTestId("provider-row-dropbox")).toBeVisible();
    await expect(page.getByTestId("provider-row-freeshow")).toContainText("On your church network");

    const lessons = page.getByTestId("provider-row-lessonschurch");
    await expect(lessons).toContainText("Public · no sign-in needed");
    await expect(lessons.getByTestId("connect-lessonschurch")).toHaveCount(0);
    await expect(lessons.getByTestId("browse-lessonschurch")).toBeVisible();
  });

  test("provider logos sit on a white tile", async ({ page }) => {
    // The tile's color is independent of the external logo host.
    await page.route("https://lessons.church/images/logo.png", (route) =>
      route.fulfill({ path: fileURLToPath(new URL("../public/images/logo-icon.png", import.meta.url)) }));
    await page.reload();
    const logo = page.getByTestId("provider-row-lessonschurch").locator("img").first();
    await expect(logo).toBeVisible();
    const tileBg = await logo.evaluate((img) => getComputedStyle(img.parentElement as HTMLElement).backgroundColor);
    expect(tileBg).toBe("rgb(255, 255, 255)");
  });

  test("offers to reconnect an account whose sign-in expired", async ({ page }) => {
    await page.route("**/doing/contentProviderAuths/church", (route) => route.fulfill({ json: [{ id: "a1", providerId: "dropbox", refreshFailed: true }] }));
    await page.reload();
    const row = page.getByTestId("provider-row-dropbox");
    await expect(row).toContainText("Sign-in expired");
    await expect(row.getByTestId("reconnect-dropbox")).toBeVisible();
  });
});
