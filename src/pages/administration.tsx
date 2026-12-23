// Administration Kaman : fiche d'une structure (suspension, réactivation) et santé de la plateforme.
// Rien ici ne montre une donnée personnelle : des comptes du personnel, des versions, des compteurs.
import clsx from "clsx";
import { useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { envoyer } from "../api/client";
import { CLES, useAction, useConfig, useFicheStructure, useSante } from "../api/hooks";
import type { Role } from "../api/types";
import { dateListe, dateLongue, pluriel, relatif } from "../lib/format";
import { LIBELLES_ROLE } from "../shell/navigation";
import { iconeStructure } from "../shell/redaction";
import { Avatar, Bouton, BoutonIcone, Carte, EnTete, Encadre, Icone, Indicateur, LignesSquelette, Puce, Vide } from "../ui/base";
import { ZoneTexte } from "../ui/champ";
import { Dialogue } from "../ui/surfaces";

function Bloc({ icone, titre, children, action }: { icone: string; titre: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Carte className="p-5">
      <div className="mb-3 flex items-center gap-2">
        <Icone nom={icone} taille={20} className="text-bleu" />
        <h2 className="flex-1 font-sans text-base text-encre">{titre}</h2>
        {action}
      </div>
      {children}
    </Carte>
  );
}

function Ligne({ libelle, valeur, ton }: { libelle: ReactNode; valeur: ReactNode; ton?: "rouge" | "vert" | "orange" }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-ligne py-2 text-sm last:border-0">
      <span className="text-encre-2">{libelle}</span>
      <span className={clsx("font-medium tabular-nums", ton === "rouge" ? "text-rouge" : ton === "vert" ? "text-vert" : ton === "orange" ? "text-orange" : "text-encre")}>{valeur}</span>
    </div>
  );
}

// --- Fiche d'une structure ---

export function FicheStructure() {
  const { service = "" } = useParams();
  const naviguer = useNavigate();
  const fiche = useFicheStructure(service);
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState("");
  const basculer = useAction((suspendre: boolean) => envoyer(`/admin/structures/${service}/suspension`, { suspendre, motif }), {
    invalider: [CLES.fiche(service), CLES.structures, CLES.sante, CLES.config, CLES.journal],
    succes: (_, suspendre) => suspendre ? "Structure suspendue : son personnel est déconnecté, les dépôts sont fermés." : "Structure réactivée : dépôts et traitements reprennent.",
  });
  if (fiche.isPending) return <div className="mx-auto max-w-7xl px-3 md:px-2"><LignesSquelette n={6} /></div>;
  if (fiche.isError) return <Vide icone="domain_disabled" titre="Structure introuvable" texte={fiche.error.message} action={<Bouton onClick={() => naviguer("/")}>Retour aux structures</Bouton>} />;
  const f = fiche.data;
  const total = f.statuts.reduce((n, s) => n + s.n, 0);
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 pb-24 md:px-2">
      <div className="flex items-center gap-1 px-1">
        <BoutonIcone icone="arrow_back" libelle="Retour aux structures" onClick={() => naviguer("/")} />
        <span className="text-sm text-encre-3">Structures affiliées</span>
      </div>
      <EnTete
        titre={<span className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-bleu-fond text-bleu"><Icone nom={iconeStructure(f.service)} taille={24} /></span>{f.libelle}</span>}
        sous={<>{f.responsable}{f.categorie ? ` · ${f.categorie}` : ""} · {f.base_juridique}</>}
        actions={f.suspension
          ? <Bouton icone="play_circle" chargement={basculer.isPending} onClick={() => basculer.mutate(false)}>Réactiver</Bouton>
          : <Bouton variante="danger" icone="pause_circle" onClick={() => { setMotif(""); setOuvert(true); }}>Suspendre</Bouton>} />
      {f.suspension && (
        <Encadre ton="rouge" icone="pause_circle" titre={`Suspendue depuis le ${dateLongue(f.suspension.depuis)}, par ${f.suspension.par}`}>
          {f.suspension.motif}. Plus aucun dépôt ni traitement ; le superviseur répond encore aux demandes de droits, et les usagers gardent l'accès à leurs dossiers.
        </Encadre>
      )}
      {f.description && <p className="px-1 text-sm text-encre-2">{f.description}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicateur icone="folder" valeur={total} libelle="Dossiers confiés" ton="violet" />
        <Indicateur icone="gavel" valeur={f.requetes.ouvertes} libelle="Droits à traiter" ton={f.requetes.en_retard ? "rouge" : "bleu"}
          detail={f.requetes.en_retard ? `${f.requetes.en_retard} en retard` : pluriel(f.requetes.traitees, "traitée", "traitées")} />
        <Indicateur icone="flag" valeur={f.signalements.ouverts} libelle="Signalements sans réponse" ton={f.signalements.ouverts ? "orange" : "vert"} detail={`${f.signalements.total} au total`} />
        <Indicateur icone="receipt_long" valeur={f.activite.actes_7_jours} libelle="Actes au journal (7 jours)" ton="vert"
          detail={`${pluriel(f.activite.refus_7_jours, "refus", "refus")}${f.activite.dernier ? ` · dernier ${relatif(f.activite.dernier)}` : ""}`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Bloc icone="dynamic_form" titre={`Formulaire en ligne : version ${f.version}`}>
          <div className="mb-3 flex flex-wrap gap-2">
            <Puce icone="list_alt">{pluriel(f.champs, "champ", "champs")}</Puce>
            <Puce ton="rouge" icone="shield_lock">{pluriel(f.sensibles, "champ sensible", "champs sensibles")}</Puce>
            {f.conservation_jours && <Puce icone="schedule">conservé {f.conservation_jours} jours</Puce>}
          </div>
          <p className="mb-1 text-xs font-medium tracking-wide text-encre-3 uppercase">Finalités déclarées</p>
          {f.finalites.map((x) => (
            <Ligne key={x.id} libelle={<span className="flex items-center gap-2">{x.libelle}{x.exceptionnel && <Puce ton="orange">exceptionnelle</Puce>}</span>} valeur={pluriel(x.champs, "champ", "champs")} />
          ))}
          <p className="mt-3 text-xs text-encre-3">
            Sous-traitant : {f.sous_traitance.length ? `effectifs agrégés sur ${f.sous_traitance.join(", ")} (k ≥ 5)` : "aucune transmission"}.
          </p>
        </Bloc>
        <Bloc icone="bar_chart" titre="Dossiers par statut">
          {f.statuts.map((s) => (
            <div key={s.statut} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3 py-1.5 text-sm">
              <span className="truncate text-encre-2 first-letter:uppercase">{s.statut}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-bleu" style={{ width: `${total ? (s.n / total) * 100 : 0}%` }} /></span>
              <span className="text-right font-medium text-encre tabular-nums">{s.n}</span>
            </div>
          ))}
          <p className="mt-3 text-xs text-encre-3">Des compteurs seulement : l'administration n'ouvre aucun dossier.</p>
        </Bloc>
        <Bloc icone="badge" titre={`Équipe (${f.equipe.length})`}>
          {f.equipe.length === 0 ? <p className="text-sm text-encre-3">Aucun compte.</p> : f.equipe.map((e) => (
            <div key={e.identifiant} className="flex items-center gap-3 border-b border-ligne py-2 last:border-0">
              <Avatar nom={e.nom ?? e.identifiant} taille={34} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-encre">{e.nom ?? e.identifiant} <span className="text-encre-3">· {e.identifiant}</span></p>
                <p className="text-xs text-encre-3">{e.derniere_connexion ? `Dernière connexion ${relatif(e.derniere_connexion)}` : "Jamais connecté"}</p>
              </div>
              <Puce ton={e.role === "superviseur" ? "indigo" : "neutre"}>{LIBELLES_ROLE[e.role as Role]}</Puce>
              {e.etat !== "actif" && <Puce ton="rouge">{e.etat}</Puce>}
            </div>
          ))}
        </Bloc>
        <Bloc icone="history" titre="Versions publiées">
          <ol className="relative ml-2 border-l border-ligne">
            {f.versions.map((v, i) => (
              <li key={v.version} className="relative pb-3 pl-5 last:pb-0">
                <span className={clsx("absolute top-1 -left-[7px] size-3.5 rounded-full border-2 border-surface", i === 0 ? "bg-vert" : "bg-encre/25")} />
                <p className="text-sm text-encre">Version {v.version} {i === 0 && <Puce ton="vert">en ligne</Puce>}</p>
                <p className="text-xs text-encre-3">Publiée le {dateLongue(v.publie_le)} par {v.publie_par}</p>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-encre-3">Chaque dossier garde la version sous laquelle il a été déposé.</p>
        </Bloc>
        <Bloc icone="hub" titre="Lots envoyés au sous-traitant">
          {f.lots.length === 0 ? <p className="text-sm text-encre-3">Aucun lot envoyé pour l'instant.</p> : f.lots.map((l) => (
            <Ligne key={l.envoye_le} libelle={`Le ${dateLongue(l.envoye_le)} à ${dateListe(l.envoye_le)}`} valeur={<Puce ton="vert" icone="lock">{l.protection}</Puce>} />
          ))}
        </Bloc>
        <Bloc icone="visibility_off" titre="Ce que l'administration ne voit pas">
          <ul className="space-y-2 text-sm text-encre-2">
            {["Aucune valeur saisie par un usager, ni chiffrée ni en clair", "Aucun identifiant ni pseudonyme d'usager", "Aucune clé : la lecture d'un dossier lui est refusée par le serveur"].map((t) => (
              <li key={t} className="flex gap-2"><Icone nom="check_circle" taille={18} className="mt-0.5 text-vert" />{t}</li>
            ))}
          </ul>
        </Bloc>
      </div>
      <Dialogue ouvert={ouvert} onFermer={() => setOuvert(false)} titre={`Suspendre « ${f.libelle} »`} icone="pause_circle" actions={<>
        <Bouton variante="texte" onClick={() => setOuvert(false)}>Annuler</Bouton>
        <Bouton variante="danger" chargement={basculer.isPending} disabled={motif.trim().length < 5}
          onClick={async () => { await basculer.mutateAsync(true); setOuvert(false); }}>Suspendre</Bouton>
      </>}>
        <ul className="mb-4 space-y-1.5 text-sm text-encre-2">
          <li>· Le personnel de la structure est déconnecté et ne peut plus ouvrir de dossier.</li>
          <li>· Les usagers ne peuvent plus lui confier de nouveau dossier.</li>
          <li>· Les droits continuent : les usagers lisent leurs dossiers et le superviseur répond aux demandes.</li>
        </ul>
        <ZoneTexte libelle="Motif de la suspension" rows={3} value={motif} onChange={(e) => setMotif(e.target.value)} aide="Inscrit au journal scellé et affiché au personnel de la structure." />
      </Dialogue>
    </div>
  );
}

// --- Santé de la plateforme ---

export function SantePlateforme() {
  const sante = useSante();
  const regles = useConfig().data?.regles;
  if (sante.isPending) return <div className="mx-auto max-w-7xl px-3 md:px-2"><LignesSquelette n={6} /></div>;
  if (sante.isError) return <Vide icone="error" titre="État indisponible" texte={sante.error.message} />;
  const s = sante.data;
  const roles = [...new Set(s.comptes.map((c) => c.role))];
  const compte = (role: string, etat: string) => s.comptes.find((c) => c.role === role && c.etat === etat)?.n ?? 0;
  const totalComptes = s.comptes.reduce((n, c) => n + c.n, 0);
  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 pb-24 md:px-2">
      <EnTete titre="Santé de la plateforme" sous={`Kaman ${s.version} · hébergement ${s.hebergement === "vercel" ? "Vercel" : "local"} · actualisé toutes les 30 secondes`} />
      {s.integrite.integre
        ? <Encadre ton="vert" icone="verified" titre="Journal scellé intact">{s.integrite.entrees} entrées vérifiées une à une : chaque sceau HMAC suit le précédent, et la tête de chaîne correspond.</Encadre>
        : <Encadre ton="rouge" icone="gpp_bad" titre="Chaîne du journal rompue">La chaîne se rompt à l'entrée n° {s.integrite.rupture} : une ligne a été modifiée ou supprimée. Prévenez l'administrateur sécurité.</Encadre>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicateur icone="domain" valeur={s.structures} libelle="Structures affiliées" detail={s.suspendues ? `${s.suspendues} suspendue${s.suspendues > 1 ? "s" : ""}` : "toutes actives"} ton={s.suspendues ? "orange" : "bleu"} />
        <Indicateur icone="group" valeur={totalComptes} libelle="Comptes" ton="violet" />
        <Indicateur icone="folder" valeur={s.dossiers} libelle="Dossiers chiffrés" ton="vert" />
        <Indicateur icone="receipt_long" valeur={s.actes_24_h} libelle="Actes au journal (24 h)" detail={pluriel(s.refus_24_h, "refus", "refus")} ton={s.refus_24_h ? "orange" : "bleu"} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Bloc icone="pending_actions" titre="Files d'attente">
          <Ligne libelle="Demandes de droits ouvertes" valeur={s.requetes.ouvertes} />
          <Ligne libelle="… dont en retard" valeur={s.requetes.en_retard} ton={s.requetes.en_retard ? "rouge" : "vert"} />
          <Ligne libelle="Signalements sans réponse" valeur={s.signalements.ouverts} ton={s.signalements.ouverts ? "orange" : "vert"} />
          <Ligne libelle="Accords parentaux attendus" valeur={s.accords_parentaux_en_attente} />
        </Bloc>
        <Bloc icone="manage_accounts" titre="Comptes par rôle">
          {roles.map((r) => (
            <Ligne key={r} libelle={LIBELLES_ROLE[r]} valeur={<>{compte(r, "actif")}{compte(r, "suspendu") > 0 && <span className="ml-2 text-rouge">+ {compte(r, "suspendu")} suspendu{compte(r, "suspendu") > 1 ? "s" : ""}</span>}</>} />
          ))}
        </Bloc>
        <Bloc icone="dns" titre="Services">
          <Ligne libelle="Base PostgreSQL" valeur={<Puce ton="vert" icone="check_circle">en ligne</Puce>} />
          <Ligne libelle="Sous-traitant" valeur={s.soustraitant ? <span title={s.soustraitant}><Puce ton="vert" icone="lock">{s.soustraitant.split(" (")[0]}</Puce></span> : <Puce>non configuré</Puce>} />
          <Ligne libelle="Assistant IA local" valeur={s.ia ? <Puce ton="vert" icone="check_circle">disponible</Puce> : <Puce>hors ligne</Puce>} />
          <Ligne libelle="Entrées au journal" valeur={s.journal} />
        </Bloc>
      </div>
      <Bloc icone="hub" titre="Derniers lots envoyés au sous-traitant">
        {s.lots.length === 0 ? <p className="text-sm text-encre-3">Aucun lot envoyé pour l'instant.</p> : s.lots.map((l) => (
          <Ligne key={`${l.service}-${l.envoye_le}`} libelle={<span className="flex items-center gap-2"><Icone nom={iconeStructure(l.service)} taille={18} className="text-encre-3" />{regles?.[l.service]?.libelle ?? l.service} · {relatif(l.envoye_le)}</span>}
            valeur={<Puce ton="vert" icone="lock">{l.protection}</Puce>} />
        ))}
        <p className="mt-3 text-xs text-encre-3">Des effectifs agrégés (k ≥ 5), signés et chiffrés pour le seul sous-traitant.</p>
      </Bloc>
    </div>
  );
}
