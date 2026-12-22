// Éléments partagés : lecture du journal en langage clair, « vu par », demandes d'accès, dialogues.
import clsx from "clsx";
import { useState } from "react";
import { api, envoyer } from "../api/client";
import { CLES, chiffrerChamps, useAction, useConfig, useMoi } from "../api/hooks";
import type { Config, Demande, LigneJournal, Regle } from "../api/types";
import { dateComplete, dateListe, minuteur, nomActeur, pluriel, relatif } from "../lib/format";
import { useMinuteur } from "../lib/temps";
import { LIBELLES_ROLE } from "../shell/navigation";
import { iconeStructure } from "../shell/redaction";
import { Avatar, Bouton, Bulle, Icone, Puce } from "../ui/base";
import { Case, ChoixChamp, Segments, TexteChamp } from "../ui/champ";
import { Dialogue } from "../ui/surfaces";

const NOMS_SERVICE: Record<string, string> = { mairie: "Mairie", universite: "Université", lycee: "Lycée", clinique: "Clinique" };
export const libelleService = (s: string | null | undefined) => (s ? NOMS_SERVICE[s] ?? s[0].toUpperCase() + s.slice(1).replace(/_/g, " ") : "Kaman");
export const iconeService = (s: string | null | undefined) => (s ? iconeStructure(s) : "shield");

export function champsLisibles(regle: Regle | undefined, champs: string | string[]): string {
  const liste = Array.isArray(champs) ? champs : champs.split(",").map((c) => c.trim()).filter(Boolean);
  return liste.map((c) => regle?.champs[c]?.libelle.toLowerCase() ?? c).join(", ");
}

export const estAutre = (l: LigneJournal) => !l.vous;
export const estLectureAutorisee = (l: LigneJournal) => l.action === "lecture" && l.decision === "autorisé" && !l.vous;
export const estTentative = (l: LigneJournal) => l.decision === "refusé" && !l.vous;

/** Une ligne du journal, racontée en une phrase. */
export function phrase(l: LigneJournal, config: Config | undefined): { titre: string; detail: string } {
  const regle = l.service ? config?.regles[l.service] : undefined;
  const finalite = l.finalite && regle?.finalites[l.finalite]?.libelle.toLowerCase();
  const champs = l.champs ? champsLisibles(regle, l.champs) : "";
  const qui = l.vous ? "Vous" : nomActeur(l.acteur).nom;
  if (l.decision === "refusé") {
    const verbe = l.action === "lecture" ? "a tenté d'ouvrir le dossier" : `a tenté : ${l.action}`;
    return { titre: `${qui} ${l.vous ? "avez tenté" : verbe}`, detail: `Bloqué : ${l.motif}` };
  }
  switch (l.action) {
    case "collecte": return { titre: `${qui} ${l.vous ? "avez" : "a"} déposé le dossier`, detail: champs ? `Champs chiffrés : ${champs}` : l.motif };
    case "lecture":
      if (l.vous) return { titre: "Vous avez consulté vos données", detail: "Déchiffrées dans votre navigateur" };
      return { titre: `${qui} a consulté ${champs || "le dossier"}`, detail: finalite ? `Pour : ${finalite}. ${l.motif}` : l.motif };
    case "demande d'accès exceptionnel": return { titre: `${qui} demande à voir ${champs}`, detail: finalite ? `Pour : ${finalite}. ${l.motif}` : l.motif };
    case "validation d'accès exceptionnel": return { titre: `${qui} a ${l.motif.startsWith("Accès ouvert") ? "validé" : "refusé"} un accès exceptionnel`, detail: l.motif };
    case "consentement à un accès": return { titre: l.motif.startsWith("Accès ouvert") ? `${qui} ${l.vous ? "avez accepté" : "a accepté"} un accès` : `${qui} ${l.vous ? "avez refusé" : "a refusé"} un accès`, detail: l.motif };
    case "révocation d'un accès": return { titre: `${qui} ${l.vous ? "avez refermé" : "a refermé"} un accès`, detail: l.motif };
    case "changement de statut": return { titre: `${qui} a changé le statut`, detail: l.motif };
    case "partage": return { titre: `${qui} ${l.vous ? "avez partagé" : "a partagé"} ${champs}`, detail: l.motif };
    case "fin de partage": return { titre: `${qui} ${l.vous ? "avez retiré" : "a retiré"} un partage`, detail: l.motif };
    case "correction": return { titre: `${qui} ${l.vous ? "avez corrigé" : "a corrigé"} ${champs}`, detail: l.motif };
    case "signalement": return { titre: `${qui} ${l.vous ? "avez signalé" : "a signalé"} un accès`, detail: l.motif };
    case "réponse à un signalement": return { titre: `${qui} a répondu à un signalement`, detail: l.motif };
    case "envoi de statistiques anonymisées": return { titre: `${qui} a envoyé des statistiques`, detail: `${l.motif}. Aucune donnée vous concernant individuellement.` };
    case "effacement": return { titre: `${qui} ${l.vous ? "avez effacé" : "a effacé"} le dossier`, detail: l.motif };
    case "purge": return { titre: "Dossier détruit à échéance", detail: l.motif };
    default: return { titre: `${qui} : ${l.action}`, detail: l.motif };
  }
}

export function iconeAction(l: LigneJournal): { icone: string; ton: string } {
  if (l.decision === "refusé") return { icone: "block", ton: "text-rouge" };
  const table: Record<string, string> = {
    collecte: "upload", lecture: "visibility", "demande d'accès exceptionnel": "key", "validation d'accès exceptionnel": "verified",
    "consentement à un accès": "how_to_reg", "révocation d'un accès": "lock_reset", "changement de statut": "published_with_changes",
    partage: "share", "fin de partage": "link_off", correction: "edit", signalement: "flag", "réponse à un signalement": "reply",
    "envoi de statistiques anonymisées": "hub", effacement: "delete_forever", purge: "auto_delete", "suspension de compte": "person_off",
    "réactivation de compte": "person_check", "réinitialisation du mot de passe": "password", "changement de mot de passe": "password",
    "remise à zéro": "restart_alt", pseudonymisation: "ink_eraser", "analyse du journal": "auto_awesome", rapport: "summarize",
    "audit de minimisation": "fact_check",
  };
  return { icone: table[l.action] ?? "radio_button_checked", ton: "text-encre-3" };
}

/** Qui a lu chaque champ d'un dossier : nom, nombre de fois, dernière date. */
export function vuPar(lignes: LigneJournal[], dossierId: string) {
  const r: Record<string, { qui: string; fois: number; derniere: number }[]> = {};
  for (const l of lignes) {
    if (l.dossier_id !== dossierId || !estLectureAutorisee(l)) continue;
    for (const champ of l.champs.split(",").map((c) => c.trim()).filter(Boolean)) {
      const liste = (r[champ] ??= []);
      const deja = liste.find((x) => x.qui === l.acteur);
      if (deja) { deja.fois += 1; deja.derniere = Math.max(deja.derniere, l.date); } else liste.push({ qui: l.acteur, fois: 1, derniere: l.date });
    }
  }
  return r;
}

// --- Événement du journal, au format d'un message replié ---

export function Evenement({ l, actions, compact }: { l: LigneJournal; actions?: React.ReactNode; compact?: boolean }) {
  const config = useConfig().data;
  const [ouvert, setOuvert] = useState(false);
  const p = phrase(l, config);
  const { nom, precision } = nomActeur(l.acteur);
  const refuse = l.decision === "refusé";
  return (
    <div className={clsx("border-b border-ligne last:border-0", refuse && "bg-rouge-pale/40")}>
      <button onClick={() => setOuvert((o) => !o)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-encre/3">
        <span className="relative">
          <Avatar nom={l.vous ? "Vous" : nom} taille={compact ? 32 : 40} icone={l.role === "agent_ia" ? "auto_awesome" : l.role === "systeme" ? "settings" : undefined}
            fond={l.role === "agent_ia" ? "#7b1fa2" : l.role === "systeme" ? "#5f6368" : undefined} />
          <span className={clsx("absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-surface ring-2 ring-surface", iconeAction(l).ton)}>
            <Icone nom={iconeAction(l).icone} taille={14} plein={refuse} />
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={clsx("min-w-0 flex-1 text-sm", refuse ? "font-medium text-rouge" : "text-encre")}>
              {p.titre}
              {precision && !l.vous && <span className="text-encre-3"> · {precision}</span>}
            </span>
            <Bulle texte={dateComplete(l.date)}><span className="shrink-0 text-xs text-encre-3">{dateListe(l.date)}</span></Bulle>
          </span>
          <span className={clsx("block text-[13px] text-encre-3", !ouvert && "truncate")}>{p.detail}</span>
          {ouvert && (
            <span className="mt-2 grid gap-1 rounded-lg bg-surface-2 p-3 font-mono text-[11px] leading-5 text-encre-2 sm:grid-cols-2">
              <span>Ligne n° {l.id} · {dateComplete(l.date)}</span>
              <span>Rôle : {LIBELLES_ROLE[l.role] ?? l.role}</span>
              {l.pseudonyme && <span>Dossier : {l.pseudonyme}</span>}
              {l.finalite && <span>Finalité : {l.finalite}</span>}
              {l.regle_version && <span>Règle : v{l.regle_version}</span>}
              <span>Décision : {l.decision}</span>
            </span>
          )}
        </span>
      </button>
      {actions && <div className="flex flex-wrap gap-2 px-4 pb-3 pl-[68px]">{actions}</div>}
    </div>
  );
}

// --- Demande d'accès soumise à la personne concernée ---

export function CarteDemande({ d, config }: { d: Demande; config: Config }) {
  const [minutes, setMinutes] = useState(config.durees_consentement[0] ?? 5);
  const reste = useMinuteur(d.en_cours ? d.expire_le : null);
  const regle = config.regles[d.service];
  const decider = useAction((accepter: boolean) => envoyer(`/exceptions/${d.id}/decision`, { accepter, minutes: accepter ? minutes : null }), {
    invalider: [CLES.demandes, CLES.journal, CLES.dossiers],
    succes: (_, accepter) => (accepter ? `Accès ouvert ${minutes} min. Il se refermera seul.` : "Demande refusée. L'agent en est informé."),
  });
  const revoquer = useAction(() => envoyer(`/exceptions/${d.id}/revocation`), {
    invalider: [CLES.demandes, CLES.journal], succes: "Accès refermé. Aucune nouvelle lecture n'est possible.",
  });
  const { nom } = nomActeur(d.agent);
  const enAttente = d.etat === "en attente";
  return (
    <div className={clsx("rounded-2xl border p-4 transition-colors", enAttente ? "border-bleu/30 bg-bleu-fond/50" : "border-ligne bg-surface")}>
      <div className="flex items-start gap-3">
        <Avatar nom={nom} taille={40} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-encre">
            <b>{d.agent}</b> demande à voir <b>{champsLisibles(regle, d.champs)}</b>
          </p>
          <p className="text-xs text-encre-3">{regle?.libelle} · dossier {d.pseudonyme} · {relatif(d.demande_le)}</p>
          <blockquote className="mt-2 rounded-lg bg-surface px-3 py-2 text-sm text-encre-2 italic">« {d.justification} »</blockquote>
        </div>
        <EtatDemande d={d} />
      </div>
      {enAttente && d.valideur === "usager" && (
        <div className="mt-4 flex flex-wrap items-center gap-3 pl-[52px]">
          <Segments libelle="Durée de l'accès" valeur={minutes} onChange={setMinutes}
            options={config.durees_consentement.map((m) => ({ valeur: m, texte: `${m} min` }))} />
          <Bouton icone="check" onClick={() => decider.mutate(true)} chargement={decider.isPending && decider.variables}>Accepter</Bouton>
          <Bouton variante="contour" onClick={() => decider.mutate(false)} chargement={decider.isPending && !decider.variables}>Refuser</Bouton>
        </div>
      )}
      {d.en_cours && reste !== null && (
        <div className="mt-3 flex flex-wrap items-center gap-3 pl-[52px] text-sm text-vert">
          <Icone nom="lock_open" taille={18} /> Accès ouvert, se referme dans <span className="font-mono tabular-nums">{minuteur(reste)}</span>
          <Bouton petit variante="contour" icone="lock" onClick={() => revoquer.mutate(undefined)} chargement={revoquer.isPending}>Refermer maintenant</Bouton>
        </div>
      )}
    </div>
  );
}

export function EtatDemande({ d }: { d: Demande }) {
  const t: Record<string, ["neutre" | "bleu" | "vert" | "rouge" | "orange", string]> = {
    "en attente": ["orange", d.valideur === "usager" ? "Votre réponse" : "En attente"],
    acceptée: ["vert", "Accès ouvert"], rejetée: ["rouge", "Refusée"], révoquée: ["neutre", "Refermée"], expirée: ["neutre", "Expirée"],
  };
  const [ton, texte] = t[d.etat] ?? ["neutre", d.etat];
  return <Puce ton={ton}>{texte}</Puce>;
}

// --- Dialogues ---

export function DialogueSignaler({ ouvert, onFermer, ligne }: { ouvert: boolean; onFermer: () => void; ligne: LigneJournal | null }) {
  const config = useConfig().data;
  const [motif, setMotif] = useState(config?.motifs_signalement[0] ?? "");
  const signaler = useAction(() => envoyer("/signalements", { journal_id: ligne!.id, motif }), {
    invalider: [CLES.signalements, CLES.journal], succes: "Signalement transmis au superviseur du service. Vous verrez sa réponse ici.",
  });
  return (
    <Dialogue ouvert={ouvert} onFermer={onFermer} titre="Signaler cet accès" icone="flag" actions={<>
      <Bouton variante="texte" onClick={onFermer}>Annuler</Bouton>
      <Bouton onClick={async () => { await signaler.mutateAsync(undefined); onFermer(); }} chargement={signaler.isPending}>Signaler</Bouton>
    </>}>
      {ligne && <p className="mb-4">{nomActeur(ligne.acteur).nom} · {dateComplete(ligne.date)} · {ligne.decision === "refusé" ? "tentative bloquée" : "accès"}</p>}
      <div className="space-y-2">
        {config?.motifs_signalement.map((m) => (
          <label key={m} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-encre/5">
            <input type="radio" name="motif" checked={motif === m} onChange={() => setMotif(m)} className="size-4 accent-bleu" />
            <span className="text-encre">{m}</span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs text-encre-3">Motifs à choisir dans une liste : un signalement ne crée aucune nouvelle donnée personnelle.</p>
    </Dialogue>
  );
}

export function DialoguePartager({ ouvert, onFermer, dossierId, regle }: { ouvert: boolean; onFermer: () => void; dossierId: string; regle: Regle }) {
  const [identifiant, setIdentifiant] = useState("");
  const [champs, setChamps] = useState<string[]>([]);
  const [jours, setJours] = useState(7);
  const [modifier, setModifier] = useState(false);
  const personnes = [...new Set(identifiant.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];
  // Partage de groupe : un partage par personne, chacun journalisé et révocable séparément.
  const partager = useAction(async () => {
    for (const p of personnes) await envoyer(`/dossiers/${dossierId}/partages`, { identifiant: p, champs, jours, modifier });
  }, {
    invalider: [CLES.partages, CLES.journal],
    succes: `Partage ouvert à ${personnes.join(", ")} pour ${pluriel(jours, "jour")}. Vous pouvez le retirer à tout moment, personne par personne.`,
  });
  return (
    <Dialogue ouvert={ouvert} onFermer={onFermer} titre="Partager une partie du dossier" icone="share" actions={<>
      <Bouton variante="texte" onClick={onFermer}>Annuler</Bouton>
      <Bouton icone="share" disabled={!personnes.length || !champs.length} chargement={partager.isPending}
        onClick={async () => { await partager.mutateAsync(undefined); onFermer(); }}>Partager</Bouton>
    </>}>
      <div className="space-y-4">
        <TexteChamp libelle="Identifiant(s)" value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} icone="group" autoComplete="off"
          aide={personnes.length > 1 ? `Partage de groupe : ${personnes.length} personnes, chacune avec son propre accès révocable.` : "Un autre usager de Kaman, par exemple « joseph ». Séparez par des virgules pour partager à un groupe."} />
        <div>
          <p className="mb-1 text-sm font-medium text-encre">Ce qu'elle pourra voir</p>
          {Object.entries(regle.champs).map(([k, c]) => (
            <Case key={k} coche={champs.includes(k)} onChange={(v) => setChamps((s) => (v ? [...s, k] : s.filter((x) => x !== k)))}>{c.libelle}</Case>
          ))}
        </div>
        <ChoixChamp libelle="Durée" value={String(jours)} onChange={(e) => setJours(Number(e.target.value))}
          options={[1, 7, 15, regle.partage_max_jours].filter((v, i, a) => a.indexOf(v) === i).map((j) => [String(j), pluriel(j, "jour")] as [string, string])} />
        <Case coche={modifier} onChange={setModifier} aide="Elle devra confirmer son mot de passe ; chaque correction est inscrite au journal.">Elle peut aussi corriger ces champs</Case>
      </div>
    </Dialogue>
  );
}

export function DialogueCorriger({ ouvert, onFermer, dossierId, champ, regle, actuelle }: {
  ouvert: boolean; onFermer: () => void; dossierId: string; champ: string; regle: Regle; actuelle: string;
}) {
  const config = useConfig().data;
  const moi = useMoi().data;
  const [valeur, setValeur] = useState(actuelle);
  const [motDePasse, setMotDePasse] = useState("");
  const c = regle.champs[champ];
  const corriger = useAction(async () => {
    const chiffre = await chiffrerChamps(config!.cle_coffre, dossierId, { [champ]: valeur.trim() });
    return api("PUT", `/dossiers/${dossierId}/champs/${champ}`, { valeur: chiffre[champ], mot_de_passe: motDePasse });
  }, { invalider: [CLES.contenu(dossierId), CLES.journal, CLES.dossiers], succes: `${c.libelle} corrigé. L'ancienne valeur et sa clé sont remplacées.` });
  return (
    <Dialogue ouvert={ouvert} onFermer={onFermer} titre={`Corriger : ${c.libelle.toLowerCase()}`} icone="edit" actions={<>
      <Bouton variante="texte" onClick={onFermer}>Annuler</Bouton>
      <Bouton disabled={!valeur.trim() || !motDePasse} chargement={corriger.isPending} onClick={async () => { await corriger.mutateAsync(undefined); onFermer(); }}>Enregistrer</Bouton>
    </>}>
      <div className="space-y-4">
        {c.choix ? (
          <ChoixChamp libelle={c.libelle} value={valeur} onChange={(e) => setValeur(e.target.value)} options={c.choix} />
        ) : (
          <TexteChamp libelle={c.libelle} value={valeur} onChange={(e) => setValeur(e.target.value)} />
        )}
        <TexteChamp libelle="Votre mot de passe" type="password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
          aide={moi?.compte_demo ? `Démonstration : ${config?.mot_de_passe_demo}` : "Pour confirmer que c'est bien vous."} />
        <p className="text-xs text-encre-3">La nouvelle valeur est chiffrée ici, avec une clé neuve. Rien ne part en clair.</p>
      </div>
    </Dialogue>
  );
}
