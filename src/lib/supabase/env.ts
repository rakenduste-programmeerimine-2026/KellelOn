// Supabase'i seaded keskkonnamuutujatest (#4).
// Arenduses töötab rakendus ilma nendeta mälus hoitava mockiga (#2).
// Tootmises mocki ei kasutata: mock on kõigile külastajatele ühine ja kaob taaskäivitusel.

export type SupabaseEnv = { url: string; key: string };

type Env = Record<string, string | undefined>;

function currentEnv(): Env {
  return {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NODE_ENV: process.env.NODE_ENV,
  };
}

export function readSupabaseEnv(env: Env = currentEnv()): SupabaseEnv | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}

/**
 * Millist andmehoidlat kasutada:
 * - "supabase": mõlemad muutujad olemas
 * - "mock": arendus ilma Supabase'ita
 * - "missing": tootmises muutujad puuduvad (viga, mitte vaikne mock)
 */
export function dataBackend(env: Env = currentEnv()): "supabase" | "mock" | "missing" {
  if (readSupabaseEnv(env)) return "supabase";
  const hasUrl = Boolean(env.NEXT_PUBLIC_SUPABASE_URL?.trim());
  const hasKey = Boolean(env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());
  if (hasUrl !== hasKey) {
    console.warn("Supabase'i seadistus on poolik: vaja on nii NEXT_PUBLIC_SUPABASE_URL kui ka NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return env.NODE_ENV === "production" ? "missing" : "mock";
}
