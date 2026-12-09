// Nimekirja vaate puhas loogika (#6): kui kaua väljas ja otsing.
// Relatiivsed impordid .ts laiendiga, et `npm test` saaks seda otse Node'is jooksutada.

import type { Loan, Result } from "./types.ts";
import { isValidDateString } from "./dates.ts";
import { SESSION_EXPIRED } from "./messages.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

function toUtcDay(value: string): number {
  const [y, m, d] = value.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Mitu täispäeva on asi väljas olnud. Mõlemad kuupäevad on YYYY-MM-DD (Eesti aja järgi),
 * seega kellaaeg ja ajavöönd siin enam rolli ei mängi. Vigase sisendi korral 0.
 */
export function daysOut(lentOn: string, today: string): number {
  if (!isValidDateString(lentOn) || !isValidDateString(today)) return 0;
  const days = Math.round((toUtcDay(today) - toUtcDay(lentOn)) / DAY_MS);
  return Math.max(0, days);
}

/**
 * Mis kuupäev lisamisel serverisse saata. Kui kasutaja kuupäeva ei valinud (või valis tänase),
 * saadetakse undefined ja server paneb lepingu järgi tänase. Nii ei jää vaikimisi "täna"
 * vanaks, kui leht on kaua lahti olnud, ega sõltu seadme kellast.
 */
export function lentOnToSend(picked: string | null, today: string): string | undefined {
  if (picked === null || picked === "" || picked === today) return undefined;
  return picked;
}

/** "täna", "eile", "2 päeva", "12 päeva". */
export function formatDaysOut(days: number): string {
  if (days <= 0) return "täna";
  if (days === 1) return "eile";
  return `${days} päeva`;
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase("et");
}

/**
 * Otsing asja või inimese nime järgi, suur- ja väiketähtedest sõltumata.
 * Tühi otsing tagastab kõik. Järjestus jääb samaks (vanim eespool).
 */
export function filterLoans<T extends Pick<Loan, "item" | "borrower">>(
  loans: T[],
  query: string,
): T[] {
  const q = normalize(query);
  if (q === "") return loans;
  return loans.filter(
    (l) => normalize(l.item).includes(q) || normalize(l.borrower).includes(q),
  );
}

export type UndoFailure = {
  error: string;
  /** Kas "Võta tagasi" tuleb tagasi tuua, et kasutaja saaks uuesti proovida. */
  retry: boolean;
};

/**
 * "Võta tagasi" (#8): käivitab tagasivõtmise ja ütleb, kas ja mis veaga see ebaõnnestus
 * (null = õnnestus). Viga võib tulla nii Result-ina (päris backend #5 tagastab andmebaasi- ja
 * sessioonivead nii) kui ka erindina (võrk katkes), seega arvestatakse mõlemat.
 *
 * Ajutise vea korral peab vaade nupu tagasi tooma, muidu kaoks kogemata tagastatud asi
 * nimekirjast jäädavalt. Aegunud sessiooni korral (#38) uus katse ei saa kunagi õnnestuda,
 * seega nuppu tagasi ei tooda: teade ütleb, et tuleb lehte värskendada.
 */
export async function undoFailure(
  undo: () => Promise<Result<unknown>>,
  networkError: string,
): Promise<UndoFailure | null> {
  try {
    const result = await undo();
    if (result.ok) return null;
    return { error: result.error, retry: result.error !== SESSION_EXPIRED };
  } catch {
    return { error: networkError, retry: true };
  }
}

/** Varem kasutatud nimed lisamisvormi soovitusteks, igaüks üks kord. */
export function uniqueBorrowers(loans: Pick<Loan, "borrower">[]): string[] {
  const seen = new Map<string, string>();
  for (const l of loans) {
    const key = normalize(l.borrower);
    if (!seen.has(key)) seen.set(key, l.borrower);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "et"));
}
