// Espace du superviseur : vue d'ensemble, validations, signalements, dossiers, sous-traitance.
import { useMoiCourant } from "../shell/coquille";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { envoyer } from "../api/client";
import { CLES, useAction, useConfig, useDemandes, useDossiers, useJournal, useSignalements, useSousTraitance } from "../api/hooks";
import type { Lot, Signalement } from "../api/types";
import { dateListe, dateLongue, pluriel, relatif } from "../lib/format";
import { correspond, useCoquille } from "../shell/contextes";
import { Avatar, Bouton, Carte, EnTete, Encadre, Icone, Indicateur, LignesSquelette, Puce, Vide } from "../ui/base";
import { ChoixChamp } from "../ui/champ";
import { BarreOutils, Onglets, Panneau, paginer } from "../ui/liste";
import { Confirmation } from "../ui/surfaces";
import { Tissu, octetsDe } from "../ui/tissu";
import { LigneDemande, LigneDossierAgent } from "./agent";
import { Evenement, champsLisibles } from "./commun";

export function Barres({ donnees, couleur = "bg-bleu", max }: { donnees: [string, number][]; couleur?: string; max?: number }) {
  const plafond = max ?? Math.max(1, ...donnees.map(([, n]) => n));
  return (
    <ul className="space-y-2">
      {donnees.map(([nom, n]) => (
        <li key={nom} className="grid grid-cols-[minmax(90px,160px)_1fr_48px] items-center gap-3 text-sm">
          <span className="truncate text-encre-2">{nom}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-encre/6">
            <span className={clsx("block h-full rounded-full transition-[width] duration-700", couleur)} style={{ width: `${(n / plafond) * 100}%` }} />
          </span>
          <span className="text-right font-medium text-encre tabular-nums">{n}</span>
        </li>
      ))}
    </ul>
  );
}

export function VueEnsemble() {
  const moi = useMoiCourant();
  const config = useConfig().data;
  const dossiers = useDossiers();
  const demandes = useDemandes();
  const signalements = useSignalements();
  const journal = useJournal();
  const [purge, setPurge] = useState(false);
  const purger = useAction(() => envoyer<{ supprimes: number }>("/purge"), {
    invalider: [CLES.dossiers, CLES.journal], succes: (r) => `${pluriel(r.supprimes, "dossier détruit", "dossiers détruits")}, avec leurs clés.`,
  });
  const regle = config && moi.service ? config.regles[moi.service] : undefined;
  const liste = dossiers.data ?? [];
  const parStatut = useMemo(() => regle?.statuts.map((s) => [s, liste.filter((d) => d.statut === s).length] as [string, number]) ?? [], [regle, liste]);
  const parMois = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of liste) {
      const cle = new Date(d.cree_le * 1000).toLocaleDateString("fr-FR", { month: "short", year: "numeric" });
      m.set(cle, (m.get(cle) ?? 0) + 1);
    }
    return [...m.entries()].reverse().slice(-6) as [string, number][];
  }, [liste]);
  if (!regle) return null;
  const aValider = (demandes.data ?? []).filter((d) => d.valideur === "superviseur" && d.etat === "en attente").length;
  const ouverts = (signalements.data ?? []).filter((s) => !s.reponse).length;
  const echus = liste.filter((d) => d.expire).length;
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 pb-20 md:px-2">
      <EnTete titre={regle.libelle} sous={`${regle.responsable} · règle v${regle.version} · ${regle.base_juridique.libelle}`} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur icone="folder" valeur={liste.length} libelle="Dossiers du service" />
        <Indicateur icone="inbox" valeur={parStatut[0]?.[1] ?? 0} libelle={`En statut « ${regle.statuts[0]} »`} ton="orange" />
        <Link to="/validations"><Indicateur icone="rule" valeur={aValider} libelle="Accès à valider" ton="violet" /></Link>
        <Link to="/signalements"><Indicateur icone="flag" valeur={ouverts} libelle="Signalements sans réponse" ton={ouverts ? "rouge" : "vert"} /></Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Carte className="p-5">
          <h2 className="mb-4 font-sans text-base text-encre">Dossiers par statut</h2>
          {dossiers.isPending ? <LignesSquelette n={3} /> : <Barres donnees={parStatut} />}
        </Carte>
        <Carte className="p-5">
          <h2 className="mb-4 font-sans text-base text-encre">Dépôts par mois</h2>
          {dossiers.isPending ? <LignesSquelette n={3} /> : <Barres donnees={parMois} couleur="bg-violet" />}
        </Carte>
      </div>
      <Carte className="flex flex-wrap items-center gap-4 p-5">
        <span className="grid size-11 place-items-center rounded-full bg-orange-pale text-orange"><Icone nom="auto_delete" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-sans text-base text-encre">Conservation : {regle.conservation_jours} jours</p>
          <p className="text-sm text-encre-3">{echus ? `${pluriel(echus, "dossier a", "dossiers ont")} dépassé la durée : à détruire, avec leurs clés.` : "Aucun dossier n'a dépassé sa durée de conservation."} Une tâche nocturne le fait aussi automatiquement.</p>
        </div>
        <Bouton variante="contour" icone="delete_sweep" disabled={!echus} onClick={() => setPurge(true)}>Purger maintenant</Bouton>
      </Carte>
      <Panneau>
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 className="font-sans text-base text-encre">Activité récente du service</h2>
          <Link to="/journal" className="rounded-full px-3 py-1.5 text-sm text-bleu hover:bg-bleu/8">Journal complet</Link>
        </div>
        <div className="mt-1">{(journal.data?.entrees ?? []).slice(0, 6).map((l) => <Evenement key={l.id} l={l} compact />)}</div>
      </Panneau>
      <Confirmation ouvert={purge} onFermer={() => setPurge(false)} titre="Détruire les dossiers échus ?" icone="auto_delete" danger bouton="Détruire"
        texte="Les valeurs chiffrées et leurs clés sont effacées. Le journal garde une ligne par dossier détruit, sans aucune valeur."
        chargement={purger.isPending} onConfirmer={async () => { await purger.mutateAsync(undefined); setPurge(false); }} />
    </div>
  );
}

// --- Validations ---

export function Validations() {
  const config = useConfig().data;
  const demandes = useDemandes();
  const naviguer = useNavigate();
  const [onglet, setOnglet] = useState<"attente" | "historique">("attente");
  const decider = useAction(({ id, accepter }: { id: number; accepter: boolean }) => envoyer(`/exceptions/${id}/decision`, { accepter }), {
    invalider: [CLES.demandes, CLES.journal],
    succes: (_, { accepter }) => (accepter ? `Accès ouvert ${Math.round((config?.duree_exception ?? 300) / 60)} min, puis refermé automatiquement.` : "Demande rejetée."),
  });
  if (!config) return null;
  const liste = demandes.data ?? [];
  const attente = liste.filter((d) => d.valideur === "superviseur" && d.etat === "en attente");
  const historique = liste.filter((d) => !(d.valideur === "superviseur" && d.etat === "en attente"));
  return (
    <Panneau>
      <div className="px-5 pt-5"><EnTete titre="Accès exceptionnels à valider" sous="Règle des deux personnes : l'agent demande, vous validez. Vous ne lisez pas le dossier ; vous ne validez jamais votre propre demande." /></div>
      <Onglets valeur={onglet} onChange={setOnglet} onglets={[
        { valeur: "attente", libelle: "En attente", icone: "pending_actions", compte: attente.length, ton: "bg-violet" },
        { valeur: "historique", libelle: "Historique", icone: "history" },
      ]} />
      {demandes.isPending ? <LignesSquelette n={3} /> : onglet === "attente" ? (attente.length ? (
        <div className="space-y-3 p-4 md:p-5">
          {attente.map((d) => (
            <div key={d.id} className="rounded-2xl border border-violet/25 bg-violet-pale/30 p-4">
              <div className="flex flex-wrap items-start gap-3">
                <Avatar nom={d.agent} taille={40} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-encre"><b>{d.agent}</b> demande <b>{champsLisibles(config.regles[d.service], d.champs)}</b> pour : {d.finalite_libelle.toLowerCase()}</p>
                  <p className="text-xs text-encre-3">Dossier <span className="font-mono">{d.pseudonyme}</span> · {relatif(d.demande_le)}</p>
                  <blockquote className="mt-2 rounded-lg bg-surface px-3 py-2 text-sm text-encre-2 italic">« {d.justification} »</blockquote>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 pl-[52px]">
                <Bouton icone="check" chargement={decider.isPending && decider.variables?.id === d.id && decider.variables.accepter}
                  onClick={() => decider.mutate({ id: d.id, accepter: true })}>Valider {Math.round(config.duree_exception / 60)} min</Bouton>
                <Bouton variante="contour" chargement={decider.isPending && decider.variables?.id === d.id && !decider.variables.accepter}
                  onClick={() => decider.mutate({ id: d.id, accepter: false })}>Rejeter</Bouton>
              </div>
            </div>
          ))}
        </div>
      ) : <Vide icone="task_alt" titre="Aucune demande en attente" />) : historique.map((d) => (
        <LigneDemande key={d.id} x={d} config={config} onClick={() => naviguer(`/dossiers/${d.dossier_id}`)} />
      ))}
    </Panneau>
  );
}

// --- Signalements ---

export function SignalementsSuperviseur() {
  const signalements = useSignalements();
  const [onglet, setOnglet] = useState<"ouverts" | "traites">("ouverts");
  const liste = signalements.data ?? [];
  const ouverts = liste.filter((s) => !s.reponse), traites = liste.filter((s) => s.reponse);
  return (
    <Panneau>
      <div className="px-5 pt-5"><EnTete titre="Signalements des usagers" sous="Un usager conteste un accès à ses données : vous devez lui répondre. Il voit votre réponse dans son espace." /></div>
      <Onglets valeur={onglet} onChange={setOnglet} onglets={[
        { valeur: "ouverts", libelle: "À traiter", icone: "flag", compte: ouverts.length, ton: "bg-rouge" },
        { valeur: "traites", libelle: "Répondus", icone: "mark_chat_read" },
      ]} />
      {signalements.isPending ? <LignesSquelette n={3} /> : (onglet === "ouverts" ? ouverts : traites).length ? (
        <div className="divide-y divide-ligne">{(onglet === "ouverts" ? ouverts : traites).map((s) => <CarteSignalement key={s.id} s={s} />)}</div>
      ) : <Vide icone={onglet === "ouverts" ? "task_alt" : "flag"} titre={onglet === "ouverts" ? "Aucun signalement en attente" : "Aucun signalement traité"} />}
    </Panneau>
  );
}

function CarteSignalement({ s }: { s: Signalement }) {
  const config = useConfig().data;
  const [reponse, setReponse] = useState(config?.reponses_signalement[0] ?? "");
  const repondre = useAction(() => envoyer(`/signalements/${s.id}/reponse`, { reponse }), { invalider: [CLES.signalements, CLES.journal], succes: "Réponse envoyée à l'usager." });
  return (
    <div className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start">
      <span className={s.reponse ? "text-vert" : "text-rouge"}><Icone nom={s.reponse ? "mark_chat_read" : "flag"} plein taille={24} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-encre">Dossier <span className="font-mono">{s.pseudonyme}</span> conteste : <b>{s.acteur}</b>, {s.decision === "refusé" ? "tentative bloquée" : s.action}, le {dateLongue(s.date)}</p>
        <p className="text-sm text-encre-3">Motif : {s.motif} · {relatif(s.cree_le)}</p>
        {s.reponse && <p className="mt-2 text-sm text-vert">Votre réponse : {s.reponse}</p>}
      </div>
      {!s.reponse && config && (
        <div className="flex flex-wrap items-center gap-2">
          <ChoixChamp libelle="Réponse" value={reponse} onChange={(e) => setReponse(e.target.value)} options={config.reponses_signalement} className="w-72" />
          <Bouton icone="send" chargement={repondre.isPending} onClick={() => repondre.mutate(undefined)}>Répondre</Bouton>
        </div>
      )}
    </div>
  );
}

// --- Dossiers du service ---

export function DossiersService() {
  const moi = useMoiCourant();
  const config = useConfig().data;
  const dossiers = useDossiers();
  const { recherche } = useCoquille();
  const [statut, setStatut] = useState("tous");
  const [page, setPage] = useState(0);
  if (!config || !moi.service) return null;
  const regle = config.regles[moi.service];
  const liste = (dossiers.data ?? []).filter((d) => (statut === "tous" || d.statut === statut) && correspond(recherche, d.pseudonyme, d.statut));
  return (
    <Panneau>
      <BarreOutils rafraichir={[CLES.dossiers]} total={liste.length} page={page} setPage={setPage}>
        <span className="hidden text-sm text-encre-3 lg:inline">Métadonnées seulement : ni nom, ni contact, ni motif.</span>
      </BarreOutils>
      <Onglets valeur={statut} onChange={(v) => { setStatut(v); setPage(0); }} onglets={[
        { valeur: "tous", libelle: "Tous", icone: "all_inbox" },
        ...regle.statuts.map((s, i) => ({ valeur: s, libelle: s[0].toUpperCase() + s.slice(1), icone: ["inbox", "task_alt", "archive"][i] ?? "label", compte: i === 0 ? (dossiers.data ?? []).filter((d) => d.statut === s).length : undefined })),
      ]} />
      {dossiers.isPending ? <LignesSquelette /> : paginer(liste, page).map((d) => <LigneDossierAgent key={d.id} d={d} config={config} />)}
    </Panneau>
  );
}

// --- Sous-traitance ---

function TableauLot({ lot }: { lot: Lot }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {Object.entries(lot.tableaux).map(([nom, t]) => (
        <Carte key={nom} className="border border-ligne p-4">
          <p className="mb-3 flex items-center justify-between font-sans text-sm text-encre">{nom}
            {t.categories_retirees && <Puce ton="orange" icone="visibility_off">catégories retirées</Puce>}</p>
          <Barres donnees={Object.entries(t.effectifs).sort((a, b) => b[1] - a[1])} couleur="bg-violet" />
        </Carte>
      ))}
    </div>
  );
}

export function SousTraitance() {
  const moi = useMoiCourant();
  const config = useConfig().data;
  const apercu = useSousTraitance();
  const [resultat, setResultat] = useState<{ reponse: { principaux?: Record<string, string> }; protection: string; trame: Record<string, unknown> | null } | null>(null);
  const envoi = useAction(() => envoyer<typeof resultat>("/sous-traitance"), {
    invalider: [CLES.soustraitance, CLES.journal], succes: "Lot reçu par le sous-traitant : des effectifs, rien d'autre.",
  });
  const regle = config && moi.service ? config.regles[moi.service] : undefined;
  if (!regle) return null;
  const trame = resultat?.trame;
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 pb-20 md:px-2">
      <EnTete titre="Sous-traitance des statistiques" sous={`${regle.sous_traitance.destinataire} · ${regle.sous_traitance.finalite}`}
        actions={<Bouton icone="send" disabled={!apercu.data?.protection} chargement={envoi.isPending}
          onClick={async () => setResultat((await envoi.mutateAsync(undefined)) ?? null)}>Envoyer ce lot</Bouton>} />
      <div className="grid gap-3 md:grid-cols-3">
        <Indicateur icone="groups" valeur={`≥ ${regle.sous_traitance.seuil}`} libelle="Personnes par catégorie, au moins" ton="violet" />
        <Indicateur icone="exposure" valeur={`× ${apercu.data?.lot.arrondi ?? 5}`} libelle="Effectifs arrondis" ton="bleu" />
        <Indicateur icone="encrypted" valeur={apercu.isPending ? "…" : apercu.data?.protection ? "Signé" : "—"}
          libelle={apercu.isPending ? "Préparation du lot…" : apercu.data?.protection ? "et chiffré pour lui seul" : "Aucun sous-traitant configuré"} ton="vert" />
      </div>
      <Encadre icone="shield" ton="bleu" titre="Ce qui part, exactement">
        Aucune ligne par personne, aucun pseudonyme : des effectifs par catégorie. Une catégorie de moins de {regle.sous_traitance.seuil} personnes
        disparaît sans dire combien elle en comptait ; les effectifs sont arrondis au multiple de 5 inférieur, pour qu'une arrivée isolée ne se voie pas.
        Le coffre n'ouvre que les rubriques à liste fermée : {champsLisibles(regle, regle.sous_traitance.champs)}.
      </Encadre>
      {apercu.isPending ? <LignesSquelette n={4} /> : apercu.data && <TableauLot lot={apercu.data.lot} />}

      {resultat && (
        <Carte className="space-y-3 border border-vert/30 p-5 animate-glisse">
          <p className="flex items-center gap-2 font-sans text-base text-vert"><Icone nom="check_circle" plein /> Reçu par le sous-traitant</p>
          <p className="text-sm text-encre-2">Protection : {resultat.protection}</p>
          {resultat.reponse.principaux && (
            <p className="text-sm text-encre-2">Ce qu'il en retient : {Object.entries(resultat.reponse.principaux).map(([k, v]) => `${k} → ${v}`).join(" · ")}</p>
          )}
          {trame && typeof trame.chiffre === "string" && (
            <div>
              <p className="mb-2 text-xs font-medium text-encre-3 uppercase">Ce que voit l'hébergeur ou un espion sur le trajet</p>
              <Tissu octets={octetsDe(trame.chiffre as string).slice(0, 220)} cote={14} className="h-[42px] rounded-md" titre="Lot chiffré, tel qu'il circule" />
              <pre className="mt-2 max-h-36 overflow-auto rounded-lg bg-surface-2 p-3 text-[11px] leading-4 text-encre-2">
                {JSON.stringify({ entete: trame.entete, chiffre: `${String(trame.chiffre).slice(0, 120)}…`, signature: `${String(trame.signature ?? "").slice(0, 60)}…` }, null, 2)}
              </pre>
            </div>
          )}
        </Carte>
      )}

      {!!apercu.data?.envois.length && (
        <Panneau>
          <h2 className="px-5 pt-4 font-sans text-base text-encre">Envois précédents</h2>
          <ul className="mt-2 divide-y divide-ligne">
            {apercu.data.envois.map((e) => (
              <li key={e.envoye_le} className="flex items-center gap-3 px-5 py-3 text-sm">
                <Icone nom="outgoing_mail" className="text-encre-3" />
                <span className="min-w-0 flex-1 truncate">{e.protection}</span>
                <span className="hidden font-mono text-xs text-encre-3 md:inline">{e.empreinte.slice(0, 16)}…</span>
                <span className="text-xs text-encre-3">{dateListe(e.envoye_le)}</span>
              </li>
            ))}
          </ul>
        </Panneau>
      )}
    </div>
  );
}
