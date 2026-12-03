// Small chess helpers for the browser. The real rules live on the server (Python engine);
// these only help drawing: reading a FEN, guessing premove targets, counting captured pieces.

export const FILES = "abcdefgh";

export function squareName(file, rank) {
  return FILES[file] + (rank + 1);
}

// "rnbqkbnr/pppppppp/..." -> { e1: "wk", e8: "bk", ... }
export function parseFen(fen) {
  const pieces = {};
  fen.split(" ")[0].split("/").forEach((row, i) => {
    const rank = 7 - i;
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { file += Number(ch); continue; }
      pieces[squareName(file, rank)] = (ch === ch.toUpperCase() ? "w" : "b") + ch.toLowerCase();
      file++;
    }
  });
  return pieces;
}

// Show a move immediately, before the server confirms it (castling and en passant included).
export function applyMove(pieces, uci) {
  const next = { ...pieces };
  const from = uci.slice(0, 2), to = uci.slice(2, 4), promo = uci[4];
  const piece = next[from];
  if (!piece) return next;
  delete next[from];
  if (piece[1] === "p" && from[0] !== to[0] && !next[to]) delete next[to[0] + from[1]];
  if (piece[1] === "k" && Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0])) === 2) {
    const rank = from[1];
    const [rf, rt] = to[0] === "g" ? ["h", "f"] : ["a", "d"];
    next[rt + rank] = next[rf + rank];
    delete next[rf + rank];
  }
  next[to] = promo ? piece[0] + promo : piece;
  return next;
}

// Squares a piece can reach by how it moves, ignoring checks and pins.
// live=true: the position as it is now (no castling, pawns capture only real pieces).
// live=false: a premove guess for our next turn (castling allowed while the right still exists).
export function pseudoTargets(pieces, square, myColor, castling, live) {
  const piece = pieces[square];
  if (!piece || piece[0] !== myColor) return [];
  const f0 = FILES.indexOf(square[0]), r0 = Number(square[1]) - 1;
  const at = (f, r) => pieces[squareName(f, r)];
  const on = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
  const own = (f, r) => { const p = at(f, r); return p && p[0] === myColor; };
  const enemy = (f, r) => { const p = at(f, r); return p && p[0] !== myColor; };
  const out = [];
  const add = (f, r) => { if (on(f, r) && !own(f, r)) out.push(squareName(f, r)); };
  const ray = (df, dr) => {
    for (let f = f0 + df, r = r0 + dr; on(f, r) && !own(f, r); f += df, r += dr) {
      out.push(squareName(f, r));
      if (enemy(f, r)) break;               // can't slide through an enemy piece
    }
  };

  const type = piece[1];
  if (type === "n") {
    for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) add(f0 + df, r0 + dr);
  } else if (type === "k") {
    for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) if (df || dr) add(f0 + df, r0 + dr);
    const home = myColor === "w" ? 0 : 7;
    if (!live && f0 === 4 && r0 === home) {
      const free = files => files.every(f => !at(f, home));
      const rook = f => at(f, home) === myColor + "r";
      if (castling.includes(myColor === "w" ? "K" : "k") && rook(7) && free([5, 6])) add(6, home);
      if (castling.includes(myColor === "w" ? "Q" : "q") && rook(0) && free([1, 2, 3])) add(2, home);
    }
  } else if (type === "p") {
    const dir = myColor === "w" ? 1 : -1;
    const startRank = myColor === "w" ? 1 : 6;
    const empty = (f, r) => on(f, r) && !at(f, r);
    if (live) {
      if (empty(f0, r0 + dir)) {
        add(f0, r0 + dir);
        if (r0 === startRank && empty(f0, r0 + 2 * dir)) add(f0, r0 + 2 * dir);
      }
    } else {
      add(f0, r0 + dir);
      if (r0 === startRank && !own(f0, r0 + dir)) add(f0, r0 + 2 * dir);
    }
    // diagonals only where there is something to capture right now
    for (const df of [-1, 1]) if (on(f0 + df, r0 + dir) && enemy(f0 + df, r0 + dir)) add(f0 + df, r0 + dir);
  } else {
    const dirs = [];
    if (type !== "b") dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
    if (type !== "r") dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    for (const [df, dr] of dirs) ray(df, dr);
  }
  return out;
}

// ---------- captured pieces ----------

const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
export const CAPTURE_ORDER = ["p", "n", "b", "r", "q"];

// What each side has taken (pieces missing from the opponent's starting set) and who is ahead.
export function material(fen) {
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const piece of Object.values(parseFen(fen))) {
    if (piece[1] !== "k") count[piece[0]][piece[1]]++;
  }
  const score = c => CAPTURE_ORDER.reduce((sum, t) => sum + count[c][t] * VALUE[t], 0);
  const takenFrom = c => {
    const taken = {};
    // a promoted piece makes its type "over-full"; it then cancels one captured pawn
    let extra = 0;
    for (const t of ["n", "b", "r", "q"]) extra += Math.max(0, count[c][t] - START_COUNT[t]);
    for (const t of CAPTURE_ORDER) taken[t] = Math.max(0, START_COUNT[t] - count[c][t]);
    taken.p = Math.max(0, taken.p - extra);
    return taken;
  };
  return { white: takenFrom("b"), black: takenFrom("w"), diff: score("w") - score("b") };
}
