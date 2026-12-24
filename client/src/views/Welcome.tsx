import { useState, type FormEvent, type ReactNode } from "react";
import { Board } from "../components/Board";
import { Wordmark } from "../components/Header";

interface Props {
  onSubmit: (username: string) => void;
  syncing: number | null;
  message: ReactNode;
}

export function Welcome({ onSubmit, syncing, message }: Props) {
  const [name, setName] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit(name.trim());
  }
  return (
    <main className="welcome field">
      <div>
        <Wordmark />
        <h1>Find the moves you keep getting wrong</h1>
        <p>Skak reads your rated bullet and blitz games from Lichess and shows where they go wrong, on the board.</p>
        <form onSubmit={submit}>
          <label htmlFor="username">Lichess username</label>
          <div>
            <input
              id="username"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
            />
            <button type="submit" className="primary" disabled={!name.trim() || syncing !== null}>
              {syncing === null ? "Get my games" : `Fetched ${syncing}`}
            </button>
          </div>
        </form>
        {message}
        <p className="quiet">No login needed. Your games are stored only in this browser.</p>
      </div>
      <Board
        fen="r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"
        arrows={[{ from: "h5", to: "f7", tone: "best" }]}
        marked={["g8", "f6"]}
        label="Scholar's mate: the queen on h5 can take f7 with checkmate"
      />
    </main>
  );
}
