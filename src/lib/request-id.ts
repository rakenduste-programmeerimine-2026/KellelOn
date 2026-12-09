// #27: vormi lisamise võtme elutsükkel. Puhas funktsioon, et seda saaks testida ilma Reactita.
//
// - Sama sisuga korduskatse (pärast viga või võrgukatkestust) saadab SAMA võtme. Kui esimene
//   jõudis serverisse, tagastab server selle rea ja teist ei looda.
// - Kui kasutaja muutis pärast viga sisu, on see uus asi ja saab uue võtme. Muidu tagastaks
//   server vana rea ja uus asi jääks vaikselt salvestamata.
// - Pärast õnnestumist võti unustatakse: järgmine lisamine on uus asi.

import { newRequestId, type ValidLoanInput } from "./validate.ts";

export type PendingRequest = { id: string; content: string } | null;

function contentOf(input: ValidLoanInput): string {
  return JSON.stringify([input.item, input.borrower, input.lentOn]);
}

/** Võti, millega see sisu saata. Sama sisu ja varasem ebaõnnestunud saatmine = sama võti. */
export function requestFor(
  pending: PendingRequest,
  input: ValidLoanInput,
  create: () => string = newRequestId,
): NonNullable<PendingRequest> {
  const content = contentOf(input);
  return pending && pending.content === content ? pending : { id: create(), content };
}

/** Pärast vastust: õnnestumisel võti unustatakse, vea korral jääb alles korduskatse jaoks. */
export function afterResult(pending: PendingRequest, ok: boolean): PendingRequest {
  return ok ? null : pending;
}
