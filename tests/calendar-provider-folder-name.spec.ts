import { calendarTest as test, expect } from "./helpers/test-fixtures";
import { apiSession, type ApiSession } from "./helpers/api";

// Lessons.church folder paths end in a venue id; the admin should show the folder's name, like the TV does.
const PARENT_PATH = "/lessons/E2EPROG/E2ESTUDY/E2ELESSON";
const FOLDER_ID = "OhsFE0h-Fja";
const FOLDER_PATH = PARENT_PATH + "/" + FOLDER_ID;
const FOLDER_TITLE = "Midweek/Classroom";

let session: ApiSession;
let groupId = "";
const groupName = "E2E Folder Group " + Date.now();

test.beforeAll(async () => {
  session = await apiSession();
  const [group] = await session.post("/doing/screenGroups", [{ name: groupName }]);
  groupId = group.id;
  const today = new Date();
  const date = today.toISOString().slice(0, 10);
  const day = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][today.getUTCDay()];
  await session.post("/doing/scheduleEntries", [
    {
      screenGroupId: groupId,
      targetType: "providerFolder",
      providerId: "lessonschurch",
      providerPath: FOLDER_PATH,
      start: date + "T09:00:00",
      end: date + "T10:00:00",
      recurrenceRule: "FREQ=WEEKLY;BYDAY=" + day,
      endBehavior: "loop",
      enabled: true
    }
  ]);
});

test.afterAll(async () => {
  const entries = await session.get("/doing/scheduleEntries/group/" + groupId);
  for (const e of Array.isArray(entries) ? entries : []) await session.del("/doing/scheduleEntries/" + e.id);
  await session.del("/doing/screenGroups/" + groupId);
  await session.dispose();
});

test("provider folder events show the folder name, not its id", async ({ page }) => {
  await page.route("**/providerProxy/browse", async (route) => {
    const body = route.request().postDataJSON() || {};
    if (body.providerId === "lessonschurch" && body.path === PARENT_PATH) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ type: "folder", id: FOLDER_ID, title: FOLDER_TITLE, path: FOLDER_PATH, isLeaf: true }]) });
    }
    return route.continue();
  });

  await page.goto("/calendars?calendar=" + groupId);
  await expect(page.getByTestId("calendar-tab-" + groupId)).toHaveAttribute("aria-selected", "true", { timeout: 20000 });
  const entry = page.getByTestId("calendar-entry").first();
  await expect(entry).toContainText(FOLDER_TITLE);
  await expect(entry).not.toContainText(FOLDER_ID);

  await entry.click();
  const sheet = page.getByTestId("schedule-sheet");
  await expect(sheet.getByTestId("schedule-play")).toContainText(FOLDER_TITLE);
  await expect(sheet).not.toContainText(FOLDER_ID);
});
