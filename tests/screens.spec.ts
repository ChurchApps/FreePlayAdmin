import { screensTest as test, expect } from "./helpers/test-fixtures";

test.describe("Screens", () => {
  test("list renders with header, stats and search", async ({ page }) => {
    await expect(page.locator("#page-header-title")).toHaveText("Screens");
    await expect(page.locator("#page-header-statistics")).toContainText("Online now");
    await expect(page.locator("#page-header-statistics")).toContainText("Ready for Sunday");
    await expect(page.locator("#page-header-statistics")).toContainText("Needs attention");
    await expect(page.getByTestId("screens-search")).toBeVisible();
    await expect(page.getByTestId("pair-screen-button")).toBeVisible();
  });

  test("pair button darkens the bright brand for white text", async ({ page }) => {
    const pair = page.getByTestId("pair-screen-button");
    await expect(pair).toBeVisible();
    await expect(pair).toHaveCSS("color", "rgb(255, 255, 255)");
    const bg = await pair.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe("rgb(233, 30, 99)");
  });

  test("filter chips toggle", async ({ page }) => {
    const all = page.getByRole("button", { name: "All", exact: true });
    const scheduled = page.getByRole("button", { name: "Scheduled", exact: true });
    const attention = page.getByRole("button", { name: "Needs attention", exact: true });
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await scheduled.click();
    await expect(scheduled).toHaveAttribute("aria-pressed", "true");
    await expect(all).toHaveAttribute("aria-pressed", "false");
    await attention.click();
    await expect(attention).toHaveAttribute("aria-pressed", "true");
    await all.click();
    await expect(all).toHaveAttribute("aria-pressed", "true");
  });

  test("old groups view redirects to Calendars", async ({ page }) => {
    await page.goto("/screens?view=groups");
    await expect(page).toHaveURL(/\/calendars/);
    await expect(page.locator("#page-header-title")).toHaveText("Calendars");
  });

  test("pair form validates the code", async ({ page }) => {
    await page.getByTestId("pair-screen-button").click();
    const form = page.getByTestId("pair-screen-form");
    await expect(form).toBeVisible();

    await form.getByLabel("Manual").check();
    const code = page.getByTestId("pair-code");
    await code.fill("ab");
    await page.getByTestId("pair-submit").click();
    await expect(form).toContainText("The code is four letters.");

    await code.fill("zqzq");
    await expect(code).toHaveValue("ZQZQ");
    await page.getByTestId("pair-label").fill("E2E Bad code");
    await page.getByTestId("pair-submit").click();
    await expect(form).toContainText("That code didn't match a TV");
  });

  test("Saturday email is off until people are chosen", async ({ page }) => {
    const sheet = page.getByTestId("readiness-email-sheet");
    const enabled = sheet.getByRole("switch", { name: "Send the email" });
    await page.getByTestId("readiness-email-button").click();
    await expect(enabled).toBeEnabled();
    await expect(enabled).not.toBeChecked();
    await enabled.check();
    await page.getByTestId("readiness-save").click();
    await expect(sheet).toContainText("Choose at least one person.");
    await sheet.getByRole("checkbox").first().check();
    await page.getByTestId("readiness-save").click();
    await expect(sheet).toBeHidden();

    await page.reload();
    await page.getByTestId("readiness-email-button").click();
    await expect(enabled).toBeChecked();
    await expect(sheet.getByRole("checkbox").first()).toBeChecked();
    await enabled.uncheck();
    await page.getByTestId("readiness-save").click();
    await expect(sheet).toBeHidden();
  });

  test("a screen still playing old content needs attention", async ({ page }) => {
    await page.route("**/doing/screens", (route) => route.fulfill({ json: [{ id: "s1", label: "Lobby TV", contentType: "freeplayScreen", contentId: "g1", lastActiveDate: new Date().toISOString(), status: { missing: [], stale: ["Kids church"], readyThrough: "2099-01-01T00:00:00" } }] }));
    await page.reload();
    await expect(page.getByTestId("screen-row")).toContainText("1 event couldn't be updated");
    await page.getByRole("button", { name: "Needs attention", exact: true }).click();
    await expect(page.getByTestId("screen-row")).toHaveCount(1);
  });
});
