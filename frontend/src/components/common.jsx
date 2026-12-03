// Small building blocks used on every page.
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api.js";
import { KNIGHT_MARKUP, pieceMarkup } from "../lib/pieces.js";

// The markup comes from our own pieces.js (fixed SVG shapes), never from user input.
export function Piece({ piece }) {
  return (
    <svg className={`piece-svg ${piece[0] === "w" ? "white" : "black"}`} viewBox="0 0 100 100"
         aria-hidden="true" dangerouslySetInnerHTML={{ __html: pieceMarkup(piece) }} />
  );
}

export function Logo() {
  return <svg className="logo-svg" viewBox="0 0 100 100" aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: KNIGHT_MARKUP }} />;
}

export function ColorDot({ color }) {
  return <span className={`dot-color ${color}`} />;
}

export function Topbar({ user, active }) {
  const navigate = useNavigate();
  const logout = async () => {
    await api("/api/logout", { method: "POST" });
    navigate("/login");
  };
  return (
    <header className="topbar">
      <Link className="brand" to="/"><Logo />Szachy</Link>
      <nav>
        <Link to="/" className={active === "play" ? "active" : ""}>Graj</Link>
        <Link to="/history" className={active === "history" ? "active" : ""}>Historia</Link>
      </nav>
      <div className="spacer" />
      {user && (
        <div className="user">
          <span className="who"><b>{user.username}</b>{user.guest && <span className="muted"> · gość</span>}</span>
          {user.guest
            ? <Link to="/login">Załóż konto</Link>
            : <button className="link" onClick={logout}>Wyloguj</button>}
        </div>
      )}
    </header>
  );
}

export function Toaster() {
  const [message, setMessage] = useState(null);
  useEffect(() => {
    let timer;
    const onToast = e => {
      setMessage(e.detail);
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(null), 2600);
    };
    window.addEventListener("app-toast", onToast);
    return () => { window.removeEventListener("app-toast", onToast); clearTimeout(timer); };
  }, []);
  return <div className={`toast${message ? " show" : ""}`}>{message}</div>;
}

// Loads the logged-in user. Without a session it sends the visitor to the login page,
// or - with guestPrompt (game links) - offers to play straight away as a guest.
export function useUser({ guestPrompt = false } = {}) {
  const [user, setUser] = useState(undefined);   // undefined = loading, null = needs guest choice
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    let alive = true;
    api("/api/me").then(u => alive && setUser(u)).catch(e => {
      if (!alive) return;
      if (e.status !== 401) throw e;
      if (guestPrompt) setUser(null);
      else navigate("/login?next=" + encodeURIComponent(location.pathname), { replace: true });
    });
    return () => { alive = false; };
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  return [user, setUser];
}

export function GuestPrompt({ onUser }) {
  const location = useLocation();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const play = async () => {
    setBusy(true);
    try { onUser(await api("/api/guest", { method: "POST" })); }
    catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <main>
      <div className="auth">
        <div className="brand-big"><Logo /><h1>Zaproszenie do partii</h1>
          <div className="muted">Zagraj od razu jako gość albo zaloguj się na swoje konto.</div></div>
        <button className="primary block" onClick={play} disabled={busy}>Graj jako gość</button>
        <div className="error-text">{error}</div>
        <div className="guest-alt">Masz konto? <Link to={"/login?next=" + encodeURIComponent(location.pathname)}>Zaloguj się</Link></div>
      </div>
    </main>
  );
}
