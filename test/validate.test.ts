// #2: valideerimine (sama fail kasutab vorm ja server).
import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidLoanId, newRequestId, REQUEST_ID_ERROR, validateLoanInput } from "../src/lib/validate.ts";
import { isValidDateString, todayInTallinn } from "../src/lib/dates.ts";

// 2. detsember 2026 kell 12:00 Eesti aja järgi (UTC+2)
const NOW = new Date("2026-12-02T10:00:00Z");

function error(input: unknown, now = NOW): string {
  const r = validateLoanInput(input, now);
  assert.equal(r.ok, false, "pidi olema viga");
  return r.ok ? "" : r.error;
}

test("korrektne sisend läbib ja tühikud trimmitakse", () => {
  const r = validateLoanInput({ item: "  Laadija ", borrower: " Mari  ", lentOn: "2026-11-30" }, NOW);
  assert.deepEqual(r, { ok: true, data: { item: "Laadija", borrower: "Mari", lentOn: "2026-11-30" } });
});

test("kuupäev puudub, on tühi või null: vaikimisi täna", () => {
  for (const lentOn of [undefined, "", "   ", null]) {
    const r = validateLoanInput({ item: "Mäng", borrower: "Jaan", lentOn }, NOW);
    assert.ok(r.ok);
    assert.equal(r.data.lentOn, "2026-12-02");
  }
});

test("asi: tühi ja ainult tühikud on viga", () => {
  assert.match(error({ item: "", borrower: "Jaan" }), /mis asja/);
  assert.match(error({ item: "   ", borrower: "Jaan" }), /mis asja/);
  assert.match(error({ borrower: "Jaan" }), /mis asja/);
});

test("asi: 80 märki on lubatud, 81 mitte", () => {
  assert.ok(validateLoanInput({ item: "a".repeat(80), borrower: "Jaan" }, NOW).ok);
  assert.match(error({ item: "a".repeat(81), borrower: "Jaan" }), /80/);
});

test("pikkust loetakse tähemärkides nagu andmebaasis (emoji = 1 märk)", () => {
  assert.ok(validateLoanInput({ item: "🎮".repeat(80), borrower: "Jaan" }, NOW).ok);
  assert.ok(validateLoanInput({ item: "Mäng", borrower: "😀".repeat(50) }, NOW).ok);
});

test("laenaja: tühi on viga, 50 märki lubatud, 51 mitte", () => {
  assert.match(error({ item: "Mäng", borrower: " " }), /kellele/);
  assert.ok(validateLoanInput({ item: "Mäng", borrower: "b".repeat(50) }, NOW).ok);
  assert.match(error({ item: "Mäng", borrower: "b".repeat(51) }), /50/);
});

test("kuupäev: tulevik on viga, täna on lubatud", () => {
  assert.ok(validateLoanInput({ item: "Mäng", borrower: "Jaan", lentOn: "2026-12-02" }, NOW).ok);
  assert.match(error({ item: "Mäng", borrower: "Jaan", lentOn: "2026-12-03" }), /tulevikus/);
});

test("kuupäev: vigane kuju või olematu päev on viga", () => {
  for (const lentOn of ["2026-02-30", "02.12.2026", "2026-1-5", "eile", 20261201]) {
    assert.match(error({ item: "Mäng", borrower: "Jaan", lentOn }), /vigane/, String(lentOn));
  }
});

test("Eesti aeg: kell 01:30 Eesti aja järgi on juba uus päev", () => {
  // 2026-12-02 01:30 Eesti aja järgi = 2026-12-01 23:30 UTC
  const earlyMorning = new Date("2026-12-01T23:30:00Z");
  assert.equal(todayInTallinn(earlyMorning), "2026-12-02");
  assert.ok(validateLoanInput({ item: "Mäng", borrower: "Jaan", lentOn: "2026-12-02" }, earlyMorning).ok);
});

test("Eesti aeg: suveajal (UTC+3) vahetub päev õigesti", () => {
  assert.equal(todayInTallinn(new Date("2026-06-30T21:30:00Z")), "2026-07-01");
  assert.equal(todayInTallinn(new Date("2026-06-30T20:30:00Z")), "2026-06-30");
});

test("vale kujuga sisend ei vii erindini", () => {
  for (const input of [null, undefined, "tekst", 5, { item: 5, borrower: "Jaan" }, { item: "Mäng", borrower: [] }]) {
    assert.equal(validateLoanInput(input, NOW).ok, false);
  }
});

test("isValidDateString", () => {
  assert.ok(isValidDateString("2024-02-29"));
  assert.ok(!isValidDateString("2026-02-29"));
  assert.ok(!isValidDateString("2026-13-01"));
});

test("isValidLoanId lubab ainult uuid-d", () => {
  assert.ok(isValidLoanId("3f2504e0-4f89-11d3-9a0c-0305e82c3301"));
  for (const id of ["", "1", "3f2504e0-4f89-11d3-9a0c-0305e82c330", "'; drop table loans; --", null, 7]) {
    assert.ok(!isValidLoanId(id), String(id));
  }
});

// #27: lisamise võti
test("lisamise võti on valikuline, olemasolul peab olema uuid", () => {
  const base = { item: "Mäng", borrower: "Jaan" };
  for (const requestId of [undefined, null]) {
    const r = validateLoanInput({ ...base, requestId }, NOW);
    assert.ok(r.ok);
    assert.equal("requestId" in r.data, false);
  }
  for (const requestId of ["", "abc", "1 or 1=1", 42, {}]) {
    assert.equal(error({ ...base, requestId }), REQUEST_ID_ERROR);
  }
});

test("lisamise võti läbib väiketähtedena (Postgres tagastab uuid väiketähtedega)", () => {
  const r = validateLoanInput({ item: "Mäng", borrower: "Jaan", requestId: "9B2C6F1E-3D4A-4C5B-8E7F-0A1B2C3D4E5F" }, NOW);
  assert.ok(r.ok);
  assert.equal(r.data.requestId, "9b2c6f1e-3d4a-4c5b-8e7f-0a1b2c3d4e5f");
});

test("newRequestId annab uuid, ka ilma crypto.randomUUID-ta (http kohtvõrgus)", () => {
  const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.ok(isValidLoanId(newRequestId()));
  const withoutRandomUUID = { getRandomValues: (a: Uint8Array) => crypto.getRandomValues(a) };
  const ids = new Set(Array.from({ length: 50 }, () => newRequestId(withoutRandomUUID)));
  assert.equal(ids.size, 50);
  for (const id of ids) assert.match(id, V4);
});
