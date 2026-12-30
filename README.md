<h1><img src="public/favicon.svg" alt="" width="44" height="44" align="top"> Sprint Tavern <a href="https://github.com/sponsors/Torgh"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/sponsor-dark.svg"><img src="docs/sponsor.svg" alt="Sponsor Sprint Tavern" width="96" height="28" align="right"></picture></a></h1>

> [!WARNING]
> **Work in progress.** Sprint Tavern is in early development and has not been released. It runs on your own computer; a public server does not exist yet, and everything may still change.

**Planning poker that your team looks forward to.** Pick a hero, take a seat at the bar and throw your estimate face down. When everyone has played, the keeper turns the cards and the task shows its true face: a crumb thief, a cellar kraken, or a dragon called The Deadline. Agree on its size, and it is slain.

[Quick start](#quick-start) · [How a round goes](#how-a-round-goes) · [On your phone](#on-your-phone) · [Host it yourself](#host-it-yourself) · [**Manual (wiki)**](https://github.com/Torgh/sprinttavern/wiki)

<img src="docs/screenshot.png" alt="Twelve heroes sit behind two bar counters with their cards turned over. The average is 6.5, a purple kraken is still standing, and Lucy and Max are marked as the lowest and the highest">

Free and open source, made for teams spread around the world. No accounts: a tag and a link are enough.

## Why Sprint Tavern

- **Nobody is anchored.** Cards lie face down until the keeper reveals them. The server does not send your card to anyone before that, not even to the keeper.
- **It points at the conversation.** The average is there, but the lowest and the highest card glow, with their names next to it.
- **Every task is a monster.** Until the reveal it is only a shadow, the same for everyone. Then your cards fly at it: agreement is a critical hit, a disagreement leaves it standing.
- **The outliers get the floor.** The lowest and the highest are marked at the table, get thirty seconds each to explain, and then you can vote again.
- **There is something to show for it.** Every monster you slay goes up on the trophy wall with its task and estimate.
- **Everyone is someone.** Sixteen tavern regulars, from a badger brewkeeper to a clockwork that is wrong by a week. Each can be played by one person at a time until all are taken.
- **It fits the team.** Six people share one counter, twelve sit at two, and there is room for thirty.
- **It survives a bad connection.** A dropped VPN or a refresh does not cost you your seat, your card or the keeper's role.
- **It cleans up after itself.** A table disappears a few minutes after everyone leaves, or after an hour without play.
- **It stays out of the way.** The fight takes about three seconds and a click skips it. Animations can be switched off, and are off from the start if your system asks for less motion. Sound stays off until you turn it on.

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/heroes.png" alt="Choosing a hero: sixteen portraits, the ones already at the table greyed out, and the picked one large in an arch"></td>
    <td width="50%" valign="top"><img src="docs/playing.png" alt="The keeper leads five heroes: four cards lie face down, one is missing, and a shadow waits next to the task"></td>
  </tr>
  <tr>
    <td align="center"><em>Who walks in?</em></td>
    <td align="center"><em>Still waiting for one card</em></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/fight.png" alt="The cards of twelve players fly at a purple kraken called Madam Undertow"></td>
    <td width="50%" valign="top"><img src="docs/duel.png" alt="Lucy the frog and Max the skeleton bard face each other with a 3 and a 13. Lucy is asked: why 3?"></td>
  </tr>
  <tr>
    <td align="center"><em>The task shows its true face</em></td>
    <td align="center"><em>The lowest and the highest explain</em></td>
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

1. The first person at a table is its **keeper**. They share the invite link, type the task number on the sign and lead the fight: only the keeper reveals the cards, gives the floor and moves on. They choose whether to estimate as well (**Estimate too**) or **only lead**.
2. Everyone who estimates throws a card: 1, 2, 3, 5, 8, 13, or **?** when they are not sure. You can change it or take it back until the reveal.
3. The keeper reveals the cards, and the monster closest to the average turns up. If everyone played the same number, it is slain.
4. If it still stands, talk about the difference. The keeper can **let them explain**, the lowest and then the highest card, call everyone to **vote again** on the same task, or pick a card as the **final estimate**, which slays the monster too.
5. The keeper goes to the **next task**. The **trophies** stay until the table closes.

While you wait, raise a mug, roll a die, let out your hero's battle cry, feast, burp, pound the bar, toss a coin, smash a bottle or throw a tomato at the monster. Whoever takes too long over a card gets restless, and then falls asleep.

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
The sounds are CC0 recordings, credited in `public/sounds/CREDITS.txt`.
All heroes, cards and artwork are original; the project is not affiliated with any commercial card game.
