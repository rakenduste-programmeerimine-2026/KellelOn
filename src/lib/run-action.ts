// Valib actionile andmehoidla (#5): Supabase, arenduses mock või seadistuse viga.
// Puhas funktsioon, et harusid saaks testida ilma Next'ita.

import type { Result } from "./types.ts";

export const CONFIG_ERROR = "Rakendus pole praegu kasutatav. Proovi hiljem uuesti.";
export const DB_ERROR = "Midagi läks valesti. Proovi uuesti.";

export async function runAction<T, Client, Mock>(opts: {
  name: string;
  backend: "supabase" | "mock" | "missing";
  getMock: () => Mock;
  getClient: () => Promise<Client | null>;
  viaMock: (store: Mock) => Result<T>;
  viaDb: (client: Client) => Promise<Result<T>>;
  /** Next'i unstable_rethrow: redirect(), notFound() jms juhtvoo erindid lähevad catch'ist läbi. */
  rethrow?: (e: unknown) => void;
}): Promise<Result<T>> {
  if (opts.backend === "mock") return opts.viaMock(opts.getMock());

  let client: Client | null = null;
  if (opts.backend === "supabase") {
    try {
      client = await opts.getClient();
    } catch (e) {
      opts.rethrow?.(e);
      // Nt vigane NEXT_PUBLIC_SUPABASE_URL: createServerClient viskab erindi.
      console.error(`${opts.name}: Supabase'i klienti ei õnnestunud luua:`, e);
      return { ok: false, error: CONFIG_ERROR };
    }
  }
  if (!client) {
    console.error(`${opts.name}: Supabase'i keskkonnamuutujad puuduvad`);
    return { ok: false, error: CONFIG_ERROR };
  }
  try {
    return await opts.viaDb(client);
  } catch (e) {
    opts.rethrow?.(e);
    // Nt võrguviga: tehniline põhjus logisse, kasutajale üldine teade.
    console.error(`${opts.name} viskas erindi:`, e);
    return { ok: false, error: DB_ERROR };
  }
}
