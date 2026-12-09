// #6: nimekirja vaate loogika (kui kaua väljas, otsing).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  daysOut,
  filterLoans,
  formatDaysOut,
  lentOnToSend,
  undoFailure,
  uniqueBorrowers,
} from "../src/lib/loan-view.ts";
import { todayInTallinn } from "../src/lib/dates.ts";
import { SESSION_EXPIRED } from "../src/lib/supabase/session.ts";

test("daysOut: sama päev 0, eile 1, üle kuu piiri", () => {
  assert.equal(daysOut("2026-12-02", "2026-12-02"), 0);
  assert.equal(daysOut("2026-12-01", "2026-12-02"), 1);
  assert.equal(daysOut("2026-11-20", "2026-12-02"), 12);
  assert.equal(daysOut("2025-12-02", "2026-12-02"), 365);
});

test("daysOut: suveaja vahetus ei muuda päevade arvu", () => {
  // Eestis keeratakse kell 29.03.2026 ette ja 25.10.2026 taha.
  assert.equal(daysOut("2026-03-28", "2026-03-30"), 2);
  assert.equal(daysOut("2026-10-24", "2026-10-26"), 2);
});

test("daysOut: tulevik või vigane sisend annab 0", () => {
  assert.equal(daysOut("2026-12-05", "2026-12-02"), 0);
  assert.equal(daysOut("eile", "2026-12-02"), 0);
  assert.equal(daysOut("2026-02-30", "2026-03-02"), 0);
});

test("daysOut koos Eesti ajaga: päev vahetub keskööl, mitte kell 02:00", () => {
  // 2. detsember kell 00:30 Eesti aja järgi on UTC-s veel 1. detsember.
  const justAfterMidnight = new Date("2026-12-01T22:30:00Z");
  assert.equal(daysOut("2026-12-01", todayInTallinn(justAfterMidnight)), 1);
});

test("lentOnToSend: kuupäeva puutumata jättes otsustab server (täna)", () => {
  assert.equal(lentOnToSend(null, "2026-12-02"), undefined);
  assert.equal(lentOnToSend("", "2026-12-02"), undefined);
  // Leht laaditi eile, kasutaja valis "tänase" eilse lehe järgi: ikkagi server otsustab.
  assert.equal(lentOnToSend("2026-12-02", "2026-12-02"), undefined);
});

test("lentOnToSend: valitud varasem kuupäev saadetakse", () => {
  assert.equal(lentOnToSend("2026-11-20", "2026-12-02"), "2026-11-20");
});

test("formatDaysOut", () => {
  assert.equal(formatDaysOut(0), "täna");
  assert.equal(formatDaysOut(1), "eile");
  assert.equal(formatDaysOut(2), "2 päeva");
  assert.equal(formatDaysOut(12), "12 päeva");
});

const loans = [
  { item: "Trell", borrower: "Jaan" },
  { item: "Raamat „Õnne 13“", borrower: "Mari" },
  { item: "Laadija", borrower: "Õie" },
];

test("filterLoans: tühi otsing tagastab kõik samas järjekorras", () => {
  assert.deepEqual(filterLoans(loans, ""), loans);
  assert.deepEqual(filterLoans(loans, "   "), loans);
});

test("filterLoans: leiab asja ja inimese järgi, tähesuurusest sõltumata", () => {
  assert.deepEqual(filterLoans(loans, "trell").map((l) => l.item), ["Trell"]);
  assert.deepEqual(filterLoans(loans, "MARI").map((l) => l.item), ["Raamat „Õnne 13“"]);
  assert.deepEqual(filterLoans(loans, "õ").map((l) => l.item), ["Raamat „Õnne 13“", "Laadija"]);
  assert.deepEqual(filterLoans(loans, " jaa ").map((l) => l.borrower), ["Jaan"]);
});

test("filterLoans: midagi ei leitud", () => {
  assert.deepEqual(filterLoans(loans, "jalgratas"), []);
});

test("uniqueBorrowers: iga nimi üks kord, tähestiku järjekorras", () => {
  const names = uniqueBorrowers([
    { borrower: "Mari" },
    { borrower: "jaan" },
    { borrower: "Jaan" },
    { borrower: "Õie" },
  ]);
  assert.deepEqual(names, ["jaan", "Mari", "Õie"]);
});

// #8 + #5: "Võta tagasi" peab vea korral tagasi tulema, ka siis, kui server tagastab vea Result-ina.
const NET = "võrguviga";

test("undoFailure: õnnestunud tagasivõtmine annab null (nuppu tagasi ei tule)", async () => {
  assert.equal(await undoFailure(async () => ({ ok: true, data: null }), NET), null);
});

test("undoFailure: serveri viga (Result) annab serveri teate, mitte null", async () => {
  const failure = await undoFailure(async () => ({ ok: false, error: "Midagi läks valesti." }), NET);
  assert.deepEqual(failure, { error: "Midagi läks valesti.", retry: true });
});

test("undoFailure: võrguviga (erind) annab võrgu teate", async () => {
  const failure = await undoFailure(async () => {
    throw new TypeError("fetch failed");
  }, NET);
  assert.deepEqual(failure, { error: NET, retry: true });
});

// #38: aegunud sessiooni korral ei saa uus katse õnnestuda, seega nuppu tagasi ei tooda.
// SESSION_EXPIRED tuleb serveri failist: kui serveri teade muutub, peab vaade seda ikka tundma.
test("undoFailure: aegunud sessioon annab teate, aga nuppu tagasi ei too", async () => {
  const failure = await undoFailure(async () => ({ ok: false, error: SESSION_EXPIRED }), NET);
  assert.deepEqual(failure, { error: SESSION_EXPIRED, retry: false });
});
