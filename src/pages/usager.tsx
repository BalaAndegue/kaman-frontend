// Espace de l'usager : accueil, dossiers, demandes d'accès, partages, signalements.
import { useMoiCourant } from "../shell/coquille";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "../api/client";
import {
  CLES, lireDossier, useAction, useConfig, useContenu, useDemandes, useDossiers, useJournal, usePartages, useSignalements, useTutelle,
} from "../api/hooks";
import type { Config, Dossier, LigneJournal } from "../api/types";
import { dateListe, dateLongue, pluriel, relatif } from "../lib/format";
import { correspond, useCoquille } from "../shell/contextes";
import { Avatar, Bouton, BoutonIcone, Carte, EnTete, Encadre, Icone, LignesSquelette, Puce, Vide } from "../ui/base";
import { StatistiquesUsager } from "./famille";
import { BarreOutils, Ligne, Onglets, Panneau, paginer } from "../ui/liste";
import { Confirmation } from "../ui/surfaces";
import { Tissu, graine, octetsDe } from "../ui/tissu";
import {
  CarteDemande, DialogueSignaler, Evenement, champsLisibles, estLectureAutorisee, estTentative, iconeService, libelleService,
} from "./commun";

// --- « Nouveau » : une activité que l'usager n'a pas encore vue ---

// Le navigateur ne garde aucun identifiant de dossier en clair : seulement une empreinte (FNV-1a) et une date.
const empreinte = (id: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
};
const lireVus = (): Record<string, number> => {
  for (const k of Object.keys(localStorage)) if (k.startsWith("kaman.vu.")) localStorage.removeItem(k); // ancien format
  try { return JSON.parse(localStorage.getItem("kaman.vus") ?? "{}"); } catch { return {}; }
};
const vuLe = (id: string) => lireVus()[empreinte(id)] ?? 0;
export const marquerVu = (id: string) =>
  localStorage.setItem("kaman.vus", JSON.stringify({ ...lireVus(), [empreinte(id)]: Math.floor(Date.now() / 1000) }));
const nouveau = (d: Dossier) => (d.activite ?? 0) > vuLe(d.id) && (d.lectures > 0 || d.tentatives > 0);

export function resumeDossier(d: Dossier): string {
  const parts = [d.lectures ? `vu ${pluriel(d.lectures, "fois", "fois")}` : "jamais consulté par un agent"];
  if (d.tentatives) parts.push(pluriel(d.tentatives, "tentative bloquée", "tentatives bloquées"));
  parts.push(`conservé jusqu'au ${dateLongue(d.expire_le)}`);
  return parts.join(" · ");
}

function LigneDossier({ d, config }: { d: Dossier; config: Config }) {
  const contenu = useContenu(d.id);
  const regle = config.regles[d.service];
  const v = contenu.data?.valeurs;
  const sujet = v ? (v.motif ?? v.filiere ?? regle.libelle) : regle.libelle;
  const lieu = v?.commune ?? v?.numero_etudiant;
  return (
    <Ligne
      lien={`/dossiers/${d.id}`}
      nonLu={nouveau(d)}
      alerte={d.tentatives > 0}
      icone={<Icone nom={iconeService(d.service)} />}
      avatar={<Avatar nom={libelleService(d.service)} icone={iconeService(d.service)} taille={40} fond={({ mairie: "#0b57d0", universite: "#7b1fa2", lycee: "#b06000" } as Record<string, string>)[d.service] ?? "#146c2e"} />}
      expediteur={libelleService(d.service)}
      sujet={lieu ? `${sujet} · ${lieu}` : sujet}
      extrait={resumeDossier(d)}
      puces={<>
        <Puce ton={d.statut === regle.statuts[0] ? "orange" : d.statut === "refusé" ? "rouge" : "bleu"}>{d.statut}</Puce>
        {d.accord_parental === "en attente" && <Puce ton="orange" icone="family_restroom">accord parental attendu</Puce>}
        {d.titulaire && <Puce ton="violet" icone="child_care">{d.titulaire}</Puce>}
        {d.demandes.some((x) => x.etat === "en attente" && x.valideur === "usager") && <Puce ton="violet" icone="key">à décider</Puce>}
      </>}
      date={dateListe(d.activite ?? d.cree_le)}
    />
  );
}

// --- Accueil ---

export function AccueilUsager() {
  const moi = useMoiCourant();
  const config = useConfig().data;
  const dossiers = useDossiers();
  const demandes = useDemandes();
  const journal = useJournal();
  const { ouvrirRedaction } = useCoquille();
  const [signaler, setSignaler] = useState<LigneJournal | null>(null);
  const signalements = useSignalements();
  const premier = useContenu(dossiers.data?.[0]?.id);
  const tutelle = useTutelle();
  const accords = tutelle.data?.enfants.reduce((n, e) => n + (e.tutelle === "en attente" ? 1 : 0) + e.dossiers.filter((d) => d.accord_parental === "en attente").length, 0) ?? 0;

  const lignes = journal.data?.entrees ?? [];
  const lectures = lignes.filter(estLectureAutorisee).length;
  const signalees = new Set(signalements.data?.map((s) => s.journal_id));
  const tentatives = lignes.filter((l) => estTentative(l) && l.role !== "usager");
  const aSignaler = tentatives.filter((l) => !signalees.has(l.id));
  const aDecider = (demandes.data ?? []).filter((d) => d.valideur === "usager" && (d.etat === "en attente" || d.en_cours));
  const nom = moi.identifiant[0].toUpperCase() + moi.identifiant.slice(1);
  const octets = useMemo(() => {
    const c = premier.data?.chiffres;
    return c?.length ? octetsDe(c) : graine(moi.identifiant, 96);
  }, [premier.data, moi.identifiant]);

  if (!config) return null;
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 pb-24 md:px-2">
      <Carte className="overflow-hidden">
        <div className="px-6 pt-7 pb-5 md:px-8">
          <h1 className="font-sans text-[32px] leading-10 text-encre">Bonjour {nom}</h1>
          <p className="mt-2 max-w-2xl text-lg leading-7 text-encre-2">
            {dossiers.data ? pluriel(dossiers.data.length, "dossier confié", "dossiers confiés") : "…"}.{" "}
            {lectures ? <>Vos données ont été lues {pluriel(lectures, "fois", "fois")}.</> : "Personne n'a encore lu vos données."}{" "}
            {tentatives.length > 0 && <span className="font-medium text-rouge">{pluriel(tentatives.length, "tentative bloquée", "tentatives bloquées")}.</span>}
          </p>
        </div>
        <Tissu octets={octets} cote={30} className="h-[90px]" titre="Votre dossier tel que le stocke le serveur : du chiffré" />
        <div className="flex flex-wrap items-center gap-2 px-6 py-4 md:px-8">
          <Bouton icone="edit" onClick={() => ouvrirRedaction()}>Nouvelle demande</Bouton>
          <BoutonExport />
          <span className="ml-auto text-xs text-encre-3">L'étoffe ci-dessus est votre vrai chiffré : chaque octet choisit un motif ndop.</span>
        </div>
      </Carte>

      {accords > 0 && (
        <Link to="/famille" className="flex items-center gap-4 rounded-2xl bg-orange-pale px-5 py-4 text-encre hover:shadow-carte">
          <Icone nom="family_restroom" taille={28} className="text-orange" />
          <span className="min-w-0 flex-1"><b className="font-sans">Votre accord de parent est attendu</b><br />
            <span className="text-sm text-encre-2">{pluriel(accords, "décision", "décisions")} pour un enfant rattaché : rien n'est traité sans vous.</span></span>
          <Icone nom="chevron_right" />
        </Link>
      )}
      {moi.mineur && moi.tutelle !== "acceptée" && (
        <Encadre ton="orange" icone="family_restroom" titre="Rattachement à votre parent en attente">Vous pourrez déposer une demande dès que {moi.tuteur ?? "votre parent"} aura accepté le rattachement.</Encadre>
      )}
      {aDecider.length > 0 && (
        <section>
          <h2 className="mb-2 flex items-center gap-2 px-2 font-sans text-base text-encre"><Icone nom="key" className="text-violet" />À décider</h2>
          <div className="space-y-3">{aDecider.map((d) => <CarteDemande key={d.id} d={d} config={config} />)}</div>
        </section>
      )}

      {aSignaler.map((l) => (
        <div key={l.id} className="flex flex-col gap-3 rounded-2xl bg-rouge px-5 py-4 text-white shadow-carte animate-glisse sm:flex-row sm:items-center sm:gap-4">
          <Icone nom="gpp_bad" taille={28} className="max-sm:hidden" />
          <div className="min-w-0 flex-1">
            <p className="font-sans text-lg">{l.acteur} a tenté d'ouvrir votre dossier</p>
            <p className="text-sm text-white/90">{relatif(l.date)} · L'accès a été bloqué : {l.motif.toLowerCase()}. Aucune donnée n'a été vue.</p>
          </div>
          <button onClick={() => setSignaler(l)} className="h-10 self-start rounded-full bg-white px-5 text-sm font-medium text-rouge hover:bg-white/90 sm:self-auto">Signaler cet accès</button>
        </div>
      ))}

      <Panneau>
        <div className="flex items-center justify-between px-4 pt-3 md:px-5">
          <h2 className="font-sans text-base text-encre">Mes dossiers</h2>
          <Link to="/dossiers" className="rounded-full px-3 py-1.5 text-sm text-bleu hover:bg-bleu/8">Tout voir</Link>
        </div>
        {dossiers.isPending ? <LignesSquelette n={2} /> : dossiers.data?.length ? (
          <div className="mt-2">{dossiers.data.slice(0, 5).map((d) => <LigneDossier key={d.id} d={d} config={config} />)}</div>
        ) : (
          <Vide icone="folder_open" titre="Aucun dossier pour l'instant" texte="Déposez une demande : chaque information sera chiffrée dans votre navigateur avant de partir."
            action={<Bouton icone="edit" onClick={() => ouvrirRedaction()}>Nouvelle demande</Bouton>} />
        )}
      </Panneau>

      <StatistiquesUsager />

      <Panneau>
        <div className="flex items-center justify-between px-4 pt-3 md:px-5">
          <h2 className="font-sans text-base text-encre">Dernières consultations</h2>
          <Link to="/journal" className="rounded-full px-3 py-1.5 text-sm text-bleu hover:bg-bleu/8">Qui a vu mes données ?</Link>
        </div>
        <div className="mt-1">
          {lignes.filter((l) => !l.vous).slice(0, 4).map((l) => <Evenement key={l.id} l={l} compact />)}
          {journal.data && !lignes.some((l) => !l.vous) && <p className="px-5 py-6 text-sm text-encre-3">Personne d'autre que vous n'a encore agi sur vos dossiers.</p>}
        </div>
      </Panneau>
      <DialogueSignaler ouvert={!!signaler} onFermer={() => setSignaler(null)} ligne={signaler} />
    </div>
  );
}

// --- Mes dossiers ---

export function MesDossiers() {
  const config = useConfig().data;
  const dossiers = useDossiers();
  const { recherche } = useCoquille();
  const [onglet, setOnglet] = useState<"tous" | "mairie" | "universite">("tous");
  const [page, setPage] = useState(0);
  const filtres = (dossiers.data ?? []).filter((d) => (onglet === "tous" || d.service === onglet)
    && correspond(recherche, d.service, d.statut, d.pseudonyme, config?.regles[d.service].libelle));
  if (!config) return null;
  return (
    <Panneau>
      <BarreOutils rafraichir={[CLES.dossiers, CLES.journal]} total={filtres.length} page={page} setPage={setPage} />
      <Onglets valeur={onglet} onChange={(v) => { setOnglet(v); setPage(0); }} onglets={[
        { valeur: "tous", libelle: "Tous", icone: "inbox" },
        { valeur: "mairie", libelle: "Mairie", icone: "account_balance", compte: dossiers.data?.filter((d) => d.service === "mairie" && nouveau(d)).length },
        { valeur: "universite", libelle: "Université", icone: "school", compte: dossiers.data?.filter((d) => d.service === "universite" && nouveau(d)).length, ton: "bg-violet" },
      ]} />
      {dossiers.isPending ? <LignesSquelette /> : filtres.length ? paginer(filtres, page).map((d) => <LigneDossier key={d.id} d={d} config={config} />)
        : <Vide icone="search_off" titre="Aucun dossier" texte={recherche ? "Aucun dossier ne correspond à votre recherche." : "Vous n'avez pas encore de dossier ici."} />}
    </Panneau>
  );
}

// --- Demandes d'accès ---

export function DemandesUsager() {
  const config = useConfig().data;
  const demandes = useDemandes();
  const [onglet, setOnglet] = useState<"decider" | "ouverts" | "historique">("decider");
  const liste = demandes.data ?? [];
  const groupes = {
    decider: liste.filter((d) => d.valideur === "usager" && d.etat === "en attente"),
    ouverts: liste.filter((d) => d.en_cours),
    historique: liste.filter((d) => !d.en_cours && !(d.valideur === "usager" && d.etat === "en attente")),
  };
  if (!config) return null;
  return (
    <Panneau>
      <div className="px-5 pt-5"><EnTete titre="Demandes d'accès" sous="Un agent veut voir une information fermée ? Vous décidez, pour la durée que vous choisissez. Vous pouvez refermer à tout moment." /></div>
      <Onglets valeur={onglet} onChange={setOnglet} onglets={[
        { valeur: "decider", libelle: "À décider", icone: "pending_actions", compte: groupes.decider.length, ton: "bg-violet" },
        { valeur: "ouverts", libelle: "Accès ouverts", icone: "lock_open", compte: groupes.ouverts.length, ton: "bg-vert" },
        { valeur: "historique", libelle: "Historique", icone: "history" },
      ]} />
      <div className="space-y-3 p-4 md:p-5">
        {demandes.isPending ? <LignesSquelette n={3} /> : groupes[onglet].length ? groupes[onglet].map((d) => <CarteDemande key={d.id} d={d} config={config} />)
          : <Vide icone={onglet === "decider" ? "task_alt" : "lock"} titre={onglet === "decider" ? "Rien à décider" : onglet === "ouverts" ? "Aucun accès ouvert" : "Aucune demande passée"}
            texte={onglet === "decider" ? "Quand un agent demandera une information fermée, la demande arrivera ici." : undefined} />}
      </div>
    </Panneau>
  );
}

// --- Partages ---

export function Partages() {
  const config = useConfig().data;
  const partages = usePartages();
  const naviguer = useNavigate();
  const [retrait, setRetrait] = useState<number | null>(null);
  const retirer = useAction((id: number) => api("DELETE", `/partages/${id}`), { invalider: [CLES.partages, CLES.journal], succes: "Partage retiré. L'accès est fermé immédiatement." });
  if (!config) return null;
  const donnes = partages.data?.donnes ?? [], recus = partages.data?.recus ?? [];
  return (
    <div className="space-y-4">
      <Panneau>
        <div className="px-5 pt-5"><EnTete titre="Ce que j'ai partagé" sous="Vous ouvrez certains champs à une personne, pour une durée limitée." /></div>
        {donnes.length ? donnes.map((p) => (
          <Ligne key={p.id} lien={`/dossiers/${p.dossier_id}`} nonLu
            icone={<Icone nom="share" />} avatar={<Avatar nom={p.beneficiaire} taille={40} />}
            expediteur={`À ${p.beneficiaire}`} sujet={champsLisibles(config.regles[p.service], p.champs)}
            extrait={`${libelleService(p.service)} · ${p.modifier ? "lecture et correction" : "lecture seule"} · jusqu'au ${dateLongue(p.expire_le)}`}
            date={relatif(p.expire_le)}
            actions={<BoutonIcone icone="link_off" libelle="Retirer le partage" onClick={() => setRetrait(p.id)} />}
            puces={<Puce ton="vert" icone="schedule">{relatif(p.expire_le)}</Puce>} />
        )) : <Vide icone="share" titre="Aucun partage en cours" texte="Depuis un dossier, « Partager » ouvre un ou plusieurs champs à une personne de confiance." />}
      </Panneau>
      <Panneau>
        <div className="px-5 pt-5"><EnTete titre="Partagé avec moi" sous="Ce que d'autres personnes vous ont ouvert." /></div>
        {recus.length ? recus.map((p) => (
          <Ligne key={p.id} onClick={() => naviguer(`/dossiers/${p.dossier_id}`)} nonLu
            icone={<Icone nom="folder_shared" />} avatar={<Avatar nom={p.proprietaire} taille={40} />}
            expediteur={`De ${p.proprietaire}`} sujet={champsLisibles(config.regles[p.service], p.champs)}
            extrait={`${libelleService(p.service)} · ${p.modifier ? "vous pouvez corriger" : "lecture seule"} · jusqu'au ${dateLongue(p.expire_le)}`}
            date={relatif(p.expire_le)} />
        )) : <Vide icone="folder_shared" titre="Rien ne vous est partagé" />}
      </Panneau>
      <Confirmation ouvert={retrait !== null} onFermer={() => setRetrait(null)} titre="Retirer ce partage ?" icone="link_off"
        texte="La personne ne pourra plus lire ces champs. Ce qu'elle a déjà lu n'est pas effacé de sa mémoire : on ne prétend pas le contraire."
        bouton="Retirer" danger chargement={retirer.isPending}
        onConfirmer={async () => { await retirer.mutateAsync(retrait!); setRetrait(null); }} />
    </div>
  );
}

// --- Signalements de l'usager ---

export function SignalementsUsager() {
  const signalements = useSignalements();
  return (
    <Panneau>
      <div className="px-5 pt-5"><EnTete titre="Mes signalements" sous="Un accès vous paraît anormal ? Signalez-le depuis « Qui a vu mes données ? ». Le superviseur du service doit répondre." /></div>
      {signalements.isPending ? <LignesSquelette n={3} /> : signalements.data?.length ? signalements.data.map((s) => (
        <div key={s.id} className="flex items-start gap-4 border-b border-ligne px-5 py-4 last:border-0">
          <span className={s.reponse ? "text-vert" : "text-orange"}><Icone nom={s.reponse ? "mark_chat_read" : "pending"} taille={24} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-encre"><b>{s.acteur}</b> · {s.decision === "refusé" ? "tentative bloquée" : s.action} du {dateLongue(s.date)}</p>
            <p className="text-sm text-encre-3">Votre motif : {s.motif}</p>
            {s.reponse ? (
              <p className="mt-2 rounded-lg bg-vert-pale px-3 py-2 text-sm text-vert-encre"><b>Réponse du service :</b> {s.reponse} ({relatif(s.repondu_le!)})</p>
            ) : <p className="mt-2 text-sm text-orange">En attente de la réponse du superviseur.</p>}
          </div>
          <span className="text-xs text-encre-3">{dateListe(s.cree_le)}</span>
        </div>
      )) : <Vide icone="flag" titre="Aucun signalement" texte="Tant mieux. Si un accès vous inquiète, vous pourrez le contester en deux clics." />}
    </Panneau>
  );
}

// --- Télécharger mes données ---

export function BoutonExport() {
  const moi = useMoiCourant();
  const regles = useConfig().data?.regles;
  const client = useQueryClient();
  const [encours, setEncours] = useState(false);
  const exporter = async () => {
    setEncours(true);
    try {
      const dossiers = await client.fetchQuery({ queryKey: CLES.dossiers, queryFn: () => api<Dossier[]>("GET", "/dossiers") });
      const contenus = await Promise.all(dossiers.map((d) => client.fetchQuery({ queryKey: CLES.contenu(d.id), queryFn: () => lireDossier(d.id), staleTime: Infinity })));
      const journal = await api<{ entrees: LigneJournal[] }>("GET", "/journal");
      const donnees = {
        exporte_le: new Date().toISOString(), identifiant: moi.identifiant,
        // Format structuré et lisible par machine : chaque valeur garde sa membrane (finalités, sensibilité, provenance).
        dossiers: dossiers.map((d, i) => {
          const regle = regles?.[d.service];
          return {
            ...d, valeurs: contenus[i].valeurs,
            champs: Object.fromEntries(Object.entries(contenus[i].valeurs).map(([k, valeur]) => [k, {
              libelle: regle?.champs[k]?.libelle ?? k, valeur, sensibilite: regle?.champs[k]?.sensibilite ?? "normale",
              finalites: regle ? Object.values(regle.finalites).filter((f) => f.champs.includes(k)).map((f) => f.libelle) : [],
              ...contenus[i].provenances[k],
            }])),
          };
        }),
        journal: journal.entrees,
        note: "Copie de vos données, déchiffrées dans votre navigateur (loi n° 2024/017, droit d'accès).",
      };
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(new Blob([JSON.stringify(donnees, null, 2)], { type: "application/json" }));
      lien.download = `kaman-mes-donnees-${moi.identifiant}.json`;
      lien.click();
      URL.revokeObjectURL(lien.href);
    } finally {
      setEncours(false);
    }
  };
  return <Bouton variante="contour" icone="download" onClick={exporter} chargement={encours}>Télécharger mes données</Bouton>;
}
