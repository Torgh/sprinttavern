// Pure table rules: no Cloudflare APIs and no clock, so everything here can be
// tested by passing the current time in.

export const CARDS = ["1", "2", "3", "5", "8", "13", "?"] as const;
export type Card = (typeof CARDS)[number];

/** Keep in sync with public/heroes.js, which holds names and artwork. */
export const HEROES = [
  "badger", "goblin", "bard", "knight", "witch", "dwarf", "dragon", "owl",
  "fox", "orc", "frog", "cat", "golem", "ghost", "elf", "clock",
] as const;
export type Hero = (typeof HEROES)[number];

/** What a task turns out to be, by the number card closest to the average. Names and artwork: public/monsters.js. */
export const MONSTERS = {
  "1": "rat", "2": "slime", "3": "mimic", "5": "ogre", "8": "kraken", "13": "wyrm",
} as const;
type NumberCard = keyof typeof MONSTERS;
export type Monster = (typeof MONSTERS)[keyof typeof MONSTERS];

export const REACTIONS = ["mug", "die", "cry", "feast", "burp", "pound", "coin", "bottle", "tomato"] as const;
export type Reaction = (typeof REACTIONS)[number];
export const REACTION_COOLDOWN_MS = 800;

/** How long each side of a duel may speak. */
export const TURN_MS = 30_000;
export const MAX_TROPHIES = 100;

export const MAX_PLAYERS = 30;
export const MAX_TAG_LENGTH = 20;
export const MAX_TASK_LENGTH = 40;

export interface Timing {
  graceMs: number;
  idleMs: number;
}

export interface Player {
  id: string;
  /** Known only to the player's browser. Lets them reclaim the seat. */
  token: string;
  tag: string;
  hero: Hero;
  vote: Card | null;
  joinedAt: number;
  reactedAt: number | null;
  /** null while at least one connection is open. */
  disconnectedAt: number | null;
}

/** Settled at the reveal, so it does not change when somebody leaves afterwards. */
export interface Fight {
  /** null when nobody played a number. */
  monster: Monster | null;
  slain: boolean;
}

export interface Trophy {
  round: number;
  task: string;
  monster: Monster;
  estimate: number;
}

/** The lowest card speaks first, then the highest. */
export interface Duel {
  lowId: string;
  highId: string;
  startedAt: number;
}

export interface RoomState {
  code: string;
  hostId: string | null;
  /** Whether the keeper estimates too, or only leads. */
  keeperPlays: boolean;
  task: string;
  round: number;
  /** Counts the votes on the same task, starting from 1. */
  attempt: number;
  revealed: boolean;
  fight: Fight | null;
  /** The final estimate chosen by the keeper when the team did not agree. */
  decision: NumberCard | null;
  duel: Duel | null;
  /** Whether the lowest and the highest card have been called to explain themselves in this vote. */
  discussed: boolean;
  trophies: Trophy[];
  lastActionAt: number;
  players: Player[];
}

export interface Summary {
  average: number | null;
  low: number | null;
  high: number | null;
  consensus: boolean;
}

/** What one player is allowed to see. */
export interface RoomView {
  code: string;
  youId: string;
  hostId: string | null;
  keeperPlays: boolean;
  task: string;
  round: number;
  attempt: number;
  revealed: boolean;
  summary: Summary | null;
  fight: Fight | null;
  decision: NumberCard | null;
  /** Elapsed time instead of a timestamp: the players' clocks may be wrong. */
  duel: { lowId: string; highId: string; elapsedMs: number; turnMs: number } | null;
  discussed: boolean;
  trophies: Trophy[];
  players: {
    id: string;
    tag: string;
    hero: Hero;
    connected: boolean;
    voted: boolean;
    vote: Card | null;
  }[];
}

export class GameError extends Error {}

export function createRoom(code: string, now: number): RoomState {
  return {
    code,
    hostId: null,
    keeperPlays: false,
    task: "",
    round: 1,
    attempt: 1,
    revealed: false,
    fight: null,
    decision: null,
    duel: null,
    discussed: false,
    trophies: [],
    lastActionAt: now,
    players: [],
  };
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  // Drop control and invisible formatting characters, then collapse spaces.
  const cleaned = value.replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim();
  return [...cleaned].slice(0, maxLength).join("").trim();
}

export function join(
  state: RoomState,
  input: { tag: unknown; hero: unknown; token: unknown; newId: string },
  now: number,
): Player {
  const { token } = input;
  if (typeof token !== "string" || token.length < 16 || token.length > 64) {
    throw new GameError("Invalid player token.");
  }
  const tag = cleanText(input.tag, MAX_TAG_LENGTH);
  if (!tag) throw new GameError("Pick a tag first.");

  const existing = state.players.find((p) => p.token === token);
  const taken = state.players.some(
    (p) => p !== existing && p.tag.toLowerCase() === tag.toLowerCase(),
  );
  if (taken) throw new GameError("That tag is already taken at this table.");

  if (!HEROES.includes(input.hero as Hero)) throw new GameError("Pick a hero first.");
  const hero = input.hero as Hero;
  if (takenHeroes(state, existing).includes(hero)) {
    throw new GameError("Someone at this table already plays that hero. Pick another.");
  }

  // Reconnecting is not an action: an idle browser must not keep a table alive.
  if (existing) {
    existing.tag = tag;
    existing.hero = hero;
    existing.disconnectedAt = null;
    return existing;
  }

  if (state.players.length >= MAX_PLAYERS) throw new GameError("This table is full.");
  const player: Player = {
    id: input.newId,
    token,
    tag,
    hero,
    vote: null,
    joinedAt: now,
    reactedAt: null,
    disconnectedAt: null,
  };
  state.players.push(player);
  state.lastActionAt = now;
  ensureHost(state);
  return player;
}

/**
 * Heroes nobody else may pick. Each is unique until the whole cast is seated;
 * after that a larger team may repeat them.
 */
export function takenHeroes(state: RoomState, except?: Player): Hero[] {
  const taken = new Set(state.players.filter((p) => p !== except).map((p) => p.hero));
  return taken.size < HEROES.length ? [...taken] : [];
}

export function disconnect(state: RoomState, playerId: string, now: number): void {
  const player = state.players.find((p) => p.id === playerId);
  if (player) player.disconnectedAt ??= now;
}

export function leave(state: RoomState, playerId: string, now: number): void {
  state.players = state.players.filter((p) => p.id !== playerId);
  state.lastActionAt = now;
  ensureHost(state);
  ensureDuel(state);
}

export function vote(state: RoomState, playerId: string, card: unknown, now: number): void {
  const player = getPlayer(state, playerId);
  if (state.hostId === playerId && !state.keeperPlays) throw new GameError("You only lead. Join the estimate first.");
  if (state.revealed) throw new GameError("Cards are already revealed.");
  if (card !== null && !CARDS.includes(card as Card)) throw new GameError("Unknown card.");
  player.vote = card as Card | null;
  state.lastActionAt = now;
}

export function reveal(state: RoomState, playerId: string, now: number): void {
  requireHost(state, playerId);
  if (state.revealed) return;
  if (!state.players.some((p) => p.vote !== null)) {
    throw new GameError("Nobody has played a card yet.");
  }
  state.revealed = true;
  state.fight = settleFight(state);
  if (state.fight.slain && state.fight.monster) hangTrophy(state, state.fight.monster, summarize(state).low ?? 0);
  state.lastActionAt = now;
}

/** One trophy a round: a changed decision replaces the earlier one. */
function hangTrophy(state: RoomState, monster: Monster, estimate: number): void {
  const others = state.trophies.filter((t) => t.round !== state.round);
  state.trophies = [...others, { round: state.round, task: state.task, monster, estimate }].slice(-MAX_TROPHIES);
}

/** The keeper settles the estimate without full agreement. It can be changed until the next round. */
export function decide(state: RoomState, playerId: string, card: unknown, now: number): void {
  requireHost(state, playerId);
  if (!state.revealed) throw new GameError("Reveal the cards first.");
  if (state.fight?.slain && state.decision === null) throw new GameError("The team has already agreed.");
  if (typeof card !== "string" || !Object.hasOwn(MONSTERS, card)) throw new GameError("Pick a card with a number.");
  state.decision = card as NumberCard;
  state.fight = { monster: MONSTERS[state.decision], slain: true };
  state.duel = null;
  hangTrophy(state, MONSTERS[state.decision], Number(card));
  state.lastActionAt = now;
}

function settleFight(state: RoomState): Fight {
  const numbers = state.players.map((p) => p.vote).filter((v) => v !== null && v !== "?").map(Number);
  if (numbers.length === 0) return { monster: null, slain: false };
  const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
  let closest: NumberCard = "1";
  for (const card of CARDS) {
    // Halfway between two cards the bigger monster turns up.
    if (card !== "?" && Math.abs(Number(card) - mean) <= Math.abs(Number(closest) - mean)) closest = card;
  }
  return { monster: MONSTERS[closest], slain: summarize(state).consensus };
}

function clearTable(state: RoomState): void {
  state.revealed = false;
  state.fight = null;
  state.decision = null;
  state.duel = null;
  state.discussed = false;
  for (const player of state.players) player.vote = null;
}

/** Another vote on the same task, after the monster survived. */
export function playAgain(state: RoomState, playerId: string, now: number): void {
  requireHost(state, playerId);
  if (!state.revealed) return;
  if (state.fight?.slain) throw new GameError("That monster is already slain.");
  state.attempt += 1;
  clearTable(state);
  state.lastActionAt = now;
}

/** Calls the lowest and the highest card to explain themselves. */
export function startDuel(state: RoomState, playerId: string, now: number): void {
  requireHost(state, playerId);
  if (!state.revealed || state.duel) return;
  const { low, high } = summarize(state);
  if (low === null || high === null || low === high || state.fight?.slain) throw new GameError("There is nothing to duel about.");
  state.duel = { lowId: pickDuelist(state, low), highId: pickDuelist(state, high), startedAt: now };
  state.discussed = true;
  state.lastActionAt = now;
}

function pickDuelist(state: RoomState, value: number): string {
  const all = state.players.filter((p) => p.vote === String(value));
  const present = all.filter((p) => p.disconnectedAt === null);
  const from = present.length > 0 ? present : all;
  // Take turns between rounds, so it is not always the same person.
  return (from[(state.round + state.attempt) % from.length] as Player).id;
}

export function speaker(duel: Duel, now: number): "low" | "high" | null {
  const elapsed = now - duel.startedAt;
  return elapsed < TURN_MS ? "low" : elapsed < 2 * TURN_MS ? "high" : null;
}

/**
 * Moves the duel on from `from`, the speaker the keeper saw (null when time was up).
 * If the clock has already moved on, nothing happens, so nobody loses their turn.
 */
export function passTurn(state: RoomState, playerId: string, from: unknown, now: number): void {
  requireHost(state, playerId);
  if (!state.duel) return;
  const current = speaker(state.duel, now);
  if (current !== null && current !== from) return;
  if (current === "low") state.duel.startedAt = now - TURN_MS;
  else state.duel = null;
  state.lastActionAt = now;
}

/**
 * Returns false when the player reacts too quickly. A reaction is not play:
 * it does not keep a table alive.
 */
export function react(state: RoomState, playerId: string, reaction: unknown, now: number): reaction is Reaction {
  const player = getPlayer(state, playerId);
  if (!REACTIONS.includes(reaction as Reaction)) throw new GameError("Unknown reaction.");
  if (player.reactedAt !== null && now < player.reactedAt + REACTION_COOLDOWN_MS) return false;
  player.reactedAt = now;
  return true;
}

export function nextRound(state: RoomState, playerId: string, now: number): void {
  requireHost(state, playerId);
  state.round += 1;
  state.attempt = 1;
  state.task = "";
  clearTable(state);
  state.lastActionAt = now;
}

/** The keeper chooses whether to estimate or only to lead. */
export function setKeeperPlays(state: RoomState, playerId: string, plays: unknown, now: number): void {
  requireHost(state, playerId);
  if (typeof plays !== "boolean") throw new GameError("Invalid message.");
  state.keeperPlays = plays;
  // After the reveal the result stays as it was played.
  if (!plays && !state.revealed) getPlayer(state, playerId).vote = null;
  state.lastActionAt = now;
}

export function setTask(state: RoomState, playerId: string, task: unknown, now: number): void {
  requireHost(state, playerId);
  state.task = cleanText(task, MAX_TASK_LENGTH);
  // The keeper may name the task only after the fight.
  const trophy = state.trophies.find((t) => t.round === state.round);
  if (trophy) trophy.task = state.task;
  state.lastActionAt = now;
}

/** Applies time-based rules. Returns false when the room should be deleted. */
export function sweep(state: RoomState, timing: Timing, now: number): boolean {
  if (now >= state.lastActionAt + timing.idleMs) return false;

  const before = state.players.length;
  state.players = state.players.filter(
    (p) => p.disconnectedAt === null || now < p.disconnectedAt + timing.graceMs,
  );
  ensureHost(state);
  ensureDuel(state);

  if (state.players.length > 0) return true;
  // The last seat has just expired, or a new table was never joined.
  return before === 0 && now < state.lastActionAt + timing.graceMs;
}

/** The next moment at which sweep() could change something. */
export function nextDeadline(state: RoomState, timing: Timing): number {
  const deadlines = [state.lastActionAt + timing.idleMs];
  if (state.players.length === 0) deadlines.push(state.lastActionAt + timing.graceMs);
  for (const p of state.players) {
    if (p.disconnectedAt !== null) deadlines.push(p.disconnectedAt + timing.graceMs);
  }
  return Math.min(...deadlines);
}

export function summarize(state: RoomState): Summary {
  const votes = state.players.map((p) => p.vote).filter((v) => v !== null);
  const numbers = votes.filter((v) => v !== "?").map(Number);
  if (numbers.length === 0) return { average: null, low: null, high: null, consensus: false };
  const low = Math.min(...numbers);
  const high = Math.max(...numbers);
  const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
  return {
    average: Math.round(mean * 10) / 10,
    low,
    high,
    consensus: numbers.length > 1 && numbers.length === votes.length && low === high,
  };
}

export function viewFor(state: RoomState, playerId: string, now: number): RoomView {
  const { duel } = state;
  return {
    code: state.code,
    youId: playerId,
    hostId: state.hostId,
    keeperPlays: state.keeperPlays,
    task: state.task,
    round: state.round,
    attempt: state.attempt,
    revealed: state.revealed,
    summary: state.revealed ? summarize(state) : null,
    fight: state.revealed ? state.fight : null,
    decision: state.decision,
    duel: duel && { lowId: duel.lowId, highId: duel.highId, elapsedMs: now - duel.startedAt, turnMs: TURN_MS },
    discussed: state.discussed,
    trophies: state.trophies,
    players: state.players.map((p) => ({
      id: p.id,
      tag: p.tag,
      hero: p.hero,
      connected: p.disconnectedAt === null,
      voted: p.vote !== null,
      vote: state.revealed || p.id === playerId ? p.vote : null,
    })),
  };
}

function getPlayer(state: RoomState, playerId: string): Player {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new GameError("You are not seated at this table.");
  return player;
}

function requireHost(state: RoomState, playerId: string): void {
  getPlayer(state, playerId);
  if (state.hostId !== playerId) throw new GameError("Only the tavern keeper can do that.");
}

/** A duel needs both sides at the table. */
function ensureDuel(state: RoomState): void {
  const seated = (id: string) => state.players.some((p) => p.id === id);
  if (state.duel && !(seated(state.duel.lowId) && seated(state.duel.highId))) state.duel = null;
}

/** Keeps the current host while seated, otherwise promotes the longest-seated player. */
function ensureHost(state: RoomState): void {
  if (state.players.some((p) => p.id === state.hostId)) return;
  // A player who takes over goes on estimating, and keeps the card already played.
  if (state.hostId !== null) state.keeperPlays = true;
  const next = state.players.find((p) => p.disconnectedAt === null) ?? state.players[0];
  state.hostId = next?.id ?? null;
}
