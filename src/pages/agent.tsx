// Espace de l'agent : des pseudonymes, le minimum pour la tâche, et des accès exceptionnels sous contrôle.
import { useMoiCourant } from "../shell/coquille";
import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { envoyer } from "../api/client";
import { CLES, useAction, useConfig, useContenu, useDemandes, useDossiers } from "../api/hooks";
import type { Config, Demande, Dossier, Finalite, Regle } from "../api/types";
import { dateListe, dateLongue, minuteur, relatif } from "../lib/format";
import { useMinuteur } from "../lib/temps";
import { correspond, useCoquille } from "../shell/contextes";
import { Avatar, Bouton, BoutonIcone, EnTete, Encadre, Icone, LignesSquelette, Puce, Squelette, Vide } from "../ui/base";
import { ChoixChamp, ZoneTexte } from "../ui/champ";
import { BarreOutils, Ligne, Onglets, Panneau, paginer } from "../ui/liste";
import { Dialogue } from "../ui/surfaces";
import { EtatDemande, champsLisibles, libelleService } from "./commun";

function etatAcces(d: Dossier, finalite: string) {
  return d.demandes.find((x) => x.finalite === finalite);
}

function PucesDemandes({ d, regle }: { d: Dossier; regle: Regle }) {
  return (
    <>
      <Puce ton={d.statut === regle.statuts[0] ? "orange" : "bleu"}>{d.statut}</Puce>
      {d.demandes.map((x) => x.etat === "en attente" ? <Puce key={x.finalite} ton="violet" icone="hourglass_top">accès demandé</Puce>
        : x.etat === "acceptée" ? <Puce key={x.finalite} ton="vert" icone="lock_open">accès ouvert</Puce> : null)}
      {d.expire && <Puce ton="rouge" icone="auto_delete">échu</Puce>}
    </>
  );
}

export function LigneDossierAgent({ d, config }: { d: Dossier; config: Config }) {
  const regle = config.regles[d.service];
  return (
    <Ligne
      lien={`/dossiers/${d.id}`}
      nonLu={d.statut === regle.statuts[0] && d.affecte}
      icone={<Icone nom={d.statut === regle.statuts[0] ? "mark_email_unread" : "drafts"} />}
      avatar={<Avatar nom={d.pseudonyme.slice(4)} icone="person" taille={40} fond="#5f6368" />}
      expediteur={<span className="font-mono text-[13px]">{d.pseudonyme}</span>}
      sujet={regle.libelle}
      extrait={`déposé ${relatif(d.cree_le)} · conservation jusqu'au ${dateLongue(d.expire_le)}`}
      puces={<PucesDemandes d={d} regle={regle} />}
      date={dateListe(d.cree_le)}
    />
  );
}

export function BoiteAgent() {
  const config = useConfig().data;
  const moi = useMoiCourant();
  const dossiers = useDossiers();
  const { recherche } = useCoquille();
  const [onglet, setOnglet] = useState<"traiter" | "acces" | "traites" | "tous">("traiter");
  const [page, setPage] = useState(0);
  if (!config || !moi.service) return null;
  const regle = config.regles[moi.service];
  const premier = regle.statuts[0];
  const liste = (dossiers.data ?? []).filter((d) => correspond(recherche, d.pseudonyme, d.statut, regle.libelle));
  const groupes = {
    traiter: liste.filter((d) => d.statut === premier && !d.expire),
    acces: liste.filter((d) => d.demandes.some((x) => x.etat === "en attente" || x.etat === "acceptée")),
    traites: liste.filter((d) => d.statut !== premier),
    tous: liste,
  };
  return (
    <Panneau>
      <BarreOutils rafraichir={[CLES.dossiers, CLES.demandes]} total={groupes[onglet].length} page={page} setPage={setPage}>
        <span className="hidden truncate text-sm text-encre-3 lg:inline">Identités masquées : chaque usager apparaît sous un pseudonyme propre au service.</span>
      </BarreOutils>
      <Onglets valeur={onglet} onChange={(v) => { setOnglet(v); setPage(0); }} onglets={[
        { valeur: "traiter", libelle: "À traiter", icone: "inbox", compte: groupes.traiter.length },
        { valeur: "acces", libelle: "Accès demandés", icone: "key", compte: groupes.acces.length, ton: "bg-violet" },
        { valeur: "traites", libelle: "Traités", icone: "task_alt" },
        { valeur: "tous", libelle: "Tous", icone: "all_inbox" },
      ]} />
      {dossiers.isPending ? <LignesSquelette /> : groupes[onglet].length
        ? paginer(groupes[onglet], page).map((d) => <LigneDossierAgent key={d.id} d={d} config={config} />)
        : <Vide icone="inbox" titre={onglet === "traiter" ? "Tout est traité" : "Aucun dossier"} texte={onglet === "traiter" ? "Aucun dossier n'attend votre intervention." : undefined} />}
    </Panneau>
  );
}

// --- Un dossier, vu par l'agent ---

export function DossierAgent() {
  const { id = "" } = useParams();
  const moi = useMoiCourant();
  const config = useConfig().data;
  const dossiers = useDossiers();
  const naviguer = useNavigate();
  const d = dossiers.data?.find((x) => x.id === id);
  if (!config || dossiers.isPending) return <Panneau><div className="space-y-4 p-6"><Squelette className="h-7 w-80" /><Squelette className="h-40 w-full" /></div></Panneau>;
  if (!d) return (
    <Panneau><Vide icone="block" titre="Dossier hors de votre périmètre" texte="Il n'existe pas, ou il n'est pas affecté à votre compte. Vous ne voyez même pas son existence."
      action={<Bouton variante="tonal" onClick={() => naviguer("/")}>Retour aux dossiers</Bouton>} /></Panneau>
  );
  const regle = config.regles[d.service];
  return (
    <Panneau className="pb-10">
      <div className="flex h-12 items-center gap-1 px-2 md:px-4">
        <BoutonIcone icone="arrow_back" libelle="Retour" onClick={() => naviguer(-1)} />
      </div>
      <div className="px-4 md:px-[72px]">
        <div className="flex flex-wrap items-center gap-2 pt-2 pb-2">
          <h1 className="mr-2 font-sans text-[22px] text-encre">Dossier <span className="font-mono text-xl">{d.pseudonyme}</span></h1>
          <PucesDemandes d={d} regle={regle} />
        </div>
        <p className="pb-5 text-sm text-encre-3">{regle.libelle} · déposé {relatif(d.cree_le)} · détruit le {dateLongue(d.expire_le)} · règle v{regle.version}</p>
        {moi.role === "superviseur" ? (
          <Encadre icone="visibility_off" ton="bleu" titre="Valider n'est pas lire">
            En tant que superviseure, vous validez les accès et répondez aux signalements, mais vous n'ouvrez pas les dossiers. Le pseudonyme suffit à votre rôle.
          </Encadre>
        ) : (
          <div className="space-y-4">
            {Object.entries(regle.finalites).map(([cle, f]) => <CarteFinalite key={cle} d={d} cle={cle} f={f} regle={regle} />)}
            <Statut d={d} regle={regle} />
          </div>
        )}
      </div>
    </Panneau>
  );
}

function CarteFinalite({ d, cle, f, regle }: { d: Dossier; cle: string; f: Finalite; regle: Regle }) {
  const [ouvert, setOuvert] = useState(false);
  const [demander, setDemander] = useState(false);
  const client = useQueryClient();
  const acces = etatAcces(d, cle);
  const accorde = acces?.etat === "acceptée" && (acces.expire_le ?? 0) > Date.now() / 1000;
  const contenu = useContenu(d.id, cle, ouvert && (!f.exceptionnel || accorde));
  const fin = contenu.data?.secondes ? contenu.dataUpdatedAt / 1000 + contenu.data.secondes : null;
  const reste = useMinuteur(fin);
  useEffect(() => {
    if (reste === 0) { // l'accès exceptionnel est refermé : on oublie les valeurs
      client.removeQueries({ queryKey: CLES.contenu(d.id, cle) });
      setOuvert(false);
      client.invalidateQueries({ queryKey: CLES.dossiers });
    }
  }, [reste, client, d.id, cle]);
  useEffect(() => { if (contenu.isError) setOuvert(false); }, [contenu.isError]);

  const valideur = f.validation === "usager" ? "la personne concernée" : "un superviseur";
  return (
    <section className={clsx("rounded-2xl border p-4 md:p-5", f.exceptionnel ? "border-violet/25" : "border-ligne")}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={clsx("grid size-10 place-items-center rounded-full", f.exceptionnel ? "bg-violet-pale text-violet" : "bg-bleu-fond text-bleu")}>
          <Icone nom={f.exceptionnel ? "key" : "task"} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-sans text-base text-encre">{f.libelle}</p>
          <p className="text-sm text-encre-3">
            Champs : {champsLisibles(regle, f.champs)}
            {f.exceptionnel && <> · accès exceptionnel, accordé par {valideur}</>}
          </p>
        </div>
        {!f.exceptionnel && !contenu.data && (
          <Bouton variante="tonal" icone="lock_open" chargement={contenu.isFetching} onClick={() => setOuvert(true)}>Ouvrir pour cette finalité</Bouton>
        )}
        {f.exceptionnel && !accorde && (acces?.etat === "en attente"
          ? <Puce ton="violet" icone="hourglass_top" className="h-8">En attente de {valideur}</Puce>
          : <Bouton variante="contour" icone="key" onClick={() => setDemander(true)}>{acces ? "Redemander l'accès" : "Demander l'accès"}</Bouton>)}
        {f.exceptionnel && accorde && !contenu.data && (
          <Bouton icone="lock_open" chargement={contenu.isFetching} onClick={() => setOuvert(true)}>Ouvrir (accès accordé)</Bouton>
        )}
      </div>
      {acces && f.exceptionnel && !accorde && acces.etat !== "en attente" && (
        <p className="mt-3 pl-[52px] text-sm text-encre-3">Dernière demande : {acces.etat}.</p>
      )}
      {contenu.data && (
        <div className="mt-4 pl-0 md:pl-[52px]">
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(regle.champs).map(([champ, c]) => {
              const visible = champ in contenu.data!.valeurs;
              return (
                <div key={champ} className={clsx("rounded-xl p-3", visible ? "bg-surface-2" : "bg-encre/4")}>
                  <p className="text-xs font-medium tracking-wide text-encre-3 uppercase">{c.libelle}</p>
                  <p className="mt-1 font-sans text-base text-encre">
                    {visible ? contenu.data!.valeurs[champ] : <span className="flex items-center gap-1.5 text-sm text-encre-3"><Icone nom="lock" taille={16} />Non nécessaire pour cette finalité</span>}
                  </p>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-encre-3">
            <span className="flex items-center gap-1"><Icone nom="receipt_long" taille={16} />Cette ouverture est inscrite au journal de l'usager.</span>
            {reste !== null && <span className="flex items-center gap-1 font-medium text-violet"><Icone nom="timer" taille={16} />Se referme dans <span className="font-mono tabular-nums">{minuteur(reste)}</span></span>}
            <Bouton petit variante="texte" icone="visibility_off" onClick={() => { client.removeQueries({ queryKey: CLES.contenu(d.id, cle) }); setOuvert(false); }}>Masquer</Bouton>
          </div>
        </div>
      )}
      <DialogueDemande ouvert={demander} onFermer={() => setDemander(false)} d={d} cle={cle} f={f} regle={regle} />
    </section>
  );
}

function DialogueDemande({ ouvert, onFermer, d, cle, f, regle }: { ouvert: boolean; onFermer: () => void; d: Dossier; cle: string; f: Finalite; regle: Regle }) {
  const [justification, setJustification] = useState("");
  const demander = useAction(() => envoyer<{ justification: string; masques: number; valideur: string }>("/exceptions", { dossier_id: d.id, finalite: cle, justification }), {
    invalider: [CLES.dossiers, CLES.demandes],
    succes: (r) => `Demande envoyée à ${r.valideur === "usager" ? "la personne concernée" : "votre superviseur"}.${r.masques ? ` ${r.masques} élément(s) masqué(s) par l'assistant.` : ""}`,
  });
  return (
    <Dialogue ouvert={ouvert} onFermer={onFermer} titre={`Demander l'accès : ${f.libelle.toLowerCase()}`} icone="key" actions={<>
      <Bouton variante="texte" onClick={onFermer}>Annuler</Bouton>
      <Bouton icone="send" disabled={justification.trim().length < 10} chargement={demander.isPending}
        onClick={async () => { await demander.mutateAsync(undefined); setJustification(""); onFermer(); }}>Envoyer la demande</Bouton>
    </>}>
      <p className="mb-4">
        Vous demandez à voir <b>{champsLisibles(regle, f.champs)}</b> du dossier <span className="font-mono">{d.pseudonyme}</span>.
        {f.validation === "usager" ? " La personne concernée recevra votre demande et choisira la durée." : " Un superviseur doit valider ; vous ne pouvez pas valider vous-même."}
      </p>
      <ZoneTexte libelle="Justification" value={justification} onChange={(e) => setJustification(e.target.value)} maxLength={300}
        aide="10 caractères au moins. N'écrivez pas de nom : l'assistant masquera noms et numéros avant l'enregistrement." />
    </Dialogue>
  );
}

function Statut({ d, regle }: { d: Dossier; regle: Regle }) {
  const [statut, setStatut] = useState(d.statut);
  const changer = useAction(() => envoyer(`/dossiers/${d.id}/statut`, { statut }), { invalider: [CLES.dossiers], succes: `Statut : ${statut}. L'usager le voit dans son espace.` });
  return (
    <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-ligne p-4 md:p-5">
      <span className="grid size-10 place-items-center rounded-full bg-vert-pale text-vert"><Icone nom="published_with_changes" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-sans text-base text-encre">Statut du dossier</p>
        <p className="text-sm text-encre-3">Le changement est journalisé et visible par l'usager.</p>
      </div>
      <ChoixChamp libelle="Statut" value={statut} onChange={(e) => setStatut(e.target.value)} options={regle.statuts} className="w-48" />
      <Bouton variante="tonal" disabled={statut === d.statut} chargement={changer.isPending} onClick={() => changer.mutate(undefined)}>Mettre à jour</Bouton>
    </section>
  );
}

// --- Mes demandes d'accès (agent) ---

export function DemandesAgent() {
  const config = useConfig().data;
  const demandes = useDemandes();
  const naviguer = useNavigate();
  if (!config) return null;
  return (
    <Panneau>
      <div className="px-5 pt-5"><EnTete titre="Mes demandes d'accès" sous="Chaque demande est motivée, validée par une autre personne, limitée dans le temps et inscrite au journal de l'usager." /></div>
      <BarreOutils rafraichir={[CLES.demandes]} />
      {demandes.isPending ? <LignesSquelette n={4} /> : demandes.data?.length ? demandes.data.map((x) => (
        <LigneDemande key={x.id} x={x} config={config} onClick={() => naviguer(`/dossiers/${x.dossier_id}`)} />
      )) : <Vide icone="key" titre="Aucune demande" texte="Depuis un dossier, « Demander l'accès » pour une finalité exceptionnelle." />}
    </Panneau>
  );
}

export function LigneDemande({ x, config, onClick, actions }: { x: Demande; config: Config; onClick?: () => void; actions?: React.ReactNode }) {
  const reste = useMinuteur(x.en_cours ? x.expire_le : null);
  return (
    <Ligne
      onClick={onClick}
      nonLu={x.etat === "en attente"}
      icone={<Icone nom={x.valideur === "usager" ? "how_to_reg" : "verified_user"} />}
      avatar={<Avatar nom={x.pseudonyme.slice(4)} icone="key" taille={40} fond="#7b1fa2" />}
      expediteur={<span className="font-mono text-[13px]">{x.pseudonyme}</span>}
      sujet={`${x.finalite_libelle} : ${champsLisibles(config.regles[x.service], x.champs)}`}
      extrait={`« ${x.justification} » · ${x.valideur === "usager" ? "accord de la personne" : "validation superviseur"} · ${libelleService(x.service)}`}
      puces={<>{reste !== null ? <Puce ton="vert" icone="timer"><span className="font-mono">{minuteur(reste)}</span></Puce> : <EtatDemande d={x} />}</>}
      date={dateListe(x.demande_le)}
      actions={actions}
    />
  );
}
