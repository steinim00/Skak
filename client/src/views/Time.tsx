import type { PlayerData } from "../api";
import { RateRows } from "../components/Bits";
import { TimeChart } from "../components/Charts";
import { plural } from "../lib/format";
import { ratesByClock, timeUsage } from "../lib/stats";

export function Time({ data }: { data: PlayerData }) {
  const usage = timeUsage(data.games);
  const clock = ratesByClock(data.analyzed);
  if (usage.curve.length === 0) {
    return (
      <section className="band">
        <h1>No clock times in these games</h1>
      </section>
    );
  }
  const slowest = usage.curve.reduce((a, b) => (b.avgSeconds > a.avgSeconds ? b : a));
  return (
    <>
      <section className="band">
        <h1>
          You think longest around move {slowest.moveNumber}
          {slowest.moveNumber === 40 && " and later"}
        </h1>
        <p>Average seconds you spend on each move, over {plural(usage.gamesConsidered, "game")}.</p>
        <TimeChart data={usage.curve} />
      </section>
      <section className="band split">
        <dl className="figures">
          <div>
            <dd>{usage.timePressureRate}%</dd>
            <dt>of your moves were made with under a tenth of the clock left</dt>
          </div>
          <div>
            <dd>{usage.flagLosses}</dd>
            <dt>{usage.flagLosses === 1 ? "game" : "games"} lost on time</dt>
          </div>
        </dl>
        <div>
          <h2>Accuracy on a low clock</h2>
          {clock ? (
            <>
              <p>How often a move was an error of any size, in your analyzed games.</p>
              <RateRows rows={[clock.low, clock.normal]} />
            </>
          ) : (
            <p>Too few analyzed moves on a low clock to compare yet.</p>
          )}
        </div>
      </section>
    </>
  );
}
