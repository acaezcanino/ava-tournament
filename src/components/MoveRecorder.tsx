"use client";
import { Chess, type Square } from "chess.js";
import { useMemo, useState } from "react";
const glyph:Record<string,string>={wk:"♔",wq:"♕",wr:"♖",wb:"♗",wn:"♘",wp:"♙",bk:"♚",bq:"♛",br:"♜",bb:"♝",bn:"♞",bp:"♟"};
const files="abcdefgh";
function readGame(pgn:string) { const game=new Chess(); if(pgn.trim()) game.loadPgn(pgn); return game; }
export function MoveRecorder({initialPgn="",readOnly=false,onChange}:{initialPgn?:string;readOnly?:boolean;onChange?:(pgn:string)=>void}) {
  const [pgn,setPgn]=useState(initialPgn), [selected,setSelected]=useState<Square|null>(null);
  const [promotion,setPromotion]=useState<"q"|"r"|"b"|"n">("q");
  const [cursor,setCursor]=useState<number|null>(null);
  const [message,setMessage]=useState("");
  const parsed=useMemo(()=>{try{const g=readGame(pgn);return {error:"",moves:g.history(),full:g};}catch{return {error:"Invalid PGN",moves:[] as string[],full:new Chess()};}},[pgn]);
  const replay=useMemo(()=>{const g=new Chess();const count=cursor===null?parsed.moves.length:cursor;for(const move of parsed.moves.slice(0,count)) g.move(move);return g;},[parsed,cursor]);
  const playSquare=(square:Square)=>{
    if(readOnly||parsed.error)return;
    const g=readGame(pgn);
    if(!selected){if(g.get(square)?.color===g.turn())setSelected(square);return;}
    if(selected===square){setSelected(null);return;}
    try{g.move({from:selected,to:square,promotion});const next=g.pgn();setPgn(next);onChange?.(next);setCursor(null);setSelected(null);setMessage("");}
    catch {setSelected(g.get(square)?.color===g.turn()?square:null);setMessage("Illegal move. Select a piece and its legal destination.");}
  };
  const undo=()=>{const g=readGame(pgn);g.undo();const next=g.pgn();setPgn(next);onChange?.(next);setSelected(null);setCursor(null);};
  const copy=async()=>{try{await navigator.clipboard.writeText(pgn);setMessage("PGN copied.");}catch{setMessage("Clipboard unavailable. Copy from the PGN field.");}};
  return <div className="recorder"><div className="chessBoard" role="group" aria-label="Chessboard, white at bottom">{Array.from({length:64},(_,i)=>{const row=Math.floor(i/8),col=i%8,sq=(files[col]+(8-row)) as Square;const piece=replay.get(sq);const color=(row+col)%2===0?"lightSquare":"darkSquare";return <button type="button" disabled={readOnly} key={sq} title={sq} aria-label={sq+(piece?` ${piece.color} ${piece.type}`:"")} className={`chessSquare ${color} ${selected===sq?"selectedSquare":""}`} onClick={()=>playSquare(sq)}><span className={piece?.color==="w"?"whiteGlyph":"blackGlyph"}>{piece?glyph[piece.color+piece.type]:""}</span>{col===0&&<small className="rankLabel">{8-row}</small>}{row===7&&<small className="fileLabel">{files[col]}</small>}</button>})}</div><div className="moveAside"><div className="panelHead"><h4>{readOnly?"Recorded moves":"Record moves"}</h4><span>{parsed.moves.length} ply</span></div><p className="tiny muted">{readOnly?"Replay the saved notation.":"Click a piece, then its destination. Validate moves before saving the match result."}</p><div className="moveHistory">{parsed.moves.length?parsed.moves.map((move,i)=><button type="button" key={i} className={cursor===i+1?"moveActive":""} onClick={()=>setCursor(i+1)}>{i%2===0?`${Math.floor(i/2)+1}. `:""}{move}</button>):<span className="muted">No moves recorded yet.</span>}</div><div className="moveActions"><button type="button" className="smallButton" onClick={()=>setCursor(Math.max(0,(cursor??parsed.moves.length)-1))}>◀</button><button type="button" className="smallButton" onClick={()=>setCursor(Math.min(parsed.moves.length,(cursor??parsed.moves.length)+1))}>▶</button><button type="button" className="smallButton" onClick={()=>setCursor(null)}>Latest</button>{!readOnly&&<><button type="button" className="smallButton" onClick={undo}>Undo</button><button type="button" className="smallButton" onClick={copy}>Copy PGN</button></>}</div>{!readOnly&&<><label className="tiny" htmlFor="promotion">Promotion piece</label><select id="promotion" value={promotion} onChange={e=>setPromotion(e.target.value as "q"|"r"|"b"|"n")}><option value="q">Queen</option><option value="r">Rook</option><option value="b">Bishop</option><option value="n">Knight</option></select><label className="tiny" htmlFor="pgn-input">Import or edit PGN</label><textarea id="pgn-input" rows={3} value={pgn} onChange={e=>{setPgn(e.target.value);onChange?.(e.target.value);setCursor(null)}} placeholder="1. e4 e5 2. Nf3 Nc6" /></>}{(message||parsed.error)&&<p className="tiny">{message||parsed.error}</p>}</div></div>;
}
