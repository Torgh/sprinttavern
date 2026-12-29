// The browser and the server each keep a list of heroes and cards. These tests keep them in step.
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { CARDS as shownCards } from "../public/cards.js";
import { HEROES as shownHeroes } from "../public/heroes.js";
import { CARDS, HEROES } from "../src/game.ts";

test("the interface shows exactly the heroes the server accepts", () => {
  assert.deepEqual(shownHeroes.map((hero) => hero.id), [...HEROES]);
});

test("every hero has a portrait, and every portrait a hero", () => {
  const dir = new URL("../public/heroes/", import.meta.url);
  for (const id of HEROES) assert.ok(existsSync(new URL(`${id}.svg`, dir)), id);
  assert.equal(readdirSync(dir).length, HEROES.length);
});

test("the hand holds exactly the cards the server accepts", () => {
  assert.deepEqual(shownCards.map((card) => card.value), [...CARDS]);
});
