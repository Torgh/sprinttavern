// Runs the real Worker in the local Cloudflare runtime, with short timeouts.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { unstable_startWorker } from "wrangler";

const GRACE_MS = 1500;
const IDLE_MS = 5000;
let worker: Awaited<ReturnType<typeof unstable_startWorker>>;
let base: URL;

before(async () => {
  worker = await unstable_startWorker({
    config: "wrangler.jsonc",
    bindings: {
      GRACE_MS: { type: "plain_text", value: String(GRACE_MS) },
      IDLE_MS: { type: "plain_text", value: String(IDLE_MS) },
    },
    dev: { server: { port: 0 }, inspector: false, persist: false, watch: false, logLevel: "error" },
  });
  base = await worker.url;
});
after(() => worker?.dispose());

async function openTable(): Promise<string> {
  const response = await fetch(new URL("/api/rooms", base), { method: "POST" });
  assert.equal(response.status, 201);
  return ((await response.json()) as { code: string }).code;
}

class Client {
  state: any = null;
  errors: string[] = [];
  reactions: any[] = [];
  closeCode: number | null = null;
  private ws: WebSocket;

  constructor(code: string, tag: string, hero = tag === "ann" ? "badger" : "witch") {
    const url = new URL(`/api/rooms/${code}/ws`, base);
    url.protocol = "ws:";
    this.ws = new WebSocket(url);
    this.ws.onopen = () => this.send({ type: "join", tag, hero, token: tag.padEnd(32, "x") });
    this.ws.onclose = (event) => (this.closeCode = event.code);
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === "state") this.state = message.state;
      else if (message.type === "reaction") this.reactions.push(message);
      else this.errors.push(message.message);
    };
  }
  send(message: unknown) {
    this.ws.send(JSON.stringify(message));
  }
  close() {
    this.ws.close();
  }
}

async function until(check: () => unknown, label: string, timeout = 8000) {
  const end = Date.now() + timeout;
  while (!check()) {
    if (Date.now() > end) assert.fail(`Timed out waiting for: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

test("a full round, with votes hidden until reveal", async () => {
  const code = await openTable();
  const ann = new Client(code, "ann");
  await until(() => ann.state, "ann seated");
  const bob = new Client(code, "bob");
  await until(() => ann.state.players.length === 2 && bob.state, "bob seated");
  const cat = new Client(code, "cat", "cat");
  await until(() => cat.state, "cat seated");

  bob.send({ type: "vote", card: "8" });
  await until(() => ann.state.players[1].voted, "ann sees that bob voted");
  assert.equal(ann.state.players[1].vote, null);
  bob.send({ type: "reveal" });
  await until(() => bob.errors.length, "bob is refused");

  ann.send({ type: "vote", card: "5" });
  await until(() => ann.errors.length, "the keeper only leads at first");
  ann.send({ type: "keeper-plays", plays: true });
  await until(() => bob.state.keeperPlays, "the keeper joins in");
  ann.send({ type: "keeper-plays", plays: false });
  await until(() => !bob.state.keeperPlays, "the keeper steps back");
  cat.send({ type: "vote", card: "5" });
  await until(() => ann.state.players[2].voted, "cat voted");
  ann.send({ type: "reveal" });
  await until(() => bob.state.revealed, "reveal");
  assert.equal(bob.state.summary.average, 6.5);

  ann.send({ type: "decide", card: "8" });
  await until(() => bob.state.decision === "8", "the keeper decides");
  assert.equal(bob.state.trophies[0].estimate, 8);

  ann.send({ type: "next" });
  ann.send({ type: "task", task: "ABC-2" });
  await until(() => bob.state.task === "ABC-2", "next task");
  assert.equal(bob.state.players.some((p: any) => p.voted), false);

  ann.send({ type: "leave" });
  await until(() => ann.closeCode === 4011, "ann left");
  await until(() => bob.state.hostId === bob.state.youId, "bob is host");
  bob.send({ type: "leave" });
  cat.send({ type: "leave" });
  await until(() => bob.closeCode !== null && cat.closeCode !== null, "bob and cat left");

  const late = new Client(code, "late");
  await until(() => late.closeCode === 4004, "the table is gone");
});

test("a duel, a second fight, a trophy and reactions", async () => {
  const code = await openTable();
  const ann = new Client(code, "ann");
  await until(() => ann.state, "ann seated");
  const bob = new Client(code, "bob");
  await until(() => bob.state, "bob seated");
  const cat = new Client(code, "cat", "cat");
  await until(() => cat.state, "cat seated");
  const allPlayed = () => ann.state.players.filter((p: any) => p.voted).length === 2;
  cat.send({ type: "vote", card: "1" });
  bob.send({ type: "vote", card: "13" });
  await until(allPlayed, "both played");
  ann.send({ type: "reveal" });
  ann.send({ type: "duel" });
  await until(() => bob.state.duel, "duel");
  assert.equal(bob.state.duel.highId, bob.state.youId);
  ann.send({ type: "pass", from: "low" });
  await until(() => bob.state.duel.elapsedMs >= bob.state.duel.turnMs, "bob speaks");
  ann.send({ type: "again" });
  await until(() => bob.state.attempt === 2, "second fight");
  assert.equal(bob.state.duel, null);
  cat.send({ type: "vote", card: "8" });
  bob.send({ type: "vote", card: "8" });
  await until(allPlayed, "both played again");
  ann.send({ type: "reveal" });
  await until(() => bob.state.trophies.length === 1, "trophy");
  assert.equal(bob.state.trophies[0].monster, "kraken");

  bob.send({ type: "react", reaction: "die" });
  bob.send({ type: "react", reaction: "mug" });
  await until(() => ann.reactions.length, "ann sees the die");
  const { playerId, reaction, roll } = ann.reactions[0];
  assert.deepEqual([playerId, reaction], [bob.state.youId, "die"]);
  assert.ok(roll >= 1 && roll <= 20);
  bob.send({ type: "react", reaction: "dance" });
  await until(() => bob.errors.length === 1, "unknown reaction");
  assert.equal(ann.reactions.length, 1); // The mug came too soon after the die.
  cat.close();
  ann.close();
  bob.close();
});

test("a hero can be played by one person at a time", async () => {
  const code = await openTable();
  const taken = async () => (await (await fetch(new URL(`/api/rooms/${code}/heroes`, base))).json() as any).taken;
  assert.deepEqual(await taken(), []);
  const ann = new Client(code, "ann", "owl");
  await until(() => ann.state, "seated");
  assert.equal(ann.state.players[0].hero, "owl");
  assert.deepEqual(await taken(), ["owl"]);
  const bob = new Client(code, "bob", "owl");
  await until(() => bob.errors.length, "bob is refused");
  bob.send({ type: "join", tag: "bob", hero: "fox", token: "b".repeat(32) });
  await until(() => bob.state, "bob picks another");
  ann.close();
  bob.close();
});

test("malformed messages are refused without breaking the table", async () => {
  const code = await openTable();
  const ann = new Client(code, "ann");
  await until(() => ann.state, "seated");
  for (const bad of [null, [], { type: "nope" }, { type: "vote", card: { a: 1 } }, "x".repeat(2000)]) ann.send(bad);
  await until(() => ann.errors.length === 5, "five errors");
  ann.send({ type: "task", task: "ABC-1" });
  await until(() => ann.state.task === "ABC-1", "still playable");
  ann.close();
});

test("a refresh keeps the seat, and a missing host is replaced", async () => {
  const code = await openTable();
  const ann = new Client(code, "ann");
  await until(() => ann.state, "ann seated");
  const bob = new Client(code, "bob");
  await until(() => bob.state, "bob seated");

  ann.close();
  await until(() => bob.state.players[0].connected === false, "ann away");
  const again = new Client(code, "ann");
  await until(() => again.state, "ann back");
  assert.equal(again.state.youId, ann.state.youId);
  assert.equal(again.state.hostId, again.state.youId);

  again.close();
  await until(() => bob.state.hostId === bob.state.youId, "bob promoted by the alarm");
  assert.equal(bob.state.players.length, 1);
  bob.close();
});

test("an idle table is closed", async () => {
  const code = await openTable();
  const ann = new Client(code, "ann");
  await until(() => ann.state, "seated");
  await until(() => ann.closeCode === 4010, "closed for inactivity", IDLE_MS + 15_000);
});

test("routing", async () => {
  assert.equal((await fetch(new URL("/api/rooms", base))).status, 405);
  assert.equal((await fetch(new URL("/api/nope", base))).status, 404);
  assert.equal((await fetch(new URL("/api/rooms/ABC234/heroes", base))).status, 404);
  assert.equal((await fetch(new URL("/api/rooms/ABC234/ws", base))).status, 426);
  const page = await fetch(new URL("/t/ABC234", base), { headers: { "Sec-Fetch-Mode": "navigate" } });
  assert.match(await page.text(), /Sprint Tavern/);
  assert.match(page.headers.get("content-security-policy") ?? "", /default-src 'none'/);
});
