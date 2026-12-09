// Kasutaja sessioonist (#4). Kontosid pole: seade saab anonüümse Supabase'i kasutaja
// alles esimesel lisamisel, mitte lehe avamisel.

import { isAuthError, isAuthSessionMissingError, type SupabaseClient } from "@supabase/supabase-js";
import type { Result } from "../types.ts";

export const SESSION_ERROR = "Sessiooni ei õnnestunud kontrollida. Proovi uuesti.";
// Sessioon on läinud (nt kustutatud või aegunud), seega selle brauseri asju enam pole.
export const SESSION_EXPIRED = "Sessioon on aegunud ja selle brauseri nimekiri pole enam kättesaadav. Värskenda lehte.";

// Vead, mille järel sessiooni kindlasti enam pole. Ainult siis tohib uue kasutaja luua.
// Kõik muu (võrk, 5xx, 429 rate limit, tundmatu viga) on ajutine: vana sessioon võib alles olla.
// Teadaolev piirang: bad_jwt/invalid_jwt tähendavad kehtetut access tokenit. Kui tiim roteerib
// projekti JWT-võtme ja tühistab vana, kaotavad olemasolevad kasutajad oma asjad.
const SESSION_GONE_CODES = new Set([
  "refresh_token_not_found",
  "refresh_token_already_used",
  "session_not_found",
  "session_expired",
  "user_not_found",
  "bad_jwt",
  "invalid_jwt",
]);

export function isSessionGone(error: unknown): boolean {
  if (isAuthSessionMissingError(error)) return true;
  return isAuthError(error) && SESSION_GONE_CODES.has(error.code ?? "");
}

/** Kas küpsiste kirjutus ainult kustutab (SIGNED_OUT) ega sea midagi uut. */
export function isSignOutWrite(cookies: { value: string }[]): boolean {
  return cookies.length > 0 && cookies.every((c) => c.value === "");
}

/**
 * Kas proxy peab sessiooni küpsiste kustutamise vahele jätma (#36).
 * Kui tokeni värskendus saab 429 vms ja access token on aegunud, kustutab auth-js sessiooni
 * ise (SIGNED_OUT). Ajutise vea korral jäävad vanad küpsised alles, et järgmine päring saaks
 * sama kasutaja taastada ja addLoan ei looks uut. Uusi (värskendatud) tokeneid ei visata
 * kunagi ära: vana refresh token on siis juba kasutatud.
 */
export function shouldKeepOldSessionCookies(writes: { value: string }[], error: unknown): boolean {
  return isSignOutWrite(writes) && Boolean(error) && !isSessionGone(error);
}

type Auth = Pick<SupabaseClient["auth"], "getClaims" | "signInAnonymously">;

/**
 * Sisselogitud (ka anonüümse) kasutaja id kontrollitud JWT-st.
 * - ok + id: kasutaja on olemas
 * - ok + null: sessiooni pole (või see on lõplikult kehtetu, vt SESSION_GONE_CODES)
 * - viga: kõik muu (võrk, 429, 5xx, tundmatu). Siis EI tohi uut kasutajat luua,
 *   muidu kirjutataks vana sessioon üle ja kasutaja kaotaks oma asjad.
 */
export async function getUserId(auth: Auth): Promise<Result<string | null>> {
  const { data, error } = await auth.getClaims();
  if (error) {
    if (isSessionGone(error)) return { ok: true, data: null };
    console.error("getClaims ebaõnnestus:", error.code, error.message);
    return { ok: false, error: SESSION_ERROR };
  }
  const sub = data?.claims.sub;
  return { ok: true, data: typeof sub === "string" && sub !== "" ? sub : null };
}

/** Olemasolev kasutaja või uus anonüümne kasutaja (ainult lisamisel). */
export async function getOrCreateUserId(auth: Auth): Promise<Result<string>> {
  const existing = await getUserId(auth);
  if (!existing.ok) return existing;
  if (existing.data) return { ok: true, data: existing.data };

  const { data, error } = await auth.signInAnonymously();
  if (error || !data.user) {
    // Tehniline põhjus ainult logisse, kasutajale eestikeelne teade.
    console.error("signInAnonymously ebaõnnestus:", error?.message);
    return { ok: false, error: SESSION_ERROR };
  }
  return { ok: true, data: data.user.id };
}

/** Kas päringus on Supabase'i sessiooni küpsis (proxy jaoks: ilma selleta pole midagi värskendada). */
export function hasSupabaseSessionCookie(cookies: { name: string }[]): boolean {
  return cookies.some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
}
