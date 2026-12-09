// #26: tootmises ei tohi mocki kunagi kasutada.
// actions.ts-i ("use server", next/cache) ei saa Node'is importida, seega kontrollime faili sisu:
// iga action peab minema läbi run() -> runAction(), mis valib andmehoidla dataBackend() järgi.
// Kui keegi taastab vana rea `const store = createMockStore()` või vahetab mocki ja andmebaasi
// argumendid, kukub see test läbi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/lib/actions.ts", "utf8");
const ACTIONS = ["addLoan", "listOpenLoans", "markReturned", "undoReturned"];

function body(name: string): string {
  const start = source.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, `${name} puudub actions.ts-ist`);
  const next = source.indexOf("export async function", start + 1);
  return source.slice(start, next < 0 ? undefined : next);
}

test("andmehoidla valitakse dataBackend() järgi", () => {
  assert.match(source, /backend:\s*dataBackend\(\)/);
  assert.match(source, /return runAction\(/);
  // redirect()/notFound() ei tohi runAction'i catch'i kinni jääda
  assert.match(source, /rethrow:\s*unstable_rethrow/);
});

test("mock luuakse ainult getMock-is, mitte mooduli laadimisel", () => {
  const calls = source.match(/createMockStore\(\)/g) ?? [];
  assert.equal(calls.length, 1, "createMockStore() tohib olla ainult getMock-is");
  assert.match(source, /getMock:\s*\(\)\s*=>\s*\(g\.__kellelonMock \?\?= createMockStore\(\)\)/);
  assert.doesNotMatch(source, /\bstore\.\w+\(/, "actionid ei tohi mocki otse kutsuda");
});

for (const name of ACTIONS) {
  test(`${name} läheb läbi run(), mock ja andmebaas õigetel kohtadel`, () => {
    const b = body(name);
    const pattern = new RegExp(
      `run\\(\\s*"${name}",\\s*\\(s\\) => s\\.${name}\\([^)]*\\),\\s*\\(sb\\) => db\\.${name}\\(sb`,
    );
    assert.match(b, pattern);
  });
}
