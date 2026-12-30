import { DurableObject } from "cloudflare:workers";
import * as game from "./game.ts";

/** Close codes the browser client understands. */
const CLOSE_NOT_FOUND = 4004;
const CLOSE_EXPIRED = 4010;
const CLOSE_LEFT = 4011;

const MAX_MESSAGE_LENGTH = 1024;
const MAX_SOCKETS = game.MAX_PLAYERS * 3;
const CHECK_INTERVAL_MS = 60_000;
/** Clients ping every 25 s, but browsers may throttle background tabs to one timer a minute. */
const STALE_SOCKET_MS = 150_000;

interface Attachment {
  playerId: string | null;
  connectedAt: number;
}

export class Room extends DurableObject<Env> {
  private state: game.RoomState | null = null;
  private readonly timing: game.Timing;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.timing = { graceMs: Number(env.GRACE_MS), idleMs: Number(env.IDLE_MS) };
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => {
      this.state = (await ctx.storage.get<game.RoomState>("room")) ?? null;
      // After a restart (a deploy, for example) sockets vanish without a close event.
      this.markMissingPlayers();
    });
  }

  /** Returns false when the code is already in use. */
  async create(code: string): Promise<boolean> {
    if (this.state) return false;
    this.state = game.createRoom(code, Date.now());
    await this.save();
    return true;
  }

  /** Returns null when there is no such table. */
  takenHeroes(): game.Hero[] | null {
    return this.state ? game.takenHeroes(this.state) : null;
  }

  override async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();

    // Browsers hide the HTTP status of a failed upgrade, so accept and close with a reason.
    if (!this.state) {
      server.accept();
      server.close(CLOSE_NOT_FOUND, "Table not found");
      return new Response(null, { status: 101, webSocket: client });
    }
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) {
      return new Response("Too many connections", { status: 429 });
    }

    this.ctx.acceptWebSocket(server);
    attach(server, { playerId: null, connectedAt: Date.now() });
    await this.schedule();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const state = this.state;
    if (!state) return ws.close(CLOSE_NOT_FOUND, "Table not found");

    try {
      const message = parse(raw);
      const now = Date.now();

      if (message.type === "join") {
        if (playerOf(ws)) throw new game.GameError("You are already seated.");
        const player = game.join(
          state,
          { tag: message.tag, hero: message.hero, token: message.token, newId: crypto.randomUUID() },
          now,
        );
        attach(ws, { playerId: player.id, connectedAt: now });
      } else {
        const playerId = playerOf(ws);
        if (!playerId) throw new game.GameError("Join the table first.");
        switch (message.type) {
          case "vote":
            game.vote(state, playerId, message.card, now);
            break;
          case "reveal":
            game.reveal(state, playerId, now);
            break;
          case "next":
            game.nextRound(state, playerId, now);
            break;
          case "decide":
            game.decide(state, playerId, message.card, now);
            break;
          case "again":
            game.playAgain(state, playerId, now);
            break;
          case "duel":
            game.startDuel(state, playerId, now);
            break;
          case "pass":
            game.passTurn(state, playerId, message.from, now);
            break;
          case "react": {
            const { reaction } = message;
            if (!game.react(state, playerId, reaction, now)) return;
            // Passing things: they are shown once and never stored.
            const roll = reaction === "die" ? 1 + Math.floor(Math.random() * 20) : null;
            this.sendToSeated({ type: "reaction", playerId, reaction, roll });
            return;
          }
          case "keeper-plays":
            game.setKeeperPlays(state, playerId, message.plays, now);
            break;
          case "task":
            game.setTask(state, playerId, message.task, now);
            break;
          case "leave":
            game.leave(state, playerId, now);
            for (const socket of this.ctx.getWebSockets()) {
              if (playerOf(socket) !== playerId) continue;
              attach(socket, { playerId: null, connectedAt: now });
              socket.close(CLOSE_LEFT, "Left the table");
            }
            if (state.players.length === 0) return await this.destroy();
            break;
          default:
            throw new game.GameError("Unknown message.");
        }
      }
    } catch (error) {
      if (!(error instanceof game.GameError)) throw error;
      send(ws, { type: "error", message: error.message });
      return;
    }

    await this.save();
    this.broadcast();
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.dropSocket(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.dropSocket(ws);
  }

  override async alarm(): Promise<void> {
    const state = this.state;
    if (!state) return;
    const now = Date.now();
    const before = JSON.stringify(state);

    // A dropped VPN often leaves a socket that looks open, so rely on missing pings.
    for (const ws of this.ctx.getWebSockets()) {
      const { connectedAt } = attachmentOf(ws);
      const lastPing = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
      if (now - Math.max(lastPing, connectedAt) >= STALE_SOCKET_MS) {
        attach(ws, { playerId: null, connectedAt });
        ws.close(1001, "Connection timed out");
      }
    }
    this.markMissingPlayers();

    if (!game.sweep(state, this.timing, now)) return await this.destroy();
    await this.save();
    if (JSON.stringify(state) !== before) this.broadcast();
  }

  private markMissingPlayers(): void {
    if (!this.state) return;
    const live = new Set(this.ctx.getWebSockets().map(playerOf));
    for (const player of this.state.players) {
      if (!live.has(player.id)) game.disconnect(this.state, player.id, Date.now());
    }
  }

  private async dropSocket(ws: WebSocket): Promise<void> {
    const playerId = playerOf(ws);
    if (!this.state || !playerId) return;
    const stillHere = this.ctx
      .getWebSockets()
      .some((other) => other !== ws && other.readyState === WebSocket.OPEN && playerOf(other) === playerId);
    if (stillHere) return;
    game.disconnect(this.state, playerId, Date.now());
    await this.save();
    this.broadcast();
  }

  private async save(): Promise<void> {
    await this.ctx.storage.put("room", this.state);
    await this.schedule();
  }

  private async schedule(): Promise<void> {
    if (!this.state) return;
    let at = game.nextDeadline(this.state, this.timing);
    if (this.ctx.getWebSockets().length > 0) at = Math.min(at, Date.now() + CHECK_INTERVAL_MS);
    await this.ctx.storage.setAlarm(at);
  }

  private async destroy(): Promise<void> {
    this.state = null;
    for (const ws of this.ctx.getWebSockets()) ws.close(CLOSE_EXPIRED, "Table closed");
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  private broadcast(): void {
    if (!this.state) return;
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const playerId = playerOf(ws);
      if (playerId) send(ws, { type: "state", state: game.viewFor(this.state, playerId, now) });
    }
  }

  private sendToSeated(message: unknown): void {
    for (const ws of this.ctx.getWebSockets()) if (playerOf(ws)) send(ws, message);
  }
}

function parse(raw: string | ArrayBuffer): Record<string, unknown> {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_LENGTH) {
    throw new game.GameError("Invalid message.");
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new game.GameError("Invalid message.");
  }
  if (typeof value !== "object" || value === null) throw new game.GameError("Invalid message.");
  return value as Record<string, unknown>;
}

function attach(ws: WebSocket, attachment: Attachment): void {
  ws.serializeAttachment(attachment);
}

function attachmentOf(ws: WebSocket): Attachment {
  return ws.deserializeAttachment() as Attachment;
}

function playerOf(ws: WebSocket): string | null {
  return attachmentOf(ws).playerId;
}

function send(ws: WebSocket, message: unknown): void {
  try {
    ws.send(JSON.stringify(message));
  } catch {
    // The socket is closing; its close handler updates the player.
  }
}
