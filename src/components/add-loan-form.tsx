"use client";

// Kiire lisamine (#7): mis, kellele ja kuupäev (vaikimisi täna). Enter lisab.

import {
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { addLoan } from "@/lib/actions";
import { newRequestId, validateLoanInput } from "@/lib/validate";
import { lentOnToSend } from "@/lib/loan-view";
import styles from "./loans.module.css";

type Props = {
  today: string; // YYYY-MM-DD Eesti aja järgi, serverist (uueneb iga värskendusega)
  borrowers: string[]; // varem kasutatud nimed soovitusteks
};

const NETWORK_ERROR = "Lisamine ebaõnnestus. Kontrolli ühendust ja proovi uuesti.";

export function AddLoanForm({ today, borrowers }: Props) {
  const [item, setItem] = useState("");
  const [borrower, setBorrower] = useState("");
  // null = kasutaja pole kuupäeva valinud, näidatakse ja kasutatakse tänast.
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const itemRef = useRef<HTMLInputElement>(null);
  const borrowerRef = useRef<HTMLInputElement>(null);
  // #27: ühe lisamise võti. Jääb samaks ka pärast viga, et korduskatse ei looks teist rida,
  // kui esimene jõudis serverisse, aga vastus jäi tulemata. Uus võti alles pärast õnnestumist.
  const requestIdRef = useRef<string | null>(null);
  const listId = useId();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    requestIdRef.current ??= newRequestId();
    const input = {
      item,
      borrower,
      lentOn: lentOnToSend(pickedDate, today),
      requestId: requestIdRef.current,
    };

    // Sama valideerimine mis serveris: vea korral ei pea serverini minema.
    const valid = validateLoanInput(input);
    if (!valid.ok) {
      setError(valid.error);
      setAdded(null);
      return;
    }

    startTransition(async () => {
      let result;
      try {
        result = await addLoan(input);
      } catch {
        // Võrk katkes või leht on vanem kui uus versioon: väljad jäävad alles.
        setError(NETWORK_ERROR);
        setAdded(null);
        return;
      }
      if (!result.ok) {
        setError(result.error);
        setAdded(null);
        return;
      }
      requestIdRef.current = null; // järgmine lisamine on uus asi
      setError(null);
      setAdded(`Lisatud: ${result.data.item} (${result.data.borrower})`);
      setItem("");
      setBorrower("");
      setPickedDate(null);
      itemRef.current?.focus();
    });
  }

  // Enter "Mis?" väljal viib "Kellele?" väljale, kui see on veel tühi.
  function onItemKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && borrower.trim() === "") {
      event.preventDefault();
      borrowerRef.current?.focus();
    }
  }

  return (
    <form className={styles.card} onSubmit={onSubmit} noValidate>
      <h2 className={styles.cardTitle}>Laenasin välja</h2>

      <label className={styles.field}>
        <span className={styles.label}>Mis?</span>
        <input
          ref={itemRef}
          className={styles.input}
          name="item"
          value={item}
          onChange={(e) => setItem(e.target.value)}
          onKeyDown={onItemKeyDown}
          placeholder="nt trell"
          autoComplete="off"
          enterKeyHint="next"
        />
      </label>

      <label className={styles.field}>
        <span className={styles.label}>Kellele?</span>
        <input
          ref={borrowerRef}
          className={styles.input}
          name="borrower"
          value={borrower}
          onChange={(e) => setBorrower(e.target.value)}
          placeholder="nt Jaan"
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          list={borrowers.length > 0 ? listId : undefined}
        />
        {borrowers.length > 0 && (
          <datalist id={listId}>
            {borrowers.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        )}
      </label>

      <div className={styles.formRow}>
        <label className={styles.field}>
          <span className={styles.label}>Millal?</span>
          <input
            className={styles.input}
            type="date"
            name="lentOn"
            value={pickedDate ?? today}
            max={today}
            onChange={(e) => setPickedDate(e.target.value)}
          />
        </label>
        <button className={styles.primaryButton} type="submit" disabled={pending}>
          {pending ? "Lisan…" : "Lisa"}
        </button>
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <p className={styles.status} aria-live="polite">
        {added}
      </p>
    </form>
  );
}
