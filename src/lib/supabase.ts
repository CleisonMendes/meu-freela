import { createClient } from "@supabase/supabase-js";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "");
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Sem .env.local o app continua no modo antigo (dados no navegador). */
export const cloudEnabled = Boolean(url && key);
const establishmentKey = "meu-freela-establishment";
export const selectedEstablishmentId = sessionStorage.getItem(establishmentKey);

export function selectEstablishment(id: string) {
  sessionStorage.setItem(establishmentKey, id);
  window.location.reload();
}

export const supabase = cloudEnabled ? createClient(url as string, key as string, {
  global: { fetch: (input, init) => {
    const requestUrl = input instanceof Request ? input.url : String(input);
    if (!selectedEstablishmentId || !requestUrl.startsWith(url + "/rest/v1/")) return fetch(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set("x-establishment-id", selectedEstablishmentId);
    return fetch(input, { ...init, headers });
  } },
}) : null;
