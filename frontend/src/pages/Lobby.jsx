import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, timeControlName, timeControlText, toast } from "../lib/api.js";
import { ColorDot, Topbar, useUser } from "../components/common.jsx";

const TIME_CONTROLS = [
  [1, 0], [2, 1], [3, 0],
  [3, 2], [5, 0], [5, 3],
  [10, 0], [10, 5], [15, 10],
  [30, 0], [30, 20], [60, 30],
];
const COLORS = [["white", "Białe"], ["random", "Losowo"], ["black", "Czarne"]];
const COLOR_LABEL = { white: "gra białymi", black: "gra czarnymi", random: "kolor losowy" };

export default function Lobby() {
  const [user] = useUser();
  const navigate = useNavigate();
  const [tc, setTc] = useState([5, 3]);
  const [color, setColor] = useState("random");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [openGames, setOpenGames] = useState([]);
  const [activeGames, setActiveGames] = useState([]);

  useEffect(() => { document.title = "Graj · Szachy"; }, []);

  // Refresh the lists every 3 seconds
  async function refresh() {
    try {
      const [open, mine] = await Promise.all([api("/api/games/open"), api("/api/my-games")]);
      setOpenGames(open);
      setActiveGames(mine.active);
    } catch (e) {
      if (e.status === 401) navigate("/login");
    }
  }
  useEffect(() => {
    if (!user) return;
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, [user]);  // eslint-disable-line react-hooks/exhaustive-deps

  async function create() {
    setError("");
    setBusy(true);
    try {
      const { id } = await api("/api/games", { method: "POST", body: { minutes: tc[0], increment: tc[1], color } });
      navigate(`/game/${id}`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  async function join(id) {
    try {
      await api(`/api/games/${id}/join`, { method: "POST" });
      navigate(`/game/${id}`);
    } catch (e) {
      toast(e.message);
      refresh();
    }
  }

  async function cancel(id) {
    try { await api(`/api/games/${id}/cancel`, { method: "POST" }); } catch (e) { toast(e.message); }
    refresh();
  }

  if (!user) return null;
  return (
    <>
      <Topbar user={user} active="play" />
      <main>
        <div className="lobby">
          <div>
            <div className="eyebrow">Nowa partia</div>
            <h1 className="title">Zagraj z przyjacielem</h1>
            <div className="tc-grid">
              {TIME_CONTROLS.map(([m, inc]) => (
                <button key={`${m}+${inc}`} type="button" onClick={() => setTc([m, inc])}
                        className={tc[0] === m && tc[1] === inc ? "selected" : ""}>
                  <span className="tc">{timeControlText(m, inc)}</span>
                  <span className="tc-name">{timeControlName(m, inc)}</span>
                </button>
              ))}
            </div>
            <div className="label-small">Grasz jako</div>
            <div className="segmented">
              {COLORS.map(([c, label]) => (
                <button key={c} type="button" className={color === c ? "selected" : ""} onClick={() => setColor(c)}>
                  <ColorDot color={c} />{label}
                </button>
              ))}
            </div>
            <button className="primary block" onClick={create} disabled={busy}>Utwórz partię</button>
            <div className="error-text">{error}</div>
            <div className="hint">Dostaniesz link do wysłania znajomemu. Partia pojawi się też na liście otwartych gier.</div>
          </div>

          <div>
            {activeGames.length > 0 && (
              <div className="section">
                <div className="list-head">Twoje trwające partie</div>
                {activeGames.map(g => (
                  <div className="list-row" key={g.id}>
                    <span className="name"><ColorDot color={g.you} />{g.you === "white" ? g.black : g.white}</span>
                    <span className="mono muted">{timeControlText(g.minutes, g.increment)}</span>
                    <span className="muted">ruch {Math.floor(g.moves / 2) + 1}</span>
                    <span className="actions"><Link to={`/game/${g.id}`}>Wróć do gry</Link></span>
                  </div>
                ))}
              </div>
            )}
            <div className="section">
              <div className="list-head">Otwarte partie</div>
              {openGames.length === 0
                ? <div className="list-empty">Nikt teraz nie czeka na grę. Utwórz własną partię.</div>
                : openGames.map(g => (
                  <div className="list-row" key={g.id}>
                    <span className="name">{g.creator}{g.mine && <span className="muted"> · Ty</span>}</span>
                    <span className="mono muted">{timeControlText(g.minutes, g.increment)}{" "}
                      <span style={{ fontFamily: "var(--font)" }}>{timeControlName(g.minutes, g.increment).toLowerCase()}</span></span>
                    <span className="muted"><ColorDot color={g.creatorColor} />{COLOR_LABEL[g.creatorColor]}</span>
                    <span className="actions">
                      {g.mine
                        ? <><Link to={`/game/${g.id}`}>Otwórz</Link><button className="link" onClick={() => cancel(g.id)}>Anuluj</button></>
                        : <button className="link accent" onClick={() => join(g.id)}>Dołącz</button>}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
