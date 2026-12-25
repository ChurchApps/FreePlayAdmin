import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { expect, test } from "@playwright/test";
import { pickLanguage } from "../src/i18n/languages";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/i18n/locales");
const flatten = (node: Record<string, unknown>, prefix = ""): Record<string, string> => Object.assign({}, ...Object.entries(node).map(([k, v]) => (typeof v === "string" ? { [prefix + k]: v } : flatten(v as Record<string, unknown>, prefix + k + "."))));
const read = (file: string) => flatten(JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")));
const placeholders = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join();

test("every language has every label, with the same placeholders", () => {
  const en = read("en.json");
  const files = fs.readdirSync(dir).filter((f) => f !== "en.json");
  expect(files.length).toBeGreaterThanOrEqual(28);
  for (const file of files) {
    const labels = read(file);
    expect(Object.keys(labels).sort(), file).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(en)) expect(placeholders(labels[key]), `${file} ${key}`).toBe(placeholders(en[key]));
  }
});

test("picks the first browser language there is a file for", () => {
  const supported = ["en", "es", "no", "tl"];
  expect(pickLanguage(["es-MX", "en-US"], supported)).toEqual({ language: "es", tag: "es-MX" });
  expect(pickLanguage(["th-TH", "nb-NO"], supported)).toEqual({ language: "no", tag: "nb-NO" });
  expect(pickLanguage(["fil-PH"], supported).language).toBe("tl");
  expect(pickLanguage(["en-GB", "es"], supported)).toEqual({ language: "en", tag: "en-GB" });
  expect(pickLanguage(["th"], supported)).toEqual({ language: "en", tag: "en-US" });
});

test.describe("German browser", () => {
  test.use({ locale: "de-DE" });
  test("shows German labels", async ({ page }) => {
    const de = read("de.json");
    await page.goto("/playlists");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(de["sections.playlists"]);
    await expect(page.getByTestId("add-playlist-button")).toHaveText(de["playlists.add"]);
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
  });
});

test.describe("Arabic browser", () => {
  test.use({ locale: "ar-EG" });
  test("lays the page out right to left", async ({ page }) => {
    const ar = read("ar.json");
    await page.goto("/screens");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ar["sections.screens"]);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const title = await page.getByRole("heading", { level: 1 }).boundingBox();
    const button = await page.getByTestId("pair-screen-button").boundingBox();
    expect(title!.x).toBeGreaterThan(button!.x);
  });
});
