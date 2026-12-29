import { type Browser, expect, type Page, test } from "@playwright/test";

/** A separate browser context: another person on another computer. An uncaught error fails the test. */
async function visitor(browser: Browser, baseURL: string, path = "/"): Promise<Page> {
  const { viewport, userAgent, isMobile, hasTouch } = test.info().project.use;
  const context = await browser.newContext({ baseURL, viewport, userAgent, isMobile, hasTouch });
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto(path);
  return page;
}

async function sit(page: Page, tag: string, hero: string) {
  await page.getByRole("radio", { name: hero }).check({ force: true });
  await page.getByLabel("Your tag").fill(tag);
  await page.locator("#join-button").click();
  await expect(page.locator("#game")).toBeVisible();
}

const seat = (page: Page, tag: string) => page.locator(".seat").filter({ hasText: tag });

test("two people estimate a task", async ({ browser, baseURL }) => {
  const ann = await visitor(browser, baseURL!);
  await sit(ann, "Ann", "Bramble");
  await expect(ann).toHaveURL(/\/t\/[2-9A-Z]{6}$/);

  const bob = await visitor(browser, baseURL!, new URL(ann.url()).pathname);
  await expect(bob.getByRole("radio", { name: "Taken" })).toBeDisabled();
  await sit(bob, "Bob", "Fizzwick");

  await ann.getByLabel("Task number").fill("ABC-42");
  await ann.getByLabel("Task number").press("Enter");
  await expect(bob.getByRole("heading", { name: "ABC-42" })).toBeVisible();

  await bob.getByRole("button", { name: "8, War Anvil" }).click();
  await expect(seat(ann, "Bob").getByRole("img", { name: "Card played" })).toBeVisible();
  await expect(seat(ann, "Bob").getByRole("img", { name: "Played 8" })).toHaveCount(0);
  await expect(bob.getByRole("button", { name: "Reveal cards" })).toBeHidden();

  await ann.getByRole("button", { name: "5, Oak Shield" }).click();
  await expect(ann.getByText("2 of 2 played")).toBeVisible();
  await ann.getByRole("button", { name: "Reveal cards" }).click();
  await expect(bob.getByText("Average 6.5")).toBeVisible();
  await expect(seat(bob, "Ann").getByRole("img", { name: "Played 5" })).toBeVisible();

  await ann.getByRole("button", { name: "Next round" }).click();
  await expect(bob.getByText("0 of 2 played")).toBeVisible();
});

test("a refresh keeps the seat, and leaving hands over the tavern", async ({ browser, baseURL }) => {
  const ann = await visitor(browser, baseURL!);
  await sit(ann, "Ann", "Cinder");
  const bob = await visitor(browser, baseURL!, new URL(ann.url()).pathname);
  await sit(bob, "Bob", "Tick");

  await ann.reload();
  await expect(seat(ann, "Ann")).toContainText("Keeper");
  await expect(ann.locator(".seat")).toHaveCount(2);

  await ann.getByRole("button", { name: "Leave table" }).click();
  await expect(ann.getByRole("heading", { name: "Who walks in?" })).toBeVisible();
  await expect(seat(bob, "Bob")).toContainText("Keeper");
  await expect(bob.locator(".seat")).toHaveCount(1);
});

test("a table that does not exist says so", async ({ page }) => {
  await page.goto("/t/ZZZZZZ");
  await expect(page.getByRole("alert").first()).toContainText("does not exist");
});

test("a team of twelve fits the width of the screen", async ({ browser, baseURL }) => {
  const host = await visitor(browser, baseURL!);
  await sit(host, "Host", "Bramble");
  await host.evaluate(async () => {
    const { HEROES } = await import("/heroes.js" as string);
    const code = location.pathname.slice(3);
    for (const { id } of HEROES.slice(1, 12)) {
      const socket = new WebSocket(`ws://${location.host}/api/rooms/${code}/ws`);
      socket.onopen = () => socket.send(JSON.stringify({ type: "join", tag: id, hero: id, token: id.padEnd(32, "x") }));
    }
  });
  await expect(host.locator(".seat")).toHaveCount(12);
  const overflow = await host.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
