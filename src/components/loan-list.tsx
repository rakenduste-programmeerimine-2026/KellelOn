"use client";

// Tagastamata asjade nimekiri ja otsing (#6), tagastatuks märkimine ja "Võta tagasi" (#8).
// Järjestus tuleb serverist (vanim eespool).

import { useEffect, useOptimistic, useState, useTransition } from "react";
import type { Loan } from "@/lib/types";
import { markReturned, undoReturned } from "@/lib/actions";
import { daysOut, filterLoans, formatDaysOut, undoFailure } from "@/lib/loan-view";
import styles from "./loans.module.css";

type Props = {
  loans: Loan[];
  today: string; // YYYY-MM-DD Eesti aja järgi, serverist
};

// Nii kaua väljas olnud asi tõstetakse esile.
const LONG_OUT_DAYS = 30;
// Nii kaua on "Võta tagasi" pärast tagastamist näha.
const UNDO_MS = 8000;

const NETWORK_ERROR = "Ei õnnestunud. Kontrolli ühendust ja proovi uuesti.";

function countLabel(n: number): string {
  return n === 1 ? "1 asi väljas" : `${n} asja väljas`;
}

type Returned = { id: string; item: string };

export function LoanList({ loans, today }: Props) {
  const [query, setQuery] = useState("");
  const [returned, setReturned] = useState<Returned | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Rida kaob kohe vajutusel. Kui server vea annab, tuleb rida tagasi.
  const [shownLoans, hideLoan] = useOptimistic(loans, (current, id: string) =>
    current.filter((l) => l.id !== id),
  );
  const visible = filterLoans(shownLoans, query);

  // "Võta tagasi" kaob mõne sekundi pärast. Uus tagastamine alustab aja otsast.
  useEffect(() => {
    if (!returned) return;
    const timer = setTimeout(() => setReturned(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [returned]);

  function onReturn(loan: Loan) {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      hideLoan(loan.id);
      try {
        const result = await markReturned(loan.id);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        // Transitioni sees, et teade ilmuks koos värskendatud nimekirjaga.
        startTransition(() => setReturned({ id: loan.id, item: loan.item }));
      } catch {
        setError(NETWORK_ERROR);
      }
    });
  }

  function onUndo() {
    if (!returned || pending) return;
    const last = returned;
    setReturned(null);
    setError(null);
    startTransition(async () => {
      // Ajutise vea korral (serveri Result või võrk) tuleb "Võta tagasi" tagasi, et saaks uuesti
      // proovida. Muidu kaoks kogemata tagastatud asi nimekirjast jäädavalt. Aegunud sessiooni
      // korral mitte, sest uus katse ei saa õnnestuda (vt undoFailure).
      const failure = await undoFailure(() => undoReturned(last.id), NETWORK_ERROR);
      if (failure !== null) {
        setError(failure.error);
        if (failure.retry) startTransition(() => setReturned(last));
      }
    });
  }

  const feedback = (
    <>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.snackbarSlot} aria-live="polite">
        {returned && (
          <div className={styles.snackbar}>
            <span className={styles.snackbarText}>„{returned.item}“ on tagastatud.</span>
            <button
              className={styles.snackbarButton}
              type="button"
              onClick={onUndo}
              disabled={pending}
            >
              Võta tagasi
            </button>
          </div>
        )}
      </div>
    </>
  );

  if (shownLoans.length === 0) {
    return (
      <>
        <section className={styles.empty}>
          <p className={styles.emptyTitle}>Kõik asjad on kodus.</p>
          <p className={styles.muted}>Kui kellelegi midagi laenad, lisa see ülal.</p>
        </section>
        {feedback}
      </>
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
            ? countLabel(shownLoans.length)
            : `${visible.length} / ${shownLoans.length} leitud`}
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

      {feedback}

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
                  <span className={styles.meta}>
                    <span className={styles.borrower}>{loan.borrower}</span>
                    <span aria-hidden="true"> · </span>
                    <span
                      className={
                        days >= LONG_OUT_DAYS ? `${styles.days} ${styles.daysLong}` : styles.days
                      }
                    >
                      {formatDaysOut(days)}
                    </span>
                  </span>
                </div>
                <button
                  className={styles.returnButton}
                  type="button"
                  onClick={() => onReturn(loan)}
                  disabled={pending}
                  aria-label={`Tagastatud: ${loan.item} (${loan.borrower})`}
                >
                  Tagastatud
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
