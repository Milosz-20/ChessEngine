// Talking to the FastAPI backend, plus small text helpers shared by every page.

export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const err = new Error((data && data.detail) || `Błąd ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const TERMINATION = {
  checkmate: "mat",
  resign: "poddanie",
  timeout: "przekroczenie czasu",
  timeout_vs_insufficient: "czas, ale brak materiału do mata",
  stalemate: "pat",
  repetition: "trzykrotne powtórzenie pozycji",
  fifty_moves: "zasada 50 ruchów",
  insufficient_material: "niewystarczający materiał",
  agreement: "za porozumieniem",
};

export function resultText(result) {
  if (result === "1-0") return "Wygrały białe";
  if (result === "0-1") return "Wygrały czarne";
  if (result === "1/2-1/2") return "Remis";
  return "";
}

export function outcomeFor(result, you) {
  if (result === "1/2-1/2") return "draw";
  if ((result === "1-0" && you === "white") || (result === "0-1" && you === "black")) return "win";
  return "loss";
}

export function timeControlText(minutes, increment) {
  return `${minutes === 0.5 ? "½" : minutes}+${increment}`;
}

export function timeControlName(minutes, increment) {
  const total = minutes * 60 + increment * 40; // estimated game length, like most servers
  if (total < 180) return "Bullet";
  if (total < 480) return "Blitz";
  if (total < 1500) return "Rapid";
  return "Klasyczne";
}

// Polish plural: plural(5, "partia", "partie", "partii")
export function plural(n, one, few, many) {
  if (n === 1) return one;
  const d = n % 10, dd = n % 100;
  if (d >= 2 && d <= 4 && !(dd >= 12 && dd <= 14)) return few;
  return many;
}

export function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" });
}

export function formatClock(ms) {
  ms = Math.max(0, ms);
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const pad = n => String(n).padStart(2, "0");
  if (h) return `${h}:${pad(m)}:${pad(s)}`;
  if (ms < 10000) return `${m}:${pad(s)}.${Math.floor((ms % 1000) / 100)}`;
  return `${m}:${pad(s)}`;
}

// Short notifications at the bottom of the screen; <Toaster/> listens for these events.
export function toast(message) {
  window.dispatchEvent(new CustomEvent("app-toast", { detail: message }));
}
