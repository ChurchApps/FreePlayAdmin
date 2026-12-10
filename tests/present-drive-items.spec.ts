import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { loggedInTest as test, expect } from "./helpers/test-fixtures";
import { apiSession, type ApiSession } from "./helpers/api";

// Drive and OneDrive file urls need the church's login, which an <img> cannot send; the presenter must play the
// link the Api resolves (pre-signed for OneDrive, alt=media plus a bearer for Drive), like the TV does.
const PNG = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "images", "logo-icon.png"));
const ONEDRIVE_RAW = "https://graph.microsoft.com/v1.0/me/drive/items/E2EONE/content";
const ONEDRIVE_SIGNED = "https://onedrive-signed.example.test/E2EONE.png";
const DRIVE_RAW = "https://drive.google.com/uc?id=E2EDRIVE&export=download";
const DRIVE_MEDIA = "https://www.googleapis.com/drive/v3/files/E2EDRIVE?alt=media";

let session: ApiSession;
const ids: string[] = [];

const seed = async (name: string, item: Record<string, unknown>) => {
  const [playlist] = await session.post("/doing/playlists", [{ name, items: [{ mediaType: "image", seconds: 60, providerPath: "/E2E", ...item }] }]);
  ids.push(playlist.id);
  return playlist.id as string;
};

test.beforeAll(async () => { session = await apiSession(); });
test.afterAll(async () => {
  for (const id of ids) await session.del("/doing/playlists/" + id);
  await session.dispose();
});

test.beforeEach(async ({ page }) => {
  // The raw urls answer like they do without a login: not an image.
  await page.route("https://graph.microsoft.com/**", (route) => route.fulfill({ status: 401, contentType: "application/json", body: "{\"error\":{\"code\":\"InvalidAuthenticationToken\"}}" }));
  await page.route("https://drive.google.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<html>Sign in</html>" }));
  await page.route(ONEDRIVE_SIGNED, (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG }));
  await page.route("https://www.googleapis.com/**", (route) => route.request().headers().authorization === "Bearer e2e-token"
    ? route.fulfill({ status: 200, contentType: "image/png", body: PNG, headers: { "access-control-allow-origin": "*" } })
    : route.fulfill({ status: 401, contentType: "application/json", body: "{}", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization" } }));
  // No church in the demo data has a drive connected, so stand in for the Api's link lookup and the folder re-read.
  await page.route("**/providerProxy/getPlayableUrl", (route) => {
    const body = route.request().postDataJSON() || {};
    if (body.providerId === "onedrive" && body.fileId === "E2EONE") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: ONEDRIVE_SIGNED }) });
    if (body.providerId === "googledrive" && body.fileId === "E2EDRIVE") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: DRIVE_MEDIA, headers: { Authorization: "Bearer e2e-token" } }) });
    return route.fulfill({ status: 400, contentType: "application/json", body: "{}" });
  });
  await page.route("**/providerProxy/getPlaylist", (route) => {
    const body = route.request().postDataJSON() || {};
    const url = body.providerId === "onedrive" ? ONEDRIVE_RAW : DRIVE_RAW;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: body.providerId === "onedrive" ? "E2EONE" : "E2EDRIVE", title: "E2E Drive Image", mediaType: "image", url }]) });
  });
});

const shownImage = (page: import("@playwright/test").Page) => page.getByTestId("presenter").locator("img:not([src='/images/logo-icon.png'])").first();
const loaded = (page: import("@playwright/test").Page) => shownImage(page).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0).catch(() => false);

test("a OneDrive item plays in the browser presenter", async ({ page }) => {
  const id = await seed("E2E OneDrive Present " + Date.now(), { id: "E2EONE", title: "E2E OneDrive Image", url: ONEDRIVE_RAW, providerId: "onedrive" });
  let folderReads = 0;
  page.on("request", (r) => { if (r.url().endsWith("/providerProxy/getPlaylist")) folderReads++; });
  await page.goto("/present/playlist/" + id);
  await expect(page.getByTestId("presenter-hud")).toContainText("E2E OneDrive Image");
  await expect.poll(() => loaded(page), { timeout: 10000 }).toBe(true);
  expect(folderReads).toBe(0);
});

test("a Google Drive item plays in the browser presenter", async ({ page }) => {
  const id = await seed("E2E Drive Present " + Date.now(), { id: "E2EDRIVE", title: "E2E Google Drive Image", url: DRIVE_RAW, providerId: "googledrive" });
  await page.goto("/present/playlist/" + id);
  await expect(page.getByTestId("presenter-hud")).toContainText("E2E Google Drive Image");
  await expect.poll(() => loaded(page), { timeout: 10000 }).toBe(true);
});
