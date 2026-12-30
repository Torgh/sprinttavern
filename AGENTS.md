# Notes for coding agents

- `src/game.ts` holds all the rules and stays pure: no Cloudflare APIs, no clock, the time is passed in. Test rules there.
- `src/room.ts` is the only place with WebSockets, storage and alarms.
- A card may reach other players only after the reveal. `viewFor()` in `src/game.ts` decides what each player sees.
- Nothing about the monster may depend on the cards before the reveal. `public/fight.js` only plays back what the server decided.
- `public/` is served as it is, with no build step and no dependencies. Text from players goes in with `textContent`, never as markup.
- Heroes, cards and monsters are listed twice, for the server and for the browser. `test/assets.test.ts` fails when the lists differ.
- Everything is in English. Names and artwork must be original.
- Before you finish: `npm run check`, and `npm run test:e2e` when the interface changed.
