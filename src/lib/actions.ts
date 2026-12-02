"use server";

// Ainus koht, mille kaudu frontend andmeid loeb ja muudab (#2).
// Supabase'iga (#5), arenduses ilma .env.local-ita mälus hoitava mockiga (#4).

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Loan, LoanInput, Result } from "./types.ts";
import { createMockStore, type MockStore } from "./mock-store.ts";
import * as db from "./db-store.ts";
import { dataBackend } from "./supabase/env.ts";
import { createSupabaseServerClient } from "./supabase/server.ts";

const CONFIG_ERROR = "Rakendus pole praegu kasutatav. Proovi hiljem uuesti.";

// globalThis-is, et arendusserveri kuumlaadimine andmeid ära ei kustutaks.
const g = globalThis as typeof globalThis & { __kellelonMock?: MockStore };
function mockStore(): MockStore {
  return (g.__kellelonMock ??= createMockStore());
}

async function run<T>(
  name: string,
  viaMock: (store: MockStore) => Result<T>,
  viaDb: (supabase: SupabaseClient) => Promise<Result<T>>,
): Promise<Result<T>> {
  const backend = dataBackend();
  if (backend === "mock") return viaMock(mockStore());

  const supabase = backend === "supabase" ? await createSupabaseServerClient() : null;
  if (!supabase) {
    console.error(`${name}: Supabase'i keskkonnamuutujad puuduvad`);
    return { ok: false, error: CONFIG_ERROR };
  }
  try {
    return await viaDb(supabase);
  } catch (e) {
    // Nt võrguviga: tehniline põhjus logisse, kasutajale üldine teade.
    console.error(`${name} viskas erindi:`, e);
    return { ok: false, error: db.DB_ERROR };
  }
}

// Pärast muutmist renderdatakse avaleht uuesti, et serverikomponendis loetud nimekiri ei jääks vanaks.
function refreshOnSuccess<T>(result: Result<T>): Result<T> {
  if (result.ok) revalidatePath("/");
  return result;
}

/** Lisa laenatud asi. lentOn puudumisel täna (Eesti aja järgi). */
export async function addLoan(input: LoanInput): Promise<Result<Loan>> {
  return refreshOnSuccess(
    await run("addLoan", (s) => s.addLoan(input), (sb) => db.addLoan(sb, input)),
  );
}

/** Tagastamata asjad, vanim lentOn eespool. */
export async function listOpenLoans(): Promise<Result<Loan[]>> {
  return run("listOpenLoans", (s) => s.listOpenLoans(), (sb) => db.listOpenLoans(sb));
}

/** Märgi asi tagastatuks. */
export async function markReturned(id: string): Promise<Result<Loan>> {
  return refreshOnSuccess(
    await run("markReturned", (s) => s.markReturned(id), (sb) => db.markReturned(sb, id)),
  );
}

/** Võta tagastamine tagasi (kogemata vajutuse jaoks). */
export async function undoReturned(id: string): Promise<Result<Loan>> {
  return refreshOnSuccess(
    await run("undoReturned", (s) => s.undoReturned(id), (sb) => db.undoReturned(sb, id)),
  );
}
