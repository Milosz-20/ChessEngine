// The game screen. The server is the only authority: it sends the full game state over a
// WebSocket after every change, and this page just shows it and sends the player's actions.
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  TERMINATION, api, formatClock, outcomeFor, resultText, timeControlText, toast,
} from "../lib/api.js";
import { CAPTURE_ORDER, material } from "../lib/chess.js";
import Board from "../components/Board.jsx";
import { GuestPrompt, Piece, Topbar, useUser } from "../components/common.jsx";

// ---------- live connection ----------

// Keeps a WebSocket open to /ws/game/<id>, reconnecting with back-off if it drops.
function useGameSocket(gameId, enabled, onMessage) {
  const wsRef = useRef(null);
  const handler = useRef(onMessage);
  handler.current = onMessage;
  const [connLost, setConnLost] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let retry = 0, pingTimer, retryTimer, closed = false;
    function connect() {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${proto}://${location.host}/ws/game/${encodeURIComponent(gameId)}`);
      wsRef.current = ws;
      ws.onopen = () => {
        retry = 0;
        setConnLost(false);
        clearInterval(pingTimer);
        pingTimer = setInterval(() => ws.readyState === 1 && ws.send('{"type":"ping"}'), 25000);
      };
      ws.onmessage = ev => handler.current(JSON.parse(ev.data));
      ws.onclose = ev => {
        clearInterval(pingTimer);
        if (closed) return;
        if (ev.code === 4404) { setMissing(true); return; }
        if (ev.code === 4401) { location.href = "/login?next=" + encodeURIComponent(location.pathname); return; }
        setConnLost(true);
        retryTimer = setTimeout(connect, Math.min(8000, 500 * 2 ** retry++));
      };
    }
    connect();
    return () => { closed = true; clearInterval(pingTimer); clearTimeout(retryTimer); wsRef.current && wsRef.current.close(); };
  }, [gameId, enabled]);

  const send = msg => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    else toast("Brak połączenia z serwerem.");
  };
  return { send, connLost, missing };
}

// ---------- sound ----------

let audio;
function playSound(capture, end = false) {
  try {
    audio = audio || new AudioContext();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = end ? "triangle" : "sine";
    osc.frequency.value = end ? 440 : capture ? 300 : 520;
    gain.gain.setValueAtTime(0.18, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + (end ? 0.5 : 0.09));
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + (end ? 0.5 : 0.1));
  } catch { /* sound is optional */ }
}

// ---------- small pieces of the screen ----------

// Re-renders itself 10x per second while running, so the rest of the page stays still.
function useTicker(active) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setTick(n => n + 1), 100);
    return () => clearInterval(t);
  }, [active]);
}

function Clock({ ms, running, receivedAt, active }) {
  useTicker(running);
  const left = running ? ms - (performance.now() - receivedAt) : ms;
  const cls = ["clock", running && "running", active && left < 10000 && "low"].filter(Boolean).join(" ");
  return <div className={cls}>{formatClock(left)}</div>;
}

function AbortCountdown({ ms, receivedAt }) {
  useTicker(true);
  return <b>{Math.max(0, Math.ceil((ms - (performance.now() - receivedAt)) / 1000))}</b>;
}

function PlayerRow({ id, state, color, receivedAt }) {
  const name = state[color] || (state.status === "waiting" && state.creatorColor === color ? state.creator : null);
  const side = color === "white" ? "białe" : "czarne";
  return (
    <div className="player" id={id}>
      <div className="nm">
        {name
          ? <><span className="who">{name}</span><small>{side}{state.you === color ? " · Ty" : ""}</small></>
          : <><span className="who muted">czeka na gracza…</span><small>{side}</small></>}
      </div>
      {state.status === "waiting"
        ? <div className="clock">{formatClock(state.initialMs)}</div>
        : <Clock ms={state.clocks[color]} running={state.clockRunning === color}
                 receivedAt={receivedAt} active={state.status === "active"} />}
    </div>
  );
}

// Opponent pieces a player has taken, plus "+N" for the side ahead on material.
function Captures({ id, fen, color }) {
  const m = material(fen);
  const taken = m[color];
  const victim = color === "white" ? "b" : "w";
  const lead = color === "white" ? m.diff : -m.diff;
  return (
    <div className="captures" id={id}>
      {CAPTURE_ORDER.filter(t => taken[t]).map(t => (
        <span className="group" key={t}>
          {Array.from({ length: taken[t] }, (_, i) => <span className="cap" key={i}><Piece piece={victim + t} /></span>)}
        </span>
      ))}
      {lead > 0 && <span className="delta">+{lead}</span>}
    </div>
  );
}

function MoveList({ san, ply, following, onSelect }) {
  const boxRef = useRef(null);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    if (following) box.scrollTop = box.scrollHeight;
    else box.querySelector(".mv.current")?.scrollIntoView({ block: "nearest" });
  }, [san.length, ply, following]);

  const rows = [];
  for (let i = 0; i < san.length; i += 2) {
    rows.push(<div className="num" key={`n${i}`}>{i / 2 + 1}.</div>);
    for (const j of [i, i + 1]) {
      rows.push(j < san.length
        ? <div key={j} className={`mv${j + 1 === ply ? " current" : ""}`} onClick={() => onSelect(j + 1)}>{san[j]}</div>
        : <div key={j} />);
    }
  }
  return (
    <div id="moves-box" ref={boxRef}>
      <div className="moves-grid">
        {san.length ? rows : <div className="moves-empty">Partia jeszcze się nie zaczęła</div>}
      </div>
    </div>
  );
}

const ICONS = {
  first: "M4 3v10M12 3 7 8l5 5", prev: "M10 3 5 8l5 5", next: "m6 3 5 5-5 5", last: "M12 3v10M4 3l5 5-5 5",
};
function NavIcon({ d }) {
  return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

function Panel({ state: s, gameId, send, receivedAt }) {
  const tc = timeControlText(s.initialMs / 60000, s.incrementMs / 1000);
  const action = (url, after) => async () => {
    try { await api(url, { method: "POST" }); after && after(); } catch (e) { toast(e.message); }
  };

  if (s.status === "waiting") {
    if (s.isCreator) {
      const copy = async () => {
        try { await navigator.clipboard.writeText(location.href); toast("Skopiowano link"); }
        catch { toast("Nie udało się skopiować, zaznacz link ręcznie."); }
      };
      return (
        <div className="banner">
          <div className="big">Czekamy na przeciwnika</div>
          <div className="sub">Tempo {tc}. Wyślij ten link znajomemu:</div>
          <div className="share"><input readOnly value={location.href} onFocus={e => e.target.select()} />
            <button className="dark small" onClick={copy}>Kopiuj</button></div>
          <div className="row"><button onClick={action(`/api/games/${gameId}/cancel`, () => { location.href = "/"; })}>Anuluj partię</button></div>
        </div>
      );
    }
    const color = { white: "białymi", black: "czarnymi", random: "losowym kolorem" }[s.creatorColor];
    return (
      <div className="banner">
        <div className="big">Zaproszenie do gry</div>
        <div className="sub">{s.creator} gra {color}, tempo {tc}.</div>
        <div className="row"><button className="primary" onClick={action(`/api/games/${gameId}/join`)}>Dołącz do partii</button></div>
      </div>
    );
  }

  if (s.status === "active") {
    return (
      <>
        {s.abortInMs != null && (
          <div className="banner"><div className="sub">{s.you === "white" ? "Masz" : "Białe mają"}{" "}
            <AbortCountdown ms={s.abortInMs} receivedAt={receivedAt} /> s na pierwszy ruch, inaczej partia zostanie przerwana.</div></div>
        )}
        {s.drawOffer && s.you && s.drawOffer !== s.you && (
          <div className="banner offer"><div className="big">Przeciwnik proponuje remis</div>
            <div className="row"><button className="primary" onClick={() => send({ type: "accept_draw" })}>Przyjmij</button>
              <button onClick={() => send({ type: "decline_draw" })}>Odrzuć</button></div></div>
        )}
        {s.drawOffer && s.drawOffer === s.you && (
          <div className="banner offer"><div className="sub">Zaproponowałeś remis. Czekamy na odpowiedź.</div></div>
        )}
        {!s.you && <div className="banner"><div className="sub">Oglądasz partię jako widz · tempo {tc}</div></div>}
      </>
    );
  }

  if (s.status === "finished") {
    const headline = s.you ? { win: "Wygrana", loss: "Przegrana", draw: "Remis" }[outcomeFor(s.result, s.you)] : resultText(s.result);
    return (
      <div className="banner">
        <div className="big">{headline}</div>
        <div className="sub">{s.result} · {TERMINATION[s.termination] || ""}</div>
        <div className="row"><Link to="/"><button className="primary">Nowa partia</button></Link>
          <a href={`/api/games/${s.id}/pgn`}><button>Pobierz PGN</button></a></div>
      </div>
    );
  }

  return (
    <div className="banner">
      <div className="big">Partia przerwana</div>
      <div className="sub">Nikt nie wygrał, partia nie trafia do historii.</div>
      <div className="row"><Link to="/"><button className="primary">Wróć do lobby</button></Link></div>
    </div>
  );
}

function Controls({ state: s, send }) {
  if (s.status !== "active" || !s.you) return <div id="controls" />;
  return (
    <div id="controls">
      {s.moves.length < 2 && <button className="link" onClick={() => send({ type: "abort" })}>Przerwij</button>}
      <button className="link" disabled={s.drawOffer === s.you} onClick={() => send({ type: "offer_draw" })}>½ Zaproponuj remis</button>
      <button className="link" onClick={() => { if (confirm("Na pewno chcesz się poddać?")) send({ type: "resign" }); }}>Poddaj się</button>
    </div>
  );
}

// ---------- the page ----------

export default function Game() {
  const { id: gameId } = useParams();
  const [user, setUser] = useUser({ guestPrompt: true });
  const [game, setGame] = useState(null);           // { state, receivedAt }
  const [viewPly, setViewPly] = useState(null);     // null = follow the live position
  const [pendingMove, setPendingMove] = useState(null);
  const [premove, setPremoveState] = useState(null);
  const premoveRef = useRef(null);
  const setPremove = uci => { premoveRef.current = uci; setPremoveState(uci); };
  const gameRef = useRef(null);

  const { send, connLost, missing } = useGameSocket(gameId, !!user, msg => {
    if (msg.type === "error") { toast(msg.message); return; }
    if (msg.type !== "state") return;
    const prev = gameRef.current && gameRef.current.state;
    const next = { state: msg, receivedAt: performance.now() };
    gameRef.current = next;
    setGame(next);
    setPendingMove(null);
    setViewPly(v => (v === null || (prev && v >= prev.fens.length - 1) ? null : v));
    if (prev && msg.moves.length > prev.moves.length) playSound(/x/.test(msg.san[msg.san.length - 1] || ""));
    if (prev && prev.status !== msg.status && msg.status === "finished") playSound(false, true);

    // Our turn has come: play the queued premove if it is legal now, otherwise drop it
    const queued = premoveRef.current;
    if (queued && (msg.status !== "active" || !msg.you)) setPremove(null);
    else if (queued && msg.turn === msg.you) {
      setPremove(null);
      const match = msg.legal.find(m => m === queued) || msg.legal.find(m => m === queued.slice(0, 4) + "q");
      if (match) { setPendingMove(match); send({ type: "move", uci: match }); }
    }
  });

  const state = game && game.state;
  const lastPly = state ? state.fens.length - 1 : 0;
  const ply = viewPly === null ? lastPly : viewPly;
  const goTo = p => setViewPly(Math.max(0, Math.min(lastPly, p)) === lastPly ? null : Math.max(0, Math.min(lastPly, p)));

  // Arrow keys browse the moves
  useEffect(() => {
    if (!state) return;
    const onKey = e => {
      if (e.target.tagName === "INPUT") return;
      if (e.key === "ArrowLeft") goTo(ply - 1);
      else if (e.key === "ArrowRight") goTo(ply + 1);
      else if (e.key === "ArrowUp" || e.key === "Home") goTo(0);
      else if (e.key === "ArrowDown" || e.key === "End") goTo(lastPly);
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const myTurn = state && state.status === "active" && state.you && state.you === state.turn;
  useEffect(() => { document.title = (myTurn ? "Twój ruch · " : "") + "Partia · Szachy"; }, [myTurn]);

  if (user === null) return <GuestPrompt onUser={setUser} />;
  if (!user) return null;
  if (missing) {
    return (
      <><Topbar user={user} active="play" />
        <main><div className="banner" style={{ maxWidth: 420, margin: "60px auto", textAlign: "center" }}>
          <div className="big">Nie ma takiej partii</div>
          <div className="sub">Link jest nieprawidłowy albo partia została usunięta.</div>
          <div className="row"><Link to="/"><button className="primary">Wróć do lobby</button></Link></div>
        </div></main></>
    );
  }
  if (!state) return <Topbar user={user} active="play" />;

  const live = ply === lastPly;
  const bottom = state.you || (state.status === "waiting" && state.isCreator && state.creatorColor === "black" ? "black" : "white");
  const top = bottom === "white" ? "black" : "white";
  const fen = state.fens[ply];

  return (
    <>
      <Topbar user={user} active="play" />
      <main>
        <div className="game">
          <div className="board-wrap">
            <Captures id="captures-top" fen={fen} color={top} />
            <Board
              fen={fen}
              orientation={bottom}
              legal={live ? state.legal : []}
              lastMove={pendingMove || (ply > 0 ? state.moves[ply - 1] : null)}
              check={live && !pendingMove ? state.check : null}
              interactive={live && state.status === "active" && state.you === state.turn}
              premovable={live && state.status === "active" && !!state.you && state.you !== state.turn}
              myColor={state.you ? state.you[0] : null}
              premove={live ? premove : null}
              pendingMove={live ? pendingMove : null}
              onMove={uci => { setPendingMove(uci); send({ type: "move", uci }); }}
              onPremove={setPremove}
            />
            <Captures id="captures-bottom" fen={fen} color={bottom} />
          </div>
          <PlayerRow id="top-player" state={state} color={top} receivedAt={game.receivedAt} />
          <div id="panel"><Panel state={state} gameId={gameId} send={send} receivedAt={game.receivedAt} /></div>
          <MoveList san={state.san} ply={ply} following={viewPly === null} onSelect={goTo} />
          <div className="nav-buttons">
            <button aria-label="Początek partii" onClick={() => goTo(0)}><NavIcon d={ICONS.first} /></button>
            <button aria-label="Poprzedni ruch" onClick={() => goTo(ply - 1)}><NavIcon d={ICONS.prev} /></button>
            <button aria-label="Następny ruch" onClick={() => goTo(ply + 1)}><NavIcon d={ICONS.next} /></button>
            <button aria-label="Aktualna pozycja" onClick={() => goTo(lastPly)}><NavIcon d={ICONS.last} /></button>
          </div>
          <Controls state={state} send={send} />
          <PlayerRow id="bottom-player" state={state} color={bottom} receivedAt={game.receivedAt} />
          <div className="conn-status">{connLost ? "Utracono połączenie — łączę ponownie…" : ""}</div>
        </div>
      </main>
    </>
  );
}
