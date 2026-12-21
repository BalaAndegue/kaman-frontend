// Transport vers l'API : HTTPS (même origine) en hébergement, canal Kaman quand l'application cliente
// locale le demande (réseau HTTP). Le reste de l'interface ignore lequel des deux est utilisé.
import { Canal, type Trame } from "../crypto/canal";

export class ErreurApi extends Error {
  constructor(public statut: number, message: string) {
    super(message);
  }
}

export type Transport = "https" | "canal" | "local";

interface ConfigLocale { canal: boolean; racine: string; nom: string; serveur: string }

let canal: Canal | null = null;
let transport: Transport = location.protocol === "https:" ? "https" : "local";

/** À appeler une fois au démarrage : l'application cliente locale publie /local.json. */
export async function initialiserTransport() {
  try {
    const r = await fetch("/local.json", { cache: "no-store" });
    if (r.ok && r.headers.get("content-type")?.includes("json")) {
      const local = (await r.json()) as ConfigLocale;
      if (local.canal) {
        canal = new Canal(local);
        transport = "canal";
      } else if (local.serveur?.startsWith("https")) {
        transport = "https";
      }
    }
  } catch {
    /* hébergé : pas d'application cliente locale */
  }
}

export const transportActuel = () => transport;
export const tramesCanal = (): Trame[] => canal?.trames ?? [];

export async function api<T>(methode: string, chemin: string, corps?: unknown): Promise<T> {
  let statut: number;
  let json: unknown;
  if (canal) {
    const r = await canal.appeler(methode, `/api${chemin}`, corps);
    statut = r.statut;
    json = r.corps;
  } else {
    let r: Response;
    try {
      r = await fetch(`/api${chemin}`, {
        method: methode,
        credentials: "same-origin",
        headers: corps === undefined ? undefined : { "Content-Type": "application/json" },
        body: corps === undefined ? undefined : JSON.stringify(corps),
      });
    } catch {
      throw new ErreurApi(0, "Serveur injoignable : vérifiez votre connexion");
    }
    statut = r.status;
    json = await r.json().catch(() => ({}));
  }
  if (statut >= 400) {
    const message = (json as { erreur?: string })?.erreur ?? "Erreur inattendue";
    throw new ErreurApi(statut, message);
  }
  return json as T;
}

export const obtenir = <T>(chemin: string) => api<T>("GET", chemin);
export const envoyer = <T>(chemin: string, corps?: unknown) => api<T>("POST", chemin, corps ?? {});
