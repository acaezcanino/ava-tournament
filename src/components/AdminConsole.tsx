"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { TournamentData } from "@/lib/db";
import type { Result } from "@/lib/tournament";
import { MoveRecorder } from "./MoveRecorder";
export function AdminConsole({initial}:{initial:TournamentData|null}) {
  const router=useRouter();
  const [name,setName]=useState("Chess Club Round Robin"),[venue,setVenue]=useState(""),[capacity,setCapacity]=useState(16);
  const [newPlayer,setNewPlayer]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const [matchId,setMatchId]=useState(initial?.matches.find(m=>!m.result)?.id||"");
  const [result,setResult]=useState<Result>("1-0"),[pgn,setPgn]=useState("");
  useEffect(()=>{if(!initial?.matches.some(m=>m.id===matchId && !m.result)) setMatchId(initial?.matches.find(m=>!m.result)?.id||"");},[initial,matchId]);
  const selectedMatch=initial?.matches.find(m=>m.id===matchId && !m.result);
  const playerName=(id:string)=>initial?.players.find(p=>p.id===id)?.name||"Unknown";
  const request=async(url:string,payload?:unknown)=>{
    setBusy(true);setNotice("");
    try{const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload||{})});const data=await r.json();
      if(!r.ok) throw new Error(data.error||`Request failed (${r.status})`);
      setNotice(data.message||"Saved successfully.");router.refresh();return true;
    }catch(error){setNotice(error instanceof Error?error.message:"Request failed.");return false;}finally{setBusy(false);}
  };
  return <div className="adminLayout"><div className="eyebrow">PRIVATE · ORGANIZER CONTROLS</div><h1>Organizer dashboard</h1><p>Set up the tournament, add players, publish the full schedule, and manually enter official results after every game.</p>{notice&&<div className="notice">{notice}</div>}
  {!initial?<div className="card"><h2>Create first tournament</h2><div className="formGrid"><label>Event name<input value={name} onChange={e=>setName(e.target.value)}/></label><label>Venue<input value={venue} onChange={e=>setVenue(e.target.value)} placeholder="Venue / room"/></label><label>Maximum players<input type="number" min="2" max="128" value={capacity} onChange={e=>setCapacity(Number(e.target.value))}/></label></div><button className="button" disabled={busy} onClick={()=>request("/api/admin/tournaments",{name,venue,capacity})}>Create tournament</button></div>:<><div className="card"><div className="panelHead"><div><h2>{initial.name}</h2><p>{initial.players.length} registered · {initial.status}</p></div><Link className="smallButton" href={`/t/${initial.id}`}>Public view ↗</Link></div>{initial.status==="registration"&&<><label>Add in-person participant<input value={newPlayer} placeholder="Player's full name" onChange={e=>setNewPlayer(e.target.value)}/></label><div className="row"><button className="button" disabled={busy||!newPlayer.trim()} onClick={async()=>{const ok=await request(`/api/admin/tournaments/${initial.id}/players`,{name:newPlayer});if(ok)setNewPlayer("");}}>Add player</button><button className="button secondary" disabled={busy||initial.players.length<2} onClick={()=>{if(confirm("Publish all round-robin pairings? They will be locked once published."))request(`/api/admin/tournaments/${initial.id}/generate`);}}>Generate all pairings</button></div></>}{initial.status!=="registration"&&<p className="muted">Pairings published. New players cannot be added during active play.</p>}<div className="playerChips">{initial.players.map((p,i)=><span key={p.id}>{i+1}. {p.name}</span>)}</div></div>
  {initial.matches.some(m=>!m.result)&&<div className="card"><h2>Enter match result</h2><p>Use the game sheet to enter results. Move notation is optional but recommended.</p><label>Match<select value={matchId} onChange={e=>{setMatchId(e.target.value);setPgn("");}}>{initial.matches.filter(m=>!m.result).map(m=><option key={m.id} value={m.id}>Round {m.round} · Board {m.board}: {playerName(m.whiteId)} (White) vs {playerName(m.blackId)} (Black)</option>)}</select></label>{selectedMatch&&<><div className="resultInfo"><strong>White: {playerName(selectedMatch.whiteId)}</strong><strong>Black: {playerName(selectedMatch.blackId)}</strong></div><label>Official game outcome<select value={result||""} onChange={e=>setResult(e.target.value as Result)}><option value="1-0">1–0 · White wins</option><option value="0-1">0–1 · Black wins</option><option value="1/2-1/2">½–½ · Draw</option><option value="forfeit-white">White wins by forfeit</option><option value="forfeit-black">Black wins by forfeit</option></select></label><h3>Record chess moves</h3><MoveRecorder key={matchId} initialPgn={pgn} onChange={setPgn}/><button disabled={busy||!result} className="button" onClick={()=>{if(confirm("Finalize this result? It cannot be edited in the starter without an explicit correction workflow.")) request(`/api/admin/matches/${matchId}/result`,{result,pgn});}}>Confirm official result</button></>}</div>}
  {initial.matches.length>0&&!initial.matches.some(m=>!m.result)&&<div className="card"><h2>All games complete</h2><p>The public standings now reflect all finalized matches. Review the tie-break rules before declaring an official champion.</p></div>}
  </>}
  <div className="card"><h3>Organizer guidance</h3><p>Always use a feature branch and PR for code changes. Confirm participant identities and results from the physical game sheets. Do not use browser mock data for official standings.</p></div></div>;
}
