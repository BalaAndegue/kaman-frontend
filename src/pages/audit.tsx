// Audit du navigateur, d'après la méthode de T. F. F. Valère (mémoire de master, Université de Yaoundé I, 2025) :
// chercher des données personnelles dans ce que le site laisse sur le terminal, et noter les attributs de sécurité du cookie.
import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useState } from "react";
import type { Contenu } from "../api/types";
import { Bouton, Icone } from "../ui/base";

// Mots-clés du mémoire (§ 3.1.1), plus des motifs : courriel, téléphone camerounais, adresse IP, date.
const MOTS = ["firstname", "lastname", "fullname", "email", "username", "city", "country", "university", "language", "birthday",
  "gender", "nationality", "phone", "address", "studentid", "nom", "prenom", "telephone", "contact", "naissance", "commune", "matricule"];
const MOTIFS: [string, RegExp][] = [
  ["courriel", /[\w.+-]+@[\w-]+\.[\w.]+/], ["téléphone", /\b6\d{2}[ .]?\d{2}[ .]?\d{2}[ .]?\d{2}\b/],
  ["adresse IP", /\b\d{1,3}(\.\d{1,3}){3}\b/], ["date", /\b(19|20)\d{2}-\d{2}-\d{2}\b/],
];

interface Lieu { nom: string; entrees: [string, string][]; trouvailles: string[] }

function stockage(s: Storage): [string, string][] {
  return Object.keys(s).map((k) => [k, s.getItem(k) ?? ""]);
}

export function AuditNavigateur({ Verdict }: { Verdict: (p: { ok: boolean; children: React.ReactNode }) => React.ReactElement }) {
  const client = useQueryClient();
  const [lieux, setLieux] = useState<Lieu[] | null>(null);

  const auditer = async () => {
    // Les valeurs que cet onglet a déchiffrées : on vérifie qu'aucune n'a été recopiée dans un stockage du navigateur.
    const connues = client.getQueriesData<Contenu>({ queryKey: ["contenu"] })
      .flatMap(([, c]) => Object.values(c?.valeurs ?? {})).filter((v) => v && v.length >= 3);
    const chercher = (entrees: [string, string][]) => {
      const t: string[] = [];
      for (const [k, v] of entrees) {
        const texte = `${k}=${v}`, bas = texte.toLowerCase();
        for (const m of MOTS) if (bas.includes(m)) t.push(`mot-clé « ${m} » dans ${k}`);
        for (const [nom, re] of MOTIFS) if (re.test(v)) t.push(`${nom} dans ${k}`);
        for (const c of connues) if (texte.includes(c)) t.push(`une de vos valeurs dans ${k}`);
      }
      return [...new Set(t)];
    };
    const cookies = document.cookie ? document.cookie.split("; ").map((c) => c.split("=") as [string, string]) : [];
    const bases = "databases" in indexedDB ? (await indexedDB.databases()).map((d) => [d.name ?? "?", ""] as [string, string]) : [];
    const resultat: [string, [string, string][]][] = [
      ["Cookies lisibles par un script", cookies], ["Stockage local", stockage(localStorage)],
      ["Stockage de session", stockage(sessionStorage)], ["Bases IndexedDB", bases],
    ];
    setLieux(resultat.map(([nom, entrees]) => ({ nom, entrees, trouvailles: chercher(entrees) })));
  };

  const total = lieux?.reduce((n, l) => n + l.trouvailles.length, 0) ?? 0;
  return (
    <>
      <div className="overflow-hidden rounded-xl border border-ligne text-sm">
        <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 bg-surface-2 px-4 py-2 text-xs font-medium text-encre-3">
          <span>Cookie « session » (seul cookie de Kaman)</span><span>Kaman</span><span className="text-right">Sites audités dans le mémoire</span>
        </div>
        {[
          ["HttpOnly : illisible par un script", "oui", "67,6 % sans"],
          ["Secure : jamais en clair sur le réseau", "oui", "45,9 % sans"],
          ["SameSite : jamais envoyé depuis un autre site", "Strict", "40,5 % « None »"],
          ["Durée de vie", "1 heure", "54 % : 6 à 18 mois"],
          ["Contenu", "jeton aléatoire, aucune donnée", "IP, nom, identifiant d'appareil"],
        ].map(([critere, kaman, eux]) => (
          <div key={critere} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 border-t border-ligne px-4 py-2">
            <span className="text-encre-2">{critere}</span>
            <span className="flex items-center gap-1 font-medium text-vert-encre"><Icone nom="check_circle" taille={16} plein />{kaman}</span>
            <span className="text-right text-xs text-rouge-encre">{eux}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-encre-3">Attributs fixés par le serveur et vérifiés à chaque parcours de recette. Chiffres : T. F. F. Valère, mémoire de master, Université de Yaoundé I, 2025 (37 cookies contenant des données personnelles).</p>
      <Bouton className="mt-4" variante="danger" icone="travel_explore" onClick={auditer}>Fouiller ce navigateur</Bouton>
      {lieux && (
        <>
          <Verdict ok={total === 0}>
            {total === 0 ? "Aucune donnée personnelle sur ce terminal : ni dans les cookies, ni dans les stockages du navigateur." : `${total} indice(s) de donnée personnelle trouvé(s).`}
          </Verdict>
          <div className="mt-3 overflow-hidden rounded-xl border border-ligne text-xs">
            {lieux.map((l) => (
              <div key={l.nom} className="border-b border-ligne px-4 py-2.5 last:border-0">
                <div className="flex items-center gap-2">
                  <span className="flex-1 font-medium text-encre-2">{l.nom}</span>
                  <span className="text-encre-3">{l.entrees.length} entrée{l.entrees.length > 1 ? "s" : ""}</span>
                  <span className={clsx("font-medium", l.trouvailles.length ? "text-rouge" : "text-vert-encre")}>{l.trouvailles.length ? `${l.trouvailles.length} trouvée(s)` : "rien"}</span>
                </div>
                {l.entrees.length > 0 && <p className="mt-1 truncate font-mono text-encre-3">{l.entrees.map(([k, v]) => `${k}=${v.slice(0, 40)}`).join("   ")}</p>}
                {l.trouvailles.map((t) => <p key={t} className="mt-1 text-rouge">{t}</p>)}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
