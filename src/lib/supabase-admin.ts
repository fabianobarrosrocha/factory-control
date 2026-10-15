import { SupabaseClient, createClient } from "@supabase/supabase-js";

// Client administrativo do Supabase (service role — ignora RLS).
// Importar APENAS em server actions / server components, nunca em código "use client".
let client: SupabaseClient | null = null;

const fetchWithReadTimeout: typeof fetch = (input, init) => {
  const method = init?.method ?? (input instanceof Request ? input.method : "GET");
  if (!["GET", "HEAD"].includes(method.toUpperCase())) return fetch(input, init);

  const timeout = AbortSignal.timeout(10_000);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
};

export function supabaseErrorMessage(error: { message: string }): string {
  if (/timeout|timed out|aborted|aborterror/i.test(error.message)) {
    return "A loja online demorou para responder. Tente novamente.";
  }
  if (/fetch failed|failed to fetch|network|enotfound|econnrefused/i.test(error.message)) {
    return "Não foi possível conectar à loja online. Tente novamente em instantes.";
  }
  return error.message;
}

export function getSupabaseAdmin(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceRoleKey) {
      throw new Error(
        "Supabase não configurado: defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env do factory-control."
      );
    }
    client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false },
      global: { fetch: fetchWithReadTimeout }
    });
  }
  return client;
}
