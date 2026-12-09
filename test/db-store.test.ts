// #5: actionite andmebaasiosa. Võlts Supabase'i klient salvestab päringu ahela,
// nii et saab kontrollida, millise filtriga päring tehti ja mis siis, kui see 0 rida muudab.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import {
  addLoan,
  DB_ERROR,
  listOpenLoans,
  markReturned,
  rowToLoan,
  undoReturned,
  type LoanRow,
} from "../src/lib/db-store.ts";
import { NOT_FOUND } from "../src/lib/mock-store.ts";
import { SESSION_ERROR, SESSION_EXPIRED } from "../src/lib/supabase/session.ts";

const NOW = new Date("2026-12-02T10:00:00Z");
const ME = "11111111-1111-1111-1111-111111111111";
const LOAN_ID = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

const ROW: LoanRow = {
  id: LOAN_ID,
  item: "Laadija",
  borrower: "Mari",
  lent_on: "2026-11-30",
  returned_at: null,
};

type Call = [string, ...unknown[]];

type QueryResult = { data: unknown; error: unknown };

function fakeSupabase(opts: {
  sub?: string;
  result?: QueryResult;
  /** Iga järgmine päring saab järgmise tulemuse (nt insert ja siis select). */
  results?: QueryResult[];
  claimsError?: Error;
  signInFails?: boolean;
}) {
  const calls: Call[] = [];
  const auth = { signIn: 0 };
  const result = opts.result ?? { data: [], error: null };
  const queue = opts.results ? [...opts.results] : null;

  const builder: Record<string, unknown> = {};
  for (const m of ["insert", "update", "select", "eq", "is", "not", "order", "single", "overrideTypes"]) {
    builder[m] = (...args: unknown[]) => {
      calls.push([m, ...args]);
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => void) => resolve(queue ? queue.shift() : result);

  const client = {
    auth: {
      async getClaims() {
        if (opts.claimsError) return { data: null, error: opts.claimsError };
        return opts.sub
          ? { data: { claims: { sub: opts.sub } }, error: null }
          : { data: null, error: null };
      },
      async signInAnonymously() {
        auth.signIn++;
        if (opts.signInFails) return { data: { user: null, session: null }, error: new Error("sign-in down") };
        return { data: { user: { id: "uus-anonüümne" }, session: {} }, error: null };
      },
    },
    from(table: string) {
      calls.push(["from", table]);
      return builder;
    },
  };
  return { supabase: client as unknown as SupabaseClient, calls, auth };
}

function call(calls: Call[], name: string) {
  return calls.filter((c) => c[0] === name).map((c) => c.slice(1));
}

test("rowToLoan teisendab veerunimed lepingu kujule", () => {
  assert.deepEqual(rowToLoan(ROW), {
    id: LOAN_ID,
    item: "Laadija",
    borrower: "Mari",
    lentOn: "2026-11-30",
    returnedAt: null,
  });
});

test("addLoan: owner_id tuleb sessioonist, mitte kliendi andmetest", async () => {
  const { supabase, calls } = fakeSupabase({ sub: ME, result: { data: ROW, error: null } });
  const input = { item: " Laadija ", borrower: "Mari", lentOn: "2026-11-30", owner_id: "võõras" };
  const r = await addLoan(supabase, input, NOW);
  assert.ok(r.ok);
  assert.deepEqual(call(calls, "insert"), [
    [{ owner_id: ME, item: "Laadija", borrower: "Mari", lent_on: "2026-11-30" }],
  ]);
});

test("addLoan: sessioonita luuakse anonüümne kasutaja ja asi lisatakse tema nimele", async () => {
  const { supabase, calls, auth } = fakeSupabase({ result: { data: ROW, error: null } });
  const r = await addLoan(supabase, { item: "Mäng", borrower: "Jaan" }, NOW);
  assert.ok(r.ok);
  assert.equal(auth.signIn, 1);
  const [[row]] = call(calls, "insert") as [[{ owner_id: string; lent_on: string }]];
  assert.equal(row.owner_id, "uus-anonüümne");
  assert.equal(row.lent_on, "2026-12-02");
});

test("addLoan: vigane sisend ei jõua andmebaasini ega loo kasutajat", async () => {
  const { supabase, calls, auth } = fakeSupabase({});
  const r = await addLoan(supabase, { item: "", borrower: "Jaan" }, NOW);
  assert.equal(r.ok, false);
  assert.equal(calls.length, 0);
  assert.equal(auth.signIn, 0);
});

test("listOpenLoans: sessioonita tühi nimekiri, kasutajat ei looda", async () => {
  const { supabase, calls, auth } = fakeSupabase({});
  assert.deepEqual(await listOpenLoans(supabase), { ok: true, data: [] });
  assert.equal(calls.length, 0);
  assert.equal(auth.signIn, 0);
});

test("listOpenLoans: ainult oma tagastamata asjad, vanim lentOn ja siis lisamise järjekord", async () => {
  const { supabase, calls } = fakeSupabase({ sub: ME, result: { data: [ROW], error: null } });
  const r = await listOpenLoans(supabase);
  assert.deepEqual(r, { ok: true, data: [rowToLoan(ROW)] });
  assert.deepEqual(call(calls, "eq"), [["owner_id", ME]]);
  assert.deepEqual(call(calls, "is"), [["returned_at", null]]);
  assert.deepEqual(call(calls, "order"), [
    ["lent_on", { ascending: true }],
    ["created_at", { ascending: true }],
  ]);
});

test("markReturned: muudab ainult oma tagastamata asja", async () => {
  const { supabase, calls } = fakeSupabase({
    sub: ME,
    result: { data: [{ ...ROW, returned_at: NOW.toISOString() }], error: null },
  });
  const r = await markReturned(supabase, LOAN_ID, NOW);
  assert.ok(r.ok);
  assert.equal(r.data.returnedAt, NOW.toISOString());
  assert.deepEqual(call(calls, "update"), [[{ returned_at: NOW.toISOString() }]]);
  assert.deepEqual(call(calls, "eq"), [["id", LOAN_ID], ["owner_id", ME]]);
  assert.deepEqual(call(calls, "is"), [["returned_at", null]]);
});

test("markReturned: võõras või juba tagastatud asi (0 rida muudetud) annab vea", async () => {
  const { supabase } = fakeSupabase({ sub: ME, result: { data: [], error: null } });
  assert.deepEqual(await markReturned(supabase, LOAN_ID, NOW), { ok: false, error: NOT_FOUND });
});

test("markReturned: vigane id või sessiooni puudumine ei jõua andmebaasini, vead on eristatavad", async () => {
  const withSession = fakeSupabase({ sub: ME });
  assert.deepEqual(await markReturned(withSession.supabase, "1 or 1=1", NOW), { ok: false, error: NOT_FOUND });
  assert.equal(withSession.calls.length, 0);

  const noSession = fakeSupabase({});
  // Aegunud sessioon: mitte eksitav "Asja ei leitud", vaid palve leht värskendada.
  assert.deepEqual(await markReturned(noSession.supabase, LOAN_ID, NOW), { ok: false, error: SESSION_EXPIRED });
  assert.equal(noSession.calls.length, 0);
  assert.equal(noSession.auth.signIn, 0);
});

test("undoReturned: muudab ainult oma tagastatud asja tagasi tagastamata", async () => {
  const { supabase, calls } = fakeSupabase({ sub: ME, result: { data: [ROW], error: null } });
  const r = await undoReturned(supabase, LOAN_ID);
  assert.ok(r.ok);
  assert.equal(r.data.returnedAt, null);
  assert.deepEqual(call(calls, "update"), [[{ returned_at: null }]]);
  assert.deepEqual(call(calls, "eq"), [["id", LOAN_ID], ["owner_id", ME]]);
  assert.deepEqual(call(calls, "not"), [["returned_at", "is", null]]);
});

test("undoReturned: võõras või juba tagastamata asi (0 rida muudetud) annab vea", async () => {
  const { supabase } = fakeSupabase({ sub: ME, result: { data: [], error: null } });
  assert.deepEqual(await undoReturned(supabase, LOAN_ID), { ok: false, error: NOT_FOUND });
});

test("undoReturned: vigane id või sessiooni puudumine ei jõua andmebaasini, vead on eristatavad", async () => {
  const withSession = fakeSupabase({ sub: ME });
  assert.deepEqual(await undoReturned(withSession.supabase, "abc"), { ok: false, error: NOT_FOUND });
  assert.equal(withSession.calls.length, 0);

  const noSession = fakeSupabase({});
  assert.deepEqual(await undoReturned(noSession.supabase, LOAN_ID), { ok: false, error: SESSION_EXPIRED });
  assert.equal(noSession.calls.length, 0);
});

test("andmebaasi viga: kasutajale üldine eestikeelne teade, detailid ainult logisse", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const secret = { code: "42501", message: 'permission denied for table loans' };
  const { supabase } = fakeSupabase({ sub: ME, result: { data: null, error: secret } });
  for (const r of [
    await listOpenLoans(supabase),
    await addLoan(supabase, { item: "Mäng", borrower: "Jaan" }, NOW),
    await markReturned(supabase, LOAN_ID, NOW),
    await undoReturned(supabase, LOAN_ID),
  ]) {
    assert.deepEqual(r, { ok: false, error: DB_ERROR });
  }
  assert.equal(log.mock.callCount(), 4);
});

test("addLoan: anonüümse kasutaja loomine ebaõnnestus, rida ei lisata", async (t) => {
  t.mock.method(console, "error", () => {});
  const { supabase, calls, auth } = fakeSupabase({ signInFails: true });
  const r = await addLoan(supabase, { item: "Mäng", borrower: "Jaan" }, NOW);
  assert.deepEqual(r, { ok: false, error: SESSION_ERROR });
  assert.equal(auth.signIn, 1);
  assert.deepEqual(calls, []);
});

test("addLoan: ajutine sessiooniviga ei loo uut kasutajat ega lisa rida", async (t) => {
  t.mock.method(console, "error", () => {});
  const { supabase, calls, auth } = fakeSupabase({ claimsError: new AuthRetryableFetchError("network", 0) });
  const r = await addLoan(supabase, { item: "Mäng", borrower: "Jaan" }, NOW);
  assert.deepEqual(r, { ok: false, error: SESSION_ERROR });
  assert.equal(auth.signIn, 0);
  assert.deepEqual(calls, []);
});

test("listOpenLoans: ajutine sessiooniviga annab vea, mitte tühja nimekirja", async (t) => {
  t.mock.method(console, "error", () => {});
  const { supabase, calls } = fakeSupabase({ claimsError: new AuthRetryableFetchError("network", 0) });
  const r = await listOpenLoans(supabase);
  assert.deepEqual(r, { ok: false, error: SESSION_ERROR });
  assert.deepEqual(calls, []);
});

// #27: topeltvajutus ja korduskatse
const REQUEST_ID = "9b2c6f1e-3d4a-4c5b-8e7f-0a1b2c3d4e5f";
// Nii näeb PostgREST-i viga välja, kui piirang loans_owner_request_unique ei lase rida lisada.
const DUPLICATE_REQUEST = {
  code: "23505",
  message: 'duplicate key value violates unique constraint "loans_owner_request_unique"',
};

test("addLoan: lisamise võti salvestatakse reale", async () => {
  const { supabase, calls } = fakeSupabase({ sub: ME, result: { data: ROW, error: null } });
  const r = await addLoan(supabase, { item: "Laadija", borrower: "Mari", lentOn: "2026-11-30", requestId: REQUEST_ID }, NOW);
  assert.ok(r.ok);
  assert.deepEqual(call(calls, "insert"), [
    [{ owner_id: ME, item: "Laadija", borrower: "Mari", lent_on: "2026-11-30", request_id: REQUEST_ID }],
  ]);
});

test("addLoan: sama võtmega kordus tagastab olemasoleva rea, teist rida ei looda", async () => {
  const { supabase, calls } = fakeSupabase({
    sub: ME,
    results: [
      { data: null, error: DUPLICATE_REQUEST },
      { data: ROW, error: null },
    ],
  });
  const r = await addLoan(supabase, { item: "Laadija", borrower: "Mari", requestId: REQUEST_ID }, NOW);
  assert.deepEqual(r, { ok: true, data: rowToLoan(ROW) });
  assert.equal(call(calls, "insert").length, 1);
  // Olemasolev rida otsitakse ainult oma ridade hulgast.
  assert.deepEqual(call(calls, "eq"), [["owner_id", ME], ["request_id", REQUEST_ID]]);
});

test("addLoan: kui korduva võtme rida ei leita, tuleb üldine viga", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const { supabase } = fakeSupabase({
    sub: ME,
    results: [
      { data: null, error: DUPLICATE_REQUEST },
      { data: null, error: { code: "PGRST116", message: "0 rows" } },
    ],
  });
  const r = await addLoan(supabase, { item: "Laadija", borrower: "Mari", requestId: REQUEST_ID }, NOW);
  assert.deepEqual(r, { ok: false, error: DB_ERROR });
  assert.equal(log.mock.callCount(), 1);
});

test("addLoan: vigane võti ei jõua andmebaasini ega loo kasutajat", async () => {
  const { supabase, calls, auth } = fakeSupabase({});
  const r = await addLoan(supabase, { item: "Mäng", borrower: "Jaan", requestId: "1; drop table" }, NOW);
  assert.equal(r.ok, false);
  assert.deepEqual(calls, []);
  assert.equal(auth.signIn, 0);
});

test("addLoan: muu unikaalsuse viga või võtmeta lisamine ei otsi olemasolevat rida", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const otherConstraint = { code: "23505", message: 'duplicate key value violates unique constraint "loans_pkey"' };
  for (const [input, error] of [
    [{ item: "Mäng", borrower: "Jaan", requestId: REQUEST_ID }, otherConstraint],
    [{ item: "Mäng", borrower: "Jaan" }, DUPLICATE_REQUEST],
  ] as const) {
    const { supabase, calls } = fakeSupabase({ sub: ME, results: [{ data: null, error }] });
    assert.deepEqual(await addLoan(supabase, input, NOW), { ok: false, error: DB_ERROR });
    assert.equal(call(calls, "from").length, 1, "teist päringut ei tehta");
  }
  // Algne viga (piirangu nimega) jõuab logisse.
  assert.match(String(log.mock.calls[0].arguments.join(" ")), /loans_pkey/);
});
