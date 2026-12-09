// Actionite andmebaasiosa (#5). Võtab Supabase'i kliendi parameetrina, et seda saaks testida.
// Kasutaja id tuleb alati sessioonist. RLS (#3) kaitseb lisaks, aga server ei looda ainult sellele.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Loan, Result } from "./types.ts";
import { isValidLoanId, validateLoanInput } from "./validate.ts";
import { NOT_FOUND } from "./mock-store.ts";
import { getOrCreateUserId, getUserId, SESSION_EXPIRED } from "./supabase/session.ts";
import { DB_ERROR } from "./run-action.ts";

export { DB_ERROR };

const COLUMNS = "id, item, borrower, lent_on, returned_at";

export type LoanRow = {
  id: string;
  item: string;
  borrower: string;
  lent_on: string;
  returned_at: string | null;
};

export function rowToLoan(row: LoanRow): Loan {
  return {
    id: row.id,
    item: row.item,
    borrower: row.borrower,
    lentOn: row.lent_on,
    returnedAt: row.returned_at,
  };
}

// Tehnilised detailid ainult serveri logisse, kasutajale eestikeelne üldine teade.
function dbError(action: string, error: { code?: string; message?: string }): Result<never> {
  console.error(`${action} ebaõnnestus:`, error.code, error.message);
  return { ok: false, error: DB_ERROR };
}

export async function addLoan(
  supabase: SupabaseClient,
  input: unknown,
  now: Date = new Date(),
): Promise<Result<Loan>> {
  const valid = validateLoanInput(input, now);
  if (!valid.ok) return valid;

  // Anonüümne kasutaja luuakse alles siin, esimesel lisamisel (#4).
  const user = await getOrCreateUserId(supabase.auth);
  if (!user.ok) return user;

  const { requestId } = valid.data;
  const { data, error } = await supabase
    .from("loans")
    .insert({
      owner_id: user.data, // sessioonist, mitte kliendi andmetest
      item: valid.data.item,
      borrower: valid.data.borrower,
      lent_on: valid.data.lentOn,
      ...(requestId ? { request_id: requestId } : {}),
    })
    .select(COLUMNS)
    .single()
    .overrideTypes<LoanRow, { merge: false }>();

  // #27: sama võtmega lisamine jõudis juba kohale (topeltvajutus või korduskatse pärast
  // võrguviga). Unikaalne piirang (owner_id, request_id) ei lasknud teist rida luua.
  // Muu unikaalsuse viga (nt tulevane piirang) läheb tavalise veana logisse.
  if (requestId && error?.code === UNIQUE_VIOLATION && error.message?.includes(REQUEST_CONSTRAINT)) {
    return findByRequestId(supabase, user.data, requestId);
  }
  if (error || !data) return dbError("addLoan", error ?? {});
  return { ok: true, data: rowToLoan(data) };
}

const UNIQUE_VIOLATION = "23505";
const REQUEST_CONSTRAINT = "loans_owner_request_unique"; // migratsioon 20261209214138

async function findByRequestId(
  supabase: SupabaseClient,
  ownerId: string,
  requestId: string,
): Promise<Result<Loan>> {
  const { data, error } = await supabase
    .from("loans")
    .select(COLUMNS)
    .eq("owner_id", ownerId)
    .eq("request_id", requestId)
    .single()
    .overrideTypes<LoanRow, { merge: false }>();
  if (error || !data) return dbError("addLoan (korduv võti)", error ?? {});
  return { ok: true, data: rowToLoan(data) };
}

export async function listOpenLoans(supabase: SupabaseClient): Promise<Result<Loan[]>> {
  const user = await getUserId(supabase.auth);
  if (!user.ok) return user;
  // Sessiooni pole: midagi pole veel lisatud. Kasutajat siin ei looda.
  if (!user.data) return { ok: true, data: [] };

  const { data, error } = await supabase
    .from("loans")
    .select(COLUMNS)
    .eq("owner_id", user.data)
    .is("returned_at", null)
    .order("lent_on", { ascending: true })
    .order("created_at", { ascending: true }) // sama päeva asjad lisamise järjekorras
    .overrideTypes<LoanRow[], { merge: false }>();
  if (error || !data) return dbError("listOpenLoans", error ?? {});
  return { ok: true, data: data.map(rowToLoan) };
}

async function setReturned(
  supabase: SupabaseClient,
  id: unknown,
  returnedAt: string | null,
): Promise<Result<Loan>> {
  if (!isValidLoanId(id)) return { ok: false, error: NOT_FOUND };
  const user = await getUserId(supabase.auth);
  if (!user.ok) return user;
  // Sessiooni pole: nimekiri on vana (nt küpsis kustutati). "Asja ei leitud" oleks eksitav.
  if (!user.data) return { ok: false, error: SESSION_EXPIRED };

  const base = supabase
    .from("loans")
    .update({ returned_at: returnedAt })
    .eq("id", id)
    .eq("owner_id", user.data);
  // Muudetakse ainult vastupidises olekus asja, muidu pole midagi muuta.
  const filtered = returnedAt ? base.is("returned_at", null) : base.not("returned_at", "is", null);
  const { data, error } = await filtered.select(COLUMNS).overrideTypes<LoanRow[], { merge: false }>();
  if (error || !data) return dbError(returnedAt ? "markReturned" : "undoReturned", error ?? {});

  // Võõras, olematu või juba selles olekus asi: RLS-iga UPDATE muudab 0 rida ega anna viga.
  if (data.length === 0) return { ok: false, error: NOT_FOUND };
  return { ok: true, data: rowToLoan(data[0]) };
}

export function markReturned(supabase: SupabaseClient, id: unknown, now: Date = new Date()) {
  return setReturned(supabase, id, now.toISOString());
}

export function undoReturned(supabase: SupabaseClient, id: unknown) {
  return setReturned(supabase, id, null);
}
