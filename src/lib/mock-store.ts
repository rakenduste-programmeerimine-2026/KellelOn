// Mälus hoitav andmehoidla arenduseks ilma Supabase'ita (#2). Tootmises seda ei kasutata (#26).
// Andmed kaovad serveri taaskäivitamisel ja on kõigile külastajatele ühised.

import type { Loan, Result } from "./types.ts";
import { isValidLoanId, validateLoanInput } from "./validate.ts";

export const NOT_FOUND = "Asja ei leitud. Värskenda lehte ja proovi uuesti.";

type StoredLoan = Loan & { seq: number };

/** Vanim lentOn eespool, sama kuupäeva korral varem lisatud eespool. */
export function sortOpenLoans<T extends Loan & { seq: number }>(loans: T[]): T[] {
  return [...loans].sort((a, b) =>
    a.lentOn === b.lentOn ? a.seq - b.seq : a.lentOn < b.lentOn ? -1 : 1,
  );
}

// Koopia ilma sisemise seq-ita, et väljaspool poleks võimalik salvestatud rida muuta.
function toLoan(l: StoredLoan): Loan {
  return { id: l.id, item: l.item, borrower: l.borrower, lentOn: l.lentOn, returnedAt: l.returnedAt };
}

export function createMockStore() {
  const loans = new Map<string, StoredLoan>();
  const byRequestId = new Map<string, StoredLoan>(); // #27: sama võtmega teist rida ei looda
  let seq = 0;

  return {
    addLoan(input: unknown, now: Date = new Date()): Result<Loan> {
      const valid = validateLoanInput(input, now);
      if (!valid.ok) return valid;
      const { requestId, ...fields } = valid.data;
      const existing = requestId ? byRequestId.get(requestId) : undefined;
      if (existing) return { ok: true, data: toLoan(existing) };

      const loan: StoredLoan = {
        id: crypto.randomUUID(),
        ...fields,
        returnedAt: null,
        seq: seq++,
      };
      loans.set(loan.id, loan);
      if (requestId) byRequestId.set(requestId, loan);
      return { ok: true, data: toLoan(loan) };
    },

    listOpenLoans(): Result<Loan[]> {
      const open = [...loans.values()].filter((l) => l.returnedAt === null);
      return { ok: true, data: sortOpenLoans(open).map(toLoan) };
    },

    markReturned(id: unknown, now: Date = new Date()): Result<Loan> {
      const loan = isValidLoanId(id) ? loans.get(id) : undefined;
      if (!loan || loan.returnedAt !== null) return { ok: false, error: NOT_FOUND };
      loan.returnedAt = now.toISOString();
      return { ok: true, data: toLoan(loan) };
    },

    undoReturned(id: unknown): Result<Loan> {
      const loan = isValidLoanId(id) ? loans.get(id) : undefined;
      if (!loan || loan.returnedAt === null) return { ok: false, error: NOT_FOUND };
      loan.returnedAt = null;
      return { ok: true, data: toLoan(loan) };
    },
  };
}

export type MockStore = ReturnType<typeof createMockStore>;
