// État partagé de la coquille : recherche, fenêtre de rédaction, panneau latéral.
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

interface Etat {
  recherche: string;
  setRecherche: (t: string) => void;
  redaction: { ouverte: boolean; service?: string };
  ouvrirRedaction: (service?: string) => void;
  fermerRedaction: () => void;
  panneau: "assistant" | "protection" | null;
  setPanneau: (p: Etat["panneau"]) => void;
}

const Contexte = createContext<Etat | null>(null);

export function FournisseurCoquille({ children }: { children: ReactNode }) {
  const [recherche, setRecherche] = useState("");
  const [redaction, setRedaction] = useState<Etat["redaction"]>({ ouverte: false });
  const [panneau, setPanneau] = useState<Etat["panneau"]>(null);
  const valeur = useMemo<Etat>(() => ({
    recherche, setRecherche,
    redaction,
    ouvrirRedaction: (service) => setRedaction({ ouverte: true, service }),
    fermerRedaction: () => setRedaction({ ouverte: false }),
    panneau, setPanneau,
  }), [recherche, redaction, panneau]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useCoquille(): Etat {
  const c = useContext(Contexte);
  if (!c) throw new Error("FournisseurCoquille manquant");
  return c;
}

/** Filtre plein texte, insensible aux accents et à la casse. */
export function correspond(recherche: string, ...textes: (string | number | null | undefined)[]): boolean {
  const q = normaliser(recherche.trim());
  if (!q) return true;
  const tout = normaliser(textes.filter((t) => t !== null && t !== undefined).join(" "));
  return q.split(/\s+/).every((mot) => tout.includes(mot));
}

export const normaliser = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
