// Kuupäevad Eesti aja järgi. UTC-s vahetuks päev alles kell 02:00/03:00.

export const TIME_ZONE = "Europe/Tallinn";

const ymd = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Tänane kuupäev Eesti aja järgi kujul YYYY-MM-DD. */
export function todayInTallinn(now: Date = new Date()): string {
  return ymd.format(now);
}

/** Kas tekst on päris kuupäev kujul YYYY-MM-DD (nt 2026-02-30 ei ole). */
export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}
