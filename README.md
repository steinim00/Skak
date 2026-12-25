# Skak

A Lichess bullet & blitz game analyzer: syncs your games, tracks rating trend,
opening win rates, clock/time-usage patterns, and blunder/mistake rates —
using Lichess's own computer analysis where available and falling back to a
local Stockfish engine otherwise.

**Runs entirely in the browser** — static React app, no backend, deployable
straight to GitHub Pages. Your Lichess username is fetched with a direct
browser request to `lichess.org`, and everything (games, moves, analysis) is
stored locally in your browser's IndexedDB. Nothing is sent to any server
this project controls, because there isn't one.

## Live site

Deployed via GitHub Actions (`.github/workflows/deploy-pages.yml`) to
**https://steinim00.github.io/Skak/** whenever `client/` changes on `main`.
One-time setup in the repo: **Settings → Pages → Build and deployment →
Source: GitHub Actions**.

## How it works

- **Lichess data**: `client/src/lib/lichess.ts` streams the
  [games export API](https://lichess.org/api#tag/Games/operation/apiGamesUser)
  straight to the browser. Bullet and blitz are fetched separately, up to 300
  games each, including clocks, openings and any existing computer analysis.
- **Storage**: `client/src/lib/db.ts` keeps games and evaluations in IndexedDB.
- **Numbers**: `client/src/lib/stats.ts` turns those into errors, repeated
  mistakes, error rates, opening scores and time use.
- **Analysis**: games Lichess hasn't analyzed can be run through Stockfish in
  the browser: one game, the latest ten, or all of them. Up to four engines run
  side by side, and each finished game is saved, so it can be stopped and resumed.
- **Opening and queen check**: `client/src/lib/facts.ts` reads every game's
  moves, then has Stockfish evaluate only the first ten moves and the queen's
  exit, at depth 12. That covers hundreds of games in minutes.

## Views

Overview, Mistakes, Openings, Queen, Time, Games, and a move-by-move review of each
game (arrow keys step through it). Every view and filter has its own address,
such as `#/mistakes?piece=knight`, so back and bookmarks work.

## Local development

```bash
cd client
npm install
npm run dev
```

Then open http://localhost:5173.

## How the numbers are computed

- **Blunder, mistake, inaccuracy**: Lichess's own judgment where it exists.
  Otherwise the centipawns lost against the best move: 300, 120 and 40.
- **Error rate**: the share of your moves that were any of the three.
- **Repeated mistake**: the same flagged move, at the same move number, in the
  same opening variation, in more than one game.
- **Opening score**: wins plus half of draws, over games played.
- **Out of the opening**: your evaluation after ten moves each. Worse or better
  means by at least 0.7 pawns.
- **Lines that cost you points**: positions after 3 to 8 moves that you reached
  at least five times and score below your average from. Grouped by position,
  so move orders don't matter (`client/src/lib/openings.ts`).
- **Queen given away**: lost for at least three points more than you got back,
  and costing 10 points of winning chances or more. Before a game is checked,
  material alone decides (`client/src/lib/queen.ts`).
- **Low clock**: under a tenth of the starting time left after the move.

## Limitations

- Patterns only cover analyzed games.
- The bundled engine is Stockfish's single-threaded "lite" build at depth 14.
- Data lives in this browser. Clearing site data removes it.

## Credits

Chess pieces (`client/public/pieces.svg`) by Cburnett and Rfc1394, modified by
shaack, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
Stockfish is GPLv3; its license is in `client/public/engine/`.

## Optional: standalone Python backend

`server/` holds an earlier FastAPI, SQLite and native Stockfish version. The
live site doesn't use it.
