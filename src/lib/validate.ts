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
  requestId?: string; // olemas ainult siis, kui klient selle saatis (#27)
};

export const REQUEST_ID_ERROR = "Lisamine ebaõnnestus. Värskenda lehte ja proovi uuesti.";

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
  const { item, borrower, lentOn, requestId } = input as Partial<Record<keyof LoanInput, unknown>>;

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

  // Võti on valikuline (#27). Kui see on olemas, peab see olema uuid: muu ei jõua andmebaasini.
  if (requestId !== undefined && requestId !== null && !isUuid(requestId)) {
    return { ok: false, error: REQUEST_ID_ERROR };
  }

  const data: ValidLoanInput = { item: itemTrimmed, borrower: borrowerTrimmed, lentOn: date };
  if (typeof requestId === "string") data.requestId = requestId.toLowerCase();
  return { ok: true, data };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Asja id peab olema uuid. Muu sisend ei jõua andmebaasini. */
export function isValidLoanId(id: unknown): id is string {
  return isUuid(id);
}

type RandomSource = {
  randomUUID?: () => string;
  getRandomValues(array: Uint8Array): Uint8Array;
};

/**
 * Uus lisamise võti (#27). crypto.randomUUID on olemas ainult turvalises kontekstis (https, localhost),
 * telefonis kohtvõrgu http-aadressil seda pole, seega varuvariant getRandomValues'iga (uuid v4).
 */
export function newRequestId(c: RandomSource = globalThis.crypto): string {
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // versioon 4
  b[8] = (b[8] & 0x3f) | 0x80; // variant
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
