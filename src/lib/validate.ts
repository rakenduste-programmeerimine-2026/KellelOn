// Valideerimine ühes kohas: seda kasutavad nii vorm (kliendis) kui ka server actionid.
// Reeglid on samad mis andmebaasi check-piirangutes (#3).

import type { LoanInput, Result } from "./types.ts";
import { isValidDateString, todayInTallinn } from "./dates.ts";

export const ITEM_MAX = 80;
export const BORROWER_MAX = 50;

export type ValidLoanInput = {
  item: string;
  borrower: string;
  lentOn: string; // alati täidetud: puudumisel täna
};

// Andmebaasi char_length loeb tähemärke (code point), mitte UTF-16 ühikuid nagu .length.
function charLength(value: string): number {
  return [...value].length;
}

export function validateLoanInput(
  input: unknown,
  now: Date = new Date(),
): Result<ValidLoanInput> {
  // Server saab andmed kliendist, seega kuju pole garanteeritud.
  if (typeof input !== "object" || input === null) {
    return { ok: false, error: "Andmed puuduvad." };
  }
  const { item, borrower, lentOn } = input as Partial<Record<keyof LoanInput, unknown>>;

  if (typeof item !== "string" || item.trim() === "") {
    return { ok: false, error: "Kirjuta, mis asja sa laenasid." };
  }
  const itemTrimmed = item.trim();
  if (charLength(itemTrimmed) > ITEM_MAX) {
    return { ok: false, error: `Asja nimi võib olla kuni ${ITEM_MAX} märki.` };
  }

  if (typeof borrower !== "string" || borrower.trim() === "") {
    return { ok: false, error: "Kirjuta, kellele sa selle laenasid." };
  }
  const borrowerTrimmed = borrower.trim();
  if (charLength(borrowerTrimmed) > BORROWER_MAX) {
    return { ok: false, error: `Nimi võib olla kuni ${BORROWER_MAX} märki.` };
  }

  const today = todayInTallinn(now);
  let date = today;
  if (lentOn !== undefined && lentOn !== null) {
    if (typeof lentOn !== "string") {
      return { ok: false, error: "Kuupäev on vigane." };
    }
    if (lentOn.trim() !== "") {
      date = lentOn.trim();
      if (!isValidDateString(date)) {
        return { ok: false, error: "Kuupäev on vigane." };
      }
      // YYYY-MM-DD kujul on tekstide võrdlus sama mis kuupäevade võrdlus.
      if (date > today) {
        return { ok: false, error: "Kuupäev ei saa olla tulevikus." };
      }
    }
  }

  return {
    ok: true,
    data: { item: itemTrimmed, borrower: borrowerTrimmed, lentOn: date },
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Asja id peab olema uuid. Muu sisend ei jõua andmebaasini. */
export function isValidLoanId(id: unknown): id is string {
  return typeof id === "string" && UUID.test(id);
}
