// #27: vormi lisamise võtme elutsükkel (src/lib/request-id.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { afterResult, requestFor } from "../src/lib/request-id.ts";
import type { ValidLoanInput } from "../src/lib/validate.ts";

const INPUT: ValidLoanInput = { item: "Trell", borrower: "Jaan", lentOn: "2026-12-02" };

function counter() {
  let n = 0;
  return () => `id-${++n}`;
}

test("esimene saatmine loob võtme", () => {
  const r = requestFor(null, INPUT, counter());
  assert.equal(r.id, "id-1");
});

test("viga või võrgukatkestus: sama sisuga korduskatse saadab sama võtme", () => {
  const create = counter();
  const first = requestFor(null, INPUT, create);
  const kept = afterResult(first, false); // !result.ok; catch'i korral võtit ei muudeta üldse
  assert.equal(kept, first);
  assert.equal(requestFor(kept, INPUT, create).id, "id-1");
});

test("viga ja siis muudetud sisu: uus asi saab uue võtme, vana rida ei tule asemele", () => {
  const create = counter();
  const first = requestFor(null, INPUT, create);
  for (const changed of [
    { ...INPUT, item: "Laadija" },
    { ...INPUT, borrower: "Mari" },
    { ...INPUT, lentOn: "2026-11-30" },
  ]) {
    assert.notEqual(requestFor(afterResult(first, false), changed, create).id, first.id);
  }
});

test("õnnestumise järel unustatakse võti: sama sisuga järgmine lisamine on uus asi", () => {
  const create = counter();
  const first = requestFor(null, INPUT, create);
  const after = afterResult(first, true);
  assert.equal(after, null);
  assert.equal(requestFor(after, INPUT, create).id, "id-2");
});

test('sisu võrdlus eristab välju ("a b" + "c" ≠ "a" + "b c")', () => {
  const create = counter();
  const first = requestFor(null, { ...INPUT, item: "a b", borrower: "c" }, create);
  assert.notEqual(requestFor(first, { ...INPUT, item: "a", borrower: "b c" }, create).id, first.id);
});
