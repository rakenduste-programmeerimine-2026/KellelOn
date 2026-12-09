// Laadimise olek (#25): aeglases võrgus on päis ja teade kohe näha, mitte tühi leht.
// Avaleht ootab nimekirja serverist (page.tsx), see vaade on selle ajal Suspense'i varuvaade.

import styles from "@/components/loans.module.css";

export default function Loading() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>KellelOn</h1>
        <p className={styles.subtitle}>Kellel on minu asjad?</p>
      </header>

      {/* Lisamisvormi kaardi kohal ja sama kõrge, et sisu tulles leht ei hüppaks. */}
      <section className={`${styles.card} ${styles.loadingCard}`} role="status">
        <p className={styles.emptyTitle}>Laen sinu asju…</p>
        <p className={styles.muted}>Kui võrk on aeglane, võtab see hetke.</p>
      </section>
    </main>
  );
}
