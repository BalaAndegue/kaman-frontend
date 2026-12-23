// La structure gère son formulaire, son équipe et les demandes de droits ; l'administration Kaman affilie les structures.
import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { envoyer } from "../api/client";
import { CLES, demanderIa, useAction, useConfig, useEquipe, useFormulaire, useRequetes, useStructures } from "../api/hooks";
import type { Champ, CompteCree, Finalite, Regle, ReponseIa, TypeChamp } from "../api/types";
import { dateListe, dateLongue, pluriel, relatif } from "../lib/format";
import { useMoiCourant } from "../shell/coquille";
import { ReponseAssistant } from "../shell/panneaux";
import { iconeStructure } from "../shell/redaction";
import { Avatar, Bouton, BoutonIcone, Carte, EnTete, Encadre, Icone, Indicateur, LignesSquelette, Puce, Vide } from "../ui/base";
import { Case, ChoixChamp, TexteChamp, ZoneTexte } from "../ui/champ";
import { ChampSaisie, LIBELLES_TYPE, TitreSection, sections } from "../ui/formulaire";
import { Onglets, Panneau } from "../ui/liste";
import { Dialogue, useAnnonce } from "../ui/surfaces";

const copie = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const identifiant = (texte: string) => texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 36) || "champ";

// --- Mot de passe temporaire, affiché une seule fois ---

export function DialogueCompteCree({ compte, onFermer, titre }: { compte: CompteCree | null; onFermer: () => void; titre: string }) {
  return (
    <Dialogue ouvert={!!compte} onFermer={onFermer} titre={titre} icone="password" actions={<Bouton onClick={onFermer}>J'ai remis le secret</Bouton>}>
      {compte && (
        <div className="space-y-4">
          <p>Remettez à <b>{compte.identifiant}</b>, en main propre, ce mot de passe temporaire. Il ne sera plus jamais affiché.</p>
          <div className="flex items-center gap-2 rounded-xl bg-surface-2 p-4">
            <span className="flex-1 font-mono text-xl tracking-wider text-encre select-all">{compte.mot_de_passe}</span>
            <BoutonIcone icone="content_copy" libelle="Copier" onClick={() => navigator.clipboard?.writeText(compte.mot_de_passe)} />
          </div>
          <Encadre icone="timer" ton="orange">Valable jusqu'au {dateLongue(compte.jusqu_au)} : la personne devra le changer à sa première connexion, sinon le compte sera suspendu.</Encadre>
        </div>
      )}
    </Dialogue>
  );
}

// --- Éditeur de formulaire ---

const TYPES = Object.entries(LIBELLES_TYPE) as [TypeChamp, string][];
const BASES: [string, string][] = [["consentement", "Consentement de la personne"], ["mission_interet_public", "Mission d'intérêt public"],
  ["obligation_legale", "Obligation légale"], ["contrat", "Exécution d'un contrat"], ["interet_vital", "Sauvegarde d'un intérêt vital"]];

export function EditeurFormulaire() {
  const formulaire = useFormulaire();
  const client = useQueryClient();
  const { annoncer } = useAnnonce();
  const [r, setR] = useState<Regle | null>(null);
  const [vue, setVue] = useState<"champs" | "finalites" | "regles">("champs");
  const [apercu, setApercu] = useState<Record<string, string>>({});
  const [audit, setAudit] = useState<ReponseIa | null>(null);
  const [audite, setAudite] = useState(false);
  useEffect(() => { if (formulaire.data && !r) setR(copie(formulaire.data.actuel)); }, [formulaire.data, r]);

  const publier = useAction(() => envoyer<{ version: string }>("/formulaire", { regle: r }), {
    invalider: [CLES.formulaire, CLES.config, CLES.journal],
    succes: (x) => `Version ${x.version} publiée. Les dossiers déjà déposés gardent leur version.`,
  });

  const problemes = useMemo(() => {
    if (!r) return [];
    const p: string[] = [];
    const utilises = new Set(Object.values(r.finalites).flatMap((f) => f.champs));
    for (const [k, c] of Object.entries(r.champs)) {
      if (!utilises.has(k)) p.push(`« ${c.libelle} » ne sert aucune finalité : le serveur refusera de le publier.`);
      if ((c.type === "choix") && (c.choix?.filter(Boolean).length ?? 0) < 2) p.push(`« ${c.libelle} » : une liste fermée demande au moins deux choix.`);
    }
    for (const k of r.sous_traitance.champs) if (r.champs[k]?.sensibilite === "elevee") p.push(`« ${r.champs[k].libelle} » est de sensibilité élevée : il ne peut pas partir chez le sous-traitant.`);
    for (const [k, f] of Object.entries(r.finalites)) if (!f.champs.length) p.push(`La finalité « ${f.libelle || k} » n'ouvre aucun champ.`);
    return p;
  }, [r]);

  if (formulaire.isPending || !r) return <Panneau><LignesSquelette n={6} /></Panneau>;
  const actuel = formulaire.data!.actuel;
  const modifie = JSON.stringify(r) !== JSON.stringify(actuel);
  const maj = (f: (x: Regle) => void) => setR((ancien) => { const x = copie(ancien!); f(x); return x; });
  const majChamp = (k: string, f: (c: Champ) => void) => maj((x) => f(x.champs[k]));

  const ajouterChamp = () => maj((x) => {
    let k = "nouveau_champ", n = 2;
    while (x.champs[k]) k = `nouveau_champ_${n++}`;
    x.champs[k] = { libelle: "Nouveau champ", type: "texte", requis: false, section: "Votre demande" };
    x.finalites.traiter_demande.champs.push(k);
  });
  const renommer = (ancien: string, libelle: string) => maj((x) => {
    const c = x.champs[ancien];
    c.libelle = libelle;
    const nouveau = identifiant(libelle);
    // On ne renomme l'identifiant que pour un champ créé ici (pas encore publié) : les dossiers existants en dépendent.
    if (actuel.champs[ancien] || nouveau === ancien || x.champs[nouveau]) return;
    const champs: Record<string, Champ> = {};
    for (const [k, v] of Object.entries(x.champs)) champs[k === ancien ? nouveau : k] = v;
    x.champs = champs;
    for (const f of Object.values(x.finalites)) f.champs = f.champs.map((k) => (k === ancien ? nouveau : k));
    x.sous_traitance.champs = x.sous_traitance.champs.map((k) => (k === ancien ? nouveau : k));
  });
  const retirer = (k: string) => maj((x) => {
    delete x.champs[k];
    for (const f of Object.values(x.finalites)) f.champs = f.champs.filter((c) => c !== k);
    x.sous_traitance.champs = x.sous_traitance.champs.filter((c) => c !== k);
  });
  const basculerFinalite = (f: string, k: string, oui: boolean) => maj((x) => {
    const liste = x.finalites[f].champs;
    x.finalites[f].champs = oui ? [...new Set([...liste, k])] : liste.filter((c) => c !== k);
  });
  const lancerAudit = async () => {
    setAudite(true);
    try {
      setAudit(await demanderIa("audit", { finalite: r.finalites.traiter_demande.libelle + " — " + r.libelle, champs: Object.values(r.champs).map((c) => c.libelle) }));
    } catch (e) { annoncer((e as Error).message, { ton: "erreur" }); } finally { setAudite(false); }
  };
  const version = formulaire.data!.historique[0]?.version ?? actuel.version;

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 pb-24 md:px-2">
      <EnTete titre={`Formulaire : ${actuel.libelle}`}
        sous={<>Version {version} en ligne · {pluriel(formulaire.data!.historique.length, "version publiée", "versions publiées")} · chaque publication est inscrite au journal.</>}
        actions={<>
          {modifie && <Bouton variante="texte" icone="undo" onClick={() => { setR(copie(actuel)); setAudit(null); }}>Annuler les changements</Bouton>}
          <Bouton icone="publish" disabled={!modifie || problemes.length > 0} chargement={publier.isPending}
            onClick={async () => { await publier.mutateAsync(undefined); setR(null); client.invalidateQueries({ queryKey: CLES.formulaire }); }}>
            Publier la nouvelle version
          </Bouton>
        </>} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Panneau>
          <Onglets valeur={vue} onChange={setVue} onglets={[
            { valeur: "champs", libelle: "Champs", icone: "list_alt", compte: Object.keys(r.champs).length },
            { valeur: "finalites", libelle: "Finalités", icone: "target", compte: Object.keys(r.finalites).length, ton: "bg-violet" },
            { valeur: "regles", libelle: "Règles", icone: "gavel" },
          ]} />
          <div className="space-y-3 p-4 md:p-5">
            {vue === "champs" && (<>
              {Object.entries(r.champs).map(([k, c]) => (
                <div key={k} className="rounded-2xl border border-ligne p-4">
                  <div className="grid gap-3 md:grid-cols-[1fr_190px_auto]">
                    <TexteChamp libelle="Libellé" value={c.libelle} onChange={(e) => renommer(k, e.target.value)} />
                    <ChoixChamp libelle="Type" value={c.type} options={TYPES} onChange={(e) => majChamp(k, (x) => {
                      x.type = e.target.value as TypeChamp;
                      if (x.type === "choix" && !x.choix?.length) x.choix = ["Premier choix", "Second choix"];
                      if (x.type === "oui_non") x.choix = ["Oui", "Non"];
                    })} />
                    <div className="flex items-center gap-1">
                      <Case coche={c.requis} onChange={(v) => majChamp(k, (x) => { x.requis = v; })}>Obligatoire</Case>
                      <BoutonIcone icone="delete" libelle={`Retirer « ${c.libelle} »`} onClick={() => retirer(k)} />
                    </div>
                  </div>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <TexteChamp libelle="Section" value={c.section ?? ""} onChange={(e) => majChamp(k, (x) => { x.section = e.target.value; })} />
                    <TexteChamp libelle="Aide affichée à l'usager" value={c.aide ?? ""} onChange={(e) => majChamp(k, (x) => { x.aide = e.target.value; })} />
                    <ChoixChamp className="md:col-span-2" libelle="Sensibilité" value={c.sensibilite ?? "normale"}
                      options={[["normale", "Normale"], ["elevee", "Élevée : identifie la personne ou donnée sensible"]]}
                      aide="Une donnée de sensibilité élevée est signalée à l'usager et ne part jamais chez le sous-traitant."
                      onChange={(e) => maj((x) => {
                        const niveau = e.target.value as "normale" | "elevee";
                        x.champs[k].sensibilite = niveau;
                        if (niveau === "elevee") x.sous_traitance.champs = x.sous_traitance.champs.filter((z) => z !== k);
                      })} />
                  </div>
                  {c.type === "choix" && (
                    <ZoneTexte className="mt-3" libelle="Choix proposés, un par ligne" rows={3} value={(c.choix ?? []).join("\n")}
                      aide="Une liste fermée protège mieux qu'un texte libre : elle seule peut servir aux statistiques anonymisées."
                      onChange={(e) => majChamp(k, (x) => { x.choix = e.target.value.split("\n"); })} />
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="text-xs font-medium text-encre-3 uppercase">Utilisé pour</span>
                    {Object.entries(r.finalites).map(([f, fin]) => (
                      <Case key={f} coche={fin.champs.includes(k)} onChange={(v) => basculerFinalite(f, k, v)}>{fin.libelle}</Case>
                    ))}
                    {!Object.values(r.finalites).some((f) => f.champs.includes(k)) && <Puce ton="rouge" icone="block">sans finalité</Puce>}
                    <span className="ml-auto font-mono text-xs text-encre-3">{k}</span>
                  </div>
                </div>
              ))}
              <Bouton variante="tonal" icone="add" onClick={ajouterChamp}>Ajouter un champ</Bouton>
            </>)}
            {vue === "finalites" && (<>
              <Encadre icone="info" ton="bleu">Chaque finalité dit qui voit quels champs. Une finalité ordinaire s'ouvre pour l'agent chargé du dossier ; une finalité exceptionnelle exige l'accord d'un superviseur ou de la personne elle-même, pour quelques minutes.</Encadre>
              {Object.entries(r.finalites).map(([f, fin]) => (
                <div key={f} className="grid gap-3 rounded-2xl border border-ligne p-4 md:grid-cols-[1fr_260px_auto]">
                  <TexteChamp libelle="Finalité" value={fin.libelle} onChange={(e) => maj((x) => { x.finalites[f].libelle = e.target.value; })} />
                  <ChoixChamp libelle="Ouverture" value={fin.validation ?? "aucune"} options={[["aucune", "Ordinaire (agent chargé)"], ["superviseur", "Validée par un superviseur"], ["usager", "Accordée par la personne"]]}
                    onChange={(e) => maj((x) => {
                      const v = e.target.value === "aucune" ? null : (e.target.value as Finalite["validation"]);
                      x.finalites[f].validation = v; x.finalites[f].exceptionnel = v !== null;
                    })} />
                  <BoutonIcone icone="delete" libelle="Retirer la finalité" disabled={f === "traiter_demande"} onClick={() => maj((x) => { delete x.finalites[f]; })} />
                  <p className="text-sm text-encre-3 md:col-span-3">Champs : {fin.champs.map((c) => r.champs[c]?.libelle).filter(Boolean).join(", ") || "aucun"}</p>
                </div>
              ))}
              <Bouton variante="tonal" icone="add" onClick={() => maj((x) => {
                let k = "nouvelle_finalite", n = 2;
                while (x.finalites[k]) k = `nouvelle_finalite_${n++}`;
                x.finalites[k] = { libelle: "Nouvelle finalité", champs: [], exceptionnel: true, validation: "usager" };
              })}>Ajouter une finalité</Bouton>
            </>)}
            {vue === "regles" && (
              <div className="grid gap-4 md:grid-cols-2">
                <TexteChamp libelle="Intitulé du formulaire" value={r.libelle} onChange={(e) => maj((x) => { x.libelle = e.target.value; })} />
                <TexteChamp libelle="Responsable du traitement" value={r.responsable} onChange={(e) => maj((x) => { x.responsable = e.target.value; })} />
                <ZoneTexte className="md:col-span-2" libelle="Présentation" rows={2} value={r.description ?? ""} onChange={(e) => maj((x) => { x.description = e.target.value; })} />
                <ChoixChamp libelle="Base juridique" value={r.base_juridique.type} options={BASES}
                  onChange={(e) => maj((x) => { x.base_juridique.type = e.target.value; x.base_juridique.libelle = BASES.find(([v]) => v === e.target.value)![1]; })} />
                <TexteChamp libelle="Référence" value={r.base_juridique.reference} onChange={(e) => maj((x) => { x.base_juridique.reference = e.target.value; })} />
                <TexteChamp libelle="Conservation (jours)" type="number" value={String(r.conservation_jours)} aide="Passé ce délai, les données et leurs clés sont détruites."
                  onChange={(e) => maj((x) => { x.conservation_jours = Number(e.target.value) || 1; })} />
                <TexteChamp libelle="Partage par l'usager, au plus (jours)" type="number" value={String(r.partage_max_jours)}
                  onChange={(e) => maj((x) => { x.partage_max_jours = Number(e.target.value) || 1; })} />
                <TexteChamp className="md:col-span-2" libelle="Statuts du dossier, séparés par des virgules" value={r.statuts.join(", ")}
                  onChange={(e) => maj((x) => { x.statuts = e.target.value.split(",").map((t) => t.trim()).filter(Boolean); })} />
                <div className="md:col-span-2">
                  <p className="mb-1 text-sm font-medium text-encre">Statistiques transmises au sous-traitant (listes fermées seulement)</p>
                  {Object.entries(r.champs).filter(([, c]) => (c.type === "choix" || c.type === "oui_non") && c.sensibilite !== "elevee").map(([k, c]) => (
                    <Case key={k} coche={r.sous_traitance.champs.includes(k)} onChange={(v) => maj((x) => {
                      x.sous_traitance.champs = v ? [...x.sous_traitance.champs, k] : x.sous_traitance.champs.filter((y) => y !== k);
                    })}>{c.libelle}</Case>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Panneau>

        <div className="space-y-4">
          <Carte className="p-5">
            <h2 className="mb-1 flex items-center gap-2 font-sans text-base text-encre"><Icone nom="fact_check" className="text-bleu" />Contrôle de minimisation</h2>
            {problemes.length ? (
              <ul className="mt-2 space-y-1.5 text-sm text-rouge">{problemes.map((p) => <li key={p} className="flex gap-2"><Icone nom="error" taille={18} />{p}</li>)}</ul>
            ) : <p className="mt-2 flex items-center gap-2 text-sm text-vert"><Icone nom="check_circle" taille={18} />Chaque champ sert une finalité déclarée.</p>}
            <Bouton className="mt-3" variante="tonal" petit icone="auto_awesome" chargement={audite} onClick={lancerAudit}>Faire auditer par l'assistant</Bouton>
            {audit && <ReponseAssistant r={audit} />}
          </Carte>
          <Carte className="p-5">
            <h2 className="mb-3 flex items-center gap-2 font-sans text-base text-encre"><Icone nom="preview" className="text-bleu" />Ce que verra l'usager</h2>
            <div className="space-y-4">
              {sections(r).map(([s, liste]) => (
                <div key={s} className="space-y-3">
                  <TitreSection texte={s} />
                  {liste.map(([k, c]) => <ChampSaisie key={k} champ={c} valeur={apercu[k] ?? ""} montrerErreur onChange={(v) => setApercu((a) => ({ ...a, [k]: v }))} />)}
                </div>
              ))}
            </div>
          </Carte>
          <Carte className="p-5">
            <h2 className="mb-2 font-sans text-base text-encre">Versions</h2>
            <ul className="space-y-1.5 text-sm">
              {formulaire.data!.historique.map((h) => (
                <li key={h.version} className="flex items-center gap-2">
                  <Puce ton={h.version === version ? "vert" : "neutre"}>v{h.version}</Puce>
                  <span className="text-encre-2">{h.publie_par}</span><span className="ml-auto text-xs text-encre-3">{dateListe(h.publie_le)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-encre-3">Dossiers par version : {formulaire.data!.dossiers_par_version.map((d) => `v${d.version} : ${d.n}`).join(" · ") || "aucun"}</p>
          </Carte>
        </div>
      </div>
    </div>
  );
}

// --- Équipe de la structure ---

export function Equipe() {
  const moi = useMoiCourant();
  const equipe = useEquipe();
  const [ouvert, setOuvert] = useState(false);
  const [identifiantAgent, setIdentifiantAgent] = useState("");
  const [nom, setNom] = useState("");
  const [cree, setCree] = useState<CompteCree | null>(null);
  const ajouter = useAction(() => envoyer<CompteCree>("/equipe", { identifiant: identifiantAgent.trim().toLowerCase(), nom }), { invalider: [CLES.equipe] });
  return (
    <Panneau>
      <div className="px-5 pt-5"><EnTete titre="Équipe" sous={`Les agents de ${moi.service ? "votre structure" : "la structure"} : chacun ne voit que les dossiers qui lui sont affectés, sous pseudonyme.`}
        actions={<Bouton icone="person_add" onClick={() => setOuvert(true)}>Ajouter un agent</Bouton>} /></div>
      {equipe.isPending ? <LignesSquelette n={4} /> : equipe.data?.length ? equipe.data.map((m) => (
        <div key={m.id} className="flex items-center gap-3 border-b border-ligne px-5 py-3">
          <Avatar nom={m.nom ?? m.identifiant} taille={36} />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-encre"><b>{m.nom ?? m.identifiant}</b> <span className="text-encre-3">· {m.identifiant} · {m.role === "agent" ? "agent" : "superviseur"}</span></p>
            <p className="text-xs text-encre-3">{m.derniere_connexion ? `connecté ${relatif(m.derniere_connexion)}` : "jamais connecté"}</p>
          </div>
          {m.role === "agent" && <span className="text-sm text-encre-2 tabular-nums">{m.en_attente} à traiter · {m.dossiers} dossiers</span>}
          <Puce ton={m.etat === "actif" ? "vert" : "rouge"}>{m.etat}</Puce>
        </div>
      )) : <Vide icone="badge" titre="Aucun membre" />}
      <Dialogue ouvert={ouvert} onFermer={() => setOuvert(false)} titre="Ajouter un agent" icone="person_add" actions={<>
        <Bouton variante="texte" onClick={() => setOuvert(false)}>Annuler</Bouton>
        <Bouton disabled={identifiantAgent.length < 3 || nom.length < 2} chargement={ajouter.isPending}
          onClick={async () => { setCree(await ajouter.mutateAsync(undefined)); setOuvert(false); setIdentifiantAgent(""); setNom(""); }}>Créer le compte</Bouton>
      </>}>
        <div className="space-y-4">
          <TexteChamp libelle="Identifiant" value={identifiantAgent} onChange={(e) => setIdentifiantAgent(e.target.value)} aide="Minuscules, chiffres, point ou tiret." />
          <TexteChamp libelle="Nom affiché" value={nom} onChange={(e) => setNom(e.target.value)} aide="Visible dans le journal des usagers : « Awa (agente) »." />
        </div>
      </Dialogue>
      <DialogueCompteCree compte={cree} onFermer={() => setCree(null)} titre="Compte de l'agent créé" />
    </Panneau>
  );
}

// --- Demandes d'exercice des droits, côté structure ---

export function DroitsStructure() {
  const config = useConfig().data;
  const requetes = useRequetes();
  const [onglet, setOnglet] = useState<"ouvertes" | "traitees">("ouvertes");
  if (!config) return null;
  const liste = requetes.data ?? [];
  const ouvertes = liste.filter((q) => q.etat === "ouverte"), traitees = liste.filter((q) => q.etat !== "ouverte");
  return (
    <Panneau>
      <div className="px-5 pt-5"><EnTete titre="Droits des usagers" sous={`Accès, rectification, effacement, opposition, portabilité (loi n° 2024/017, titre III). Délai indicatif de réponse : ${config.delai_requete_jours} jours. Vous ne voyez qu'un pseudonyme.`} /></div>
      <Onglets valeur={onglet} onChange={setOnglet} onglets={[
        { valeur: "ouvertes", libelle: "À traiter", icone: "gavel", compte: ouvertes.length, ton: "bg-orange" },
        { valeur: "traitees", libelle: "Répondues", icone: "task_alt" },
      ]} />
      {requetes.isPending ? <LignesSquelette n={3} /> : (onglet === "ouvertes" ? ouvertes : traitees).length ? (
        <div className="divide-y divide-ligne">{(onglet === "ouvertes" ? ouvertes : traitees).map((q) => <CarteRequete key={q.id} id={q.id} />)}</div>
      ) : <Vide icone="gavel" titre={onglet === "ouvertes" ? "Aucune demande en attente" : "Aucune demande répondue"} />}
    </Panneau>
  );
}

function CarteRequete({ id }: { id: number }) {
  const config = useConfig().data!;
  const q = useRequetes().data!.find((x) => x.id === id)!;
  const [etat, setEtat] = useState("traitée");
  const [reponse, setReponse] = useState("");
  const repondre = useAction(() => envoyer(`/requetes/${id}/reponse`, { etat, reponse }), { invalider: [CLES.requetes, CLES.journal], succes: "Réponse envoyée : l'usager la lit dans son espace." });
  const retard = q.etat === "ouverte" && q.echeance < Date.now() / 1000;
  return (
    <div className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-encre"><b>{config.types_requete[q.type] ?? q.type}</b> · <span className="font-mono">{q.pseudonyme}</span></p>
        <p className="text-xs text-encre-3">Reçue {relatif(q.cree_le)} · échéance {dateLongue(q.echeance)} {retard && <span className="font-medium text-rouge">· en retard</span>}</p>
        {q.precision && <blockquote className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-encre-2 italic">« {q.precision} »</blockquote>}
        {q.reponse && <p className="mt-2 text-sm text-vert">Réponse ({q.etat}) : {q.reponse}</p>}
      </div>
      {q.etat === "ouverte" && (
        <div className="w-full space-y-2 lg:w-96">
          <ChoixChamp libelle="Décision" value={etat} onChange={(e) => setEtat(e.target.value)} options={[["traitée", "Traitée"], ["refusée", "Refusée (motif à donner)"]]} />
          <ZoneTexte libelle="Réponse à l'usager" rows={3} value={reponse} onChange={(e) => setReponse(e.target.value)} />
          <Bouton icone="send" disabled={reponse.trim().length < 5} chargement={repondre.isPending} onClick={() => repondre.mutate(undefined)}>Répondre</Bouton>
        </div>
      )}
    </div>
  );
}

// --- Administration Kaman : les structures affiliées ---

export function Structures() {
  const structures = useStructures();
  const [params, setParams] = useSearchParams();
  const naviguer = useNavigate();
  const [ouvert, setOuvert] = useState(false);
  const [f, setF] = useState({ service: "", libelle: "", responsable: "", categorie: "", description: "", superviseur: "", nom_superviseur: "" });
  const [cree, setCree] = useState<CompteCree | null>(null);
  useEffect(() => { if (params.get("nouvelle")) { setOuvert(true); setParams({}, { replace: true }); } }, [params, setParams]);
  const affilier = useAction(() => envoyer<{ superviseur: CompteCree }>("/admin/structures", f), {
    invalider: [CLES.structures, CLES.config], succes: (r) => `Structure affiliée. Son superviseur ${r.superviseur.identifiant} publiera son formulaire.`,
  });
  const liste = structures.data ?? [];
  const total = liste.reduce((n, s) => n + s.dossiers, 0);
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 pb-24 md:px-2">
      <EnTete titre="Structures affiliées" sous="Kaman référence les structures ; chacune publie et met à jour son propre formulaire. L'administration ne voit aucune donnée personnelle."
        actions={<Bouton icone="add_business" onClick={() => setOuvert(true)}>Affilier une structure</Bouton>} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Indicateur icone="domain" valeur={liste.length} libelle="Structures" />
        <Indicateur icone="folder" valeur={total} libelle="Dossiers confiés" ton="violet" />
        <Indicateur icone="badge" valeur={liste.reduce((n, s) => n + s.agents, 0)} libelle="Agents habilités" ton="vert" />
      </div>
      {structures.isPending ? <LignesSquelette n={3} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {liste.map((s) => (
            <Carte key={s.service} role="link" tabIndex={0} aria-label={`Fiche : ${s.libelle}`}
              onClick={() => naviguer(`/structures/${s.service}`)} onKeyDown={(e) => { if (e.key === "Enter") naviguer(`/structures/${s.service}`); }}
              className={clsx("flex cursor-pointer flex-col p-5 transition-shadow hover:shadow-carte", s.suspension && "ring-2 ring-rouge/40")}>
              <div className="flex items-start gap-3">
                <span className="grid size-12 place-items-center rounded-2xl bg-bleu-fond text-bleu"><Icone nom={iconeStructure(s.service)} taille={26} /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-sans text-base text-encre">{s.libelle}</p>
                  <p className="text-xs text-encre-3">{s.responsable}{s.categorie ? ` · ${s.categorie}` : ""}</p>
                </div>
                {s.suspension ? <Puce ton="rouge" icone="pause_circle">suspendue</Puce> : <Puce ton="vert">v{s.version}</Puce>}
              </div>
              {s.description && <p className="mt-3 text-sm text-encre-2">{s.description}</p>}
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[[s.champs, "champs"], [s.dossiers, "dossiers"], [s.agents, "agents"]].map(([n, l]) => (
                  <div key={l} className="rounded-xl bg-surface-2 py-2"><p className="font-sans text-lg text-encre tabular-nums">{n}</p><p className="text-xs text-encre-3">{l}</p></div>
                ))}
              </div>
              <p className="mt-3 text-xs text-encre-3">{s.base_juridique} · {pluriel(s.versions, "version publiée", "versions publiées")} · superviseur : {s.superviseurs ?? "—"}</p>
            </Carte>
          ))}
        </div>
      )}
      <Dialogue ouvert={ouvert} onFermer={() => setOuvert(false)} titre="Affilier une structure" icone="add_business" large actions={<>
        <Bouton variante="texte" onClick={() => setOuvert(false)}>Annuler</Bouton>
        <Bouton chargement={affilier.isPending} disabled={!/^[a-z][a-z0-9_]{2,30}$/.test(f.service) || f.libelle.length < 3 || f.responsable.length < 3 || f.superviseur.length < 3 || f.nom_superviseur.length < 2}
          onClick={async () => { const r = await affilier.mutateAsync(undefined); setOuvert(false); setCree(r.superviseur); }}>Affilier</Bouton>
      </>}>
        <div className="grid gap-4 md:grid-cols-2">
          <TexteChamp libelle="Identifiant de la structure" value={f.service} onChange={(e) => setF({ ...f, service: e.target.value.toLowerCase() })} aide="Ex. clinique, cnps, banque_x" />
          <TexteChamp libelle="Catégorie" value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })} aide="Ex. Santé, Banque, Administration" />
          <TexteChamp className="md:col-span-2" libelle="Intitulé du formulaire" value={f.libelle} onChange={(e) => setF({ ...f, libelle: e.target.value })} aide="Ex. Clinique (fictive) : prise de rendez-vous" />
          <TexteChamp className="md:col-span-2" libelle="Responsable du traitement" value={f.responsable} onChange={(e) => setF({ ...f, responsable: e.target.value })} />
          <ZoneTexte className="md:col-span-2" libelle="Présentation" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          <TexteChamp libelle="Identifiant du superviseur" value={f.superviseur} onChange={(e) => setF({ ...f, superviseur: e.target.value.toLowerCase() })} />
          <TexteChamp libelle="Nom affiché du superviseur" value={f.nom_superviseur} onChange={(e) => setF({ ...f, nom_superviseur: e.target.value })} />
        </div>
        <p className="mt-3 text-xs text-encre-3">La structure démarre avec un formulaire minimal ; son superviseur l'enrichit puis le publie depuis « Formulaire ».</p>
      </Dialogue>
      <DialogueCompteCree compte={cree} onFermer={() => { setCree(null); naviguer("/"); }} titre="Compte du superviseur créé" />
    </div>
  );
}

export function classeVide(x: boolean) { return clsx(x && "opacity-50"); }
