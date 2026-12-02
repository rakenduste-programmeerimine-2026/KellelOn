"use client";

// Ootamatu vea korral eestikeelne teade Next'i vaikimisi ingliskeelse asemel.
// Tehnilisi detaile kasutajale ei näidata.

import styles from "@/components/loans.module.css";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className={styles.page}>
      <section className={styles.empty} role="alert">
        <p className={styles.emptyTitle}>Midagi läks valesti.</p>
        <p className={styles.muted}>Kontrolli ühendust ja proovi uuesti.</p>
        <button className={styles.primaryButton} type="button" onClick={() => retry()}>
          Proovi uuesti
        </button>
      </section>
    </main>
  );
}
