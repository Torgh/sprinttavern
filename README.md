<h1><img src="public/favicon.svg" alt="" width="44" height="44" align="top"> Sprint Tavern <a href="https://github.com/sponsors/Torgh"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/sponsor-dark.svg"><img src="docs/sponsor.svg" alt="Sponsor Sprint Tavern" width="96" height="28" align="right"></picture></a></h1>

> [!WARNING]
> **Work in progress.** Sprint Tavern is in early development and has not been released. It runs on your own computer; a public server does not exist yet, and everything may still change.

**Planning poker that your team looks forward to.** Pick a hero, take a seat at the bar and throw your estimate face down. When everyone has played, the keeper turns the cards, and the lowest and the highest get to explain themselves.

[Quick start](#quick-start) · [How a round goes](#how-a-round-goes) · [On your phone](#on-your-phone) · [Host it yourself](#host-it-yourself) · [**Manual (wiki)**](https://github.com/Torgh/sprinttavern/wiki)

<img src="docs/screenshot.png" alt="Twelve heroes sit behind two bar counters with their cards turned over. The average is 6.5, and the lowest and the highest card glow">

Free and open source, made for teams spread around the world. No accounts: a tag and a link are enough.

## Why Sprint Tavern

- **Nobody is anchored.** Cards lie face down until the keeper reveals them. The server does not send your card to anyone before that, not even to the keeper.
- **It points at the conversation.** The average is there, but the lowest and the highest card glow, with their names next to it.
- **Everyone is someone.** Sixteen tavern regulars, from a badger brewkeeper to a clockwork that is wrong by a week. Each can be played by one person at a time until all are taken.
- **It fits the team.** Six people share one counter, twelve sit at two, and there is room for thirty.
- **It survives a bad connection.** A dropped VPN or a refresh does not cost you your seat, your card or the keeper's role.
- **It cleans up after itself.** A table disappears a few minutes after everyone leaves, or after an hour without play.
- **It stays out of the way.** Animations are short and can be switched off, and it starts without them if your system asks for less motion.

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/heroes.png" alt="Choosing a hero: sixteen portraits, the ones already at the table greyed out, and the picked one large in an arch"></td>
    <td width="50%" valign="top"><img src="docs/playing.png" alt="Six heroes behind the bar, five cards face down and one still missing"></td>
  </tr>
  <tr>
    <td align="center"><em>Who walks in?</em></td>
    <td align="center"><em>Still waiting for one card</em></td>
  </tr>
</table>

## Quick start

You need [Node.js](https://nodejs.org) 22.19 or newer.

```bash
git clone https://github.com/Torgh/sprinttavern.git
cd sprinttavern
npm install
npm run dev          # http://localhost:8787, only on this computer
```

Open http://localhost:8787, pick a hero and open a table. To try it alone, open the invite link in a few more tabs: each tab is another player.

## How a round goes

1. The first person at a table is its **keeper**. They share the invite link and type the task number on the sign.
2. Everyone throws a card: 1, 2, 3, 5, 8, 13, or **?** when they are not sure. You can change it or take it back until the reveal.
3. The keeper reveals the cards. A 13 shakes the whole tavern.
4. Talk about the difference, then the keeper starts the next round.

If the keeper leaves, the role passes to whoever has been there the longest. The details: [Playing a round](https://github.com/Torgh/sprinttavern/wiki/Playing-a-round).

## On your phone

The same link works in the browser on a phone. Three heroes sit at each counter, and your hand stays below them.

![Sprint Tavern on the phone: choosing a hero, a round in play and the cards revealed](docs/phone.png)

## Host it yourself

Sprint Tavern is written for [Cloudflare Workers](https://developers.cloudflare.com/workers/), with one [Durable Object](https://developers.cloudflare.com/durable-objects/) per table. That needs no server of your own and no VPN: players only need to reach one address over HTTPS and WebSockets.

It has not been deployed there yet. [Hosting](https://github.com/Torgh/sprinttavern/wiki/Hosting) explains the settings, and [Company networks](https://github.com/Torgh/sprinttavern/wiki/Company-networks) what to check first when your team is behind a proxy.

## Manual

| | |
|---|---|
| **Playing** | [Playing a round](https://github.com/Torgh/sprinttavern/wiki/Playing-a-round) · [Heroes and cards](https://github.com/Torgh/sprinttavern/wiki/Heroes-and-cards) · [Tables and sessions](https://github.com/Torgh/sprinttavern/wiki/Tables-and-sessions) |
| **Setting it up** | [Hosting](https://github.com/Torgh/sprinttavern/wiki/Hosting) · [Company networks](https://github.com/Torgh/sprinttavern/wiki/Company-networks) |
| **Working on the code** | [Development](https://github.com/Torgh/sprinttavern/wiki/Development): the code map, scripts and checks. `npm run check` runs the main checks a pull request must pass. How to report a bug or send a change: [Contributing](CONTRIBUTING.md). |

## Privacy and security

- **Anyone with the link can join.** There are no passwords, so share the link only with your team.
- **Use task numbers only.** Do not type task descriptions or anything confidential.
- A table holds the players' tags, heroes and cards, the task number and a random key for each seat. All of it is deleted with the table.
- There is no analytics, no advertising and nothing loaded from other sites; the fonts are part of the app.

Found a vulnerability? [Report it privately](SECURITY.md).

## Support Sprint Tavern

Sprint Tavern is free and open source. If it made your planning less dull, you can [sponsor its development](https://github.com/sponsors/Torgh). A star or a [bug report](https://github.com/Torgh/sprinttavern/issues) helps too.

## License

Copyright © 2026 Krzysztof Liszankowski

Sprint Tavern is free software: you can redistribute it and/or modify it under the terms of the
[GNU Affero General Public License](LICENSE) as published by the Free Software Foundation, either
version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even
the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General
Public License for more details.

If you run a modified version of Sprint Tavern as a network service, the AGPL requires you to offer its
users the corresponding source code.

The fonts Grenze Gotisch and Alegreya Sans come under the SIL Open Font License, see `public/fonts`.
All heroes, cards and artwork are original; the project is not affiliated with any commercial card game.
