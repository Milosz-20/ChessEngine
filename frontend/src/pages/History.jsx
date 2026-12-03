import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { TERMINATION, api, formatDate, outcomeFor, plural, timeControlText } from "../lib/api.js";
import { ColorDot, Topbar, useUser } from "../components/common.jsx";

const LABEL = { win: "Wygrana", loss: "Przegrana", draw: "Remis" };

export default function History() {
  const [user] = useUser();
  const [games, setGames] = useState(null);

  useEffect(() => { document.title = "Historia · Szachy"; }, []);
  useEffect(() => {
    if (user) api("/api/my-games").then(d => setGames(d.finished));
  }, [user]);

  if (!user) return null;
  const counts = { win: 0, loss: 0, draw: 0 };
  (games || []).forEach(g => counts[outcomeFor(g.result, g.you)]++);
  const n = games ? games.length : 0;

  return (
    <>
      <Topbar user={user} active="history" />
      <main>
        <div className="eyebrow">Historia</div>
        <h1 className="title">Twoje partie</h1>
        {n > 0 && (
          <div className="muted" style={{ margin: "-14px 0 28px" }}>
            {n} {plural(n, "partia", "partie", "partii")} · {counts.win} {plural(counts.win, "wygrana", "wygrane", "wygranych")} · {" "}
            {counts.draw} {plural(counts.draw, "remis", "remisy", "remisów")} · {counts.loss} {plural(counts.loss, "przegrana", "przegrane", "przegranych")}
          </div>
        )}
        <div className="list-head history-row"><span>Przeciwnik</span><span>Wynik</span><span>Powód</span><span>Tempo</span><span /></div>
        {games && n === 0 && (
          <div className="list-empty">Nie masz jeszcze zakończonych partii. <Link to="/">Zagraj pierwszą</Link></div>
        )}
        {(games || []).map(g => {
          const outcome = outcomeFor(g.result, g.you);
          const fullMoves = Math.ceil(g.moves / 2);
          return (
            <div className="list-row history-row" key={g.id}>
              <span className="name"><ColorDot color={g.you} />{g.you === "white" ? g.black : g.white}
                <small className="muted" style={{ display: "block", fontWeight: 400, fontSize: 12 }}>{formatDate(g.finishedAt)}</small></span>
              <span><span className={`tag ${outcome}`}>{LABEL[outcome]}</span></span>
              <span className="muted">{TERMINATION[g.termination] || ""} · {fullMoves} {plural(fullMoves, "ruch", "ruchy", "ruchów")}</span>
              <span className="mono muted">{timeControlText(g.minutes, g.increment)}</span>
              <span className="actions"><Link to={`/game/${g.id}`}>Przeglądaj</Link><a href={`/api/games/${g.id}/pgn`}>PGN</a></span>
            </div>
          );
        })}
      </main>
    </>
  );
}
