import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { loggedInTest as test, expect } from "./helpers/test-fixtures";
import { apiSession, type ApiSession } from "./helpers/api";

// Drive and OneDrive thumbnail links expire after a few hours. The editor must show the provider's current
// thumbnail, not the one saved with the playlist, and never a broken image.
const PNG = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "images", "logo-icon.png"));
const EXPIRED = "https://lh3.googleusercontent.com/drive-storage/E2E-expired";
const FRESH = "https://lh3.googleusercontent.com/drive-storage/E2E-fresh";

let session: ApiSession;
const ids: string[] = [];

const seed = async (name: string) => {
  const [playlist] = await session.post("/doing/playlists", [{ name, items: [{ id: "E2EDRIVE", title: "E2E Drive Image", mediaType: "image", seconds: 60, providerId: "googledrive", providerPath: "/E2E", url: "https://drive.google.com/uc?id=E2EDRIVE&export=download", thumbnail: EXPIRED }] }]);
  ids.push(playlist.id);
  return playlist.id as string;
};

test.beforeAll(async () => { session = await apiSession(); });
test.afterAll(async () => {
  for (const id of ids) await session.del("/doing/playlists/" + id);
  await session.dispose();
});

test.beforeEach(async ({ page }) => {
  await page.route(EXPIRED, (route) => route.fulfill({ status: 403, contentType: "text/html", body: "Forbidden" }));
  await page.route(FRESH, (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG }));
});

const rowImage = (page: import("@playwright/test").Page) => page.getByTestId("playlist-item").first().locator("img[src*='googleusercontent']");

test("a Drive item shows the provider's current thumbnail, not the expired saved one", async ({ page }) => {
  // No church in the demo data has a drive connected, so stand in for the Api's folder read.
  await page.route("**/providerProxy/getPlaylist", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ type: "file", id: "E2EDRIVE", title: "E2E Drive Image", mediaType: "image", thumbnail: FRESH, url: "https://drive.google.com/uc?id=E2EDRIVE&export=download" }]) }));
  const id = await seed("E2E Drive Thumbs " + Date.now());
  await page.goto("/playlists/" + id);
  await expect(page.getByTestId("playlist-item")).toHaveCount(1);
  await expect.poll(() => rowImage(page).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0).catch(() => false), { timeout: 10000 }).toBe(true);
  await expect(page.getByTestId("save-playlist")).toBeDisabled();
});

test("a thumbnail that cannot load shows the empty box instead of a broken image", async ({ page }) => {
  await page.route("**/providerProxy/getPlaylist", (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  const id = await seed("E2E Drive Thumbs Broken " + Date.now());
  await page.goto("/playlists/" + id);
  await expect(page.getByTestId("playlist-item")).toHaveCount(1);
  await expect(rowImage(page)).toHaveCount(0);
});
