// Côté usager : autorité parentale, exercice des droits, statistiques personnelles, confidentialité.
import { useMemo, useState } from "react";
import { envoyer } from "../api/client";
import { CLES, useAction, useConfig, useDossiers, useJournal, usePartages, useRequetes, useTutelle } from "../api/hooks";
import type { LigneJournal } from "../api/types";
import { dateLongue, nomActeur, pluriel, relatif } from "../lib/format";
import { useMoiCourant } from "../shell/coquille";
import { Avatar, Bouton, Carte, EnTete, Encadre, Icone, LignesSquelette, Puce, Vide } from "../ui/base";
import { ChoixChamp, ZoneTexte } from "../ui/champ";
import { Panneau } from "../ui/liste";
import { estLectureAutorisee, estTentative, libelleService } from "./commun";
import { Barres } from "./superviseur";

// --- Famille : rattachement d'un mineur, accord sur ses dossiers (art. 9 (3), art. 40 (3)) ---

export function Famille() {
  const tutelle = useTutelle();
  const config = useConfig().data;
  const decider = useAction(({ id, accepter }: { id: number; accepter: boolean }) => envoyer(`/tutelle/${id}/decision`, { accepter }), {
    invalider: [CLES.tutelle, CLES.dossiers, CLES.moi], succes: (_, { accepter }) => (accepter ? "Rattachement accepté : vous répondrez pour cet enfant." : "Rattachement refusé."),
  });
  const accord = useAction(({ id, accepter }: { id: string; accepter: boolean }) => envoyer(`/dossiers/${id}/accord-parental`, { accepter }), {
    invalider: [CLES.tutelle, CLES.dossiers, CLES.journal],
    succes: (_, { accepter }) => (accepter ? "Accord donné : la structure peut traiter le dossier." : "Refus enregistré : aucun agent n'ouvrira ce dossier."),
  });
  const t = tutelle.data;
  return (
    <Panneau>
      <div className="px-5 pt-5"><EnTete titre="Famille" sous="Pour une personne de moins de 18 ans, le consentement n'est valable qu'appuyé par celui d'un parent ou du représentant légal (loi n° 2024/017, art. 9 (3)). Le parent peut aussi s'opposer à un traitement fait sans son accord (art. 40 (3))." /></div>
      <div className="space-y-4 p-4 md:p-5">
        {tutelle.isPending ? <LignesSquelette n={3} /> : t?.mineur ? (
          <Encadre ton={t.etat === "acceptée" ? "vert" : "orange"} icone="family_restroom"
            titre={t.etat === "acceptée" ? `Rattaché à ${t.parent}` : t.etat === "en attente" ? `En attente de ${t.parent}` : "Rattachement refusé"}>
            {t.etat === "acceptée" ? "Vos demandes ne seront traitées qu'avec son accord ; il voit vos dossiers et répond aux demandes d'accès." : "Votre parent doit accepter le rattachement depuis son espace Kaman avant que vous puissiez déposer une demande."}
          </Encadre>
        ) : t?.enfants.length ? t.enfants.map((e) => (
          <div key={e.id} className="rounded-2xl border border-ligne p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Avatar nom={e.identifiant} taille={40} />
              <div className="min-w-0 flex-1">
                <p className="font-sans text-base text-encre">{e.identifiant[0].toUpperCase() + e.identifiant.slice(1)}</p>
                <p className="text-xs text-encre-3">Personne mineure · {e.tutelle === "acceptée" ? "rattachée à vous" : `demande reçue ${relatif(e.cree_le)}`}</p>
              </div>
              {e.tutelle === "en attente" && <>
                <Bouton icone="check" onClick={() => decider.mutate({ id: e.id, accepter: true })}>Je suis son parent</Bouton>
                <Bouton variante="contour" onClick={() => decider.mutate({ id: e.id, accepter: false })}>Refuser</Bouton>
              </>}
            </div>
            {e.dossiers.length > 0 && (
              <ul className="mt-4 divide-y divide-ligne rounded-xl border border-ligne">
                {e.dossiers.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <Icone nom="folder" className="text-encre-3" />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="text-encre">{config?.regles[d.service]?.libelle ?? libelleService(d.service)}</p>
                      <p className="text-xs text-encre-3">Déposé {relatif(d.cree_le)} · statut : {d.statut}</p>
                    </div>
                    {d.accord_parental === "en attente" ? <>
                      <Puce ton="orange" icone="hourglass_top">votre accord est requis</Puce>
                      <Bouton petit icone="check" onClick={() => accord.mutate({ id: d.id, accepter: true })}>Donner mon accord</Bouton>
                      <Bouton petit variante="contour" onClick={() => accord.mutate({ id: d.id, accepter: false })}>Refuser</Bouton>
                    </> : d.accord_parental ? <Puce ton={d.accord_parental === "accordé" ? "vert" : "rouge"}>{d.accord_parental}</Puce> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )) : <Vide icone="family_restroom" titre="Aucun enfant rattaché" texte="Quand un mineur s'inscrit en vous désignant comme parent, sa demande de rattachement arrive ici." />}
      </div>
    </Panneau>
  );
}

// --- Mes droits : demandes formelles au responsable du traitement ---

export function MesDroits() {
  const config = useConfig().data;
  const requetes = useRequetes();
  const [service, setService] = useState("");
  const [type, setType] = useState("acces");
  const [precision, setPrecision] = useState("");
  const envoi = useAction(() => envoyer("/requetes", { service, type, precision }), {
    invalider: [CLES.requetes, CLES.journal], succes: "Demande envoyée. La structure doit vous répondre ; vous suivez tout ici.",
  });
  if (!config) return null;
  const services = Object.values(config.regles);
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 pb-24 md:px-2">
      <EnTete titre="Mes droits" sous="Demander à une structure d'accéder à vos données, de les corriger, de les effacer, de s'y opposer ou de les emporter. Chaque demande et sa réponse sont inscrites au journal." />
      <Carte className="p-5">
        <h2 className="mb-4 flex items-center gap-2 font-sans text-base text-encre"><Icone nom="gavel" className="text-bleu" />Nouvelle demande</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <ChoixChamp libelle="Structure" value={service} onChange={(e) => setService(e.target.value)} options={[["", "Choisir…"], ...services.map((r) => [r.service, r.libelle] as [string, string])]} />
          <ChoixChamp libelle="Droit exercé" value={type} onChange={(e) => setType(e.target.value)} options={Object.entries(config.types_requete)} />
          <ZoneTexte className="md:col-span-2" libelle="Précision (facultatif)" rows={2} value={precision} maxLength={300} onChange={(e) => setPrecision(e.target.value)}
            aide="N'écrivez pas d'information sensible : la structure ne voit qu'un pseudonyme." />
        </div>
        <Bouton className="mt-4" icone="send" disabled={!service} chargement={envoi.isPending} onClick={async () => { await envoi.mutateAsync(undefined); setPrecision(""); }}>Envoyer la demande</Bouton>
        <p className="mt-3 text-xs text-encre-3">Délai de réponse indicatif : {config.delai_requete_jours} jours (le délai légal sera fixé par voie réglementaire).</p>
      </Carte>
      <Panneau>
        <h2 className="px-5 pt-4 font-sans text-base text-encre">Mes demandes</h2>
        {requetes.isPending ? <LignesSquelette n={2} /> : requetes.data?.length ? requetes.data.map((q) => (
          <div key={q.id} className="flex items-start gap-4 border-b border-ligne px-5 py-4 last:border-0">
            <span className={q.etat === "ouverte" ? "text-orange" : q.etat === "traitée" ? "text-vert" : "text-rouge"}><Icone nom={q.etat === "ouverte" ? "pending" : q.etat === "traitée" ? "task_alt" : "cancel"} taille={24} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-encre"><b>{config.types_requete[q.type]}</b> · {config.regles[q.service]?.libelle ?? q.service}</p>
              <p className="text-xs text-encre-3">Envoyée {relatif(q.cree_le)} · {q.etat === "ouverte" ? `réponse attendue avant le ${dateLongue(q.echeance)}` : `réponse ${relatif(q.repondu_le!)}`}</p>
              {q.reponse && <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-encre-2"><b>Réponse :</b> {q.reponse}</p>}
            </div>
            <Puce ton={q.etat === "ouverte" ? "orange" : q.etat === "traitée" ? "vert" : "rouge"}>{q.etat}</Puce>
          </div>
        )) : <Vide icone="gavel" titre="Aucune demande" />}
      </Panneau>
    </div>
  );
}

// --- Statistiques personnelles ---

export function StatistiquesUsager() {
  const journal = useJournal();
  const dossiers = useDossiers();
  const partages = usePartages();
  const lignes = journal.data?.entrees ?? [];
  const lectures = lignes.filter(estLectureAutorisee);
  const parMois = useMemo(() => {
    const mois: [string, number][] = [];
    const n = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(n.getFullYear(), n.getMonth() - i, 1);
      const cle = d.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
      mois.push([cle, lectures.filter((l) => { const x = new Date(l.date * 1000); return x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear(); }).length]);
    }
    return mois;
  }, [lectures]);
  const parQui = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of lectures) { const k = nomActeur(l.acteur).nom; m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [lectures]);
  const parStructure = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of lectures as LigneJournal[]) { const k = libelleService(l.service); m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m.entries()];
  }, [lectures]);
  const tuiles = [
    { icone: "folder", n: dossiers.data?.length ?? 0, l: "dossiers" },
    { icone: "visibility", n: lectures.length, l: "lectures par d’autres" },
    { icone: "block", n: lignes.filter(estTentative).length, l: "tentatives bloquées" },
    { icone: "share", n: partages.data?.donnes.length ?? 0, l: "partages en cours" },
  ];
  return (
    <Carte className="p-5">
      <h2 className="mb-4 flex items-center gap-2 font-sans text-base text-encre"><Icone nom="insights" className="text-bleu" />Vos données en chiffres</h2>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {tuiles.map((t) => (
          <div key={t.l} className="rounded-xl bg-surface-2 p-3">
            <Icone nom={t.icone} className="text-encre-3" />
            <p className="mt-1 font-sans text-2xl text-encre tabular-nums">{t.n}</p>
            <p className="text-xs text-encre-3">{t.l}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div><p className="mb-3 text-sm text-encre-2">Lectures par mois</p><Barres donnees={parMois} max={Math.max(2, ...parMois.map(([, n]) => n))} /></div>
        <div>
          <p className="mb-3 text-sm text-encre-2">Qui a lu vos données</p>
          {parQui.length ? <Barres donnees={parQui} couleur="bg-violet" /> : <p className="text-sm text-encre-3">Personne.</p>}
          {parStructure.length > 1 && <p className="mt-3 text-xs text-encre-3">Par structure : {parStructure.map(([s, n]) => `${s} ${n}`).join(" · ")}</p>}
        </div>
      </div>
      <p className="mt-4 text-xs text-encre-3">Calculé dans votre navigateur à partir de votre journal ; {pluriel(lignes.length, "ligne", "lignes")} lues, aucune donnée envoyée ailleurs.</p>
    </Carte>
  );
}

// --- Confidentialité et cookies ---

export function TexteConfidentialite() {
  return (
    <div className="space-y-4 text-sm leading-6 text-encre-2">
      <p><b className="text-encre">Un seul cookie, strictement nécessaire.</b> « session » : un jeton aléatoire qui vous garde connecté une heure. HttpOnly (inaccessible au code de la page), SameSite strict (jamais envoyé depuis un autre site), Secure (HTTPS seulement). Le serveur n'en garde que l'empreinte.</p>
      <p><b className="text-encre">Aucun traceur.</b> Pas de mesure d'audience, pas de publicité, aucune ressource chargée depuis un autre site : polices et icônes sont servies par Kaman.</p>
      <p><b className="text-encre">Rien de sensible dans le navigateur.</b> Vos valeurs déchiffrées restent dans la mémoire de l'onglet ; elles ne sont jamais écrites dans le stockage du navigateur et disparaissent à la déconnexion ou à la fermeture. Seules une préférence d'affichage (menu replié) et la date de votre dernière visite de chaque dossier, rangée sous une empreinte et non sous l'identifiant du dossier, sont conservées localement.</p>
      <p><b className="text-encre">Vos droits.</b> Accès et copie (art. 39), rectification (art. 42), effacement (art. 37 et 38), opposition (art. 40), portabilité (art. 43) : depuis « Mes droits » ou directement dans vos dossiers.</p>
      <p className="text-xs text-encre-3">Prototype de démonstration, données fictives. Loi n° 2024/017 du 23 décembre 2024 relative à la protection des données à caractère personnel au Cameroun.</p>
    </div>
  );
}

export function Confidentialite() {
  const moi = useMoiCourant();
  return (
    <Panneau>
      <div className="mx-auto max-w-3xl p-5"><EnTete titre="Confidentialité et cookies" sous={`Ce que Kaman garde, et ce qu'il ne garde pas, pour ${moi.identifiant}.`} /><TexteConfidentialite /></div>
    </Panneau>
  );
}
