"use server";

// Ainus koht, mille kaudu frontend andmeid loeb ja muudab (#2).
// Supabase'iga (#5), arenduses ilma .env.local-ita mälus hoitava mockiga (#4).

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Loan, LoanInput, Result } from "./types.ts";
import { createMockStore, type MockStore } from "./mock-store.ts";
import * as db from "./db-store.ts";
import { dataBackend } from "./supabase/env.ts";
import { createSupabaseServerClient } from "./supabase/server.ts";
import { runAction } from "./run-action.ts";

// globalThis-is, et arendusserveri kuumlaadimine andmeid ära ei kustutaks.
const g = globalThis as typeof globalThis & { __kellelonMock?: MockStore };

function run<T>(
  name: string,
  viaMock: (store: MockStore) => Result<T>,
  viaDb: (supabase: SupabaseClient) => Promise<Result<T>>,
): Promise<Result<T>> {
  return runAction({
    name,
    backend: dataBackend(),
    getMock: () => (g.__kellelonMock ??= createMockStore()),
    getClient: createSupabaseServerClient,
    viaMock,
    viaDb,
    rethrow: unstable_rethrow,
  });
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
