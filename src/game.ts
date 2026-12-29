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
  /** null while at least one connection is open. */
  disconnectedAt: number | null;
}

export interface RoomState {
  code: string;
  hostId: string | null;
  task: string;
  round: number;
  revealed: boolean;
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
  task: string;
  round: number;
  revealed: boolean;
  summary: Summary | null;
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
    task: "",
    round: 1,
    revealed: false,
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
}

export function vote(state: RoomState, playerId: string, card: unknown, now: number): void {
  const player = getPlayer(state, playerId);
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
  state.lastActionAt = now;
}

export function nextRound(state: RoomState, playerId: string, now: number): void {
  requireHost(state, playerId);
  state.round += 1;
  state.revealed = false;
  state.task = "";
  for (const player of state.players) player.vote = null;
  state.lastActionAt = now;
}

export function setTask(state: RoomState, playerId: string, task: unknown, now: number): void {
  requireHost(state, playerId);
  state.task = cleanText(task, MAX_TASK_LENGTH);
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

export function viewFor(state: RoomState, playerId: string): RoomView {
  return {
    code: state.code,
    youId: playerId,
    hostId: state.hostId,
    task: state.task,
    round: state.round,
    revealed: state.revealed,
    summary: state.revealed ? summarize(state) : null,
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

/** Keeps the current host while seated, otherwise promotes the longest-seated player. */
function ensureHost(state: RoomState): void {
  if (state.players.some((p) => p.id === state.hostId)) return;
  const next = state.players.find((p) => p.disconnectedAt === null) ?? state.players[0];
  state.hostId = next?.id ?? null;
}
