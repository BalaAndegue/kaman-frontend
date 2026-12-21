// Espace de l'administrateur sécurité : intégrité, alertes, comptes. Jamais le contenu des dossiers.
import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { envoyer } from "../api/client";
import { CLES, useAction, useApercuSsi, useComptes, useConfig } from "../api/hooks";
import type { CompteSsi } from "../api/types";
import { dateLongue, pluriel, relatif } from "../lib/format";
import { correspond, useCoquille } from "../shell/contextes";
import { LIBELLES_ROLE } from "../shell/navigation";
import { Avatar, Bouton, BoutonIcone, Carte, EnTete, Encadre, Icone, Indicateur, LignesSquelette, Puce, Vide } from "../ui/base";
import { BarreOutils, Onglets, Panneau, paginer } from "../ui/liste";
import { Dialogue, MenuActions, useAnnonce } from "../ui/surfaces";
import { Tissu, graine, type EtatCarreau } from "../ui/tissu";
import { Evenement, libelleService } from "./commun";

export function Securite() {
  const apercu = useApercuSsi();
  const client = useQueryClient();
  const { annoncer } = useAnnonce();
  const [params, setParams] = useSearchParams();
  const [verifie, setVerifie] = useState(false);
  const verifier = async () => {
    setVerifie(true);
    await client.invalidateQueries({ queryKey: CLES.apercuSsi });
    const a = client.getQueryData<typeof apercu.data>(CLES.apercuSsi);
    setVerifie(false);
    if (a) annoncer(a.integrite.integre ? `Chaîne vérifiée : ${a.integrite.entrees} lignes scellées, aucune retouche.` : `Rupture détectée à la ligne ${a.integrite.rupture}.`, a.integrite.integre ? undefined : { ton: "erreur" });
  };
  useEffect(() => {
    if (params.get("verifier")) { setParams({}, { replace: true }); verifier(); }
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const a = apercu.data;
  const etats = useMemo<EtatCarreau[]>(() => {
    if (!a) return [];
    const n = 120, rupture = a.integrite.rupture ? Math.min(n - 1, Math.floor((a.integrite.rupture / Math.max(1, a.integrite.entrees)) * n)) : null;
    return Array.from({ length: n }, (_, i) => (rupture !== null && i >= rupture ? "rompu" : null));
  }, [a]);
  const compte = (role: string, etat?: string) => (a?.comptes ?? []).filter((c) => c.role === role && (!etat || c.etat === etat)).reduce((s, c) => s + c.n, 0);
  const suspendus = (a?.comptes ?? []).filter((c) => c.etat === "suspendu").reduce((s, c) => s + c.n, 0);
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 pb-20 md:px-2">
      <Carte className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 px-6 pt-6 pb-4">
          <span className={clsx("grid size-14 place-items-center rounded-full", a?.integrite.integre === false ? "bg-rouge-pale text-rouge" : "bg-vert-pale text-vert")}>
            <Icone nom={a?.integrite.integre === false ? "gpp_bad" : "verified_user"} taille={30} plein />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="font-sans text-[26px] text-encre">
              {!a ? "Vérification…" : a.integrite.integre ? "Journal intact" : `Journal rompu à la ligne ${a.integrite.rupture}`}
            </h1>
            <p className="text-sm text-encre-3">
              {a ? `${pluriel(a.integrite.entrees, "ligne scellée", "lignes scellées")} : chacune porte le sceau HMAC de la précédente. Une retouche se localise.` : "…"}
            </p>
          </div>
          <Bouton variante="tonal" icone="verified" chargement={verifie} onClick={verifier}>Vérifier maintenant</Bouton>
        </div>
        <Tissu octets={graine("journal kaman", 120)} etats={etats} cote={18} className="h-[54px]" titre="Chaîne du journal" />
      </Carte>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur icone="gpp_maybe" valeur={a?.refus_7_jours ?? "…"} libelle="Accès refusés (7 jours)" ton="rouge" />
        <Indicateur icone="flag" valeur={a?.signalements.ouverts ?? "…"} libelle="Signalements sans réponse" ton="orange" detail={a ? `${a.signalements.total} au total` : undefined} />
        <Indicateur icone="person_off" valeur={suspendus} libelle="Comptes suspendus" ton="violet" />
        <Indicateur icone="timer" valeur={a?.temporaires ?? "…"} libelle="Mots de passe temporaires" ton="bleu" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Panneau>
          <h2 className="px-5 pt-4 font-sans text-base text-encre">Alertes : accès refusés</h2>
          {apercu.isPending ? <LignesSquelette n={4} /> : a?.alertes.length ? a.alertes.slice(0, 12).map((l) => <Evenement key={l.id} l={l} compact />)
            : <Vide icone="verified_user" titre="Aucune alerte" />}
        </Panneau>
        <Carte className="h-fit space-y-3 p-5">
          <h2 className="font-sans text-base text-encre">Comptes</h2>
          {([["usager", "Usagers"], ["agent", "Agents"], ["superviseur", "Superviseurs"], ["ssi", "Sécurité"]] as const).map(([r, libelle]) => (
            <div key={r} className="flex items-center justify-between text-sm">
              <span className="text-encre-2">{libelle}</span>
              <span className="font-medium text-encre tabular-nums">{compte(r)}</span>
            </div>
          ))}
          <Encadre icone="visibility_off" ton="bleu">Votre rôle gère les accès, pas les données : vous ne pouvez ouvrir aucun dossier.</Encadre>
        </Carte>
      </div>
    </div>
  );
}

export function Comptes() {
  const config = useConfig().data;
  const comptes = useComptes();
  const { recherche } = useCoquille();
  const [onglet, setOnglet] = useState<"tous" | "personnel" | "usagers" | "suspendus" | "temporaires">("tous");
  const [page, setPage] = useState(0);
  const [temporaire, setTemporaire] = useState<{ identifiant: string; mot_de_passe: string; jusqu_au: number } | null>(null);
  const demo = new Set((config?.comptes_demo ?? []).map((c) => c.identifiant));
  const suspendre = useAction(({ c, suspendre }: { c: CompteSsi; suspendre: boolean }) => envoyer(`/ssi/comptes/${c.id}/suspension`, { suspendre }), {
    invalider: [CLES.comptes, CLES.apercuSsi],
    succes: (_, { c, suspendre }) => (suspendre ? `${c.identifiant} suspendu : sessions fermées, accès en cours refermés.` : `${c.identifiant} réactivé. Les anciens accès ne sont pas rétablis.`),
  });
  const reinitialiser = useAction((c: CompteSsi) => envoyer<{ identifiant: string; mot_de_passe: string; jusqu_au: number }>(`/ssi/comptes/${c.id}/reinitialisation`), {
    invalider: [CLES.comptes, CLES.apercuSsi],
  });
  const filtres = useMemo(() => (comptes.data ?? []).filter((c) => {
    const ok = onglet === "tous" || (onglet === "personnel" && c.role !== "usager") || (onglet === "usagers" && c.role === "usager")
      || (onglet === "suspendus" && c.etat === "suspendu") || (onglet === "temporaires" && c.temporaire_jusqu_au);
    return ok && correspond(recherche, c.identifiant, c.nom, c.role, c.service, c.etat);
  }), [comptes.data, onglet, recherche]);
  return (
    <Panneau>
      <BarreOutils rafraichir={[CLES.comptes]} total={filtres.length} page={page} setPage={setPage} />
      <Onglets valeur={onglet} onChange={(v) => { setOnglet(v); setPage(0); }} onglets={[
        { valeur: "tous", libelle: "Tous", icone: "group" },
        { valeur: "personnel", libelle: "Personnel", icone: "badge" },
        { valeur: "usagers", libelle: "Usagers", icone: "person" },
        { valeur: "suspendus", libelle: "Suspendus", icone: "person_off", compte: (comptes.data ?? []).filter((c) => c.etat === "suspendu").length, ton: "bg-rouge" },
        { valeur: "temporaires", libelle: "Temporaires", icone: "timer" },
      ]} />
      {comptes.isPending ? <LignesSquelette /> : filtres.length ? paginer(filtres, page).map((c) => (
        <div key={c.id} className="group flex items-center gap-3 border-b border-ligne px-4 py-2.5 hover:shadow-ligne md:px-5">
          <Avatar nom={c.nom ?? c.identifiant} taille={36} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium text-encre">{c.identifiant}</span>
              {c.nom && <span className="text-encre-3">{c.nom}</span>}
              {demo.has(c.identifiant) && <Puce>démo partagée</Puce>}
            </p>
            <p className="text-xs text-encre-3">
              {LIBELLES_ROLE[c.role]}{c.service ? ` · ${libelleService(c.service)}` : ""} · {c.derniere_connexion ? `connecté ${relatif(c.derniere_connexion)}` : "jamais connecté"}
            </p>
          </div>
          <div className="hidden items-center gap-1.5 sm:flex">
            {c.temporaire_jusqu_au && <Puce ton="orange" icone="timer">temporaire, {relatif(c.temporaire_jusqu_au)}</Puce>}
            <Puce ton={c.etat === "actif" ? "vert" : "rouge"}>{c.etat}</Puce>
          </div>
          <MenuActions declencheur={<BoutonIcone icone="more_vert" libelle={`Actions pour ${c.identifiant}`} disabled={demo.has(c.identifiant)} />} elements={[
            c.etat === "actif"
              ? { icone: "person_off", texte: "Suspendre le compte", danger: true, onSelect: () => suspendre.mutate({ c, suspendre: true }) }
              : { icone: "person_check", texte: "Réactiver le compte", onSelect: () => suspendre.mutate({ c, suspendre: false }) },
            { icone: "password", texte: "Réinitialiser le mot de passe", onSelect: async () => setTemporaire(await reinitialiser.mutateAsync(c)) },
          ]} />
        </div>
      )) : <Vide icone="search_off" titre="Aucun compte" />}
      <Dialogue ouvert={!!temporaire} onFermer={() => setTemporaire(null)} titre="Mot de passe temporaire" icone="password"
        actions={<Bouton onClick={() => setTemporaire(null)}>J'ai remis le secret</Bouton>}>
        {temporaire && (
          <div className="space-y-4">
            <p>Remettez-le à <b>{temporaire.identifiant}</b>, en main propre, après avoir vérifié son identité. Il ne sera plus jamais affiché.</p>
            <div className="flex items-center gap-2 rounded-xl bg-surface-2 p-4">
              <span className="flex-1 font-mono text-xl tracking-wider text-encre select-all">{temporaire.mot_de_passe}</span>
              <BoutonIcone icone="content_copy" libelle="Copier" onClick={() => navigator.clipboard?.writeText(temporaire.mot_de_passe)} />
            </div>
            <Encadre icone="timer" ton="orange">Valable jusqu'au {dateLongue(temporaire.jusqu_au)} : sans changement d'ici là, le compte sera suspendu automatiquement. Les sessions ouvertes ont été fermées.</Encadre>
          </div>
        )}
      </Dialogue>
    </Panneau>
  );
}

export function TitreSsi() {
  return <EnTete titre="Sécurité" />;
}
