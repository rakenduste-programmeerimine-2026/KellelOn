"use server";

// Ainus koht, mille kaudu frontend andmeid loeb ja muudab (#2).
// Praegu töötab mälus hoitava mockiga, päris andmebaas tuleb #5-s.

import { revalidatePath } from "next/cache";
import type { Loan, LoanInput, Result } from "./types.ts";
import { createMockStore, type MockStore } from "./mock-store.ts";

// globalThis-is, et arendusserveri kuumlaadimine andmeid ära ei kustutaks.
const g = globalThis as typeof globalThis & { __kellelonMock?: MockStore };
const store = (g.__kellelonMock ??= createMockStore());

// Pärast muutmist renderdatakse avaleht uuesti, et serverikomponendis loetud nimekiri ei jääks vanaks.
function refreshOnSuccess<T>(result: Result<T>): Result<T> {
  if (result.ok) revalidatePath("/");
  return result;
}

/** Lisa laenatud asi. lentOn puudumisel täna (Eesti aja järgi). */
export async function addLoan(input: LoanInput): Promise<Result<Loan>> {
  return refreshOnSuccess(store.addLoan(input));
}

/** Tagastamata asjad, vanim lentOn eespool. */
export async function listOpenLoans(): Promise<Result<Loan[]>> {
  return store.listOpenLoans();
}

/** Märgi asi tagastatuks. */
export async function markReturned(id: string): Promise<Result<Loan>> {
  return refreshOnSuccess(store.markReturned(id));
}

/** Võta tagastamine tagasi (kogemata vajutuse jaoks). */
export async function undoReturned(id: string): Promise<Result<Loan>> {
  return refreshOnSuccess(store.undoReturned(id));
}
