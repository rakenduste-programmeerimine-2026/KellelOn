// Supabase'i klient server actionite ja serverikomponentide jaoks (#4).
// Sessioon on küpsistes. Kasutaja id loetakse alati sessioonist, mitte kliendi andmetest.

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { readSupabaseEnv } from "./env.ts";
import { isSignOutWrite } from "./session.ts";

/** Uus klient selle päringu küpsistega või null, kui Supabase pole seadistatud (siis mock). */
export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const env = readSupabaseEnv();
  if (!env) return null;

  const cookieStore = await cookies();
  return createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      // Cache-päiseid (teine argument) pole vaja: server actioni vastuseid ei cache'ita.
      setAll(cookiesToSet) {
        // Sessiooni küpsiseid siin ei kustutata. Kas sessioon on päriselt läinud või oli viga
        // ajutine (nt 429 tokeni värskendusel), otsustab src/proxy.ts. Muidu kaotaks kasutaja
        // ajutise vea pärast oma asjad. Lõplikult kehtetu sessiooni kustutab proxy.
        if (isSignOutWrite(cookiesToSet)) return;
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Serverikomponendis küpsiseid seada ei saa. Sessiooni värskendab src/proxy.ts.
        }
      },
    },
  });
}
