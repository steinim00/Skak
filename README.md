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

- **Lichess data** — `client/src/lib/lichess.ts` calls the
  [games export API](https://lichess.org/api#tag/Games/operation/apiGamesUser)
  (`GET /api/games/user/{username}`) directly from the browser as streamed
  NDJSON, which already includes clocks, opening data, and — for games
  you've had analyzed on Lichess — per-move evals and blunder/mistake/
  inaccuracy judgments, for free.
- **Storage** — `client/src/lib/db.ts` wraps IndexedDB (games + per-move
  evals + sync state), replacing what would otherwise be a server database.
- **Stats** — `client/src/lib/stats.ts` computes rating trend, opening
  win rates, time usage, and blunder aggregates from what's in IndexedDB.
- **Analysis fallback** — for games Lichess hasn't analyzed, clicking
  "Analyze this game" runs a real Stockfish engine *in your browser* via
  WebAssembly (`client/src/lib/engine.ts` + `analysis.ts`, using the
  single-threaded build in `client/public/engine/` so it needs no special
  cross-origin-isolation headers — which GitHub Pages can't set anyway).

## Local development

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173, enter your Lichess username, and click **Sync
new games**.

## Deploying your own copy

1. Fork/clone this repo.
2. In GitHub: **Settings → Pages → Source → GitHub Actions**.
3. Push to `main` — the workflow builds `client/` and deploys `client/dist`.
   The Vite `base` path in `vite.config.ts` is set to `/Skak/`; change it to
   match your repo name if you rename it.

## How the numbers are computed

- **Rating trend** — each rated game's post-game rating for your account,
  plotted chronologically.
- **Openings** — win/draw/loss counts grouped by Lichess's own opening
  classification (ECO + name).
- **Time usage** — reconstructed from the per-move clock snapshots Lichess
  returns, converted to time spent per move (accounting for increment), and
  averaged per move number.
- **Blunders/mistakes/inaccuracies** — from Lichess's own analysis judgments
  when a game has been analyzed there, otherwise from a local Stockfish pass:
  centipawn loss between the best available move and the move actually
  played, thresholded at 40/120/300 cp for inaccuracy/mistake/blunder.

## Limitations

- Bulk sync does **not** run Stockfish on every game (would be far too slow,
  and blocking the browser tab for hundreds of games) — blunder stats only
  cover games that have been analyzed, either on Lichess or via the
  "Analyze this game" button.
- The bundled engine is Stockfish's single-threaded WASM "lite" build (a
  smaller neural net, still strong — roughly 2500+ Elo — but a notch below
  the full engine) at depth 14 by default (`STOCKFISH_DEPTH` in
  `client/src/api.ts`), traded off against download size (~7MB) and no
  cross-origin-isolation requirement.
- Data lives in *your browser's* IndexedDB — clearing site data, using a
  different browser, or a different device starts you over. There's no
  server-side account.
- This was built and tested against synthetic/seeded data — this sandbox's
  network policy blocks `lichess.org`, so the live Lichess fetch itself
  couldn't be exercised end-to-end here. The Lichess API is designed for
  direct browser use by third-party tools and should support CORS for this
  endpoint, but if you hit a browser CORS error on first real sync, that's
  the thing to investigate.

## Optional: standalone Python backend

An earlier iteration of this project (`server/`, FastAPI + SQLite +
native Stockfish) still works standalone if you'd rather self-host with a
full-strength engine instead of the in-browser WASM build — see
`server/` for its own setup. The deployed GitHub Pages site does not use it.
