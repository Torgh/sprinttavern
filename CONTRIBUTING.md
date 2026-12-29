# Contributing

Thank you for helping! Bug reports, new heroes and small fixes are all welcome.

- **A bug or an idea:** [open an issue](https://github.com/Torgh/sprinttavern/issues/new/choose).
- **A vulnerability:** report it privately, see [SECURITY.md](SECURITY.md).
- **A small fix:** send a pull request right away.
- **A new feature or a bigger change:** open an issue first, so you don't build something that won't be merged.

## Setting up

You need Node.js 26 (22.19 or newer also works).

```bash
npm install
npm run dev          # http://localhost:8787
```

No accounts and no API keys are needed. [Development](https://github.com/Torgh/sprinttavern/wiki/Development)
in the wiki has the map of the code.

## Before you open a pull request

```bash
npm run check                            # types, lint, tests with coverage, build
npx playwright install chromium          # once
npm run test:e2e                         # the game in a browser, desktop and phone
```

- Keep it to one topic, and say what changes for the players.
- New behaviour needs a test. A bug fix needs one that failed before the fix.
- Everything in the project is in English: the interface, code, comments and documents.
- Names, texts and artwork must be your own work. Nothing from existing games, also not "inspired by" copies.
- Ask before adding a dependency. The app itself has none; all of them are development tools.
- Never commit keys, tokens or real task names, also not in screenshots.
- Code written with AI is fine, if you have read it, understand it and tested it.

Checks on pull requests from outside start after the maintainer approves them, and only the maintainer merges.

## License

By contributing you agree that your work is published under the project's license,
[AGPL-3.0-or-later](LICENSE).
