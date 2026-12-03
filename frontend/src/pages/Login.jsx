import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { Logo } from "../components/common.jsx";

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState("login");   // "login" | "register"
  const [form, setForm] = useState({ username: "", password: "", password2: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // only same-site paths are allowed as the place to come back to
  const next = (() => {
    const n = params.get("next");
    return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
  })();

  // Already logged in? Go straight on.
  useEffect(() => { api("/api/me").then(() => navigate(next, { replace: true })).catch(() => {}); }, []);  // eslint-disable-line

  useEffect(() => { document.title = "Zaloguj się · Szachy"; }, []);

  const set = field => e => setForm(f => ({ ...f, [field]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError("");
    const username = form.username.trim();
    if (!username || !form.password) return setError("Uzupełnij nazwę użytkownika i hasło.");
    if (mode === "register" && form.password !== form.password2) return setError("Hasła nie są takie same.");
    setBusy(true);
    try {
      await api(mode === "login" ? "/api/login" : "/api/register", { method: "POST", body: { username, password: form.password } });
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function playAsGuest() {
    try {
      await api("/api/guest", { method: "POST" });
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main>
      <div className="auth">
        <div className="brand-big"><Logo /><h1>Szachy</h1><div className="muted">Graj z przyjaciółmi w przeglądarce</div></div>
        <div className="segmented">
          {[["login", "Logowanie"], ["register", "Rejestracja"]].map(([m, label]) => (
            <button key={m} type="button" className={mode === m ? "selected" : ""}
                    onClick={() => { setMode(m); setError(""); }}>{label}</button>
          ))}
        </div>
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="username">Nazwa użytkownika</label>
            <input id="username" autoComplete="username" maxLength={20} value={form.username} onChange={set("username")} />
          </div>
          <div className="field">
            <label htmlFor="password">Hasło</label>
            <input id="password" type="password" value={form.password} onChange={set("password")}
                   autoComplete={mode === "login" ? "current-password" : "new-password"} />
          </div>
          {mode === "register" && (
            <div className="field">
              <label htmlFor="password2">Powtórz hasło</label>
              <input id="password2" type="password" autoComplete="new-password" value={form.password2} onChange={set("password2")} />
            </div>
          )}
          <button className="primary block" type="submit" disabled={busy} style={{ marginTop: 8 }}>
            {mode === "login" ? "Zaloguj się" : "Załóż konto"}
          </button>
          <div className="error-text">{error}</div>
        </form>
        <div className="guest-alt">albo <button className="link accent" onClick={playAsGuest}>graj jako gość</button></div>
      </div>
    </main>
  );
}
