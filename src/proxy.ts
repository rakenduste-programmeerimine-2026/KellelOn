// Värskendab Supabase'i sessiooni enne lehe renderdamist (#4).
// Next 16-s on middleware asemel proxy. Serverikomponent ise küpsiseid seada ei saa,
// seega aegunud tokeni uuendamine ja uute küpsiste saatmine käib siin.

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readSupabaseEnv } from "./lib/supabase/env.ts";
import { hasSupabaseSessionCookie } from "./lib/supabase/session.ts";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const env = readSupabaseEnv();
  // Mock (ilma Supabase'ita) või külastaja, kellel sessiooni veel pole: midagi värskendada pole.
  // Anonüümne kasutaja luuakse alles esimesel lisamisel.
  if (!env || !hasSupabaseSessionCookie(request.cookies.getAll())) return response;

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers ?? {})) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Kontrollib JWT-d ja uuendab vajadusel tokeni. Vahel ei tohi olla muud koodi.
  await supabase.auth.getClaims();

  return response;
}

export const config = {
  // Mitte staatilistel failidel, piltidel ega manifestil (#24).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
