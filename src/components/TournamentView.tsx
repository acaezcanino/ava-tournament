"use client";
import { useEffect, useMemo, useState } from "react";
import type { TournamentData } from "@/lib/db";
import { standings, nextOpponent, type Result } from "@/lib/tournament";
import { MoveRecorder } from "./MoveRecorder";
import { useRouter } from "next/navigation";
import { SignInButton, useAuth } from "@clerk/nextjs";

const RESULT_NAME: Record<Exclude<Result,null>,string> = {"1-0":"1–0","0-1":"0–1","1/2-1/2":"½–½","forfeit-white":"White by forfeit","forfeit-black":"Black by forfeit"};
function Registration({tournamentId, enabled}:{tournamentId:string;enabled:boolean}) {
  // Auth hooks cannot run in demo without ClerkProvider; real registration stays in separate child.
  return enabled?<RegisteredJoin id={tournamentId}/>:<span className="muted">Registration is available after Clerk + Supabase configuration.</span>;
}
function RegisteredJoin({id}:{id:string}) {
  const {isSignedIn} = useAuth(); const router=useRouter(); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false);
  if(!isSignedIn) return <SignInButton mode="modal"><button className="button">Sign in to join</button></SignInButton>;
  return <><button className="button" disabled={busy} onClick={async()=>{setBusy(true);try{const r=await fetch(`/api/tournaments/${id}/register`,{method:"POST"});const b=await r.json();setMessage(b.error||"Registration submitted.");router.refresh();}catch{setMessage("Request failed.")}finally{setBusy(false)}}}>Join tournament</button>{message&&<p className="small">{message}</p>}</>;
}
export function TournamentView({initial,registrationEnabled=false}:{initial:TournamentData;registrationEnabled?:boolean}){
  const [matches,setMatches]=useState(initial.matches);
  useEffect(()=>{if(!initial.demo)setMatches(initial.matches);},[initial]);
  const [tab,setTab]=useState<"pairings"|"standings"|"players">("pairings");
  const [showMoveId,setShowMoveId]=useState<string|null>(null);
  const [selectedPlayer,setSelectedPlayer]=useState(initial.players[0]?.id||"");
  const rows=useMemo(()=>standings(initial.players,matches),[matches,initial.players]);
  const current=initial.players.find(p=>p.id===selectedPlayer);
  const next=current?nextOpponent(current.id,matches,initial.players):null;
  const rounds=[...new Set(matches.map(m=>m.round))].sort((a,b)=>a-b);
  const lookup=(id:string)=>initial.players.find(p=>p.id===id)?.name||"Unknown";
  const completed=matches.filter(m=>m.result).length;
  const hasActualResults=matches.length>0&&completed===matches.length;
  return <section className="event"><div className="eventHeading"><div><div className="eyebrow">{initial.demo?"ILLUSTRATIVE DATA · NOT A LIVE EVENT":`TOURNAMENT · ${initial.status.toUpperCase()}`}</div><h2>{initial.name}</h2><p>{initial.venue}{initial.startsAt?` · ${new Date(initial.startsAt).toLocaleDateString()}`:""}</p></div><div className="stats"><div><strong>{initial.players.length}</strong><span>Players</span></div><div><strong>{rounds.length}</strong><span>Rounds</span></div><div><strong>{completed}/{matches.length}</strong><span>Results</span></div></div></div>
  {initial.demo?<div className="notice"><strong>Preview only:</strong> Practice with results below. Changes stay in this browser session and are not saved to the database.</div>:<div className="notice">Public results are entered by the organizer after over-the-board play. Refresh to see newly confirmed results.</div>}
  <div className="split"><div className="panel"><div className="panelHead"><h3>Follow a player</h3><span>Next pairing</span></div><select value={selectedPlayer} onChange={e=>setSelectedPlayer(e.target.value)} aria-label="Choose player">{initial.players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>{next?<div className="nextMatch"><small>ROUND {next.match.round} · BOARD {next.match.board}</small><strong>{current?.name} <em>vs</em> {next.opponent.name}</strong><span>{next.match.whiteId===selectedPlayer?"You play White":"You play Black"}</span></div>:<div className="nextMatch"><strong>{hasActualResults?"Tournament complete":"No scheduled match"}</strong></div>}
  <div className="registration"><h4>Playing in this tournament?</h4><Registration tournamentId={initial.id} enabled={!initial.demo && registrationEnabled}/></div></div>
  <div className="panel mainPanel"><div className="tabbar"><button className={tab==="pairings"?"active":""} onClick={()=>setTab("pairings")}>Pairings</button><button className={tab==="standings"?"active":""} onClick={()=>setTab("standings")}>Standings</button><button className={tab==="players"?"active":""} onClick={()=>setTab("players")}>Players</button></div>
  {tab==="pairings"?<div className="roundList">{rounds.length?rounds.map(r=><div key={r} className="roundGroup"><div className="roundTitle"><strong>Round {r}</strong><span>{matches.filter(m=>m.round===r&&m.result).length} / {matches.filter(m=>m.round===r).length} finished</span></div>{matches.filter(m=>m.round===r).map(m=><div key={m.id} className="matchRow"><span className="boardNumber">#{m.board}</span><div className="matchNames"><span><b className="pieceBadge white">♔</b>{lookup(m.whiteId)}</span><span><b className="pieceBadge black">♚</b>{lookup(m.blackId)}</span></div><div className="matchResult">{m.result?RESULT_NAME[m.result]:"Pending"}</div><button className="smallButton" onClick={()=>setShowMoveId(showMoveId===m.id?null:m.id)}>{showMoveId===m.id?"Close":"Moves"}</button>{initial.demo&&<select className="resultSelect" aria-label={`Practice result for round ${m.round}, board ${m.board}`} value={m.result||""} onChange={e=>setMatches(old=>old.map(x=>x.id===m.id?{...x,result:e.target.value as Result||null}:x))}><option value="">Try result</option><option value="1-0">White wins</option><option value="0-1">Black wins</option><option value="1/2-1/2">Draw</option></select>}{showMoveId===m.id&&<div className="movesWrap"><MoveRecorder initialPgn={m.pgn||""} readOnly/></div>}</div>)}</div>):<p>No pairings yet. The organizer must publish the schedule.</p>}</div>:tab==="standings"?<div className="tableScroll"><table><thead><tr><th>Place</th><th>Player</th><th>Pts</th><th>W</th><th>D</th><th>L</th><th>SB*</th></tr></thead><tbody>{rows.map(r=><tr key={r.player.id}><td>#{r.place}</td><td><strong>{r.player.name}</strong></td><td><strong>{r.points}</strong></td><td>{r.wins}</td><td>{r.draws}</td><td>{r.losses}</td><td>{r.sb.toFixed(2)}</td></tr>)}</tbody></table><p className="tiny muted">* Sonneborn–Berger tiebreak: scores of defeated opponents plus half the scores of drawn opponents. For official events, publish the tiebreak order before play.</p></div>:<div className="tableScroll"><table><thead><tr><th>Player</th><th>Seed rating (optional)</th><th>Played</th></tr></thead><tbody>{rows.map(r=><tr key={r.player.id}><td>{r.player.name}</td><td>{r.player.rating??"Unrated"}</td><td>{r.played}</td></tr>)}</tbody></table></div>}</div></div>
  </section>;
}
