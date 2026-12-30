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
  const seen = () => game.viewFor(state, "ann", 0).players.find((p) => p.id === "bob");
  assert.deepEqual([seen()?.voted, seen()?.vote], [true, null]);
  assert.equal(game.viewFor(state, "bob", 0).players[1]?.vote, "8");
  assert.ok(!JSON.stringify(game.viewFor(state, "ann", 0)).includes(token("bob")));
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
  const state = table("kim", "ann", "bob", "cat");
  game.vote(state, "ann", "5", 1);
  game.vote(state, "bob", "5", 1);
  assert.equal(game.summarize(state).consensus, true);
  game.vote(state, "cat", "?", 1);
  assert.deepEqual(game.summarize(state), { average: 5, low: 5, high: 5, consensus: false });
  game.vote(state, "cat", "8", 1);
  assert.deepEqual(game.summarize(state), { average: 6, low: 5, high: 8, consensus: false });
});

test("a player who returns within the grace period keeps the vote", () => {
  const state = table("ann", "bob");
  game.vote(state, "bob", "3", 0);
  game.disconnect(state, "bob", 1000);
  const back = game.join(state, { tag: "bob", hero: "goblin", token: token("bob"), newId: "other" }, 2000);
  assert.deepEqual([back.id, back.vote], ["bob", "3"]);
});

test("the keeper chooses whether to estimate, and only the keeper controls it", () => {
  const state = table("ann", "bob");
  assert.equal(game.viewFor(state, "bob", 0).keeperPlays, false);
  assert.throws(() => game.vote(state, "ann", "5", 1), /only lead/);
  assert.throws(() => game.setKeeperPlays(state, "bob", true, 1), /keeper/);
  assert.throws(() => game.setKeeperPlays(state, "ann", "yes", 1), /Invalid/);
  game.setKeeperPlays(state, "ann", true, 1);
  game.vote(state, "ann", "5", 1);
  game.setKeeperPlays(state, "ann", false, 2); // Stepping back takes the card along.
  assert.equal(state.players[0]?.vote, null);
  game.setKeeperPlays(state, "ann", true, 3);
  game.vote(state, "ann", "5", 3);
  game.vote(state, "bob", "5", 3);
  game.reveal(state, "ann", 4);
  assert.equal(state.fight?.slain, true);
  game.setKeeperPlays(state, "ann", false, 5);
  assert.equal(state.players[0]?.vote, "5"); // The result is settled.
  game.nextRound(state, "ann", 6);
  assert.equal(state.keeperPlays, false);
});

test("a player who becomes the keeper keeps estimating", () => {
  const state = table("ann", "bob", "cat");
  game.vote(state, "bob", "5", 1);
  game.vote(state, "cat", "8", 1);
  game.leave(state, "ann", 2);
  assert.deepEqual([state.hostId, state.keeperPlays, state.players[0]?.vote], ["bob", true, "5"]);
  assert.throws(() => game.reveal(state, "cat", 3), /keeper/);
  game.reveal(state, "bob", 3);
  assert.equal(game.summarize(state).average, 6.5);
});

test("a host who returns within the grace period keeps the role", () => {
  const state = table("ann", "bob");
  game.disconnect(state, "ann", 1000);
  assert.equal(game.nextDeadline(state, timing), 1000 + timing.graceMs);
  assert.equal(game.sweep(state, timing, 1000 + timing.graceMs - 1), true);
  const back = game.join(state, { tag: "ann", hero: "badger", token: token("ann"), newId: "other" }, 2000);
  assert.deepEqual([back.id, state.hostId, state.players.length], ["ann", "ann", 2]);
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

/** The team plays in seat order, and the keeper reveals. */
function play(state: game.RoomState, ...cards: (game.Card | null)[]) {
  const team = state.players.filter((p) => p.id !== state.hostId);
  cards.forEach((card, i) => game.vote(state, team[i]!.id, card, 1));
  game.reveal(state, state.hostId!, 1);
  return state.fight;
}

test("the monster comes from the average, and only agreement slays it", () => {
  const fight = (...cards: game.Card[]) => play(table("kim", "ann", "bob", "cat"), ...cards);
  assert.deepEqual(fight("5", "5", "5"), { monster: "ogre", slain: true });
  assert.deepEqual(fight("5", "5", "?"), { monster: "ogre", slain: false });
  assert.deepEqual(fight("3", "5"), { monster: "ogre", slain: false }); // Halfway: the bigger one.
  assert.deepEqual(fight("1", "1", "2"), { monster: "rat", slain: false });
  assert.deepEqual(fight("13", "13", "8"), { monster: "wyrm", slain: false });
  assert.deepEqual(fight("?", "?"), { monster: null, slain: false });
  assert.deepEqual(fight("13"), { monster: "wyrm", slain: false }); // One card is not agreement.
});

test("before the reveal the monster gives nothing away", () => {
  const seen = (card: game.Card) => {
    const state = table("kim", "ann", "bob");
    game.vote(state, "bob", card, 1);
    return game.viewFor(state, "kim", 1);
  };
  assert.deepEqual(seen("1"), seen("13"));
  assert.equal(seen("13").fight, null);
});

test("a surviving monster can be fought again on the same task", () => {
  const state = table("kim", "ann", "bob");
  game.setTask(state, "kim", "ABC-1", 0);
  play(state, "3", "8");
  assert.throws(() => game.playAgain(state, "bob", 2), /keeper/);
  game.playAgain(state, "kim", 2);
  assert.deepEqual([state.round, state.attempt, state.task, state.revealed, state.fight], [1, 2, "ABC-1", false, null]);
  assert.equal(state.discussed, false);
  assert.ok(state.players.every((p) => p.vote === null));
  play(state, "5", "5");
  assert.throws(() => game.playAgain(state, "kim", 3), /already slain/);
  assert.deepEqual(state.trophies, [{ round: 1, task: "ABC-1", monster: "ogre", estimate: 5 }]);
  game.nextRound(state, "kim", 4);
  assert.deepEqual([state.round, state.attempt, state.fight, state.trophies.length], [2, 1, null, 1]);
});

test("a trophy follows a task named late, but not the next one, and the wall has a limit", () => {
  const state = table("kim", "ann", "bob");
  play(state, "2", "2");
  game.setTask(state, "kim", "ABC-1", 2);
  game.nextRound(state, "kim", 3);
  game.setTask(state, "kim", "ABC-2", 4);
  assert.equal(state.trophies[0]?.task, "ABC-1");
  for (let i = 0; i < game.MAX_TROPHIES; i++) {
    play(state, "2", "2");
    game.nextRound(state, "kim", 5);
  }
  assert.equal(state.trophies.length, game.MAX_TROPHIES);
  assert.equal(state.trophies[0]?.round, 2);
});

test("a duel gives the lowest and then the highest card a turn", () => {
  const state = table("kim", "ann", "bob", "cat");
  play(state, "5", "13", "1");
  assert.throws(() => game.startDuel(state, "bob", 0), /keeper/);
  game.startDuel(state, "kim", 1000);
  assert.deepEqual(state.duel, { lowId: "cat", highId: "bob", startedAt: 1000 });
  assert.equal(game.viewFor(state, "bob", 3000).duel?.elapsedMs, 2000);
  assert.equal(state.discussed, true);

  game.passTurn(state, "kim", "low", 5000);
  assert.equal(game.speaker(state.duel!, 5000), "high");
  game.passTurn(state, "kim", "low", 5100); // A late second click does not end the other turn.
  assert.equal(game.speaker(state.duel!, 5100), "high");
  assert.equal(game.speaker(state.duel!, 5000 + game.TURN_MS), null);
  game.passTurn(state, "kim", "high", 5000 + game.TURN_MS);
  assert.equal(state.duel, null);
});

test("a duel needs a difference, prefers those present and ends when a side leaves", () => {
  const same = table("kim", "ann", "bob");
  play(same, "5", "?");
  assert.throws(() => game.startDuel(same, "kim", 2), /nothing to duel/);

  const state = table("kim", "ann", "bob", "cat");
  play(state, "5", "8", "8");
  for (const [away, chosen] of [["bob", "cat"], ["cat", "bob"]] as const) {
    for (const p of state.players) p.disconnectedAt = p.id === away ? 1 : null;
    game.startDuel(state, "kim", 2);
    assert.equal(state.duel?.highId, chosen);
    if (away === "bob") state.duel = null;
  }
  game.leave(state, "bob", 3);
  assert.equal(state.duel, null);
});

test("reactions are limited and do not keep a table alive", () => {
  const state = table("kim", "ann");
  assert.throws(() => game.react(state, "kim", "dance", 1), /Unknown reaction/);
  assert.equal(game.react(state, "kim", "mug", 1000), true);
  assert.equal(game.react(state, "kim", "mug", 1000 + game.REACTION_COOLDOWN_MS - 1), false);
  assert.equal(game.react(state, "kim", "die", 1000 + game.REACTION_COOLDOWN_MS), true);
  assert.equal(state.lastActionAt, 0);
});

test("the keeper can settle a disagreement with a final estimate", () => {
  const state = table("kim", "ann", "bob");
  assert.throws(() => game.decide(state, "kim", "5", 1), /Reveal/);
  play(state, "3", "13");
  game.startDuel(state, "kim", 2);
  assert.throws(() => game.decide(state, "ann", "5", 2), /keeper/);
  for (const bad of ["?", "4", 5, null, "toString"]) assert.throws(() => game.decide(state, "kim", bad, 2), /number/);
  game.decide(state, "kim", "5", 3);
  assert.deepEqual([state.decision, state.fight, state.duel], ["5", { monster: "ogre", slain: true }, null]);
  assert.throws(() => game.startDuel(state, "kim", 3), /nothing to duel/);
  game.decide(state, "kim", "8", 4); // A change of mind replaces the trophy.
  assert.deepEqual(state.trophies, [{ round: 1, task: "", monster: "kraken", estimate: 8 }]);
  assert.equal(game.summarize(state).average, 8); // What the team played stays visible.
  assert.equal(game.viewFor(state, "ann", 4).decision, "8");
  game.nextRound(state, "kim", 5);
  assert.equal(state.decision, null);
  play(state, "2", "2");
  assert.throws(() => game.decide(state, "kim", "5", 6), /already agreed/);
});
