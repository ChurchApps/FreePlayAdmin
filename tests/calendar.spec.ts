import { calendarTest as test, expect } from "./helpers/test-fixtures";
import { apiSession, type ApiSession } from "./helpers/api";

let session: ApiSession;
let groupId = "";
let playlistId = "";
const stamp = Date.now();
const groupName = "E2E Group " + stamp;
const playlistName = "E2E Loop " + stamp;

test.beforeAll(async () => {
  session = await apiSession();
  const [playlist] = await session.post("/doing/playlists", [{ name: playlistName, items: [] }]);
  playlistId = playlist.id;
  const [group] = await session.post("/doing/screenGroups", [{ name: groupName }]);
  groupId = group.id;
});

test.afterAll(async () => {
  const entries = await session.get("/doing/scheduleEntries/group/" + groupId);
  for (const e of Array.isArray(entries) ? entries : []) await session.del("/doing/scheduleEntries/" + e.id);
  await session.del("/doing/screenGroups/" + groupId);
  await session.del("/doing/playlists/" + playlistId);
  await session.dispose();
});

test.describe("Calendar", () => {
  test("old /calendar?group= links still open the calendar", async ({ page }) => {
    await page.goto("/calendar?group=" + groupId);
    await expect(page).toHaveURL(new RegExp("/calendars\\?calendar=" + groupId));
    await expect(page.getByTestId("calendar-tab-" + groupId)).toHaveAttribute("aria-selected", "true", { timeout: 20000 });
    await expect(page.getByTestId("calendar-summary")).toContainText("None yet");
  });

  test("add, edit and delete a weekly event", async ({ page }) => {
    await page.goto("/calendars?calendar=" + groupId);
    await expect(page.getByTestId("calendar-tab-" + groupId)).toHaveAttribute("aria-selected", "true", { timeout: 20000 });
    await expect(page.getByTestId("week-grid")).toBeVisible();
    const entries = page.getByTestId("calendar-entry");
    await expect(entries).toHaveCount(0);

    await page.getByTestId("add-schedule-button").click();
    const sheet = page.getByTestId("schedule-sheet");
    await expect(sheet).toBeVisible();
    await sheet.getByTestId("schedule-play").click();
    await page.getByRole("option", { name: playlistName }).click();
    await page.getByTestId("schedule-start").fill("09:00");
    await page.getByTestId("schedule-end").fill("10:00");
    await page.getByTestId("schedule-save").click();
    await expect(sheet).toBeHidden();

    await expect(entries.first()).toBeVisible();
    await expect(entries.first()).toContainText(playlistName);
    // Playlist entries use a fixed dark pink so white text passes contrast in both modes.
    await expect(entries.first()).toHaveCSS("background-color", "rgb(173, 20, 87)");
    await expect(entries.first()).toHaveCSS("color", "rgb(255, 255, 255)");

    await entries.first().click();
    await expect(sheet).toContainText("Edit event");
    await page.getByTestId("schedule-end").fill("11:00");
    await page.getByTestId("schedule-save").click();
    await page.getByTestId("schedule-every-week").click();
    await expect(sheet).toBeHidden();
    await expect(entries.first()).toContainText("11:00 AM");

    await entries.first().click();
    await page.getByTestId("schedule-delete").click();
    await page.getByTestId("schedule-every-week").click();
    await expect(sheet).toBeHidden();
    await expect(entries).toHaveCount(0);
  });

  test("replaces hold the last slide with Teacher paced", async ({ page }) => {
    await page.goto("/calendars?calendar=" + groupId);
    await expect(page.getByTestId("calendar-tab-" + groupId)).toHaveAttribute("aria-selected", "true", { timeout: 20000 });
    const entries = page.getByTestId("calendar-entry");
    await expect(entries).toHaveCount(0);

    await page.getByTestId("add-schedule-button").click();
    const sheet = page.getByTestId("schedule-sheet");
    await expect(sheet.getByText("Play once, then hold the last slide")).toHaveCount(0);
    await sheet.getByRole("radio", { name: /Teacher paced/ }).check();
    await sheet.getByTestId("schedule-play").click();
    await page.getByRole("option", { name: playlistName }).click();
    await page.getByTestId("schedule-start").fill("09:00");
    await page.getByTestId("schedule-end").fill("10:00");
    await page.getByTestId("schedule-save").click();
    await expect(sheet).toBeHidden();

    await expect(entries.first()).toContainText("teacher paced");
    const saved = await session.get("/doing/scheduleEntries/group/" + groupId);
    expect(saved.map((e: { endBehavior?: string }) => e.endBehavior)).toEqual(["teacherPaced"]);

    await entries.first().click();
    await expect(sheet.getByRole("radio", { name: /Teacher paced/ })).toBeChecked();
    await page.getByTestId("schedule-delete").click();
    await page.getByTestId("schedule-every-week").click();
    await expect(sheet).toBeHidden();
    await expect(entries).toHaveCount(0);
  });

  test("opens a schedule saved as hold last as Teacher paced", async ({ page }) => {
    const today = new Date();
    const date = today.toISOString().slice(0, 10);
    const day = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][today.getUTCDay()];
    await session.post("/doing/scheduleEntries", [
      {
        screenGroupId: groupId,
        targetType: "playlist",
        targetId: playlistId,
        start: date + "T09:00:00",
        end: date + "T10:00:00",
        recurrenceRule: "FREQ=WEEKLY;BYDAY=" + day,
        endBehavior: "holdLast",
        enabled: true
      }
    ]);

    await page.goto("/calendars?calendar=" + groupId);
    await expect(page.getByTestId("calendar-tab-" + groupId)).toHaveAttribute("aria-selected", "true", { timeout: 20000 });
    const entries = page.getByTestId("calendar-entry");
    await expect(entries.first()).toContainText("teacher paced");
    await entries.first().click();
    const sheet = page.getByTestId("schedule-sheet");
    await expect(sheet.getByRole("radio", { name: /Teacher paced/ })).toBeChecked();
    await expect(sheet.getByText("Play once, then hold the last slide")).toHaveCount(0);
    await page.getByTestId("schedule-save").click();
    await expect(sheet).toBeHidden();

    const saved = await session.get("/doing/scheduleEntries/group/" + groupId);
    expect(saved.map((e: { endBehavior?: string }) => e.endBehavior)).toEqual(["teacherPaced"]);

    await entries.first().click();
    await page.getByTestId("schedule-delete").click();
    await page.getByTestId("schedule-every-week").click();
    await expect(entries).toHaveCount(0);
  });

  test("changes or deletes one week of a repeating event", async ({ page }) => {
    const today = new Date();
    const lastWeek = new Date(today.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const day = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][today.getUTCDay()];
    await session.post("/doing/scheduleEntries", [
      {
        screenGroupId: groupId,
        targetType: "playlist",
        targetId: playlistId,
        start: lastWeek + "T09:00:00",
        end: lastWeek + "T10:00:00",
        recurrenceRule: "FREQ=WEEKLY;BYDAY=" + day,
        endBehavior: "loop",
        enabled: true
      }
    ]);

    await page.goto("/calendars?calendar=" + groupId);
    const entries = page.getByTestId("calendar-entry");
    const sheet = page.getByTestId("schedule-sheet");
    await expect(entries).toHaveCount(1, { timeout: 20000 });

    await entries.first().click();
    await page.getByTestId("schedule-end").fill("11:30");
    await page.getByTestId("schedule-save").click();
    await page.getByTestId("schedule-this-week").click();
    await expect(sheet).toBeHidden();
    await expect(entries).toHaveCount(1);
    await expect(entries.first()).toContainText("11:30 AM");

    await page.getByRole("button", { name: "Next week" }).click();
    await expect(entries).toHaveCount(1);
    await expect(entries.first()).toContainText("10:00 AM");
    await entries.first().click();
    await page.getByTestId("schedule-delete").click();
    await page.getByTestId("schedule-this-week").click();
    await expect(sheet).toBeHidden();
    await expect(entries).toHaveCount(0);

    await page.getByRole("button", { name: "Next week" }).click();
    await expect(entries).toHaveCount(1);
    await entries.first().click();
    await page.getByTestId("schedule-delete").click();
    await page.getByTestId("schedule-every-week").click();
    await expect(entries).toHaveCount(0);

    for (const e of await session.get("/doing/scheduleEntries/group/" + groupId)) await session.del("/doing/scheduleEntries/" + e.id);
  });

  test("add, rename and delete a calendar", async ({ page }) => {
    const name = "E2E Calendar " + Date.now();
    const renamed = name + " renamed";
    try {
      await page.goto("/calendars?calendar=" + groupId);
      await page.getByTestId("add-calendar-tab").click();
      const form = page.getByTestId("calendar-form");
      await expect(form).toBeVisible();
      await expect(page.locator("#calendar-sheet-title")).toHaveText("Add calendar");
      await page.getByTestId("calendar-name").fill(name);
      await page.getByTestId("calendar-save").click();
      await expect(form).toBeHidden();

      const tab = page.locator('[data-testid^="calendar-tab-"]').filter({ hasText: name });
      await expect(tab).toHaveAttribute("aria-selected", "true", { timeout: 20000 });
      const id = (await tab.getAttribute("data-testid"))!.replace("calendar-tab-", "");
      expect(id).not.toBe("");
      await expect(page).toHaveURL(new RegExp("calendar=" + id));

      await page.getByTestId("calendar-settings").click();
      await expect(form).toBeVisible();
      await page.getByTestId("calendar-name").fill(renamed);
      await page.getByTestId("calendar-save").click();
      await expect(form).toBeHidden();
      await expect(page.getByTestId("calendar-tab-" + id)).toHaveText(renamed);

      await page.getByTestId("calendar-settings").click();
      await page.getByTestId("calendar-delete").click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
      await expect(page.getByTestId("calendar-tab-" + id)).toHaveCount(0);
    } finally {
      const groups = await session.get("/doing/screenGroups");
      for (const g of (Array.isArray(groups) ? groups : []).filter((x: { name?: string }) => x.name === name || x.name === renamed)) {
        await session.del("/doing/screenGroups/" + g.id);
      }
    }
  });

  test("shows an event before 6 AM on the week grid", async ({ page }) => {
    await page.goto("/calendars?calendar=" + groupId);
    await expect(page.getByTestId("calendar-tab-" + groupId)).toHaveAttribute("aria-selected", "true", { timeout: 20000 });
    const grid = page.getByTestId("week-grid");
    const entries = page.getByTestId("calendar-entry");
    await expect(entries).toHaveCount(0);
    await expect(grid.getByText("5 AM", { exact: true })).toHaveCount(0);

    await page.getByTestId("add-schedule-button").click();
    const sheet = page.getByTestId("schedule-sheet");
    await sheet.getByTestId("schedule-play").click();
    await page.getByRole("option", { name: playlistName }).click();
    await page.getByTestId("schedule-start").fill("05:00");
    await page.getByTestId("schedule-end").fill("05:30");
    await page.getByTestId("schedule-save").click();
    await expect(sheet).toBeHidden();

    await expect(grid.getByText("5 AM", { exact: true })).toBeVisible();
    await expect(entries.first()).toBeVisible();

    await entries.first().click();
    await page.getByTestId("schedule-delete").click();
    await page.getByTestId("schedule-every-week").click();
    await expect(sheet).toBeHidden();
    await expect(entries).toHaveCount(0);
  });
});

test.describe("Calendar time zone", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("uses the church time zone, not the browser's", async ({ page }) => {
    const header = page.locator("#page-header-subtitle");
    await expect(header).toContainText("America/Chicago");
    await expect(header).not.toContainText("America/Los_Angeles");
  });
});
