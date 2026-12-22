// Pages communes : journal, compte, transparence (attaques simulées), assistant, page introuvable.
import { AuditNavigateur } from "./audit";
import { useMoiCourant } from "../shell/coquille";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { ErreurApi, envoyer, obtenir, tramesCanal, transportActuel } from "../api/client";
import { CLES, lireDossier, oublierSession, useAction, useConfig, useJournal } from "../api/hooks";
import type { Integrite, LigneJournal } from "../api/types";
import { dateListe, pluriel } from "../lib/format";
import { correspond, useCoquille } from "../shell/contextes";
import { LIBELLES_ROLE } from "../shell/navigation";
import { PanneauAssistant } from "../shell/panneaux";
import { Avatar, Bouton, Carte, EnTete, Encadre, Icone, LignesSquelette, Puce, Vide } from "../ui/base";
import { TexteChamp } from "../ui/champ";
import { BarreOutils, Onglets, Panneau, paginer } from "../ui/liste";
import { Confirmation, useAnnonce } from "../ui/surfaces";
import { Tissu, graine, octetsDe, type EtatCarreau } from "../ui/tissu";
import { DialogueSignaler, Evenement, estTentative, libelleService } from "./commun";
import { BoutonExport } from "./usager";

// --- Journal ---

function ChaineJournal({ integrite }: { integrite: Integrite }) {
  const etats = useMemo<EtatCarreau[]>(() => {
    const n = 90, r = integrite.rupture ? Math.min(n - 1, Math.floor((integrite.rupture / Math.max(1, integrite.entrees)) * n)) : null;
    return Array.from({ length: n }, (_, i) => (r !== null && i >= r ? "rompu" : null));
  }, [integrite]);
  return <Tissu octets={graine("chaîne", 90)} etats={etats} cote={14} className="h-[28px] rounded-md" titre="Chaîne du journal" anime={false} />;
}

export function Journal() {
  const moi = useMoiCourant();
  const journal = useJournal();
  const { recherche, setPanneau } = useCoquille();
  const usager = moi.role === "usager";
  const [onglet, setOnglet] = useState<"autres" | "refus" | "tout">(usager ? "autres" : "tout");
  const [page, setPage] = useState(0);
  const [signaler, setSignaler] = useState<LigneJournal | null>(null);
  const lignes = (journal.data?.entrees ?? []).filter((l) =>
    (onglet === "tout" || (onglet === "refus" ? l.decision === "refusé" : !l.vous))
    && correspond(recherche, l.acteur, l.action, l.motif, l.pseudonyme, l.champs, l.finalite));
  const titre = { usager: "Qui a vu mes données ?", agent: "Mon activité", superviseur: "Journal du service", ssi: "Journal global", admin: "Journal" }[moi.role];
  const sous = {
    usager: "Chaque lecture, chaque refus, chaque décision qui touche vos dossiers. Le journal est écrit avant la remise des clés : pas de lecture sans trace.",
    agent: "Tout ce que vous avez fait, tel que l'usager le voit dans son propre journal.",
    superviseur: "Toutes les opérations du service, refus compris.",
    ssi: "Toutes les lignes, tous services : vous voyez qui a fait quoi, jamais les valeurs.",
    admin: "Les opérations d'administration : affiliations, comptes créés, formulaires publiés.",
  }[moi.role];
  const integrite = journal.data?.integrite;
  return (
    <Panneau>
      <div className="px-5 pt-5">
        <EnTete titre={titre} sous={sous} actions={moi.role !== "agent" && moi.role !== "ssi" ? <Bouton variante="tonal" icone="auto_awesome" onClick={() => setPanneau("assistant")}>Expliquer</Bouton> : undefined} />
        {integrite && (
          <div className={clsx("mb-4 flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-sm", integrite.integre ? "bg-vert-pale text-vert-encre" : "bg-rouge-pale text-rouge-encre")}>
            <Icone nom={integrite.integre ? "verified" : "gpp_bad"} plein taille={22} />
            <span className="min-w-0 flex-1">
              {integrite.integre ? <>Registre scellé et intact : {pluriel(integrite.entrees, "ligne vérifiée", "lignes vérifiées")}, chacune liée à la précédente.</>
                : <>Registre rompu à la ligne {integrite.rupture} : une modification a été détectée.</>}
            </span>
            <span className="w-full md:w-72"><ChaineJournal integrite={integrite} /></span>
          </div>
        )}
      </div>
      <Onglets valeur={onglet} onChange={(v) => { setOnglet(v); setPage(0); }} onglets={usager ? [
        { valeur: "autres", libelle: "Par les autres", icone: "visibility", compte: (journal.data?.entrees ?? []).filter((l) => !l.vous).length, ton: "bg-bleu" },
        { valeur: "refus", libelle: "Tentatives bloquées", icone: "block", compte: (journal.data?.entrees ?? []).filter(estTentative).length, ton: "bg-rouge" },
        { valeur: "tout", libelle: "Tout, y compris moi", icone: "list" },
      ] : [
        { valeur: "tout", libelle: "Tout", icone: "list" },
        { valeur: "refus", libelle: "Refus", icone: "block", compte: (journal.data?.entrees ?? []).filter((l) => l.decision === "refusé").length, ton: "bg-rouge" },
      ]} />
      <BarreOutils rafraichir={[CLES.journal]} total={lignes.length} page={page} setPage={setPage} />
      {journal.isPending ? <LignesSquelette /> : lignes.length ? paginer(lignes, page).map((l) => (
        <Evenement key={l.id} l={l} actions={usager && !l.vous && l.dossier_id && l.role !== "usager" && l.role !== "systeme" && (l.action === "lecture" || l.decision === "refusé")
          ? <Bouton petit variante={l.decision === "refusé" ? "danger" : "texte"} icone="flag" onClick={() => setSignaler(l)}>Signaler cet accès</Bouton> : undefined} />
      )) : <Vide icone="receipt_long" titre="Rien à afficher" texte={recherche ? "Aucune ligne ne correspond à la recherche." : undefined} />}
      <DialogueSignaler ouvert={!!signaler} onFermer={() => setSignaler(null)} ligne={signaler} />
    </Panneau>
  );
}

// --- Mon compte ---

export function Compte() {
  const moi = useMoiCourant();
  const config = useConfig().data;
  const [ancien, setAncien] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const changer = useAction(() => envoyer("/moi/mot-de-passe", { ancien, nouveau }), {
    invalider: [CLES.moi], succes: "Mot de passe changé. Vos autres sessions ont été fermées.",
  });
  const nom = moi.nom ?? moi.identifiant;
  const droits = [
    { icone: "visibility", titre: "Accéder à vos données", texte: "Tout est lisible dans vos dossiers, déchiffré ici.", art: "art. 36" },
    { icone: "edit", titre: "Les rectifier", texte: "« Corriger » sur chaque information, après confirmation du mot de passe.", art: "art. 38" },
    { icone: "delete_forever", titre: "Les effacer", texte: "Les valeurs et leurs clés sont détruites ; seule la trace de l'effacement reste.", art: "art. 42" },
    { icone: "do_not_disturb_on", titre: "Retirer votre consentement", texte: "Pour les démarches qui en dépendent : l'accès des agents est coupé aussitôt.", art: "art. 9" },
    { icone: "download", titre: "Les emporter", texte: "« Télécharger mes données » : une copie complète, journal compris.", art: "art. 37" },
    { icone: "receipt_long", titre: "Savoir qui les a lues", texte: "Le journal scellé vous est ouvert, refus compris.", art: "art. 27" },
  ];
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-3 pb-20 md:px-2">
      <Carte className="flex flex-wrap items-center gap-5 p-6">
        <Avatar nom={nom} taille={72} />
        <div className="min-w-0 flex-1">
          <h1 className="font-sans text-[26px] text-encre">{nom}</h1>
          <p className="text-sm text-encre-3">{moi.identifiant} · {LIBELLES_ROLE[moi.role]}{moi.service ? ` · ${libelleService(moi.service)}` : ""}</p>
          {moi.compte_demo && <p className="mt-2"><Puce ton="orange" icone="theater_comedy">Compte de démonstration partagé : son mot de passe ne change pas</Puce></p>}
        </div>
        {moi.role === "usager" && <BoutonExport />}
      </Carte>

      <Carte className="p-6">
        <h2 className="font-sans text-lg text-encre">Mot de passe</h2>
        <p className="mt-1 text-sm text-encre-3">12 caractères au moins. Changer de mot de passe ferme vos autres sessions.</p>
        <form className="mt-5 grid gap-4 md:grid-cols-3" onSubmit={async (e) => {
          e.preventDefault();
          await changer.mutateAsync(undefined);
          setAncien(""); setNouveau(""); setConfirmation("");
        }}>
          <TexteChamp libelle="Mot de passe actuel" type="password" value={ancien} onChange={(e) => setAncien(e.target.value)} autoComplete="current-password" required />
          <TexteChamp libelle="Nouveau mot de passe" type="password" value={nouveau} onChange={(e) => setNouveau(e.target.value)} autoComplete="new-password" minLength={12} required />
          <TexteChamp libelle="Confirmer" type="password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" required
            erreur={confirmation && confirmation !== nouveau ? "Les deux mots de passe diffèrent" : null} />
          <div className="md:col-span-3">
            <Bouton type="submit" disabled={moi.compte_demo || !ancien || nouveau.length < 12 || nouveau !== confirmation} chargement={changer.isPending}>Changer le mot de passe</Bouton>
          </div>
        </form>
      </Carte>

      {moi.role === "usager" && (
        <Carte className="p-6">
          <h2 className="font-sans text-lg text-encre">Vos droits, en pratique</h2>
          <p className="mt-1 text-sm text-encre-3">Loi n° 2024/017 du 23 décembre 2024 relative à la protection des données à caractère personnel.</p>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {droits.map((d) => (
              <li key={d.titre} className="flex gap-3 rounded-xl bg-surface-2 p-4">
                <Icone nom={d.icone} className="mt-0.5 text-bleu" />
                <div>
                  <p className="text-sm font-medium text-encre">{d.titre} <span className="font-normal text-encre-3">· {d.art}</span></p>
                  <p className="text-[13px] leading-5 text-encre-3">{d.texte}</p>
                </div>
              </li>
            ))}
          </ul>
        </Carte>
      )}

      <Carte className="p-6">
        <h2 className="font-sans text-lg text-encre">Session et protection</h2>
        <ul className="mt-3 space-y-2 text-sm text-encre-2">
          <li className="flex gap-2"><Icone nom="cookie" className="text-encre-3" />Session d'une heure, jeton aléatoire, cookie HttpOnly et SameSite strict ; le serveur ne garde que son empreinte.</li>
          <li className="flex gap-2"><Icone nom="key" className="text-encre-3" />Paire de clés propre à cet onglet, non exportable : elle disparaît quand vous fermez l'onglet.</li>
          <li className="flex gap-2"><Icone nom="swap_horiz" className="text-encre-3" />Transport : {transportActuel() === "canal" ? "réseau HTTP, canal Kaman (certificat, ECDH, AES-256-GCM)" : "HTTPS (TLS)"}.</li>
          <li className="flex gap-2"><Icone nom="dns" className="text-encre-3" />Hébergement : {config?.hebergement === "vercel" ? "Vercel, base PostgreSQL ; clés du coffre hors de la base" : "poste local, base PostgreSQL"}.</li>
        </ul>
      </Carte>
    </div>
  );
}

// --- Ce que voit un attaquant ---

function CarteAttaque({ icone, titre, texte, children, ton = "rouge" }: { icone: string; titre: string; texte: string; children: ReactNode; ton?: "rouge" | "orange" | "violet" }) {
  const t = { rouge: "bg-rouge-pale text-rouge", orange: "bg-orange-pale text-orange", violet: "bg-violet-pale text-violet" }[ton];
  return (
    <Carte className="p-5 md:p-6">
      <div className="flex items-start gap-4">
        <span className={clsx("grid size-12 shrink-0 place-items-center rounded-2xl", t)}><Icone nom={icone} taille={26} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-lg text-encre">{titre}</h2>
          <p className="mt-1 text-sm leading-6 text-encre-3">{texte}</p>
        </div>
      </div>
      <div className="mt-4 md:pl-16">{children}</div>
    </Carte>
  );
}

function Verdict({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <p className={clsx("mt-3 flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium animate-glisse", ok ? "bg-vert-pale text-vert-encre" : "bg-rouge-pale text-rouge-encre")}>
      <Icone nom={ok ? "verified_user" : "gpp_bad"} plein /> {children}
    </p>
  );
}

export function Transparence() {
  const moi = useMoiCourant();
  const client = useQueryClient();
  const naviguer = useNavigate();
  const { annoncer } = useAnnonce();
  const [recherche, setRecherche] = useState("600 11 22 33");
  const [vol, setVol] = useState<{ octets: number; tables: number; lignes_copiees: number; occurrences: number | null; lignes: { pseudonyme: string; champ: string; chiffre: string }[] } | null>(null);
  const [faux, setFaux] = useState<{ avant: Integrite; apres: Integrite; original: { id: number; acteur: string; decision: string } } | null>(null);
  const [collegue, setCollegue] = useState<{ pseudonyme: string; message: string } | null>(null);
  const [reset, setReset] = useState(false);
  const [encours, setEncours] = useState<string | null>(null);
  const lots = useQuery({ queryKey: ["demo", "soustraitant"], queryFn: () => obtenir<{ lots: { recu_le: number; tableaux: Record<string, { effectifs: Record<string, number> }> }[]; protection: string | null }>("/demo/soustraitant") });

  const lancer = async (nom: string, faire: () => Promise<void>) => {
    setEncours(nom);
    try { await faire(); } catch (e) { annoncer((e as Error).message, { ton: "erreur" }); } finally { setEncours(null); }
  };
  const reinitialiser = useAction(() => envoyer("/demo/reinitialiser"), {});
  const trames = tramesCanal();

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 pb-20 md:px-2">
      <EnTete titre="Ce que voit un attaquant" sous="Des attaques réelles, rejouées sur cette instance. À chaque fois, voici exactement ce qu'il obtient." />

      <CarteAttaque icone="database" titre="Voler toute la base" texte="L'attaquant copie toutes les tables (données, clés scellées, comptes, journal) et cherche une valeur qu'il connaît.">
        <div className="flex flex-wrap items-end gap-3">
          <TexteChamp libelle="Valeur à chercher" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="w-64" />
          <Bouton variante="danger" icone="download" chargement={encours === "vol"} onClick={() => lancer("vol", async () => setVol(await envoyer("/demo/vol-base", { recherche })))}>Voler une copie</Bouton>
        </div>
        {vol && (
          <>
            <Verdict ok={vol.occurrences === 0}>
              {vol.occurrences === 0 ? `Introuvable : 0 occurrence de « ${recherche} » dans ${(vol.octets / 1e6).toFixed(1)} Mo copiés (${vol.lignes_copiees} lignes, ${vol.tables} tables).` : `${vol.occurrences} occurrence(s) trouvée(s).`}
            </Verdict>
            <div className="mt-3 overflow-hidden rounded-xl border border-ligne">
              {vol.lignes.map((l, i) => (
                <div key={i} className="flex items-center gap-3 border-b border-ligne px-4 py-2 text-xs last:border-0">
                  <span className="w-28 shrink-0 font-mono text-encre-2">{l.pseudonyme}</span>
                  <span className="w-28 shrink-0 text-encre-3">{l.champ}</span>
                  <Tissu octets={octetsDe(l.chiffre)} cote={10} className="h-5 w-24 shrink-0 rounded-sm" anime={false} />
                  <span className="truncate font-mono text-encre-3">{l.chiffre}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-encre-3">Les identifiants de connexion figurent dans la base ; les valeurs, jamais. La clé du coffre n'est pas dans la base.</p>
          </>
        )}
      </CarteAttaque>

      <CarteAttaque icone="travel_explore" titre="Fouiller le terminal de l'usager" ton="orange"
        texte="Méthode du mémoire de master de l'Université de Yaoundé I (2025) sur les cookies : on cherche des données personnelles dans tout ce que le site laisse dans le navigateur, et on note les attributs de sécurité du cookie.">
        <AuditNavigateur Verdict={Verdict} />
      </CarteAttaque>

      <CarteAttaque icone="edit_note" titre="Maquiller le journal" texte="Un administrateur malveillant transforme un refus en accès autorisé, sur une copie du journal, puis on revérifie la chaîne." ton="orange">
        <Bouton variante="contour" icone="edit_note" chargement={encours === "faux"} onClick={() => lancer("faux", async () => setFaux(await envoyer("/demo/falsifier-journal")))}>Falsifier une ligne</Bouton>
        {faux && (
          <>
            <p className="mt-3 text-sm text-encre-2">Ligne {faux.original.id} : « {faux.original.acteur}, {faux.original.decision} » devient « Personne, autorisé ».</p>
            <Verdict ok={!faux.apres.integre}>Retouche détectée : la chaîne se rompt à la ligne {faux.apres.rupture}.</Verdict>
            <div className="mt-3"><ChaineJournal integrite={faux.apres} /></div>
          </>
        )}
      </CarteAttaque>

      <CarteAttaque icone="wifi_tethering" titre="Écouter le réseau" texte={transportActuel() === "canal"
        ? "Réseau HTTP : chaque requête passe dans le canal Kaman. Voici les dernières trames, telles qu'un espion les capte."
        : "En HTTPS, l'espion ne voit que l'adresse du serveur, l'heure et la taille des messages. Et même l'hébergeur, qui termine TLS, ne reçoit des valeurs que chiffrées."} ton="violet">
        {transportActuel() === "canal" && trames.length ? trames.slice(0, 3).map((t, i) => (
          <div key={i} className="mb-2">
            <Tissu octets={octetsDe(JSON.parse(t.envoye).d)} cote={10} className="h-5 rounded-sm" anime={false} />
            <p className="mt-1 truncate font-mono text-[11px] text-encre-3">{t.envoye}</p>
          </div>
        )) : (
          <Encadre icone="lock" ton="bleu">Un dossier lu par un agent arrive ainsi : {"{ iv, chiffre, cle }"}. La clé est scellée pour l'onglet de l'agent ; elle n'existe nulle part ailleurs en clair.</Encadre>
        )}
      </CarteAttaque>

      {moi.role === "agent" && (
        <CarteAttaque icone="person_search" titre="Ouvrir le dossier d'un collègue" texte="Vous avez obtenu l'identifiant d'un dossier qui ne vous est pas affecté. Vous essayez de l'ouvrir.">
          <Bouton variante="danger" icone="lock_open" chargement={encours === "collegue"} onClick={() => lancer("collegue", async () => {
            const d = await envoyer<{ id: string; pseudonyme: string }>("/demo/dossier-d-un-autre");
            try {
              await lireDossier(d.id, "traiter_demande");
              setCollegue({ pseudonyme: d.pseudonyme, message: "Ouvert : ceci ne devrait jamais arriver." });
            } catch (e) {
              setCollegue({ pseudonyme: d.pseudonyme, message: e instanceof ErreurApi ? e.message : String(e) });
            }
            client.invalidateQueries({ queryKey: CLES.journal });
          })}>Tenter l'ouverture</Bouton>
          {collegue && <Verdict ok={!collegue.message.startsWith("Ouvert")}>Dossier {collegue.pseudonyme} : {collegue.message}. La tentative est inscrite au journal de l'usager, qui en sera alerté.</Verdict>}
        </CarteAttaque>
      )}

      <CarteAttaque icone="hub" titre="Chez le sous-traitant" texte="Tout ce que le prestataire de statistiques a reçu et gardé. C'est tout ce qu'il saura jamais." ton="violet">
        {lots.data?.lots.length ? lots.data.lots.slice(0, 2).map((lot) => (
          <div key={lot.recu_le} className="mb-3 rounded-xl border border-ligne p-3 text-sm">
            <p className="mb-2 text-xs text-encre-3">Reçu le {dateListe(lot.recu_le)}</p>
            {Object.entries(lot.tableaux).map(([nom, t]) => (
              <p key={nom} className="text-encre-2"><b className="font-medium">{nom}</b> : {Object.entries(t.effectifs).map(([k, v]) => `${k} ${v}`).join(" · ") || "—"}</p>
            ))}
          </div>
        )) : <p className="text-sm text-encre-3">Rien reçu pour l'instant. Un superviseur envoie un lot depuis « Sous-traitance ».</p>}
      </CarteAttaque>

      {moi.role === "ssi" && (
        <Carte className="flex flex-wrap items-center gap-4 border border-ligne p-5">
          <Icone nom="restart_alt" taille={28} className="text-encre-3" />
          <div className="min-w-0 flex-1">
            <p className="font-sans text-base text-encre">Remettre la démonstration à zéro</p>
            <p className="text-sm text-encre-3">Recharge le jeu fictif : 553 dossiers, l'histoire d'Amina, les comptes. Toutes les sessions sont fermées.</p>
          </div>
          <Bouton variante="contour" icone="restart_alt" onClick={() => setReset(true)}>Réinitialiser</Bouton>
        </Carte>
      )}
      <Confirmation ouvert={reset} onFermer={() => setReset(false)} titre="Réinitialiser la démonstration ?" icone="restart_alt" danger bouton="Réinitialiser"
        texte="Toutes les données de cette instance sont remplacées par le jeu fictif de départ." chargement={reinitialiser.isPending}
        onConfirmer={async () => { await reinitialiser.mutateAsync(undefined); setReset(false); await oublierSession(client); naviguer("/"); annoncer("Démonstration réinitialisée. Reconnectez-vous."); }} />
    </div>
  );
}

// --- Assistant (page entière, utile sur mobile) ---

export function PageAssistant() {
  const moi = useMoiCourant();
  return (
    <Panneau>
      <div className="mx-auto max-w-2xl p-5"><EnTete titre="Assistant Kaman" sous="Un agent IA sans pouvoir : il n'ouvre aucun dossier, chacune de ses interventions est journalisée." />
        <PanneauAssistant moi={moi} /></div>
    </Panneau>
  );
}

export function Introuvable() {
  const naviguer = useNavigate();
  return <Panneau><Vide icone="travel_explore" titre="Page introuvable" texte="Le lien est peut-être ancien." action={<Bouton variante="tonal" onClick={() => naviguer("/")}>Accueil</Bouton>} /></Panneau>;
}
