"use client";

import { Chess, type Move, type Square } from "chess.js";
import { useMemo, useState } from "react";

type PromotionPiece = "q" | "r" | "b" | "n";

const GLYPHS: Record<string, string> = {
  wk: "♔",
  wq: "♕",
  wr: "♖",
  wb: "♗",
  wn: "♘",
  wp: "♙",
  bk: "♚",
  bq: "♛",
  br: "♜",
  bb: "♝",
  bn: "♞",
  bp: "♟",
};

const FILES = "abcdefgh";
const RANKS = [8, 7, 6, 5, 4, 3, 2, 1];

function readGame(pgn: string): Chess {
  const game = new Chess();
  if (pgn.trim()) game.loadPgn(pgn);
  return game;
}

type Parsed = { error: string; moves: Move[] };

function parsePgn(pgn: string): Parsed {
  try {
    return { error: "", moves: readGame(pgn).history({ verbose: true }) };
  } catch {
    return { error: "Invalid PGN", moves: [] };
  }
}

type Props = {
  initialPgn?: string;
  pgn?: string;
  readOnly?: boolean;
  onChange?: (pgn: string) => void;
};

export function MoveRecorder({
  initialPgn = "",
  pgn: controlledPgn,
  readOnly = false,
  onChange,
}: Props) {
  const [localPgn, setPgn] = useState(initialPgn);
  const pgn = controlledPgn ?? localPgn;
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<PromotionPiece>("q");
  // null means "show the latest position"
  const [cursor, setCursor] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [message, setMessage] = useState("");

  const parsed = useMemo(() => parsePgn(pgn), [pgn]);
  const total = parsed.moves.length;
  const shown = cursor === null ? total : cursor;

  const replay = useMemo(() => {
    const game = new Chess();
    for (const move of parsed.moves.slice(0, shown)) game.move(move.san);
    return game;
  }, [parsed, shown]);

  const lastMove = shown > 0 ? parsed.moves[shown - 1] : null;

  const legalTargets = useMemo(() => {
    if (!selected || cursor !== null) return new Set<string>();
    return new Set(replay.moves({ square: selected, verbose: true }).map((m) => m.to));
  }, [selected, cursor, replay]);

  function commit(next: string) {
    if (controlledPgn === undefined) setPgn(next);
    onChange?.(next);
  }

  function playSquare(square: Square) {
    if (readOnly || parsed.error) return;
    if (cursor !== null) {
      setMessage("Press Latest before recording more moves.");
      return;
    }
    const game = readGame(pgn);
    if (!selected) {
      if (game.get(square)?.color === game.turn()) setSelected(square);
      return;
    }
    if (selected === square) {
      setSelected(null);
      return;
    }
    try {
      game.move({ from: selected, to: square, promotion });
      commit(game.pgn());
      setSelected(null);
      setMessage("");
    } catch {
      setSelected(game.get(square)?.color === game.turn() ? square : null);
      setMessage("Illegal move. Select a piece and its legal destination.");
    }
  }

  function undo() {
    const game = readGame(pgn);
    game.undo();
    commit(game.pgn());
    setSelected(null);
    setCursor(null);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(pgn);
      setMessage("PGN copied.");
    } catch {
      setMessage("Clipboard unavailable. Copy from the PGN field.");
    }
  }

  const ranks = flipped ? [...RANKS].reverse() : RANKS;
  const files = flipped ? [...FILES].reverse() : [...FILES];

  return (
    <div className="recorder">
      <div className="boardWrap">
        <div
          className="chessBoard"
          role="group"
          aria-label={`Chessboard, ${flipped ? "black" : "white"} at bottom`}
        >
          {ranks.map((rank, row) =>
            files.map((file, col) => {
              const sq = `${file}${rank}` as Square;
              const piece = replay.get(sq);
              const shade = (FILES.indexOf(file) + rank) % 2 === 0 ? "lightSquare" : "darkSquare";
              const classes = [
                "chessSquare",
                shade,
                selected === sq ? "selectedSquare" : "",
                legalTargets.has(sq) ? "legalTarget" : "",
                lastMove && (lastMove.from === sq || lastMove.to === sq) ? "lastMove" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <button
                  type="button"
                  key={sq}
                  disabled={readOnly}
                  title={sq}
                  aria-label={
                    sq + (piece ? ` ${piece.color === "w" ? "white" : "black"} ${piece.type}` : "")
                  }
                  className={classes}
                  onClick={() => playSquare(sq)}
                >
                  <span className={piece?.color === "w" ? "whiteGlyph" : "blackGlyph"}>
                    {piece ? GLYPHS[piece.color + piece.type] : ""}
                  </span>
                  {col === 0 && <small className="rankLabel">{rank}</small>}
                  {row === 7 && <small className="fileLabel">{file}</small>}
                </button>
              );
            }),
          )}
        </div>
      </div>

      <div className="moveAside">
        <div className="panelHead">
          <h4>{readOnly ? "Recorded moves" : "Record moves"}</h4>
          <span>{total} ply</span>
        </div>
        <p className="tiny muted">
          {readOnly
            ? "Replay the saved notation."
            : "Click a piece, then its destination. Moves are checked for legality; the game itself is played over the board."}
        </p>

        <div className="moveHistory">
          {total ? (
            parsed.moves.map((move, i) => (
              <button
                type="button"
                key={i}
                className={shown === i + 1 ? "moveActive" : ""}
                aria-current={shown === i + 1 ? "step" : undefined}
                onClick={() => setCursor(i + 1)}
              >
                {i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ""}
                {move.san}
              </button>
            ))
          ) : (
            <span className="muted">No moves recorded yet.</span>
          )}
        </div>

        <div className="moveActions">
          <button
            type="button"
            className="smallButton"
            aria-label="Previous move"
            disabled={shown === 0}
            onClick={() => setCursor(Math.max(0, shown - 1))}
          >
            ◀
          </button>
          <button
            type="button"
            className="smallButton"
            aria-label="Next move"
            disabled={shown >= total}
            onClick={() => setCursor(Math.min(total, shown + 1))}
          >
            ▶
          </button>
          <button type="button" className="smallButton" onClick={() => setCursor(null)}>
            Latest
          </button>
          <button
            type="button"
            className="smallButton"
            aria-pressed={flipped}
            onClick={() => setFlipped((f) => !f)}
          >
            Flip board
          </button>
          {!readOnly && (
            <>
              <button type="button" className="smallButton" onClick={undo} disabled={total === 0}>
                Undo
              </button>
              <button type="button" className="smallButton" onClick={copy}>
                Copy PGN
              </button>
            </>
          )}
        </div>

        {!readOnly && (
          <>
            <label htmlFor="promotion">Promotion piece</label>
            <select
              id="promotion"
              value={promotion}
              onChange={(e) => setPromotion(e.target.value as PromotionPiece)}
            >
              <option value="q">Queen</option>
              <option value="r">Rook</option>
              <option value="b">Bishop</option>
              <option value="n">Knight</option>
            </select>

            <label htmlFor="pgn-input">Import or edit PGN</label>
            <textarea
              id="pgn-input"
              rows={3}
              value={pgn}
              onChange={(e) => {
                commit(e.target.value);
                setCursor(null);
                setSelected(null);
              }}
              placeholder="1. e4 e5 2. Nf3 Nc6"
            />
          </>
        )}

        {(message || parsed.error) && (
          <p className="tiny" role="status">
            {message || parsed.error}
          </p>
        )}
      </div>
    </div>
  );
}
