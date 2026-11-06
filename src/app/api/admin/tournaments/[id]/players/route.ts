import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getAdminId } from "@/lib/permissions";
import { z } from "zod";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
  if(!await getAdminId())return NextResponse.json({error:"Not authorized"},{status:403});
  try{const {id}=await params;const {name}=z.object({name:z.string().trim().min(2).max(100)}).parse(await req.json());const db=getDb();
    const {data:player,error:e}=await db.from("players").insert({name}).select("id").single();
    if(e)throw e;
    const {error:joinError}=await db.rpc("register_existing_player",{p_tournament:id,p_player:player.id});
    if(joinError){await db.from("players").delete().eq("id",player.id);throw joinError;}
    return NextResponse.json({message:`${name} registered.`});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Registration failed"},{status:400});}
}
