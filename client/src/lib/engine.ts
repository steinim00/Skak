/** Thin UCI wrapper around the WASM Stockfish build running in a Web
 * Worker (public/engine/stockfish.js, single-threaded "lite" build — no
 * SharedArrayBuffer/cross-origin-isolation needed, so it works unmodified
 * on GitHub Pages). */

export interface PositionEval {
  cp: number | null;
  mate: number | null;
  bestMoveUci: string | null;
}

export class StockfishEngine {
  private worker: Worker;
  private ready: Promise<void>;
  private failed: Promise<never>;

  constructor() {
    this.worker = new Worker(`${import.meta.env.BASE_URL}engine/stockfish.js`);
    this.failed = new Promise((_, reject) => {
      this.worker.addEventListener("error", () => reject(new Error("Stockfish stopped working. Reload the page to carry on.")));
    });
    // Reported by whichever analysis is waiting; without one there is nothing to report.
    this.failed.catch(() => {});
    this.ready = new Promise((resolve) => {
      const onMessage = (e: MessageEvent<string>) => {
        if (e.data === "uciok") {
          this.worker.postMessage("isready");
        } else if (e.data === "readyok") {
          this.worker.removeEventListener("message", onMessage);
          resolve();
        }
      };
      this.worker.addEventListener("message", onMessage);
      this.worker.postMessage("uci");
    });
  }

  async analyzePosition(fen: string, depth: number): Promise<PositionEval> {
    await Promise.race([this.ready, this.failed]);
    const result = new Promise<PositionEval>((resolve) => {
      const last: PositionEval = { cp: null, mate: null, bestMoveUci: null };
      const onMessage = (e: MessageEvent<string>) => {
        const line = e.data;
        if (line.startsWith("info") && line.includes(" pv ")) {
          const cpMatch = line.match(/score cp (-?\d+)/);
          const mateMatch = line.match(/score mate (-?\d+)/);
          if (mateMatch) {
            last.mate = parseInt(mateMatch[1], 10);
            last.cp = null;
          } else if (cpMatch) {
            last.cp = parseInt(cpMatch[1], 10);
            last.mate = null;
          }
          const pvMatch = line.match(/ pv (\S+)/);
          if (pvMatch) last.bestMoveUci = pvMatch[1];
        } else if (line.startsWith("bestmove")) {
          this.worker.removeEventListener("message", onMessage);
          const parts = line.split(" ");
          if (!last.bestMoveUci && parts[1] && parts[1] !== "(none)") last.bestMoveUci = parts[1];
          resolve(last);
        }
      };
      this.worker.addEventListener("message", onMessage);
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go depth ${depth}`);
    });
    return Promise.race([result, this.failed]);
  }

  terminate() {
    this.worker.terminate();
  }
}
