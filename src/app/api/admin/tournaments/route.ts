import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getAdminId } from "@/lib/permissions";
const payload=z.object({name:z.string().trim().min(3).max(120),venue:z.string().trim().max(160).optional().default(""),capacity:z.number().int().min(2).max(128)});
export async function POST(req:Request){
  if(!await getAdminId())return NextResponse.json({error:"Not authorized"},{status:403});
  try{const body=payload.parse(await req.json());const db=getDb();
    const {data:existing}=await db.from("tournaments").select("id").in("status",["registration","active"]).limit(1);
    if(existing?.length)return NextResponse.json({error:"Complete or archive the current event before creating another in this starter."},{status:409});
    const {error}=await db.from("tournaments").insert({name:body.name,venue:body.venue,capacity:body.capacity,status:"registration"});
    if(error)throw error;
    return NextResponse.json({message:"Tournament created. Add players or share its registration link."});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Invalid data"},{status:400});}
}
