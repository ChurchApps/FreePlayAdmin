import { playlistsTest as test, expect } from "./helpers/test-fixtures";

test.describe("Playlists", () => {
  test.beforeEach(async ({ page }) => {
    if (process.env.LESSONS_LIVE_CATALOG === "1") return;

    // Exercise browsing and playlist persistence using a stable Lessons catalog.
    const thumbnail = "/images/logo-icon.png";
    const folder = { type: "folder", id: "e2e-lesson", title: "Sample lesson", path: "/e2e-lesson", thumbnail };
    const files = ["Opening", "Closing"].map((title) => ({
      type: "file",
      id: title.toLowerCase(),
      title,
      mediaType: "image",
      url: thumbnail,
      thumbnail
    }));
    await page.route("**/providerProxy/browse", async (route) => {
      const { providerId, path } = route.request().postDataJSON();
      if (providerId !== "lessonschurch") return route.fallback();
      await route.fulfill({ json: path === folder.path ? files : path ? [] : [folder] });
    });
  });

  test("create a playlist, add a Lessons.church item, save and reopen", async ({ page }) => {
    const name = "E2E Playlist " + Date.now();

    await page.getByTestId("add-playlist-button").click();
    await page.getByTestId("new-playlist-name").fill(name);
    await page.getByTestId("create-playlist").click();
    await expect(page).toHaveURL(/\/playlists\/[^/]+$/);
    await expect(page.getByTestId("command-palette-open")).toBeVisible();
    await expect(page.getByTestId("playlist-name")).toHaveText(name);

    await page.getByTestId("provider-tab-lessonschurch").click();

    const fileCards = page.getByTestId("browse-file-card");
    const folderCards = page.getByTestId("browse-folder-card");
    for (let depth = 0; depth < 8; depth++) {
      await expect(fileCards.first().or(folderCards.first())).toBeVisible({ timeout: 20000 });
      if (await fileCards.count()) break;
      await folderCards.first().click();
    }
    // Provider thumbnails are letterboxed (contain), never cropped (cover).
    await expect(page.locator('[data-testid="browse-file-card"] img, [data-testid="browse-folder-card"] img').first()).toHaveCSS("object-fit", "contain");
    await fileCards.first().click();
    const items = page.getByTestId("playlist-item");
    await expect(items).toHaveCount(1);

    await page.getByTestId("add-all").click();
    await expect.poll(() => items.count()).toBeGreaterThan(1);
    await expect(page.getByTestId("add-all")).toBeDisabled();
    await expect(items.locator("img").first()).toHaveCSS("object-fit", "contain");
    const stackedPreview = page.getByTestId("playlist-name").locator("xpath=../preceding-sibling::div[@aria-hidden='true'][1]");
    await expect(stackedPreview.locator("img").first()).toHaveCSS("object-fit", "contain");
    const added = await items.count();

    await page.getByTestId("save-playlist").click();
    await expect(page.getByTestId("save-playlist")).toBeDisabled();

    await page.reload();
    await expect(page.getByTestId("playlist-name")).toHaveText(name, { timeout: 20000 });
    await expect(items).toHaveCount(added);

    await page.goto("/playlists");
    await expect(page.getByTestId("playlist-row").filter({ hasText: name })).toBeVisible();

    await page.getByTestId("playlist-row").filter({ hasText: name }).getByRole("link", { name }).click();
    await page.getByTestId("delete-playlist").click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL(/\/playlists$/);
    await expect(page.getByTestId("playlist-row").filter({ hasText: name })).toHaveCount(0);
  });

  test("discard changes drops unsaved items", async ({ page }) => {
    const name = "E2E Discard " + Date.now();
    await page.getByTestId("add-playlist-button").click();
    await page.getByTestId("new-playlist-name").fill(name);
    await page.getByTestId("create-playlist").click();
    await expect(page).toHaveURL(/\/playlists\/[^/]+$/);
    await expect(page.getByTestId("playlist-name")).toHaveText(name);
    await expect(page.getByTestId("discard-playlist")).toBeDisabled();

    await page.getByTestId("provider-tab-lessonschurch").click();
    const fileCards = page.getByTestId("browse-file-card");
    const folderCards = page.getByTestId("browse-folder-card");
    for (let depth = 0; depth < 8; depth++) {
      await expect(fileCards.first().or(folderCards.first())).toBeVisible({ timeout: 20000 });
      if (await fileCards.count()) break;
      await folderCards.first().click();
    }
    await fileCards.first().click();
    const items = page.getByTestId("playlist-item");
    await expect(items).toHaveCount(1);
    await expect(page.getByTestId("discard-playlist")).toBeEnabled();

    await page.getByTestId("discard-playlist").click();
    await expect(items).toHaveCount(0);
    await expect(page.getByTestId("save-playlist")).toBeDisabled();
    await expect(page.getByTestId("discard-playlist")).toBeDisabled();

    await page.getByTestId("delete-playlist").click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL(/\/playlists$/);
    await expect(page.getByTestId("playlist-row").filter({ hasText: name })).toHaveCount(0);
  });
});
