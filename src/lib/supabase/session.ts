// Kasutaja sessioonist (#4). Kontosid pole: seade saab anonüümse Supabase'i kasutaja
// alles esimesel lisamisel, mitte lehe avamisel.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Result } from "../types.ts";

export const SESSION_ERROR = "Sessiooni ei õnnestunud alustada. Proovi uuesti.";

type Auth = Pick<SupabaseClient["auth"], "getClaims" | "signInAnonymously">;

/** Sisselogitud (ka anonüümse) kasutaja id kontrollitud JWT-st või null. */
export async function getUserId(auth: Auth): Promise<string | null> {
  const { data, error } = await auth.getClaims();
  if (error || !data) return null;
  const sub = data.claims.sub;
  return typeof sub === "string" && sub !== "" ? sub : null;
}

/** Olemasolev kasutaja või uus anonüümne kasutaja (ainult lisamisel). */
export async function getOrCreateUserId(auth: Auth): Promise<Result<string>> {
  const existing = await getUserId(auth);
  if (existing) return { ok: true, data: existing };

  const { data, error } = await auth.signInAnonymously();
  if (error || !data.user) {
    // Tehniline põhjus ainult logisse, kasutajale eestikeelne teade.
    console.error("signInAnonymously ebaõnnestus:", error?.message);
    return { ok: false, error: SESSION_ERROR };
  }
  return { ok: true, data: data.user.id };
}
