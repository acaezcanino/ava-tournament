import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getAdminId } from "@/lib/permissions";
import { generateRoundRobin, type Player } from "@/lib/tournament";
export async function POST(_:Request,{params}:{params:Promise<{id:string}>}){
  if(!await getAdminId())return NextResponse.json({error:"Not authorized"},{status:403});
  try{const {id}=await params;const db=getDb();const {data:entries,error}=await db.from("entries").select("player_id").eq("tournament_id",id).order("created_at");
    if(error)throw error;
    const players:Player[]=(entries||[]).map(x=>({id:x.player_id,name:"",rating:null}));
    const schedule=generateRoundRobin(players);
    const records=schedule.map(m=>({round:m.round,board:m.board,white_id:m.whiteId,black_id:m.blackId}));
    const {error:err}=await db.rpc("publish_round_robin",{p_tournament:id,p_schedule:records});
    if(err)throw err;
    return NextResponse.json({message:`Published ${schedule.length} matches across ${new Set(schedule.map(m=>m.round)).size} rounds.`});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Generation failed"},{status:400});}
}
