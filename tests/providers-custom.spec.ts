import { providersTest as test, expect } from "./helpers/test-fixtures";

const CUSTOM_PROVIDER_URL = "https://custom-providers.test.churchapps.org/freeplay-church-media.json";
const CUSTOM_ID = "test-freeplay-church-media";
const CUSTOM_MANIFEST = {
  engine: 1,
  id: CUSTOM_ID,
  name: "Test FreePlay Church Media",
  logos: { light: "", dark: "" },
  hosts: ["custom-providers.test.churchapps.org"],
  requiresAuth: false,
  capabilities: { browse: true, playlist: true, instructions: false, mediaLicensing: false },
  apiBase: "https://custom-providers.test.churchapps.org",
  datasets: {
    catalog: [{ id: "ep1", title: "Sunday Kids Clip", url: "https://custom-providers.test.churchapps.org/ep1.mp4" }]
  },
  routes: [
    { path: "/", browse: "map(datasets.catalog, c => folder(c.id, c.title, '/' + c.id, undefined, true))" },
    { path: "/:id", playlist: "with(find(datasets.catalog, c => c.id == params.id), item => item ? [file(item.id, item.title, item.url)] : null)" }
  ]
};

test("church can add, persist, and remove a custom content provider", async ({ page }) => {
  await page.route(CUSTOM_PROVIDER_URL, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(CUSTOM_MANIFEST) }));

  const section = page.getByTestId("custom-providers");
  await expect(section).toBeVisible({ timeout: 15000 });

  const removeEntry = async () => {
    await section.getByTestId("remove-custom-provider-" + CUSTOM_ID).click();
    await page.getByTestId("remove-custom-provider-confirm").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByTestId("custom-provider-row-" + CUSTOM_ID)).toHaveCount(0, { timeout: 10000 });
  };

  // Clean up a leftover entry from an aborted run
  if (await section.getByTestId("custom-provider-row-" + CUSTOM_ID).count()) await removeEntry();

  await section.getByTestId("add-custom-provider-button").click();
  const form = page.getByTestId("custom-provider-add-form");
  const urlInput = form.getByTestId("custom-provider-url-input");

  // Non-HTTPS URLs are rejected with a clear message
  await urlInput.fill("http://insecure.example.com/provider.json");
  await form.getByTestId("custom-provider-save-button").click();
  await expect(form).toContainText("https://");

  await urlInput.fill(CUSTOM_PROVIDER_URL);
  await form.getByTestId("custom-provider-save-button").click();
  await expect(form).toHaveCount(0);

  const row = page.getByTestId("custom-provider-row-" + CUSTOM_ID);
  await expect(row).toContainText("Test FreePlay Church Media");
  await expect(row).toContainText(CUSTOM_PROVIDER_URL);

  // It joins the provider list as a public provider tagged Custom
  const providerRow = page.getByTestId("provider-row-" + CUSTOM_ID);
  await expect(providerRow).toContainText("Custom");
  await expect(providerRow).toContainText("Public · no sign-in needed");

  // Saved in church settings, so it survives a reload
  await page.reload();
  await expect(page.getByTestId("custom-provider-row-" + CUSTOM_ID)).toBeVisible({ timeout: 15000 });

  await removeEntry();
  await expect(page.getByTestId("provider-row-" + CUSTOM_ID)).toHaveCount(0);
});
