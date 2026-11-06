// main.js — first test: can the website talk to Supabase?
import { supabase } from "./supabase.js";

const status = document.querySelector("#status");

async function checkConnection() {
  const { data, error, status: code } = await supabase
    .from("tournaments")
    .select("*");

  if (error) {
    status.textContent = `Error ${code}: ${error.message} ${error.hint ?? ""}`;
    console.error(error);
  } else {
    status.textContent = `Conectado a Supabase. Torneos en la base de datos: ${data.length}`;
  }
}

checkConnection();