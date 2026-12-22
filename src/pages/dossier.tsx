// Un dossier vu par son propriétaire (ou par la personne à qui il l'a partagé), comme une conversation.
import { useMoiCourant } from "../shell/coquille";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { api, envoyer } from "../api/client";
import { CLES, useAction, useConfig, useContenu, useDemandes, useDossiers, useJournal, usePartages } from "../api/hooks";
import type { LigneJournal } from "../api/types";
import { dateComplete, dateListe, dateLongue, nomActeur, pluriel, relatif } from "../lib/format";
import { Avatar, Bouton, BoutonIcone, Bulle, Encadre, Icone, Puce, Squelette, Vide } from "../ui/base";
import { Panneau } from "../ui/liste";
import { Confirmation, MenuActions } from "../ui/surfaces";
import { Tissu, octetsDe } from "../ui/tissu";
import {
  CarteDemande, DialogueCorriger, DialoguePartager, DialogueSignaler, Evenement, iconeService, libelleService, vuPar,
} from "./commun";
import { marquerVu } from "./usager";

export function DossierUsager() {
  const { id = "" } = useParams();
  const moi = useMoiCourant();
  const config = useConfig().data;
  const dossiers = useDossiers();
  const partages = usePartages();
  const journal = useJournal();
  const demandes = useDemandes();
  const naviguer = useNavigate();
  const [partager, setPartager] = useState(false);
  const [corriger, setCorriger] = useState<string | null>(null);
  const [effacer, setEffacer] = useState(false);
  const [signaler, setSignaler] = useState<LigneJournal | null>(null);

  const meta = dossiers.data?.find((d) => d.id === id);
  const recu = partages.data?.recus.find((p) => p.dossier_id === id);
  const proprietaire = !!meta;
  const service = meta?.service ?? recu?.service;
  const regle = service ? config?.regles[service] : undefined;
  const contenu = useContenu(id, "", proprietaire || !!recu);
  useEffect(() => { if (proprietaire) marquerVu(id); }, [id, proprietaire]);

  const lignes = useMemo(() => (journal.data?.entrees ?? []).filter((l) => l.dossier_id === id), [journal.data, id]);
  const vus = useMemo(() => vuPar(journal.data?.entrees ?? [], id), [journal.data, id]);
  const sesDemandes = (demandes.data ?? []).filter((d) => d.dossier_id === id && (d.etat === "en attente" || d.en_cours));
  const sesPartages = (partages.data?.donnes ?? []).filter((p) => p.dossier_id === id);

  const supprimer = useAction(() => api("DELETE", `/dossiers/${id}`), { invalider: [CLES.dossiers, CLES.journal], succes: "Dossier effacé : données et clés détruites." });
  const retirerConsentement = useAction(() => envoyer(`/dossiers/${id}/retrait-consentement`), {
    invalider: [CLES.dossiers, CLES.journal], succes: "Consentement retiré : les agents n'ont plus accès à ce dossier.",
  });
  const retirerPartage = useAction((pid: number) => api("DELETE", `/partages/${pid}`), { invalider: [CLES.partages, CLES.journal], succes: "Partage retiré." });

  if (!config || dossiers.isPending || partages.isPending) return <Panneau><div className="space-y-4 p-6"><Squelette className="h-7 w-80" /><Squelette className="h-40 w-full" /></div></Panneau>;
  if (!regle) return <Panneau><Vide icone="folder_off" titre="Dossier introuvable" texte="Il n'existe pas, ou il ne vous appartient pas." action={<Bouton variante="tonal" onClick={() => naviguer("/dossiers")}>Mes dossiers</Bouton>} /></Panneau>;

  const valeurs = contenu.data?.valeurs ?? {};
  const statut = meta?.statut ?? recu?.statut ?? "";
  const peutCorriger = (champ: string) => proprietaire || (!!recu?.modifier && recu.champs.includes(champ));
  return (
    <Panneau className="pb-10">
      <div className="flex h-12 items-center gap-1 px-2 md:px-4">
        <BoutonIcone icone="arrow_back" libelle="Retour" onClick={() => naviguer(-1)} />
        {proprietaire && <>
          <BoutonIcone icone="share" libelle="Partager" onClick={() => setPartager(true)} />
          <BoutonIcone icone="delete" libelle="Effacer le dossier" onClick={() => setEffacer(true)} />
          <MenuActions declencheur={<BoutonIcone icone="more_vert" libelle="Plus d'actions" />} elements={[
            { icone: "edit", texte: "Corriger une information", onSelect: () => setCorriger(Object.keys(regle.champs)[0]) },
            ...(regle.base_juridique.type === "consentement" && meta?.consentement
              ? [{ icone: "do_not_disturb_on", texte: "Retirer mon consentement", onSelect: () => retirerConsentement.mutate(undefined) }] : []),
            "-",
            { icone: "delete_forever", texte: "Effacer le dossier", danger: true, onSelect: () => setEffacer(true) },
          ]} />
        </>}
      </div>

      <div className="px-4 md:px-[72px]">
        <div className="flex flex-wrap items-center gap-2 pt-2 pb-5">
          <h1 className="mr-2 font-sans text-[22px] leading-7 text-encre">{regle.libelle}</h1>
          <Puce ton={statut === regle.statuts[0] ? "orange" : "bleu"}>{statut}</Puce>
          <Puce ton="indigo" icone="lock">Chiffré</Puce>
          {recu && <Puce ton="violet" icone="folder_shared">Partagé par {recu.proprietaire}</Puce>}
          {meta && !meta.consentement && regle.base_juridique.type === "consentement" && <Puce ton="rouge">Consentement retiré</Puce>}
        </div>

        {sesDemandes.length > 0 && <div className="mb-5 space-y-3">{sesDemandes.map((d) => <CarteDemande key={d.id} d={d} config={config} />)}</div>}

        <article className="rounded-2xl border border-ligne">
          <header className="flex items-start gap-3 p-4">
            <Avatar nom={libelleService(service)} icone={iconeService(service)} taille={40} fond={service === "mairie" ? "#0b57d0" : "#7b1fa2"} />
            <div className="min-w-0 flex-1">
              <p className="text-sm"><b className="text-encre">{proprietaire ? "Vous" : recu?.proprietaire}</b> <span className="text-encre-3">à {regle.responsable}</span></p>
              <p className="text-xs text-encre-3">{regle.base_juridique.libelle} · {regle.base_juridique.reference}</p>
            </div>
            {meta && <Bulle texte={dateComplete(meta.cree_le)}><span className="text-xs text-encre-3">{dateListe(meta.cree_le)} ({relatif(meta.cree_le)})</span></Bulle>}
          </header>

          <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
            {Object.entries(regle.champs).map(([champ, c]) => {
              const ouvert = proprietaire || recu?.champs.includes(champ);
              const lecteurs = vus[champ] ?? [];
              return (
                <div key={champ} className={clsx("group relative rounded-xl p-4", ouvert ? "bg-surface-2" : "bg-encre/4")}>
                  <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-encre-3 uppercase">
                    {c.libelle}
                    {c.sensibilite === "elevee" && <span title="Donnée de sensibilité élevée : jamais transmise au sous-traitant" className="inline-flex items-center gap-0.5 rounded-full bg-rouge-pale px-1.5 py-px text-[10px] font-bold tracking-normal text-rouge-encre normal-case"><Icone nom="shield_lock" taille={12} />sensible</span>}
                  </p>
                  <div className="mt-1 min-h-7 font-sans text-lg text-encre">
                    {!ouvert ? <span className="flex items-center gap-1.5 text-sm text-encre-3"><Icone nom="lock" taille={16} />Non partagé avec vous</span>
                      : contenu.isPending ? <Squelette className="h-6 w-40" />
                      : contenu.isError ? <span className="text-sm text-rouge">Lecture refusée</span>
                      : valeurs[champ] ?? "—"}
                  </div>
                  {ouvert && contenu.data?.provenances[champ]?.modifie_le && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-encre-3">
                      <Icone nom="history_edu" taille={14} />
                      Corrigé par {({ usager: "vous", parent: "un parent", "personne de confiance": "une personne de confiance" } as Record<string, string>)[contenu.data.provenances[champ].origine] ?? contenu.data.provenances[champ].origine} le {dateLongue(contenu.data.provenances[champ].modifie_le!)}
                    </p>
                  )}
                  {ouvert && proprietaire && (
                    <p className="mt-2 text-xs leading-5 text-encre-3">
                      {lecteurs.length ? lecteurs.map((v) => (
                        <span key={v.qui} className="mr-2 inline-flex items-center gap-1">
                          <Icone nom="visibility" taille={14} className="text-bleu" />
                          Vu par <b className="font-medium text-encre-2">{nomActeur(v.qui).nom}</b>, {pluriel(v.fois, "fois", "fois")}, le {dateLongue(v.derniere)}
                        </span>
                      )) : <span className="inline-flex items-center gap-1"><Icone nom="visibility_off" taille={14} />Jamais consulté par un tiers</span>}
                    </p>
                  )}
                  {ouvert && peutCorriger(champ) && contenu.data && (
                    <BoutonIcone icone="edit" libelle={`Corriger : ${c.libelle.toLowerCase()}`} taille={32} onClick={() => setCorriger(champ)}
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus:opacity-100" />
                  )}
                </div>
              );
            })}
          </div>

          {contenu.data && (
            <div className="px-4 pb-4">
              <Tissu octets={octetsDe(contenu.data.chiffres)} cote={16} className="h-8 rounded-md" titre="Ce que stocke le serveur pour ce dossier" anime={false} />
              <p className="mt-1.5 text-xs text-encre-3">
                Ce que stocke le serveur : {pluriel(contenu.data.chiffres.length, "chiffré")} AES-256-GCM, chacun avec sa clé.
                {meta && <> Conservé jusqu'au {dateLongue(meta.expire_le)}, puis détruit avec ses clés.</>}
              </p>
            </div>
          )}

          <footer className="flex flex-wrap gap-2 border-t border-ligne p-4">
            {proprietaire && <Bouton variante="contour" icone="share" onClick={() => setPartager(true)}>Partager</Bouton>}
            {(proprietaire || recu?.modifier) && <Bouton variante="contour" icone="edit" disabled={!contenu.data}
              onClick={() => setCorriger(proprietaire ? Object.keys(regle.champs)[0] : recu!.champs[0])}>Corriger</Bouton>}
          </footer>
        </article>

        {sesPartages.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2 font-sans text-base text-encre">Partagé avec</h2>
            <div className="divide-y divide-ligne rounded-2xl border border-ligne">
              {sesPartages.map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar nom={p.beneficiaire} taille={32} />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="text-encre"><b>{p.beneficiaire}</b> · {p.champs.map((c) => regle.champs[c]?.libelle.toLowerCase()).join(", ")}</p>
                    <p className="text-xs text-encre-3">{p.modifier ? "Lecture et correction" : "Lecture seule"} · se termine {relatif(p.expire_le)}</p>
                  </div>
                  <Bouton petit variante="texte" icone="link_off" onClick={() => retirerPartage.mutate(p.id)}>Retirer</Bouton>
                </div>
              ))}
            </div>
          </section>
        )}

        {proprietaire && (
          <section className="mt-6">
            <h2 className="mb-2 font-sans text-base text-encre">Historique du dossier</h2>
            {lignes.length ? (
              <div className="overflow-hidden rounded-2xl border border-ligne">
                {lignes.map((l) => (
                  <Evenement key={l.id} l={l} actions={!l.vous && l.role !== "usager" && l.role !== "systeme" && l.role !== "agent_ia" && (l.action === "lecture" || l.decision === "refusé")
                    ? <Bouton petit variante={l.decision === "refusé" ? "danger" : "texte"} icone="flag" onClick={() => setSignaler(l)}>Signaler cet accès</Bouton> : undefined} />
                ))}
              </div>
            ) : <Encadre icone="info" ton="bleu">Aucun événement pour l'instant.</Encadre>}
          </section>
        )}
      </div>

      {proprietaire && <DialoguePartager ouvert={partager} onFermer={() => setPartager(false)} dossierId={id} regle={regle} />}
      {corriger && <DialogueCorriger key={corriger} ouvert onFermer={() => setCorriger(null)} dossierId={id} champ={corriger} regle={regle} actuelle={valeurs[corriger] ?? ""} />}
      <DialogueSignaler ouvert={!!signaler} onFermer={() => setSignaler(null)} ligne={signaler} />
      <Confirmation ouvert={effacer} onFermer={() => setEffacer(false)} titre="Effacer ce dossier ?" icone="delete_forever" danger bouton="Effacer définitivement"
        chargement={supprimer.isPending}
        texte={<>Les valeurs chiffrées <b>et leurs clés</b> sont détruites : personne ne pourra plus les lire, pas même nous. Le journal garde la trace de l'effacement, sans aucune valeur.{moi.compte_demo && " (Compte de démonstration : le jeu de données se recharge à la prochaine remise à zéro.)"}</>}
        onConfirmer={async () => { await supprimer.mutateAsync(undefined); setEffacer(false); naviguer("/dossiers"); }} />
    </Panneau>
  );
}
