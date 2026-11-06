import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { getDb, liveConfigured } from "@/lib/db";
export async function POST(_:Request,{params}:{params:Promise<{id:string}>}) {
  if(!liveConfigured)return NextResponse.json({error:"Registration is not configured"},{status:503});
  const {userId}=await auth();if(!userId)return NextResponse.json({error:"Sign in first"},{status:401});
  try{const {id}=await params;const user=await currentUser();
    const name=[user?.firstName,user?.lastName].filter(Boolean).join(" ").trim()||user?.username||`Player ${userId.slice(-6)}`;
    const db=getDb();
    const {data:player,error:pe}=await db.from("players").upsert({clerk_user_id:userId,name},{onConflict:"clerk_user_id"}).select("id").single();
    if(pe)throw pe;
    const {error}=await db.rpc("register_existing_player",{p_tournament:id,p_player:player.id});
    if(error)throw error;
    return NextResponse.json({message:"You are registered. Check the published pairings when registration closes."});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Unable to register"},{status:400});}
}
