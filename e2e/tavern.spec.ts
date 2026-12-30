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
  const cid = await visitor(browser, baseURL!, new URL(ann.url()).pathname);
  await sit(cid, "Cid", "Tick");
  await expect(ann.getByRole("button", { name: "5, Oak Shield" })).toBeHidden(); // The keeper only leads.
  await expect(bob.getByRole("button", { name: "Estimate too" })).toBeHidden();
  await ann.getByRole("button", { name: "Estimate too" }).click();
  await ann.getByRole("button", { name: "5, Oak Shield" }).click();
  await expect(bob.getByText("1 of 3 played")).toBeVisible();
  await ann.getByRole("button", { name: "Only lead" }).click();
  await expect(bob.getByText("0 of 2 played")).toBeVisible();

  await ann.getByLabel("Task number").fill("ABC-42");
  await ann.getByLabel("Task number").press("Enter");
  await expect(bob.getByRole("heading", { name: "ABC-42" })).toBeVisible();

  await bob.getByRole("button", { name: "8, War Anvil" }).click();
  await expect(seat(ann, "Bob").getByRole("img", { name: "Card played" })).toBeVisible();
  await expect(seat(ann, "Bob").getByRole("img", { name: "Played 8" })).toHaveCount(0);
  await expect(bob.getByRole("button", { name: "Reveal cards" })).toBeHidden();

  await cid.getByRole("button", { name: "5, Oak Shield" }).click();
  await expect(ann.getByText("2 of 2 played")).toBeVisible();
  await ann.getByRole("button", { name: "Reveal cards" }).click();
  await expect(bob.getByText("Average 6.5")).toBeVisible();
  await expect(seat(bob, "Cid").getByRole("img", { name: "Played 5" })).toBeVisible();

  // Without full agreement the keeper may choose the final estimate, and change it.
  await expect(bob.getByRole("button", { name: "5, Oak Shield" })).toBeDisabled();
  await expect(ann.getByRole("button", { name: "Not sure, Clouded Orb" })).toBeDisabled();
  await ann.getByRole("button", { name: "8, War Anvil" }).click();
  await expect(bob.getByText("Final estimate 8")).toBeVisible();
  await ann.getByRole("button", { name: "5, Oak Shield" }).click();
  await expect(bob.getByText("Final estimate 5")).toBeVisible();
  await expect(bob.locator("#lair")).toContainText("Slain");
  await expect(bob.getByRole("button", { name: "Trophies 1" })).toBeVisible();

  await ann.getByRole("button", { name: "Next task" }).click();
  await expect(bob.getByText("0 of 2 played")).toBeVisible();
  await expect(ann.getByRole("button", { name: "5, Oak Shield" })).toBeHidden();
});

test("a monster survives a disagreement, a duel follows, and agreement slays it", async ({ browser, baseURL }) => {
  const ann = await visitor(browser, baseURL!);
  await sit(ann, "Ann", "Bramble");
  const bob = await visitor(browser, baseURL!, new URL(ann.url()).pathname);
  await sit(bob, "Bob", "Fizzwick");
  const cid = await visitor(browser, baseURL!, new URL(ann.url()).pathname);
  await sit(cid, "Cid", "Tick");
  await expect(bob.getByText("Something stirs")).toBeVisible();

  await cid.getByRole("button", { name: "1, Tallow Candle" }).click();
  await bob.getByRole("button", { name: "13, Dragon Eye" }).click();
  await expect(ann.getByText("2 of 2 played")).toBeVisible();
  await expect(ann.getByText("Something stirs")).toBeVisible();
  await ann.getByRole("button", { name: "Reveal cards" }).click();
  await expect(bob.locator("#arena-monster")).toBeVisible();
  await bob.keyboard.press("Escape");
  await expect(bob.locator("#arena-monster")).toBeHidden();
  await expect(bob.locator("#lair")).toContainText("Madam Undertow");
  await expect(ann.locator("#arena-monster")).toBeHidden(); // It ends by itself as well.

  await expect(bob.getByText("Cid says 1, Bob says 13. Hear them out.")).toBeVisible();
  await expect(seat(bob, "Cid")).toContainText("Lowest 1");
  await expect(seat(bob, "Bob")).toContainText("Highest 13");
  await expect(seat(bob, "Ann")).not.toContainText("est");
  await expect(bob.locator("#steps [aria-current]")).toHaveText("Discuss");
  await expect(ann.getByRole("button", { name: "Next task" })).toBeHidden(); // Not before there is an estimate.
  await expect(ann.getByRole("button", { name: "Skip without estimate" })).toBeVisible();
  await expect(ann.getByText("Or decide yourself")).toBeVisible();
  await expect(ann.locator("#host-actions .primary:visible")).toHaveText("Let them explain (1 min)");
  await ann.getByRole("button", { name: "Let them explain" }).click();
  await expect(bob.getByText("Cid, why 1?")).toBeVisible();
  await ann.getByRole("button", { name: "Next speaker" }).click();
  await expect(bob.getByText("Bob, why 13?")).toBeVisible();
  await expect(bob.getByRole("button", { name: "Finish" })).toBeHidden();
  await ann.getByRole("button", { name: "Finish" }).click();
  await expect(bob.locator("#duel")).toBeHidden();
  await expect(ann.locator("#host-actions .primary:visible")).toHaveText("Vote again");

  await ann.getByRole("button", { name: "Vote again" }).click();
  await expect(bob.getByText("0 of 2 played")).toBeVisible();
  for (const page of [cid, bob]) await page.getByRole("button", { name: "5, Oak Shield" }).click();
  await expect(ann.getByText("2 of 2 played")).toBeVisible();
  await ann.getByRole("button", { name: "Reveal cards" }).click();
  await expect(bob.getByText("The table agrees. Gorbo is slain.")).toBeVisible();
  await expect(ann.getByRole("button", { name: "Vote again" })).toBeHidden();
  await bob.getByRole("button", { name: "Trophies 1" }).click();
  await expect(bob.getByRole("dialog")).toContainText("1 slain, worth 5 points");
  await bob.getByRole("button", { name: "Back to the bar" }).click();

  await bob.getByRole("button", { name: "Battle cry" }).click();
  await expect(seat(ann, "Bob")).toContainText("Hold my wrench!");
  await cid.getByRole("button", { name: "Throw a tomato at the monster" }).click();
  await expect(ann.locator(".flying").first()).toBeVisible();
  await expect(ann.locator(".flying")).toHaveCount(0);
});

test("nothing covers the reactions while the team talks", async ({ browser, baseURL }) => {
  const ann = await visitor(browser, baseURL!);
  await sit(ann, "Ann", "Bramble");
  const bob = await visitor(browser, baseURL!, new URL(ann.url()).pathname);
  await sit(bob, "Bob", "Fizzwick");
  // Even a corner under another button counts, so compare the boxes instead of trying a click.
  const overlaps = (page: Page) =>
    page.evaluate(() => {
      const boxes = (selector: string) =>
        [...document.querySelectorAll(selector)].map((e) => e.getBoundingClientRect()).filter((box) => box.width > 0);
      const others = boxes("#host-actions button, #hand .card, .verdict");
      return boxes("[data-reaction]").filter((a) =>
        others.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
      ).length;
    });
  expect(await overlaps(ann)).toBe(0);
  await ann.getByRole("button", { name: "Animations on" }).click();
  await ann.getByRole("button", { name: "Estimate too" }).click();
  await ann.getByRole("button", { name: "3, Cellar Key" }).click();
  expect(await overlaps(ann)).toBe(0);
  await bob.getByRole("button", { name: "8, War Anvil" }).click();
  await expect(ann.getByText("2 of 2 played")).toBeVisible();
  await ann.getByRole("button", { name: "Reveal cards" }).click();
  await expect(ann.getByRole("button", { name: "Skip without estimate" })).toBeVisible();
  expect(await overlaps(ann)).toBe(0);
});

test("without animations the result appears at once", async ({ browser, baseURL }) => {
  const ann = await visitor(browser, baseURL!);
  await sit(ann, "Ann", "Bramble");
  await ann.getByRole("button", { name: "Animations on" }).click();
  await ann.getByRole("button", { name: "Sound off" }).click();
  await expect(ann.getByRole("button", { name: "Sound on" })).toBeVisible();
  const bob = await visitor(browser, baseURL!, new URL(ann.url()).pathname);
  await sit(bob, "Bob", "Fizzwick");
  await bob.getByRole("button", { name: "Not sure, Clouded Orb" }).click();
  await ann.getByRole("button", { name: "Reveal cards" }).click();
  await expect(ann.getByText("It slipped away in the fog")).toBeVisible();
  await expect(ann.locator("#arena-monster")).toBeHidden();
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
