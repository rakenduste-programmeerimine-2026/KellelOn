// #4: Supabase'i seaded ja anonüümne sessioon.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AuthApiError,
  AuthInvalidJwtError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthUnknownError,
} from "@supabase/supabase-js";
import { dataBackend, readSupabaseEnv } from "../src/lib/supabase/env.ts";
import {
  getOrCreateUserId,
  getUserId,
  hasSupabaseSessionCookie,
  isSignOutWrite,
  SESSION_ERROR,
  shouldKeepOldSessionCookies,
} from "../src/lib/supabase/session.ts";

test("ilma muutujateta (või tühjade muutujatega) on Supabase seadistamata: mock", () => {
  assert.equal(readSupabaseEnv({}), null);
  assert.equal(readSupabaseEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co" }), null);
  assert.equal(
    readSupabaseEnv({ NEXT_PUBLIC_SUPABASE_URL: " ", NEXT_PUBLIC_SUPABASE_ANON_KEY: "võti" }),
    null,
  );
});

test("mõlema muutujaga on Supabase seadistatud", () => {
  assert.deepEqual(
    readSupabaseEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "võti" }),
    { url: "https://x.supabase.co", key: "võti" },
  );
});

const URL_KEY = { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "võti" };

test("dataBackend: arenduses ilma muutujateta mock, tootmises viga (mitte vaikne mock)", (t) => {
  t.mock.method(console, "warn", () => {});
  assert.equal(dataBackend({ ...URL_KEY, NODE_ENV: "production" }), "supabase");
  assert.equal(dataBackend({ ...URL_KEY, NODE_ENV: "development" }), "supabase");
  assert.equal(dataBackend({ NODE_ENV: "development" }), "mock");
  assert.equal(dataBackend({ NODE_ENV: "test" }), "mock");
  assert.equal(dataBackend({ NODE_ENV: "production" }), "missing");
  assert.equal(dataBackend({ NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NODE_ENV: "production" }), "missing");
});

test("dataBackend: poolik seadistus annab hoiatuse", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  dataBackend({ NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NODE_ENV: "development" });
  assert.equal(warn.mock.callCount(), 1);
  dataBackend({ NODE_ENV: "development" });
  assert.equal(warn.mock.callCount(), 1);
});

test("hasSupabaseSessionCookie: ainult Supabase'i auth-küpsis (ka tükeldatud)", () => {
  assert.ok(hasSupabaseSessionCookie([{ name: "sb-abc-auth-token" }]));
  assert.ok(hasSupabaseSessionCookie([{ name: "teema" }, { name: "sb-abc-auth-token.0" }]));
  assert.ok(!hasSupabaseSessionCookie([]));
  assert.ok(!hasSupabaseSessionCookie([{ name: "sb-muu" }, { name: "auth-token" }]));
});

type ClaimsResult =
  | { data: { claims: { sub: string } }; error: null }
  | { data: null; error: Error | null };

// Võlts auth: loendab, mitu anonüümset kasutajat luuakse.
function fakeAuth(opts: { sub?: string; claimsError?: Error; signInFails?: boolean }) {
  const calls = { signIn: 0 };
  const auth = {
    async getClaims(): Promise<ClaimsResult> {
      if (opts.claimsError) return { data: null, error: opts.claimsError };
      return opts.sub
        ? { data: { claims: { sub: opts.sub } }, error: null }
        : { data: null, error: null };
    },
    async signInAnonymously() {
      calls.signIn++;
      return opts.signInFails
        ? { data: { user: null, session: null }, error: { message: "rate limit" } }
        : { data: { user: { id: "uus-anonüümne" }, session: {} }, error: null };
    },
  };
  // Testis on vaja ainult neid välju, mida session.ts kasutab.
  return { auth: auth as unknown as Parameters<typeof getUserId>[0], calls };
}

test("getUserId: sessioonita tagastab null ega loo kasutajat", async () => {
  const { auth, calls } = fakeAuth({});
  assert.deepEqual(await getUserId(auth), { ok: true, data: null });
  assert.equal(calls.signIn, 0);
});

test("getUserId: ajutine võrguviga on viga, mitte 'sessiooni pole'", async (t) => {
  t.mock.method(console, "error", () => {});
  const { auth } = fakeAuth({ claimsError: new AuthRetryableFetchError("network", 0) });
  assert.deepEqual(await getUserId(auth), { ok: false, error: SESSION_ERROR });
});

test("getOrCreateUserId: ajutise vea korral uut kasutajat EI looda (vana sessioon jääb alles)", async (t) => {
  t.mock.method(console, "error", () => {});
  const { auth, calls } = fakeAuth({ claimsError: new AuthRetryableFetchError("network", 0) });
  assert.deepEqual(await getOrCreateUserId(auth), { ok: false, error: SESSION_ERROR });
  assert.equal(calls.signIn, 0);
});

test("getOrCreateUserId: lõplikult kehtetu sessiooni korral luuakse uus kasutaja", async () => {
  const { auth, calls } = fakeAuth({ claimsError: new AuthApiError("Invalid Refresh Token", 400, "refresh_token_not_found") });
  assert.deepEqual(await getOrCreateUserId(auth), { ok: true, data: "uus-anonüümne" });
  assert.equal(calls.signIn, 1);
});

test("getOrCreateUserId: olemasoleva sessiooniga uut kasutajat ei looda", async () => {
  const { auth, calls } = fakeAuth({ sub: "olemas" });
  assert.deepEqual(await getOrCreateUserId(auth), { ok: true, data: "olemas" });
  assert.equal(calls.signIn, 0);
});

test("getOrCreateUserId: sessioonita luuakse üks anonüümne kasutaja", async () => {
  const { auth, calls } = fakeAuth({});
  assert.deepEqual(await getOrCreateUserId(auth), { ok: true, data: "uus-anonüümne" });
  assert.equal(calls.signIn, 1);
});

test("getOrCreateUserId: ebaõnnestumisel eestikeelne viga ilma tehniliste detailideta", async (t) => {
  t.mock.method(console, "error", () => {});
  const { auth } = fakeAuth({ signInFails: true });
  const r = await getOrCreateUserId(auth);
  assert.deepEqual(r, { ok: false, error: SESSION_ERROR });
});

// Mirko ülevaatus (PR #36): ainult kindlad "sessiooni pole" vead tohivad viia uue kasutaja loomiseni.
// Muidu kaotaks kasutaja nt rate limit'i (429) ajal oma asjad.
const TEMPORARY_ERRORS: [string, Error][] = [
  ["429 rate limit", new AuthApiError("Request rate limit reached", 429, "over_request_rate_limit")],
  ["5xx serveri viga", new AuthRetryableFetchError("Bad Gateway", 502)],
  ["mitte-JSON vastus (nt Cloudflare'i 403/429 leht)", new AuthUnknownError("Unexpected token <", null)],
  ["võrguviga", new AuthRetryableFetchError("network", 0)],
  ["tundmatu viga", new Error("midagi muud")],
];

for (const [name, error] of TEMPORARY_ERRORS) {
  test(`getOrCreateUserId: ${name} annab vea, uut kasutajat EI looda`, async (t) => {
    const log = t.mock.method(console, "error", () => {});
    const { auth, calls } = fakeAuth({ claimsError: error });
    assert.deepEqual(await getOrCreateUserId(auth), { ok: false, error: SESSION_ERROR });
    assert.equal(calls.signIn, 0);
    assert.equal(log.mock.callCount(), 1);
  });
}

const SESSION_GONE: [string, Error][] = [
  ["sessioon puudub", new AuthSessionMissingError()],
  ["refresh token kasutatud", new AuthApiError("Already used", 400, "refresh_token_already_used")],
  ["refresh token kadunud", new AuthApiError("Invalid Refresh Token", 400, "refresh_token_not_found")],
  ["sessioon aegunud", new AuthApiError("Session expired", 403, "session_expired")],
  ["kasutaja kustutatud", new AuthApiError("User not found", 404, "user_not_found")],
  ["vigane JWT", new AuthApiError("Bad JWT", 403, "bad_jwt")],
  ["vale allkirjaga JWT", new AuthInvalidJwtError("Invalid JWT signature")],
];

for (const [name, error] of SESSION_GONE) {
  test(`getUserId: ${name} tähendab "sessiooni pole"`, async () => {
    const { auth } = fakeAuth({ claimsError: error });
    assert.deepEqual(await getUserId(auth), { ok: true, data: null });
  });
}

// Proxy (#36): tokeni värskenduse 429 korral kustutab auth-js sessiooni ise (SIGNED_OUT).
// Ajutise vea korral peavad vanad küpsised alles jääma, muidu loob järgmine lisamine uue kasutaja.
const SIGN_OUT = [
  { name: "sb-x-auth-token.0", value: "" },
  { name: "sb-x-auth-token.1", value: "" },
];
const REFRESHED = [
  { name: "sb-x-auth-token.0", value: "base64-uus" },
  { name: "sb-x-auth-token.1", value: "" }, // vana tükk kustutatakse
];

test("isSignOutWrite: ainult kustutused on väljalogimine, värskendus mitte", () => {
  assert.equal(isSignOutWrite(SIGN_OUT), true);
  assert.equal(isSignOutWrite(REFRESHED), false);
  assert.equal(isSignOutWrite([]), false);
});

test("proxy: 429 tokeni värskendusel jätab vanad küpsised alles", () => {
  const rateLimit = new AuthApiError("Request rate limit reached", 429, "over_request_rate_limit");
  assert.equal(shouldKeepOldSessionCookies(SIGN_OUT, rateLimit), true);
  assert.equal(shouldKeepOldSessionCookies(SIGN_OUT, new AuthUnknownError("Unexpected token <", null)), true);
});

test("proxy: lõplikult kehtetu sessiooni küpsised kustutatakse", () => {
  const gone = new AuthApiError("Invalid Refresh Token", 400, "refresh_token_not_found");
  assert.equal(shouldKeepOldSessionCookies(SIGN_OUT, gone), false);
});

test("proxy: värskendatud tokeneid ei visata kunagi ära, ka vea korral", () => {
  const rateLimit = new AuthApiError("Request rate limit reached", 429, "over_request_rate_limit");
  assert.equal(shouldKeepOldSessionCookies(REFRESHED, rateLimit), false);
  assert.equal(shouldKeepOldSessionCookies(REFRESHED, null), false);
});
