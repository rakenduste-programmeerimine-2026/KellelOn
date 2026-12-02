"use client";

// Tagastamata asjade nimekiri ja otsing (#6). Järjestus tuleb serverist (vanim eespool).

import { useState } from "react";
import type { Loan } from "@/lib/types";
import { daysOut, filterLoans, formatDaysOut } from "@/lib/loan-view";
import styles from "./loans.module.css";

type Props = {
  loans: Loan[];
  today: string; // YYYY-MM-DD Eesti aja järgi, serverist
};

// Nii kaua väljas olnud asi tõstetakse esile.
const LONG_OUT_DAYS = 30;

function countLabel(n: number): string {
  return n === 1 ? "1 asi väljas" : `${n} asja väljas`;
}

export function LoanList({ loans, today }: Props) {
  const [query, setQuery] = useState("");
  const visible = filterLoans(loans, query);

  if (loans.length === 0) {
    return (
      <section className={styles.empty}>
        <p className={styles.emptyTitle}>Kõik asjad on kodus.</p>
        <p className={styles.muted}>Kui kellelegi midagi laenad, lisa see ülal.</p>
      </section>
    );
  }

  return (
    <section className={styles.listSection} aria-labelledby="loans-title">
      <div className={styles.listHeader}>
        <h2 id="loans-title" className={styles.cardTitle}>
          Kellel on?
        </h2>
        <span className={styles.muted}>
          {query.trim() === ""
            ? countLabel(loans.length)
            : `${visible.length} / ${loans.length} leitud`}
        </span>
      </div>

      <input
        className={styles.input}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Otsi asja või inimest"
        aria-label="Otsi asja või inimest"
        autoComplete="off"
        enterKeyHint="search"
      />

      {visible.length === 0 ? (
        <p className={styles.muted} role="status">
          Otsingule „{query.trim()}“ ei vastanud midagi.
        </p>
      ) : (
        <ul className={styles.list}>
          {visible.map((loan) => {
            const days = daysOut(loan.lentOn, today);
            return (
              <li key={loan.id} className={styles.row}>
                <div className={styles.rowMain}>
                  <span className={styles.item}>{loan.item}</span>
                  <span className={styles.borrower}>{loan.borrower}</span>
                </div>
                <span
                  className={days >= LONG_OUT_DAYS ? `${styles.days} ${styles.daysLong}` : styles.days}
                  title={`Laenatud ${loan.lentOn}`}
                >
                  {formatDaysOut(days)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
