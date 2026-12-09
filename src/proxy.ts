// Värskendab Supabase'i sessiooni enne lehe renderdamist (#4).
// Next 16-s on middleware asemel proxy. Serverikomponent ise küpsiseid seada ei saa,
// seega aegunud tokeni uuendamine ja uute küpsiste saatmine käib siin.

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readSupabaseEnv } from "./lib/supabase/env.ts";
import { hasSupabaseSessionCookie, shouldKeepOldSessionCookies } from "./lib/supabase/session.ts";

type CookieWrite = { name: string; value: string; options: CookieOptions };

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request });

  const env = readSupabaseEnv();
  // Mock (ilma Supabase'ita) või külastaja, kellel sessiooni veel pole: midagi värskendada pole.
  // Anonüümne kasutaja luuakse alles esimesel lisamisel.
  if (!env || !hasSupabaseSessionCookie(request.cookies.getAll())) return response;

  // Küpsiste muudatused kogutakse ja rakendatakse alles pärast getClaims()-i tulemust.
  const writes: CookieWrite[] = [];
  const writeHeaders: Record<string, string> = {};
  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        writes.push(...cookiesToSet);
        Object.assign(writeHeaders, headers);
      },
    },
  });

  // Kontrollib JWT-d ja uuendab vajadusel tokeni. Vahel ei tohi olla muud koodi.
  const { error } = await supabase.auth.getClaims();

  // Ajutine viga (nt 429 tokeni värskendusel): vanad küpsised jäävad alles (#36).
  if (writes.length === 0 || shouldKeepOldSessionCookies(writes, error)) return response;

  for (const { name, value } of writes) request.cookies.set(name, value);
  const updated = NextResponse.next({ request });
  for (const { name, value, options } of writes) updated.cookies.set(name, value, options);
  for (const [key, value] of Object.entries(writeHeaders)) updated.headers.set(key, value);
  return updated;
}

export const config = {
  // Mitte staatilistel failidel, piltidel ega manifestil (#24).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
