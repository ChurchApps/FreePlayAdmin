import { loggedInTest as test, expect } from "./helpers/test-fixtures";
import type { Page } from "@playwright/test";
import { mergePlanMessages, providerItems, type PlanItem } from "../src/present/planFeed";

// The browser presenter stands in for a TV, so it has to play the same plans, stay awake, and let a lesson run over.
const SLIDE = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'/>";
const MINUTE = 60000;
const wall = (ms: number) => new Date(ms).toISOString().slice(0, 19);

interface Options { endBehavior?: string; lessonFailures?: number }

const present = async (page: Page, { endBehavior = "teacherPaced", lessonFailures = 0 }: Options = {}) => {
  const now = Date.now();
  const lessonRequests: any[] = [];
  const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
  const answers: Record<string, unknown> = {
    "/doing/screens": [{ id: "s1", deviceId: "E2EDEVICE", label: "Kids Room", contentType: "freeplayScreen", contentId: "g1", screenGroupId: "g1" }],
    "/doing/screenGroups": [{ id: "g1", name: "Kids", defaultPlaylistId: "p1" }],
    "/doing/playlists": [{ id: "p1", name: "Welcome Loop", items: [{ id: "w1", title: "Welcome", mediaType: "image", url: SLIDE, seconds: 600 }] }],
    "/doing/planTypes": [{ id: "pt1", name: "Sunday Kids", ministryId: "m1" }],
    "/doing/screens/timeZone": { timeZone: "UTC" },
    "/doing/scheduleEntries/group/g1": [{ id: "e1", screenGroupId: "g1", targetType: "planType", targetId: "pt1", start: wall(now - 10 * MINUTE), end: wall(now + 2 * MINUTE), endBehavior, enabled: true }],
    // What the public feed says about a plan linked to a lesson that needs the church's login.
    "/doing/planFeed/signage/pt1": { messages: [], planName: "This Sunday" },
    "/doing/plans/public/current/pt1": { id: "plan1", name: "This Sunday", providerId: "gocurriculum", providerPlanId: "/kids/week1" },
    "/doing/planItems/plan/plan1": []
  };
  await page.route((url) => url.pathname in answers, (route) => route.fulfill(json(answers[new URL(route.request().url()).pathname])));
  await page.route("**/doing/providerProxy/getPlaylist", (route) => {
    lessonRequests.push(route.request().postDataJSON());
    if (lessonRequests.length <= lessonFailures) return route.fulfill(json({}, 500));
    return route.fulfill(json([1, 2].map((n) => ({ id: "f" + n, title: "Lesson Slide " + n, mediaType: "image", url: SLIDE, seconds: 5 }))));
  });
  await page.clock.install({ time: now });
  await page.goto("/present/screen/E2EDEVICE");
  return lessonRequests;
};

test("plays a plan linked to a provider's lesson, with the ministry's login", async ({ page }) => {
  const requests = await present(page);
  await expect(page.getByTestId("presenter-hud")).toContainText("Lesson Slide 1");
  expect(requests[0]).toMatchObject({ providerId: "gocurriculum", path: "/kids/week1", ministryId: "m1" });
});

test("a teacher paced lesson runs past its end time until its last slide is done", async ({ page }) => {
  await present(page);
  const hud = page.getByTestId("presenter-hud");
  await expect(hud).toContainText("Lesson Slide 1");
  await page.clock.runFor(5 * MINUTE);
  await expect(hud).toContainText("Lesson Slide 1");
  await page.keyboard.press("ArrowRight");
  await expect(hud).toContainText("Lesson Slide 2");
  await page.clock.runFor(MINUTE);
  await expect(hud).toContainText("Lesson Slide 2");
  await page.keyboard.press("ArrowRight");
  await page.clock.runFor(2000);
  await expect(hud).toContainText("Welcome");
});

test("a looping event still ends on time, like on the TV", async ({ page }) => {
  await present(page, { endBehavior: "loop" });
  const hud = page.getByTestId("presenter-hud");
  await expect(hud).toContainText("Lesson Slide");
  await page.clock.runFor(3 * MINUTE);
  await expect(hud).toContainText("Welcome");
});

test("says it can't connect and starts by itself once the lesson loads", async ({ page }) => {
  await present(page, { lessonFailures: 1 });
  await expect(page.getByTestId("presenter")).toContainText("Can't connect");
  await page.clock.runFor(31000);
  await expect(page.getByTestId("presenter-hud")).toContainText("Lesson Slide 1");
});

test("keeps the computer awake, also after switching tabs, and lets go on exit", async ({ page }) => {
  await page.addInitScript(() => {
    const locks: { released: boolean }[] = [];
    (window as any).heldLocks = () => locks.filter((l) => !l.released).length;
    (window as any).setVisible = (visible: boolean) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (visible ? "visible" : "hidden") });
      if (!visible) locks.forEach((l) => { l.released = true; });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: { request: async () => { const lock = { released: false, release: async () => { lock.released = true; } }; locks.push(lock); return lock; } }
    });
  });
  await present(page);
  const held = () => page.evaluate(() => (window as any).heldLocks());
  await expect(page.getByTestId("presenter-hud")).toContainText("Lesson Slide 1");
  await expect.poll(held).toBe(1);
  await page.evaluate(() => (window as any).setVisible(false));
  expect(await held()).toBe(0);
  await page.evaluate(() => (window as any).setVisible(true));
  await expect.poll(held).toBe(1);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("presenter")).toHaveCount(0);
  await expect.poll(held).toBe(0);
});

test("puts a customized lesson's provider files between the plan's own items", async () => {
  const tree: PlanItem[] = [
    {
      itemType: "header",
      label: "Service",
      children: [
        { itemType: "providerFile", label: "Countdown", link: "https://files.test/countdown.mp4" },
        {
          itemType: "section",
          label: "Lesson",
          children: [
            { itemType: "action", label: "Big Idea", providerId: "gocurriculum", providerPath: "/kids/week1", providerContentPath: "0.1" },
            { itemType: "providerFile", label: "Photo", link: "https://files.test/photo.jpg" }
          ]
        },
        { itemType: "providerFile", label: "Closing", link: "https://files.test/closing.jpg" }
      ]
    }
  ];
  const paths: string[] = [];
  const files = await providerItems(tree, async (providerId, path) => {
    paths.push(providerId + path);
    return { items: [{ label: "Week 1", children: [{ label: "Skipped", downloadUrl: "https://go.test/0.mp4" }, { id: "g1", label: "Big Idea", downloadUrl: "https://go.test/1.mp4", mediaType: "video" }] }] };
  });
  const feed = [
    { name: "Countdown", files: [{ url: "https://files.test/countdown.mp4" }] },
    { name: "Lesson", files: [{ url: "https://files.test/photo.jpg" }] },
    { name: "Closing", files: [{ url: "https://files.test/closing.jpg" }] }
  ];
  expect(paths).toEqual(["gocurriculum/kids/week1"]);
  expect(mergePlanMessages(tree, files, feed).map((m) => [m.name, m.files.map((f) => f.url)])).toEqual([
    ["Countdown", ["https://files.test/countdown.mp4"]],
    ["Lesson", ["https://go.test/1.mp4", "https://files.test/photo.jpg"]],
    ["Closing", ["https://files.test/closing.jpg"]]
  ]);
});
