// #5: actioni andmehoidla valik. Tootmises ilma seadistuseta ei tohi vaikselt mocki kasutada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFIG_ERROR, DB_ERROR, runAction } from "../src/lib/run-action.ts";

function setup(backend: "supabase" | "mock" | "missing", opts: { client?: object | null; throws?: boolean } = {}) {
  const used = { mock: 0, db: 0, getClient: 0 };
  const promise = runAction({
    name: "test",
    backend,
    getMock: () => "mock-store",
    rethrow: () => {},
    getClient: async () => {
      used.getClient++;
      return opts.client === undefined ? { client: true } : opts.client;
    },
    viaMock: () => {
      used.mock++;
      return { ok: true as const, data: "mockist" };
    },
    viaDb: async () => {
      used.db++;
      if (opts.throws) throw new Error("fetch failed: ECONNRESET 10.0.0.1");
      return { ok: true as const, data: "andmebaasist" };
    },
  });
  return { promise, used };
}

test("mock: kasutatakse mocki, Supabase'i klienti ei looda", async () => {
  const { promise, used } = setup("mock");
  assert.deepEqual(await promise, { ok: true, data: "mockist" });
  assert.deepEqual(used, { mock: 1, db: 0, getClient: 0 });
});

test("supabase: kasutatakse andmebaasi", async () => {
  const { promise, used } = setup("supabase");
  assert.deepEqual(await promise, { ok: true, data: "andmebaasist" });
  assert.deepEqual(used, { mock: 0, db: 1, getClient: 1 });
});

test("missing (tootmine ilma seadistuseta): viga, mitte mock", async (t) => {
  t.mock.method(console, "error", () => {});
  const { promise, used } = setup("missing");
  assert.deepEqual(await promise, { ok: false, error: CONFIG_ERROR });
  assert.equal(used.mock, 0);
  assert.equal(used.db, 0);
});

test("supabase, aga klienti ei saanud luua: viga", async (t) => {
  t.mock.method(console, "error", () => {});
  const { promise, used } = setup("supabase", { client: null });
  assert.deepEqual(await promise, { ok: false, error: CONFIG_ERROR });
  assert.equal(used.db, 0);
});

test("supabase, aga kliendi loomine viskas erindi (nt vigane URL): seadistusviga", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const used = { mock: 0, db: 0 };
  const r = await runAction({
    name: "test",
    backend: "supabase",
    getMock: () => "mock-store",
    rethrow: () => {},
    getClient: async () => {
      throw new Error("Invalid supabaseUrl: ftp//vale");
    },
    viaMock: () => (used.mock++, { ok: true as const, data: "mockist" }),
    viaDb: async () => (used.db++, { ok: true as const, data: "andmebaasist" }),
  });
  assert.deepEqual(r, { ok: false, error: CONFIG_ERROR });
  assert.doesNotMatch(JSON.stringify(r), /supabaseUrl|vale/);
  assert.deepEqual(used, { mock: 0, db: 0 });
  assert.equal(log.mock.callCount(), 1);
});

test("andmebaasi erind: kasutajale üldine teade, tehniline põhjus ainult logisse", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const { promise } = setup("supabase", { throws: true });
  const r = await promise;
  assert.deepEqual(r, { ok: false, error: DB_ERROR });
  assert.doesNotMatch(JSON.stringify(r), /ECONNRESET|10\.0\.0\.1/);
  assert.equal(log.mock.callCount(), 1);
});

test("Next'i juhtvoo erind (redirect jms) läheb catch'ist läbi", async (t) => {
  t.mock.method(console, "error", () => {});
  const nextError = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/" });
  const rethrow = (e: unknown) => {
    if (e === nextError) throw e;
  };
  const base = {
    name: "test",
    getMock: () => "mock-store",
    viaMock: () => ({ ok: true as const, data: "mockist" }),
    rethrow,
  };
  await assert.rejects(
    runAction({ ...base, backend: "supabase", getClient: async () => ({}), viaDb: async () => { throw nextError; } }),
    nextError,
  );
  await assert.rejects(
    runAction({ ...base, backend: "supabase", getClient: async () => { throw nextError; }, viaDb: async () => ({ ok: true as const, data: "x" }) }),
    nextError,
  );
  // Tavaline erind jääb ikka kinni.
  const r = await runAction({ ...base, backend: "supabase", getClient: async () => ({}), viaDb: async () => { throw new Error("võrk"); } });
  assert.deepEqual(r, { ok: false, error: DB_ERROR });
});
