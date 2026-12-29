export { Room } from "./room.ts";

// No 0/O or 1/I/L, so codes survive being read out on a call.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LENGTH = 6;
const ROOM_PATH = new RegExp(`^/api/rooms/([${ALPHABET}]{${CODE_LENGTH}})/(ws|heroes)$`);

function randomCode(): string {
  const limit = 256 - (256 % ALPHABET.length);
  let code = "";
  while (code.length < CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
      if (byte < limit && code.length < CODE_LENGTH) code += ALPHABET[byte % ALPHABET.length];
    }
  }
  return code;
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/rooms") {
      if (request.method !== "POST") {
        return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
      }
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = randomCode();
        if (await env.ROOMS.getByName(code).create(code)) return Response.json({ code }, { status: 201 });
      }
      return new Response("Could not open a table", { status: 503 });
    }

    const match = ROOM_PATH.exec(pathname);
    if (match?.[1]) {
      if (match[2] === "heroes") {
        const taken = await env.ROOMS.getByName(match[1]).takenHeroes();
        if (!taken) return new Response("Table not found", { status: 404 });
        return Response.json({ taken }, { headers: { "Cache-Control": "no-store" } });
      }
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response("Expected a WebSocket", { status: 426 });
      }
      return env.ROOMS.getByName(match[1]).fetch(request);
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
