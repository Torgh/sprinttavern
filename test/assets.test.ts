// The browser and the server each keep a list of heroes and cards. These tests keep them in step.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CARDS as shownCards } from "../public/cards.js";
import { HEROES as shownHeroes } from "../public/heroes.js";
import { flipOrder, spreadOf } from "../public/fight.js";
import { MONSTERS as shownMonsters } from "../public/monsters.js";
import { SOUND_FILES } from "../public/sound.js";
import { CARDS, HEROES, MONSTERS, REACTIONS } from "../src/game.ts";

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

test("every monster has a name and artwork, and matches its card on the server", () => {
  assert.deepEqual(shownMonsters.map(({ card, id }) => [card, id]).sort(), Object.entries(MONSTERS).sort());
  const files = readdirSync(new URL("../public/monsters/", import.meta.url));
  assert.deepEqual(files.sort(), [...Object.values(MONSTERS), "shadow"].map((id) => `${id}.svg`).sort());
});

test("cards turn from low to high, with the two extremes last", () => {
  const players = ["13", "5", "?", null, "1", "8"].map((vote, i) => ({ id: String(i), vote }));
  const order = flipOrder(players, { low: 1, high: 13 });
  assert.deepEqual(order, ["2", "1", "5", "4", "0"]);
  assert.deepEqual(flipOrder(players.slice(1, 3), { low: 5, high: 5 }), ["2", "1"]);
});

test("the spread is counted in cards, not in points", () => {
  assert.equal(spreadOf({ low: 1, high: 3 }), 2);
  assert.equal(spreadOf({ low: 8, high: 13 }), 1);
  assert.equal(spreadOf({ low: null, high: null }), 0);
});

test("every sound has a recording and a credit, and every monster a voice", () => {
  const dir = new URL("../public/sounds/", import.meta.url);
  const files = readdirSync(dir).filter((file) => file.endsWith(".mp3"));
  assert.deepEqual(files.sort(), SOUND_FILES.map((name) => `${name}.mp3`).sort());
  for (const id of Object.values(MONSTERS)) assert.ok(SOUND_FILES.includes(id), id);
  const credits = readFileSync(new URL("CREDITS.txt", dir), "utf8");
  for (const name of SOUND_FILES) {
    assert.ok(credits.includes(name) || credits.includes(`${name.replace(/-\d+$/, "")}-*`), name);
  }
});

test("every reaction has a button, a drawing and a sound", () => {
  const page = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.deepEqual([...page.matchAll(/data-reaction="(\w+)"/g)].map((match) => match[1]), [...REACTIONS]);
  for (const id of REACTIONS) {
    assert.ok(existsSync(new URL(`../public/emotes/${id}.svg`, import.meta.url)), id);
    assert.ok(SOUND_FILES.includes(id) || SOUND_FILES.includes(`${id}-1`), id);
  }
});

test("no drawing repeats an attribute, which would stop browsers from showing it", () => {
  for (const dir of ["heroes", "monsters", "emotes", "scene"]) {
    const base = new URL(`../public/${dir}/`, import.meta.url);
    for (const file of readdirSync(base)) {
      for (const [tag] of readFileSync(new URL(file, base), "utf8").matchAll(/<\w[^>]*>/g)) {
        const names = [...tag.matchAll(/\s([\w:-]+)=/g)].map((match) => match[1]);
        assert.equal(new Set(names).size, names.length, `${file}: ${tag}`);
      }
    }
  }
});
