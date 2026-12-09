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

// #27: topeltvajutus ja korduskatse
const REQUEST_ID = "9b2c6f1e-3d4a-4c5b-8e7f-0a1b2c3d4e5f";

test("sama võtmega teine addLoan uut rida ei loo ja tagastab sama asja", () => {
  const store = createMockStore();
  const first = store.addLoan({ item: "Mäng", borrower: "Jaan", requestId: REQUEST_ID }, NOW);
  const second = store.addLoan({ item: "Mäng", borrower: "Jaan", requestId: REQUEST_ID }, NOW);
  assert.ok(first.ok && second.ok);
  assert.deepEqual(second.data, first.data);
  const r = store.listOpenLoans();
  assert.ok(r.ok);
  assert.equal(r.data.length, 1);
});

test("eri võtmega või võtmeta lisamised on eraldi asjad", () => {
  const store = createMockStore();
  assert.ok(store.addLoan({ item: "Mäng", borrower: "Jaan", requestId: REQUEST_ID }, NOW).ok);
  assert.ok(store.addLoan({ item: "Mäng", borrower: "Jaan", requestId: "0f1e2d3c-4b5a-4968-8776-655443322110" }, NOW).ok);
  assert.ok(store.addLoan({ item: "Mäng", borrower: "Jaan" }, NOW).ok);
  assert.ok(store.addLoan({ item: "Mäng", borrower: "Jaan" }, NOW).ok);
  const r = store.listOpenLoans();
  assert.ok(r.ok);
  assert.equal(r.data.length, 4);
});

test("tagastatud asja võtmega kordus ei too asja uuesti nimekirja", () => {
  const store = createMockStore();
  const first = store.addLoan({ item: "Mäng", borrower: "Jaan", requestId: REQUEST_ID }, NOW);
  assert.ok(first.ok);
  assert.ok(store.markReturned(first.data.id, NOW).ok);
  const again = store.addLoan({ item: "Mäng", borrower: "Jaan", requestId: REQUEST_ID }, NOW);
  assert.ok(again.ok);
  assert.equal(again.data.id, first.data.id);
  assert.deepEqual(store.listOpenLoans(), { ok: true, data: [] });
});
