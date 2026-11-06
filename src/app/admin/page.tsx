import { getAdminId } from "@/lib/permissions";
import { liveConfigured, loadTournament } from "@/lib/db";
import { AdminConsole } from "@/components/AdminConsole";
export const dynamic="force-dynamic";
export default async function AdminPage(){
  if(!liveConfigured) return <div className="adminLayout"><div className="eyebrow">ORGANIZER SPACE</div><h1>Organizer dashboard</h1><div className="card"><h2>Connect services to enable official changes</h2><p>This starter is deployed in safe public demo mode. To unlock verified administrator access and permanent results, configure Clerk, Supabase, the SQL migration, and ADMIN_CLERK_USER_IDS in both your local <code>.env.local</code> and Vercel environment variables.</p><p>See <code>README.md</code> and <code>docs/DEPLOYMENT.md</code> included in the starter ZIP.</p></div></div>;
  const adminId=await getAdminId();
  if(!adminId)return <div className="adminLayout"><div className="eyebrow">ACCESS RESTRICTED</div><h1>Organizer dashboard</h1><div className="card"><h2>Admin account required</h2><p>Sign in through Clerk. The project owner must add your Clerk user ID to <code>ADMIN_CLERK_USER_IDS</code> in Vercel. Public visitors cannot enter results.</p></div></div>;
  const tournament=await loadTournament();
  return <AdminConsole initial={tournament}/>;
}
