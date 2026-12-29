import assert from "node:assert/strict";
import { test } from "node:test";
import * as game from "../src/game.ts";

const timing = { graceMs: 300_000, idleMs: 3_600_000 };
const token = (name: string) => name.padEnd(32, "x");

function table(...names: string[]) {
  const state = game.createRoom("ABC234", 0);
  names.forEach((name, i) => {
    const hero = game.HEROES[i % game.HEROES.length];
    game.join(state, { tag: name, hero, token: token(name), newId: name }, 0);
  });
  return state;
}

test("the first player becomes host", () => {
  assert.equal(table("ann", "bob").hostId, "ann");
});

test("rejects blank, duplicate and overlong tags", () => {
  const state = table("ann");
  const join = (tag: unknown) => game.join(state, { tag, hero: "owl", token: token("new"), newId: "new" }, 0);
  assert.throws(() => join("  \u200b "), /Pick a tag/);
  assert.throws(() => join("ANN"), /already taken/);
  assert.equal(join("b".repeat(50)).tag.length, game.MAX_TAG_LENGTH);
});

test("rejects players beyond the limit", () => {
  const state = table(...Array.from({ length: game.MAX_PLAYERS }, (_, i) => `p${i}`));
  assert.throws(() => game.join(state, { tag: "late", hero: "owl", token: token("late"), newId: "late" }, 0), /full/);
});

test("heroes are unique until the whole cast is seated", () => {
  const state = table("ann");
  const join = (name: string, hero: unknown) =>
    game.join(state, { tag: name, hero, token: token(name), newId: name }, 0);
  assert.throws(() => join("bob", undefined), /Pick a hero/);
  assert.throws(() => join("bob", "gandalf"), /Pick a hero/);
  assert.throws(() => join("bob", "badger"), /already plays/);
  join("ann", "badger"); // Keeping your own hero on reconnect is fine.
  assert.ok(game.HEROES.length >= 12);
  for (const hero of game.HEROES.slice(1)) join(hero, hero);
  assert.deepEqual(game.takenHeroes(state), []);
  assert.equal(join("bob", "badger").hero, "badger");
});

test("hides other votes until reveal, even from the host", () => {
  const state = table("ann", "bob");
  game.vote(state, "bob", "8", 1);
  const seen = () => game.viewFor(state, "ann").players.find((p) => p.id === "bob");
  assert.deepEqual([seen()?.voted, seen()?.vote], [true, null]);
  assert.equal(game.viewFor(state, "bob").players[1]?.vote, "8");
  assert.ok(!JSON.stringify(game.viewFor(state, "ann")).includes(token("bob")));
  game.reveal(state, "ann", 2);
  assert.equal(seen()?.vote, "8");
});

test("only the host controls the round, and revealed votes are locked", () => {
  const state = table("ann", "bob");
  assert.throws(() => game.reveal(state, "ann", 1), /Nobody/);
  game.vote(state, "bob", "5", 1);
  for (const act of [game.reveal, game.nextRound]) assert.throws(() => act(state, "bob", 1), /keeper/);
  assert.throws(() => game.setTask(state, "bob", "X-1", 1), /keeper/);
  assert.throws(() => game.vote(state, "bob", "4", 1), /Unknown card/);
  game.reveal(state, "ann", 2);
  assert.throws(() => game.vote(state, "bob", "3", 3), /already revealed/);
  game.nextRound(state, "ann", 4);
  assert.deepEqual([state.round, state.revealed, state.players[1]?.vote], [2, false, null]);
});

test("summary ignores the unsure card in the average but not in consensus", () => {
  const state = table("ann", "bob", "cat");
  game.vote(state, "ann", "5", 1);
  game.vote(state, "bob", "5", 1);
  assert.equal(game.summarize(state).consensus, true);
  game.vote(state, "cat", "?", 1);
  assert.deepEqual(game.summarize(state), { average: 5, low: 5, high: 5, consensus: false });
  game.vote(state, "cat", "8", 1);
  assert.deepEqual(game.summarize(state), { average: 6, low: 5, high: 8, consensus: false });
});

test("a host who returns within the grace period keeps the role and vote", () => {
  const state = table("ann", "bob");
  game.vote(state, "ann", "3", 0);
  game.disconnect(state, "ann", 1000);
  assert.equal(game.nextDeadline(state, timing), 1000 + timing.graceMs);
  assert.equal(game.sweep(state, timing, 1000 + timing.graceMs - 1), true);
  const back = game.join(state, { tag: "ann", hero: "badger", token: token("ann"), newId: "other" }, 2000);
  assert.deepEqual([back.id, back.vote, state.hostId, state.players.length], ["ann", "3", "ann", 2]);
});

test("after the grace period the role passes to a connected player", () => {
  const state = table("ann", "bob", "cat");
  game.disconnect(state, "ann", 0);
  game.disconnect(state, "bob", 1000);
  assert.equal(game.sweep(state, timing, timing.graceMs), true);
  assert.equal(state.hostId, "cat");
});

test("leaving hands over the role at once", () => {
  const state = table("ann", "bob");
  game.leave(state, "ann", 1);
  assert.equal(state.hostId, "bob");
});

test("the room closes when everyone is gone, never joined, or idle", () => {
  const gone = table("ann");
  game.disconnect(gone, "ann", 1000);
  assert.equal(game.sweep(gone, timing, 1000 + timing.graceMs), false);

  const empty = game.createRoom("ABC234", 0);
  assert.equal(game.sweep(empty, timing, timing.graceMs - 1), true);
  assert.equal(game.sweep(empty, timing, timing.graceMs), false);

  const idle = table("ann");
  assert.equal(game.sweep(idle, timing, timing.idleMs - 1), true);
  assert.equal(game.sweep(idle, timing, timing.idleMs), false);
});

test("reconnecting does not count as activity", () => {
  const state = table("ann");
  game.disconnect(state, "ann", 1000);
  game.join(state, { tag: "ann", hero: "badger", token: token("ann"), newId: "x" }, 2000);
  assert.equal(state.lastActionAt, 0);
});
