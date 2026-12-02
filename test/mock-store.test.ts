// #2: mock-actionid töötavad lepingu järgi, kuni päris andmebaas (#5) on valmis.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMockStore, NOT_FOUND } from "../src/lib/mock-store.ts";

const NOW = new Date("2026-12-02T10:00:00Z");

function add(store: ReturnType<typeof createMockStore>, item: string, lentOn?: string) {
  const r = store.addLoan({ item, borrower: "Jaan", lentOn }, NOW);
  assert.ok(r.ok);
  return r.data;
}

test("addLoan tagastab Loan-i lepingu kujul", () => {
  const store = createMockStore();
  const loan = add(store, " Laadija ");
  assert.deepEqual(Object.keys(loan).sort(), ["borrower", "id", "item", "lentOn", "returnedAt"]);
  assert.equal(loan.item, "Laadija");
  assert.equal(loan.lentOn, "2026-12-02");
  assert.equal(loan.returnedAt, null);
});

test("addLoan vigase sisendiga ei lisa midagi", () => {
  const store = createMockStore();
  const r = store.addLoan({ item: "", borrower: "Jaan" }, NOW);
  assert.equal(r.ok, false);
  assert.deepEqual(store.listOpenLoans(), { ok: true, data: [] });
});

test("listOpenLoans: vanim lentOn eespool, sama päeva korral lisamise järjekorras", () => {
  const store = createMockStore();
  add(store, "uus", "2026-12-01");
  add(store, "vana", "2026-10-15");
  add(store, "keskmine A", "2026-11-20");
  add(store, "keskmine B", "2026-11-20");
  const r = store.listOpenLoans();
  assert.ok(r.ok);
  assert.deepEqual(r.data.map((l) => l.item), ["vana", "keskmine A", "keskmine B", "uus"]);
});

test("markReturned eemaldab nimekirjast, undoReturned toob tagasi", () => {
  const store = createMockStore();
  const a = add(store, "Mäng");
  add(store, "Raamat");

  const returned = store.markReturned(a.id, NOW);
  assert.ok(returned.ok);
  assert.equal(returned.data.returnedAt, NOW.toISOString());
  const afterReturn = store.listOpenLoans();
  assert.ok(afterReturn.ok);
  assert.deepEqual(afterReturn.data.map((l) => l.item), ["Raamat"]);

  const undone = store.undoReturned(a.id);
  assert.ok(undone.ok);
  assert.equal(undone.data.returnedAt, null);
  const afterUndo = store.listOpenLoans();
  assert.ok(afterUndo.ok);
  assert.equal(afterUndo.data.length, 2);
});

test("olematu, vigane või juba tagastatud id annab vea ega muuda midagi", () => {
  const store = createMockStore();
  const a = add(store, "Mäng");
  assert.deepEqual(store.markReturned("3f2504e0-4f89-11d3-9a0c-0305e82c3301"), { ok: false, error: NOT_FOUND });
  assert.deepEqual(store.markReturned("ei-ole-uuid"), { ok: false, error: NOT_FOUND });
  assert.deepEqual(store.undoReturned(a.id), { ok: false, error: NOT_FOUND });
  assert.ok(store.markReturned(a.id, NOW).ok);
  assert.deepEqual(store.markReturned(a.id, NOW), { ok: false, error: NOT_FOUND });
});

test("tagastatud objekti muutmine ei muuda hoidla andmeid", () => {
  const store = createMockStore();
  const a = add(store, "Mäng");
  a.item = "muudetud";
  const r = store.listOpenLoans();
  assert.ok(r.ok);
  assert.equal(r.data[0].item, "Mäng");
});
