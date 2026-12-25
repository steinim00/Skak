import { useCallback, useEffect, useRef, useState } from "react";
import {
  analyzeGames,
  isAnalyzed,
  loadFacts,
  loadPlayer,
  scanOpenings,
  syncPlayer,
  unscanned,
  type FactsById,
  type PlayerData,
} from "./api";
import { Header } from "./components/Header";
import { plural } from "./lib/format";
import { useRoute } from "./lib/route";
import type { Game, Perf } from "./lib/types";
import { useWakeLock } from "./lib/wakeLock";
import { GamesView } from "./views/Games";
import { Mistakes } from "./views/Mistakes";
import { Openings } from "./views/Openings";
import { Overview } from "./views/Overview";
import { Queen } from "./views/Queen";
import { Review } from "./views/Review";
import { Time } from "./views/Time";
import { Welcome } from "./views/Welcome";

export interface Batch {
  done: number;
  total: number;
  /** From 0 to 1, counted in moves. */
  progress: number;
  secondsLeft: number | null;
}

export interface Scan {
  done: number;
  total: number;
  secondsLeft: number | null;
}

export interface Analysis {
  /** The engine runs one job at a time: full games or the opening check. */
  busy: boolean;
  scan: Scan | null;
  unscanned: number;
  startScan: () => void;
  stopScan: () => void;
  batch: Batch | null;
  remaining: number;
  start: (games: Game[]) => void;
  stop: () => void;
}

/** Show new results every this many games while the engine works through them. */
const REFRESH_EVERY = 20;

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function App() {
  const route = useRoute();
  const [username, setUsername] = useState(() => localStorage.getItem("skak.username") ?? "");
  const [perf, setPerf] = useState<Perf>(() => (localStorage.getItem("skak.perf") === "bullet" ? "bullet" : "blitz"));
  const [data, setData] = useState<PlayerData | null>(null);
  const [syncing, setSyncing] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [facts, setFacts] = useState<FactsById | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const stopped = useRef(false);

  const reload = useCallback(async () => {
    if (username) setData(await loadPlayer(username, perf));
  }, [username, perf]);

  useEffect(() => {
    let current = true;
    setData(null);
    if (username) {
      loadPlayer(username, perf).then(
        (d) => current && setData(d),
        (e) => current && setNotice({ text: errorText(e), bad: true }),
      );
    }
    return () => {
      current = false;
    };
  }, [username, perf]);

  const games = data?.games;
  useEffect(() => {
    let current = true;
    if (!games) {
      setFacts(null);
      return;
    }
    loadFacts(games).then(
      (f) => current && setFacts(f),
      (e) => current && setNotice({ text: errorText(e), bad: true }),
    );
    return () => {
      current = false;
    };
  }, [games]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.view, route.id]);

  async function sync(name: string, full = false) {
    setNotice(null);
    setSyncing(0);
    try {
      const fetched = await syncPlayer(name, full, setSyncing);
      localStorage.setItem("skak.username", name);
      setUsername(name);
      if (name === username) await reload();
      setNotice({ text: fetched ? `${plural(fetched, "game")} added.` : "You're up to date.", bad: false });
    } catch (e) {
      setNotice({ text: errorText(e), bad: true });
      if (name === username) await reload();
    } finally {
      setSyncing(null);
    }
  }

  async function startAnalysis(games: Game[]) {
    stopped.current = false;
    setNotice(null);
    const startedAt = performance.now();
    setBatch({ done: 0, total: games.length, progress: 0, secondsLeft: null });
    try {
      const unreadable = await analyzeGames(
        games,
        ({ games: done, moves, totalMoves }) => {
          const seconds = (performance.now() - startedAt) / 1000;
          setBatch({
            done,
            total: games.length,
            progress: moves / totalMoves,
            // The first few seconds are too uneven to judge the rest by.
            secondsLeft: seconds < 10 ? null : (seconds / moves) * (totalMoves - moves),
          });
        },
        async (done) => {
          if (done % REFRESH_EVERY === 0) await reload();
        },
        () => stopped.current,
      );
      if (unreadable) setNotice({ text: `${plural(unreadable, "game")} couldn't be read, so analysis skipped them.`, bad: true });
    } catch (e) {
      setNotice({ text: errorText(e), bad: true });
    } finally {
      await reload();
      setBatch(null);
    }
  }

  async function startScan() {
    if (!data || !facts) return;
    stopped.current = false;
    setNotice(null);
    const todo = unscanned(data.games, facts);
    const startedAt = performance.now();
    setScan({ done: 0, total: todo.length, secondsLeft: null });
    try {
      await scanOpenings(
        todo,
        facts,
        async (done) => {
          const perGame = (performance.now() - startedAt) / done / 1000;
          setScan({ done, total: todo.length, secondsLeft: done < 5 ? null : perGame * (todo.length - done) });
          if (done % REFRESH_EVERY === 0) setFacts(await loadFacts(data.games));
        },
        () => stopped.current,
      );
    } catch (e) {
      setNotice({ text: errorText(e), bad: true });
    } finally {
      setFacts(await loadFacts(data.games));
      setScan(null);
    }
  }

  function changePerf(next: Perf) {
    localStorage.setItem("skak.perf", next);
    setPerf(next);
  }

  const busy = batch !== null || scan !== null;
  useWakeLock(busy);
  const analysis: Analysis = {
    busy,
    scan,
    unscanned: data && facts ? unscanned(data.games, facts).length : 0,
    startScan,
    stopScan: () => {
      stopped.current = true;
    },
    batch,
    remaining: data ? data.games.filter((g) => !isAnalyzed(g)).length : 0,
    start: startAnalysis,
    stop: () => {
      stopped.current = true;
    },
  };

  const message = notice && (
    <p className={`notice${notice.bad ? " bad" : ""}`} role="status">
      {notice.text}
      <button type="button" onClick={() => setNotice(null)}>
        Dismiss
      </button>
    </p>
  );

  if (!username) return <Welcome onSubmit={sync} syncing={syncing} message={message} />;

  return (
    <>
      <Header
        view={route.view}
        username={username}
        perf={perf}
        onPerf={changePerf}
        busy={busy}
        syncing={syncing}
        onSync={sync}
      />
      {message}
      <main>
        {!data ? (
          <p className="band quiet">Loading your games…</p>
        ) : data.games.length === 0 ? (
          <section className="band">
            <h1>No {perf} games here yet</h1>
            <p>Sync to fetch your latest rated games from Lichess, or switch to your other speed above.</p>
          </section>
        ) : route.view === "mistakes" ? (
          <Mistakes data={data} query={route.query} analysis={analysis} />
        ) : route.view === "openings" ? (
          <Openings data={data} facts={facts} query={route.query} analysis={analysis} />
        ) : route.view === "queen" ? (
          <Queen data={data} facts={facts} query={route.query} analysis={analysis} />
        ) : route.view === "time" ? (
          <Time data={data} />
        ) : route.view === "games" ? (
          <GamesView games={data.games} />
        ) : route.view === "game" && route.id ? (
          <Review key={route.id} data={data} id={route.id} startPly={Number(route.query.get("ply")) || 0} analysis={analysis} />
        ) : (
          <Overview data={data} facts={facts} perf={perf} analysis={analysis} />
        )}
      </main>
      <footer className="band">
        <p>
          Your games stay in this browser. Game data from{" "}
          <a href={`https://lichess.org/@/${encodeURIComponent(username)}`}>Lichess</a>, analysis by Lichess and Stockfish.
          Pieces by Cburnett and Rfc1394, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.
        </p>
      </footer>
    </>
  );
}
