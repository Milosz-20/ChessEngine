// Interactive chessboard. It only draws and collects the player's intent; whether a move is
// legal is decided by the server, which sends the list of legal moves (UCI strings like "e2e4").
//
// Modes:
//  - interactive: our turn, pieces move along the server's legal moves
//  - premovable:  opponent's turn, own pieces can be picked to queue a premove
//  - neither:     spectating or browsing old positions
import { useEffect, useMemo, useRef, useState } from "react";
import { FILES, applyMove, parseFen, pseudoTargets, squareName } from "../lib/chess.js";
import { PIECE_NAMES } from "../lib/pieces.js";
import { Piece } from "./common.jsx";

export default function Board({
  fen, orientation = "white", legal = [], lastMove = null, check = null,
  interactive = false, premovable = false, myColor = null, premove = null,
  pendingMove = null, onMove, onPremove,
}) {
  const boardRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [drag, setDrag] = useState(null);           // { from, x, y, hover }
  const [promotion, setPromotion] = useState(null); // { from, to }
  const [flashId, setFlashId] = useState(0);        // bumps to replay the "you're in check" flash

  // A move we already sent is shown at once; the server's next state replaces it.
  const pieces = useMemo(() => {
    const p = parseFen(fen);
    return pendingMove ? applyMove(p, pendingMove) : p;
  }, [fen, pendingMove]);
  const castling = fen.split(" ")[2] || "-";
  const canAct = interactive && !pendingMove;
  const canPremove = premovable && !interactive;

  // Clear the selection whenever the position changes
  useEffect(() => { setSelected(null); setPromotion(null); }, [fen, interactive]);

  function targetsFrom(square) {
    if (canAct) {
      const out = new Set();
      for (const m of legal) if (m.startsWith(square)) out.add(m.slice(2, 4));
      // in check, still hint every piece's normal moves; the illegal ones flash the king when tried
      if (check) for (const t of pseudoTargets(pieces, square, myColor, castling, true)) out.add(t);
      return [...out];
    }
    if (canPremove) return pseudoTargets(pieces, square, myColor, castling, false);
    return [];
  }

  function squareAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const sq = el && el.closest && el.closest(".sq");
    return sq && boardRef.current.contains(sq) ? sq.dataset.square : null;
  }

  function attempt(from, to) {
    setSelected(null);
    if (!canAct && canPremove) {
      const piece = pieces[from];
      const lastRank = myColor === "w" ? "8" : "1";
      onPremove(from + to + (piece && piece[1] === "p" && to[1] === lastRank ? "q" : ""));
      return;
    }
    const options = legal.filter(m => m.startsWith(from + to));
    if (!options.length) {
      if (check) setFlashId(id => id + 1);   // a real attempt to make a move the check forbids
      return;
    }
    if (options.length > 1) { setPromotion({ from, to }); return; }
    onMove(options[0]);
  }

  function onPointerDown(e) {
    if (e.button !== 0 || promotion) return;
    const square = squareAt(e.clientX, e.clientY);
    if (!square) return;
    if (selected && targetsFrom(selected).includes(square)) {   // second click of click-click
      attempt(selected, square);
      return;
    }
    if (targetsFrom(square).length) {
      setSelected(square);
      setDrag({ from: square, x: e.clientX, y: e.clientY, hover: null });
      e.preventDefault();
    } else if (selected || premove) {
      // clicking anywhere else cancels the selection and any queued premove
      setSelected(null);
      if (premove) onPremove(null);
    }
  }

  // While dragging, follow the pointer anywhere on the page
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const latest = useRef(null);              // newest handlers, so the window listeners never go stale
  latest.current = { targetsFrom, attempt };
  useEffect(() => {
    if (!drag) return;
    const move = e => {
      const hover = squareAt(e.clientX, e.clientY);
      setDrag(d => d && { ...d, x: e.clientX, y: e.clientY, hover });
    };
    const up = e => {
      const { from } = dragRef.current;
      setDrag(null);
      const to = squareAt(e.clientX, e.clientY);
      if (to && to !== from && latest.current.targetsFrom(from).includes(to)) latest.current.attempt(from, to);
      // dropping back on the origin keeps it selected for a click-click move
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [drag !== null]);  // eslint-disable-line react-hooks/exhaustive-deps

  // The flash is a short-lived element; it removes itself after the animation
  const [flashOn, setFlashOn] = useState(false);
  useEffect(() => {
    if (!flashId) return;
    setFlashOn(true);
    const t = setTimeout(() => setFlashOn(false), 850);
    return () => clearTimeout(t);
  }, [flashId]);

  const targets = selected ? targetsFrom(selected) : [];
  const lastFrom = lastMove && lastMove.slice(0, 2), lastTo = lastMove && lastMove.slice(2, 4);
  const preFrom = premove && premove.slice(0, 2), preTo = premove && premove.slice(2, 4);
  const squareSize = boardRef.current ? boardRef.current.clientWidth / 8 : 60;

  const squares = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const rank = orientation === "white" ? 7 - row : row;
      const file = orientation === "white" ? col : 7 - col;
      const name = squareName(file, rank);
      const piece = pieces[name];
      const cls = ["sq", (file + rank) % 2 === 0 ? "dark" : "light"];
      if (name === lastFrom || name === lastTo) cls.push("last");
      if (name === selected) cls.push("selected");
      if (targets.includes(name)) cls.push("target", ...(piece ? ["capture"] : []));
      if (name === preFrom || name === preTo) cls.push("premove");
      if (targetsFrom(name).length) cls.push("movable");
      if (drag && drag.hover === name && targetsFrom(drag.from).includes(name)) cls.push("hover");
      if (drag && drag.from === name) cls.push("drag-origin");
      squares.push(
        <div key={name} className={cls.join(" ")} data-square={name}>
          {col === 0 && <span className="coord rank">{rank + 1}</span>}
          {row === 7 && <span className="coord file">{FILES[file]}</span>}
          {flashOn && name === check && <span key={flashId} className="flash-fx" />}
          {piece && <div className="piece"><Piece piece={piece} /></div>}
        </div>
      );
    }
  }

  let promoBox = null;
  if (promotion) {
    const color = pieces[promotion.from][0];
    const file = FILES.indexOf(promotion.to[0]);
    const col = orientation === "white" ? file : 7 - file;
    const rank = Number(promotion.to[1]) - 1;
    const fromTop = (orientation === "white" ? 7 - rank : rank) < 4;
    const order = fromTop ? ["q", "n", "r", "b"] : ["b", "r", "n", "q"];
    promoBox = (
      <>
        <div className="promo-backdrop" onPointerDown={e => { e.stopPropagation(); setPromotion(null); setSelected(null); }} />
        <div className="promo" onPointerDown={e => e.stopPropagation()}
             style={{ left: `${col * 12.5}%`, width: "12.5%", height: "50%", [fromTop ? "top" : "bottom"]: 0 }}>
          {order.map(p => (
            <button key={p} title={PIECE_NAMES[p]}
                    onClick={() => { const { from, to } = promotion; setPromotion(null); onMove(from + to + p); }}>
              <div className="piece"><Piece piece={color + p} /></div>
            </button>
          ))}
        </div>
      </>
    );
  }

  return (
    <div ref={boardRef} className={`board${canAct || canPremove ? " interactive" : ""}`}
         onPointerDown={onPointerDown}
         onContextMenu={e => { e.preventDefault(); setSelected(null); if (premove) onPremove(null); }}>
      {squares}
      {promoBox}
      {drag && pieces[drag.from] && (
        <div className="piece dragging" style={{ left: drag.x, top: drag.y, width: squareSize, height: squareSize }}>
          <Piece piece={pieces[drag.from]} />
        </div>
      )}
    </div>
  );
}
