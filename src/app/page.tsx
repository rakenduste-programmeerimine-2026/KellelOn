// Avakuva: kiire lisamine (#7) ja tagastamata asjade nimekiri otsinguga (#6).

import { connection } from "next/server";
import { listOpenLoans } from "@/lib/actions";
import { todayInTallinn } from "@/lib/dates";
import { uniqueBorrowers } from "@/lib/loan-view";
import { AddLoanForm } from "@/components/add-loan-form";
import { LoanList } from "@/components/loan-list";
import styles from "@/components/loans.module.css";

export default async function Home() {
  // Nimekiri ja "kui kaua väljas" sõltuvad päringu ajast, seega lehte ei eelrenderdata.
  await connection();
  const result = await listOpenLoans();
  const today = todayInTallinn();
  const loans = result.ok ? result.data : [];

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>KellelOn</h1>
        <p className={styles.subtitle}>Kellel on minu asjad?</p>
      </header>

      <AddLoanForm today={today} borrowers={uniqueBorrowers(loans)} />

      {result.ok ? (
        <LoanList loans={loans} today={today} />
      ) : (
        <p className={styles.error} role="alert">
          {result.error}
        </p>
      )}

      {/* Kontosid pole (#4): asjad on seotud selle brauseri anonüümse sessiooniga (#30). */}
      <p className={styles.note}>
        Sinu asjad on seotud selle brauseriga. Kui kustutad brauseri andmed või avad rakenduse
        mujal, neid ei näe.
      </p>
    </main>
  );
}
