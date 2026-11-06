import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getAdminId } from "@/lib/permissions";
import { z } from "zod";
import { Chess } from "chess.js";
const schema=z.object({result:z.enum(["1-0","0-1","1/2-1/2","forfeit-white","forfeit-black"]),pgn:z.string().max(40000).default("")});
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}) {
  const editor=await getAdminId();if(!editor)return NextResponse.json({error:"Not authorized"},{status:403});
  try{const {id}=await params;const {result,pgn}=schema.parse(await req.json());
    if(pgn.trim()){const game=new Chess();game.loadPgn(pgn);const declared=game.header().Result;
      if(declared && declared!=="*" && declared!==result)throw Error("PGN result does not match the selected result.");}
    const {error}=await getDb().rpc("finalize_match",{p_match:id,p_result:result,p_pgn:pgn||null,p_editor:editor});
    if(error)throw error;
    return NextResponse.json({message:"Official result recorded. Standings updated."});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Unable to record result"},{status:400});}
}
