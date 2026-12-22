// Saisie d'un champ de formulaire selon son type, et vérification de format côté navigateur.
// Le serveur ne voit que du chiffré : il ne peut contrôler que les listes fermées ; le reste se vérifie ici.
import type { Champ, Regle, TypeChamp } from "../api/types";
import { Icone } from "./base";
import { ChoixChamp, Segments, TexteChamp, ZoneTexte } from "./champ";

export const LIBELLES_TYPE: Record<TypeChamp, string> = {
  texte: "Texte court", texte_long: "Texte long", nombre: "Nombre", date: "Date", email: "Adresse e-mail",
  telephone: "Téléphone", choix: "Liste fermée", oui_non: "Oui / Non",
};

export function erreurChamp(c: Champ, valeur: string): string | null {
  const v = valeur.trim();
  if (!v) return c.requis ? "Obligatoire" : null;
  switch (c.type) {
    case "email": return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? null : "Adresse e-mail invalide";
    case "telephone": return /^\+?[\d\s.-]{6,20}$/.test(v) ? null : "Numéro invalide";
    case "nombre": return /^-?\d+([.,]\d+)?$/.test(v) ? null : "Nombre attendu";
    case "date": return Number.isNaN(Date.parse(v)) ? "Date invalide" : null;
    case "choix": case "oui_non": return c.choix?.includes(v) ? null : "Choisissez dans la liste";
    default: return v.length > 1000 ? "Trop long" : null;
  }
}

export function ChampSaisie({ champ, valeur, onChange, aide, desactive, montrerErreur }: {
  champ: Champ; valeur: string; onChange: (v: string) => void; aide?: React.ReactNode; desactive?: boolean; montrerErreur?: boolean;
}) {
  const libelle = champ.libelle + (champ.requis ? "" : " (facultatif)");
  const erreur = montrerErreur && valeur ? erreurChamp(champ, valeur) : null;
  const texteAide = aide ?? champ.aide;
  if (champ.type === "oui_non") {
    return (
      <div>
        <p className="mb-2 text-sm text-encre-2">{libelle}</p>
        <Segments libelle={champ.libelle} valeur={valeur} onChange={(v) => !desactive && onChange(v)}
          options={["Oui", "Non"].map((x) => ({ valeur: x, texte: x }))} />
        {texteAide && <p className="mt-1 px-1 text-xs text-encre-3">{texteAide}</p>}
      </div>
    );
  }
  if (champ.type === "choix") {
    return <ChoixChamp libelle={libelle} value={valeur} disabled={desactive} aide={texteAide}
      options={[["", "Choisir…"], ...(champ.choix ?? []).map((x) => [x, x] as [string, string])]} onChange={(e) => onChange(e.target.value)} />;
  }
  if (champ.type === "texte_long") {
    return <ZoneTexte libelle={libelle} value={valeur} disabled={desactive} aide={texteAide} erreur={erreur} maxLength={1000}
      onChange={(e) => onChange(e.target.value)} />;
  }
  const type = { date: "date", email: "email", telephone: "tel", nombre: "text", texte: "text" }[champ.type];
  return <TexteChamp libelle={libelle} type={type} value={valeur} disabled={desactive} erreur={erreur} maxLength={200}
    inputMode={champ.type === "nombre" ? "decimal" : champ.type === "telephone" ? "tel" : undefined}
    placeholder={champ.exemple ? `Ex. ${champ.exemple}` : " "} aide={texteAide} autoComplete="off" onChange={(e) => onChange(e.target.value)} />;
}

/** Champs regroupés par section, dans l'ordre du formulaire. */
export function sections(regle: Regle): [string, [string, Champ][]][] {
  const groupes = new Map<string, [string, Champ][]>();
  for (const [k, c] of Object.entries(regle.champs)) {
    const s = c.section?.trim() || "Votre demande";
    groupes.set(s, [...(groupes.get(s) ?? []), [k, c]]);
  }
  return [...groupes.entries()];
}

export function TitreSection({ texte }: { texte: string }) {
  return <p className="flex items-center gap-2 pt-1 text-xs font-medium tracking-wide text-encre-3 uppercase"><Icone nom="label" taille={16} />{texte}</p>;
}
