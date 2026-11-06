import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Player, RoundMatch, Result } from "./tournament";
import { demoPlayers, demoMatches } from "./demo";

export const dbConfigured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const authConfigured = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
export const liveConfigured = dbConfigured && authConfigured;

/** Service role belongs on the server only. RLS denies anonymous direct access. */
export function getDb() {
  if (!dbConfigured) throw new Error("Supabase server environment is not configured");
  return createClient(process.env.SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!, {auth:{persistSession:false,autoRefreshToken:false}});
}
export type TournamentData = {
  id: string; name: string; venue: string; startsAt: string | null;
  status: string; players: Player[]; matches: RoundMatch[]; demo: boolean;
};
export const fallback: TournamentData = {
  id:"demo",name:"Autumn Open · Practice Tournament",venue:"San Juan Chess Club",startsAt:null,
  status:"demo",players:demoPlayers,matches:demoMatches,demo:true
};

export async function loadTournament(id?:string):Promise<TournamentData | null> {
  if (!dbConfigured) return id && id!=="demo"?null:fallback;
  const db = getDb();
  const tq = db.from("tournaments").select("id,name,venue,starts_at,status");
  const {data:t,error:te} = await (id ? tq.eq("id",id).maybeSingle() : tq.order("created_at",{ascending:false}).limit(1).maybeSingle());
  if(te) throw new Error(te.message);
  if (!t) return null;
  const [{data:entries,error:ee},{data:games,error:ge}] = await Promise.all([
    db.from("entries").select("player_id,players(id,name,rating)").eq("tournament_id",t.id),
    db.from("matches").select("id,round_number,board_number,white_player_id,black_player_id,result,pgn").eq("tournament_id",t.id).order("round_number").order("board_number")
  ]);
  if(ee || ge) throw new Error(ee?.message || ge?.message);
  const players:Player[] = (entries||[]).map((e:unknown)=>{
    const x=e as {players:Player|Player[]|null}; const p=Array.isArray(x.players)?x.players[0]:x.players;
    return p;
  }).filter((p):p is Player => Boolean(p));
  const matches:RoundMatch[] = (games||[]).map(m=>({id:m.id,round:m.round_number,board:m.board_number,whiteId:m.white_player_id,blackId:m.black_player_id,result:m.result as Result,pgn:m.pgn}));
  return {id:t.id,name:t.name,venue:t.venue||"Venue TBA",startsAt:t.starts_at,status:t.status,players,matches,demo:false};
}
