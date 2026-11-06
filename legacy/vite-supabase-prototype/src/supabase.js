// supabase.js — one shared connection to the database.
// The URL and key come from the .env file (never typed directly in code).
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

if (!url || !key) {
  throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_KEY in .env");
}

export const supabase = createClient(url, key);