// Panneaux latéraux : l'assistant (agent IA sans accès aux dossiers) et l'explication de la protection en cours.
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { useState, type ReactNode } from "react";
import { transportActuel } from "../api/client";
import { demanderIa, useConfig } from "../api/hooks";
import type { Moi, ReponseIa } from "../api/types";
import { empreinte } from "../crypto/champs";
import { Bouton, Icone, Puce } from "../ui/base";
import { TexteChamp, ZoneTexte } from "../ui/champ";
import { useAnnonce } from "../ui/surfaces";
import { Tissu, octetsDe } from "../ui/tissu";

type Avis = { champ: string; verdict: string; raison: string };
type Signal = { niveau: string; acteur: string; constat: string };

export function ReponseAssistant({ r }: { r: ReponseIa }) {
  const signaux = (r.signaux as Signal[] | undefined) ?? [];
  const avis = (r.avis as Avis[] | undefined) ?? [];
  return (
    <div className="mt-3 rounded-2xl bg-bleu-fond p-4 text-sm leading-6 text-encre animate-glisse">
      {r.texte && <p className="whitespace-pre-line">{r.texte}</p>}
      {typeof r.masques === "number" && <p className="mt-2 text-encre-3">{r.masques} élément(s) masqué(s).</p>}
      {signaux.length > 0 && (
        <ul className="mt-3 space-y-2">
          {signaux.map((s, i) => (
            <li key={i} className="flex items-start gap-2">
              <Icone nom={s.niveau === "élevé" ? "error" : "warning"} taille={18} className={s.niveau === "élevé" ? "text-rouge" : "text-orange"} />
              <span><b>{s.acteur}</b> : {s.constat}</span>
            </li>
          ))}
        </ul>
      )}
      {avis.length > 0 && (
        <ul className="mt-1 space-y-2">
          {avis.map((a) => (
            <li key={a.champ} className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{a.champ}</span>
              <Puce ton={a.verdict === "nécessaire" ? "vert" : a.verdict === "à retirer" ? "rouge" : "orange"}>{a.verdict}</Puce>
              <span className="w-full text-encre-3">{a.raison}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-xs text-encre-3">
        <Icone nom={r.redacteur === "modèle local" ? "memory" : "rule"} taille={16} />
        Rédigé par : {r.redacteur}. L'assistant n'a ouvert aucun dossier.
      </p>
    </div>
  );
}

function Tache({ titre, icone, texte, children }: { titre: string; icone: string; texte: string; children: ReactNode }) {
  return (
    <section className="border-b border-ligne py-4 last:border-0">
      <h3 className="flex items-center gap-2 font-sans text-[15px] text-encre"><Icone nom={icone} className="text-bleu" />{titre}</h3>
      <p className="mt-1 text-xs leading-5 text-encre-3">{texte}</p>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function useTache() {
  const { annoncer } = useAnnonce();
  const [r, setR] = useState<ReponseIa | null>(null);
  const [encours, setEncours] = useState(false);
  const lancer = async (faire: () => Promise<ReponseIa>) => {
    setEncours(true);
    try { setR(await faire()); } catch (e) { annoncer((e as Error).message, { ton: "erreur" }); } finally { setEncours(false); }
  };
  return { r, encours, lancer };
}

export function PanneauAssistant({ moi }: { moi: Moi }) {
  const config = useConfig().data;
  return (
    <div>
      <div className="flex items-start gap-3 rounded-2xl bg-gradient-to-br from-[#e8f0fe] to-[#f3e8fd] p-4">
        <Icone nom="auto_awesome" taille={24} className="text-violet" />
        <p className="text-xs leading-5 text-encre-2">
          {config?.ia ? "Modèle de langue local, sur ce serveur : rien ne sort." : "Règles seules : aucun modèle externe, rien ne sort du serveur."}
          {" "}Il travaille sur le journal et des effectifs, jamais sur vos valeurs.
        </p>
      </div>
      {moi.role === "usager" && <ExpliquerJournal usager />}
      {moi.role === "agent" && <Masquer />}
      {moi.role === "superviseur" && (<><ExpliquerJournal /><Rapport /><Audit /></>)}
    </div>
  );
}

function ExpliquerJournal({ usager }: { usager?: boolean }) {
  const { r, encours, lancer } = useTache();
  return (
    <Tache titre={usager ? "Expliquer mon journal" : "Analyser le journal"} icone="receipt_long"
      texte={usager ? "En quelques phrases : qui a consulté vos données, pourquoi, et ce qui a été bloqué." : "Accès refusés, pics d'activité, lectures de nuit : détectés par des règles, expliqués en clair."}>
      <Bouton variante="tonal" icone="auto_awesome" petit chargement={encours} onClick={() => lancer(() => demanderIa("journal"))}>Expliquer</Bouton>
      {r && <ReponseAssistant r={r} />}
    </Tache>
  );
}

function Masquer() {
  const { r, encours, lancer } = useTache();
  const [texte, setTexte] = useState("Rappeler Mme Amina Exemple au 600 11 22 33 pour déplacer son rendez-vous.");
  return (
    <Tache titre="Masquer les noms" icone="ink_eraser" texte="Avant d'écrire une justification : noms, numéros et adresses sont remplacés par des repères.">
      <ZoneTexte libelle="Texte à masquer" value={texte} onChange={(e) => setTexte(e.target.value)} rows={4} />
      <Bouton className="mt-2" variante="tonal" icone="ink_eraser" petit chargement={encours} disabled={texte.trim().length < 3}
        onClick={() => lancer(() => demanderIa("pseudonymiser", { texte }))}>Masquer</Bouton>
      {r && <ReponseAssistant r={r} />}
    </Tache>
  );
}

function Rapport() {
  const { r, encours, lancer } = useTache();
  const [question, setQuestion] = useState("Combien de demandes ce trimestre, et lesquelles arrivent à échéance ?");
  return (
    <Tache titre="Rapport en langage clair" icone="summarize" texte="L'assistant choisit des outils qui ne renvoient que des effectifs anonymisés, puis rédige.">
      <ZoneTexte libelle="Votre question" value={question} onChange={(e) => setQuestion(e.target.value)} rows={3} />
      <Bouton className="mt-2" variante="tonal" icone="auto_awesome" petit chargement={encours} disabled={question.trim().length < 3}
        onClick={() => lancer(() => demanderIa("rapport", { texte: question }))}>Rédiger</Bouton>
      {r && <ReponseAssistant r={r} />}
    </Tache>
  );
}

function Audit() {
  const { r, encours, lancer } = useTache();
  const [finalite, setFinalite] = useState("Prendre un rendez-vous pour un acte de naissance");
  const [champs, setChamps] = useState("nom, téléphone, commune, religion, groupe sanguin");
  return (
    <Tache titre="Audit de minimisation" icone="fact_check" texte="Un nouveau formulaire ? Chaque champ est jugé : nécessaire, à justifier ou à retirer. Données sensibles repérées (art. 5).">
      <div className="space-y-3">
        <TexteChamp libelle="Finalité" value={finalite} onChange={(e) => setFinalite(e.target.value)} />
        <TexteChamp libelle="Champs, séparés par des virgules" value={champs} onChange={(e) => setChamps(e.target.value)} />
      </div>
      <Bouton className="mt-2" variante="tonal" icone="fact_check" petit chargement={encours}
        onClick={() => lancer(() => demanderIa("audit", { finalite, champs: champs.split(",").map((c) => c.trim()).filter(Boolean) }))}>Auditer</Bouton>
      {r && <ReponseAssistant r={r} />}
    </Tache>
  );
}

export function PanneauProtection() {
  const config = useConfig().data;
  const t = transportActuel();
  const empreinteCoffre = useQuery({ queryKey: ["empreinte", config?.cle_coffre], queryFn: () => empreinte(config!.cle_coffre), enabled: !!config });
  const couches = [
    { icone: "devices", titre: "Dans ce navigateur", texte: "Chaque valeur est chiffrée en AES-256-GCM avec sa propre clé, avant de partir. La clé est scellée (RSA-OAEP) pour le coffre." },
    {
      icone: "swap_horiz", titre: "En route",
      texte: t === "canal" ? "Réseau HTTP : canal Kaman. Certificat de notre autorité, échange de clés ECDH signé, AES-256-GCM par sens."
        : "HTTPS (TLS). Les valeurs, déjà chiffrées, le restent : même l'hébergeur ne les lit pas.",
    },
    { icone: "dns", titre: "Sur le serveur", texte: "Les règles décident, ce qui n'est pas prévu est refusé. Chaque accès est scellé dans le journal avant la remise des clés." },
    { icone: "vpn_key", titre: "Le coffre", texte: "Sa clé privée n'est pas dans la base : voler la base ne donne que du chiffré." },
    { icone: "hub", titre: "Vers le sous-traitant", texte: "Des effectifs de 5 personnes au moins, arrondis, dans une enveloppe signée et chiffrée pour lui seul." },
  ];
  return (
    <div>
      {config && <Tissu octets={octetsDe(config.cle_coffre).slice(40, 140)} cote={22} className="h-[66px] rounded-xl" titre="Clé publique du coffre, tissée" />}
      <p className="mt-2 text-xs text-encre-3">Empreinte de la clé du coffre : <span className="font-mono text-encre-2">{empreinteCoffre.data ?? "…"}</span></p>
      <ol className="mt-4 space-y-4">
        {couches.map((c, i) => (
          <li key={c.titre} className="flex gap-3">
            <span className={clsx("grid size-9 shrink-0 place-items-center rounded-full", i === 1 && t === "canal" ? "bg-orange-pale text-orange" : "bg-vert-pale text-vert")}>
              <Icone nom={c.icone} />
            </span>
            <div>
              <p className="font-sans text-sm text-encre">{c.titre}</p>
              <p className="text-xs leading-5 text-encre-3">{c.texte}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
