// #4: Supabase'i seaded ja anonüümne sessioon.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readSupabaseEnv } from "../src/lib/supabase/env.ts";
import { getOrCreateUserId, getUserId, SESSION_ERROR } from "../src/lib/supabase/session.ts";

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

// Võlts auth: loendab, mitu anonüümset kasutajat luuakse.
function fakeAuth(opts: { sub?: string; signInFails?: boolean }) {
  const calls = { signIn: 0 };
  const auth = {
    async getClaims() {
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

test("getUserId: sessioonita kasutajat ei looda", async () => {
  const { auth, calls } = fakeAuth({});
  assert.equal(await getUserId(auth), null);
  assert.equal(calls.signIn, 0);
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
