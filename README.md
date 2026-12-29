# Sprint Tavern

> **Work in progress.** This project is in early development. It is not ready for use yet, and everything may change.

Sprint Tavern is planning poker with the feel of a fantasy card game. Teams gather at a table, throw their estimates face down, and reveal them together. It is built for distributed teams who find regular planning poker dull.

## Planned first version

- Open a table and invite the team with a link. No accounts, just a tag.
- Play cards face down: 1, 2, 3, 5, 8, 13 or "not sure".
- Reveal all cards at once and see the average and the spread.
- Tables clean up after themselves:
  - a disconnected player keeps their seat for 5 minutes, then the host role moves on
  - an abandoned table is deleted after 5 minutes
  - a table with no activity for 1 hour is deleted with all its data

Later ideas: tasks as bosses, heroes, emotes, and duels when estimates are far apart.

## Technology

The app targets Cloudflare Workers, with one Durable Object per table and WebSockets for live play.

## Privacy

Use task numbers only. Do not enter task descriptions or other confidential information.

## Artwork

All names and artwork are original. This project is not affiliated with any commercial card game.
