const PING_MS = 25_000;
const SILENCE_MS = 60_000;
const FINAL_CODES = new Set([4004, 4010, 4011]);

/** A WebSocket that rejoins the table after network drops. */
export class Connection {
  #ws = null;
  #retry = 0;
  #retryTimer = 0;
  #pingTimer = 0;
  #lastHeard = 0;
  #stopped = false;
  #everOpened = false;

  constructor(code, join, handlers) {
    this.url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/rooms/${code}/ws`;
    this.join = join;
    this.handlers = handlers;
    this.#open();
  }

  send(message) {
    if (this.#ws?.readyState !== WebSocket.OPEN) return false;
    this.#ws.send(JSON.stringify(message));
    return true;
  }

  stop() {
    this.#stopped = true;
    clearTimeout(this.#retryTimer);
    clearInterval(this.#pingTimer);
    this.#ws?.close();
  }

  #open() {
    const ws = new WebSocket(this.url);
    this.#ws = ws;
    ws.onopen = () => {
      this.#everOpened = true;
      this.#lastHeard = Date.now();
      this.send({ type: "join", ...this.join });
      this.#pingTimer = setInterval(() => {
        // A sleeping laptop or dropped VPN can leave a socket that never closes.
        if (Date.now() - this.#lastHeard > SILENCE_MS + PING_MS) this.#lost(ws);
        else ws.send("ping");
      }, PING_MS);
    };
    ws.onmessage = ({ data }) => {
      if (this.#ws !== ws) return;
      this.#lastHeard = Date.now();
      if (data === "pong") return;
      const message = JSON.parse(data);
      if (message.type === "state") {
        this.#retry = 0;
        this.handlers.onState(message.state);
      } else if (message.type === "reaction") {
        this.handlers.onReaction(message);
      } else if (message.type === "error") {
        this.handlers.onError(message.message);
      }
    };
    ws.onclose = ({ code }) => {
      if (FINAL_CODES.has(code) && this.#ws === ws && !this.#stopped) {
        this.stop();
        this.handlers.onClosed(code);
      } else {
        this.#lost(ws);
      }
    };
  }

  #lost(ws) {
    if (this.#ws !== ws || this.#stopped) return;
    this.#ws = null;
    clearInterval(this.#pingTimer);
    ws.close();
    this.#retry += 1;
    this.handlers.onReconnecting({ blocked: !this.#everOpened && this.#retry >= 3 });
    const delay = Math.min(1000 * 2 ** (this.#retry - 1), 15_000) * (0.75 + Math.random() / 2);
    this.#retryTimer = setTimeout(() => this.#open(), delay);
  }
}
