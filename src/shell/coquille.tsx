// Coquille de l'application, sur le modèle d'une messagerie : barre de recherche, navigation, contenu, outils.
import * as Popover from "@radix-ui/react-popover";
import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import { envoyer, transportActuel } from "../api/client";
import { oublierSession, useApercuSsi, useConfig, useDemandes, useDossiers, useMoi, useRequetes, useSignalements, useTutelle } from "../api/hooks";
import type { Moi } from "../api/types";
import { dateLongue, minuteur } from "../lib/format";
import { useMinuteur } from "../lib/temps";
import { Avatar, Bouton, BoutonIcone, Bulle, Icone } from "../ui/base";
import { Marque } from "../ui/logo";
import { useAnnonce } from "../ui/surfaces";
import { PanneauAssistant, PanneauProtection } from "./panneaux";
import { useCoquille } from "./contextes";
import { ACTION_PRINCIPALE, CHEMINS_SUSPENSION, LIBELLES_ROLE, NAVIGATION, type EntreeNav } from "./navigation";
import { FenetreRedaction } from "./redaction";

const ContexteMoi = createContext<Moi | null>(null);

/** La personne connectée : toujours définie à l'intérieur de la coquille. */
export function useMoiCourant(): Moi {
  const moi = useContext(ContexteMoi);
  if (!moi) throw new Error("useMoiCourant hors de la coquille");
  return moi;
}

export function Coquille({ children }: { children: ReactNode }) {
  const moi = useMoi().data;
  // Session en cours de vérification (après une déconnexion, par exemple) : rien à afficher.
  return moi ? <ContexteMoi.Provider value={moi}><CoquilleConnectee moi={moi}>{children}</CoquilleConnectee></ContexteMoi.Provider> : null;
}

function CoquilleConnectee({ moi, children }: { moi: Moi; children: ReactNode }) {
  const [tiroir, setTiroir] = useState(false);       // navigation sur mobile
  const [replie, setReplie] = useState(() => localStorage.getItem("kaman.nav") === "repliee");
  const { panneau, setPanneau, ouvrirRedaction, fermerRedaction, redaction } = useCoquille();
  const lieu = useLocation();
  useEffect(() => setTiroir(false), [lieu.pathname]);
  // Raccourcis d'une messagerie : « / » cherche, « c » rédige, Échap ferme la rédaction.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement;
      if (e.key === "Escape" && redaction.ouverte) return fermerRedaction();
      if (e.ctrlKey || e.metaKey || e.altKey || cible.closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
      if (e.key === "/") { e.preventDefault(); document.querySelector<HTMLInputElement>("header input[type=search]")?.focus(); }
      if (e.key === "c" && moi.role === "usager") { e.preventDefault(); ouvrirRedaction(); }
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [moi.role, ouvrirRedaction, fermerRedaction, redaction.ouverte]);
  useEffect(() => localStorage.setItem("kaman.nav", replie ? "repliee" : "ouverte"), [replie]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-fond">
      <BarreHaut moi={moi} onMenu={() => (matchMedia("(min-width: 768px)").matches ? setReplie((r) => !r) : setTiroir(true))} />
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Navigation principale" className={clsx("hidden shrink-0 flex-col overflow-y-auto pb-4 transition-[width] duration-200 md:flex", replie ? "w-[72px]" : "w-64")}>
          <Navigation moi={moi} replie={replie} />
        </nav>
        <main id="contenu" className="relative min-w-0 flex-1 overflow-y-auto md:pr-4 md:pb-4 lg:pr-0">
          <BandeauTemporaire moi={moi} />
          <BandeauSuspension moi={moi} />
          <AnimatePresence mode="wait">
            <motion.div
              key={lieu.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
              className="min-h-full"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
        <AnimatePresence>
          {panneau && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 336, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
              className="hidden shrink-0 overflow-hidden pb-4 lg:block"
            >
              <div className="ml-2 flex h-full w-[320px] flex-col rounded-2xl bg-surface">
                <div className="flex h-14 items-center justify-between pr-2 pl-5">
                  <p className="font-sans text-base text-encre">{panneau === "assistant" ? "Assistant Kaman" : "Protection en cours"}</p>
                  <BoutonIcone icone="close" libelle="Fermer le panneau" onClick={() => setPanneau(null)} />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                  {panneau === "assistant" ? <PanneauAssistant moi={moi} /> : <PanneauProtection />}
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
        <RailOutils moi={moi} />
      </div>

      <AnimatePresence>
        {tiroir && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/32 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setTiroir(false)} />
            <motion.nav
              aria-label="Navigation principale"
              className="fixed inset-y-0 left-0 z-50 flex w-[300px] max-w-[85vw] flex-col overflow-y-auto rounded-r-2xl bg-surface pb-4 shadow-flottant md:hidden"
              initial={{ x: -320 }} animate={{ x: 0 }} exit={{ x: -320 }} transition={{ type: "spring", stiffness: 420, damping: 40 }}
            >
              <div className="flex h-16 items-center px-5"><Marque taille={32} /></div>
              <Navigation moi={moi} replie={false} mobile />
            </motion.nav>
          </>
        )}
      </AnimatePresence>

      {moi.role === "usager" && <FenetreRedaction />}
      <ActionFlottante moi={moi} />
    </div>
  );
}

// --- Barre du haut ---

function BarreHaut({ moi, onMenu }: { moi: Moi; onMenu: () => void }) {
  const { recherche, setRecherche, setPanneau } = useCoquille();
  const [focus, setFocus] = useState(false);
  const lieu = useLocation();
  useEffect(() => setRecherche(""), [lieu.pathname, setRecherche]);
  const indice = { usager: "Rechercher dans mes dossiers", agent: "Rechercher un dossier, un statut", superviseur: "Rechercher dans le service", ssi: "Rechercher un compte, un événement", admin: "Rechercher une structure" }[moi.role];
  return (
    <header className="flex h-16 shrink-0 items-center gap-1 px-2 md:gap-2">
      <BoutonIcone icone="menu" libelle="Menu principal" taille={48} onClick={onMenu} className="max-md:hidden" />
      <NavLink to="/" className="mr-6 hidden w-[190px] shrink-0 rounded-lg md:block" aria-label="Accueil Kaman"><Marque /></NavLink>
      <div className="flex min-w-0 flex-1 justify-center md:justify-start">
        <label
          className={clsx(
            "flex h-12 w-full max-w-[720px] items-center gap-1 rounded-full px-1 transition-[background,box-shadow] duration-150",
            focus ? "bg-surface shadow-recherche" : "bg-bleu-fond hover:bg-[#e2eaf7]",
          )}
        >
          <BoutonIcone icone="menu" libelle="Menu principal" onClick={(e) => { e.preventDefault(); onMenu(); }} className="md:hidden" />
          <span className="hidden size-10 shrink-0 place-items-center text-encre-2 md:grid"><Icone nom="search" taille={22} /></span>
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            placeholder={indice}
            aria-label={indice}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-encre outline-none placeholder:text-encre-2 [&::-webkit-search-cancel-button]:hidden"
          />
          {recherche && <BoutonIcone icone="close" libelle="Effacer la recherche" onClick={(e) => { e.preventDefault(); setRecherche(""); }} />}
          <span className="md:hidden"><Profil moi={moi} petit /></span>
        </label>
      </div>
      <div className="hidden items-center gap-0.5 md:flex">
        <IndicateurProtection onClick={() => setPanneau("protection")} />
        <BoutonIcone icone="help" libelle="Comment Kaman protège vos données" onClick={() => setPanneau("protection")} taille={48} />
        <NavLink to="/compte" tabIndex={-1}><BoutonIcone icone="settings" libelle="Mon compte" taille={48} /></NavLink>
        <span className="ml-1 mr-2"><Profil moi={moi} /></span>
      </div>
    </header>
  );
}

function IndicateurProtection({ onClick }: { onClick: () => void }) {
  const t = transportActuel();
  const texte = t === "canal" ? "Canal Kaman" : "Chiffré";
  return (
    <Bulle texte={t === "canal" ? "Réseau HTTP : vos échanges passent par le canal chiffré Kaman" : "Valeurs chiffrées dans ce navigateur, transport protégé par TLS"}>
      <button onClick={onClick} className="mr-1 hidden h-8 items-center gap-1.5 rounded-full bg-vert-pale pr-3 pl-2 text-xs font-medium text-vert hover:brightness-95 lg:flex">
        <Icone nom="lock" plein taille={16} />
        {texte} de bout en bout
      </button>
    </Bulle>
  );
}

function Profil({ moi, petit }: { moi: Moi; petit?: boolean }) {
  const client = useQueryClient();
  const naviguer = useNavigate();
  const { annoncer } = useAnnonce();
  const nom = moi.nom ?? moi.identifiant;
  const quitter = async () => {
    await envoyer("/deconnexion").catch(() => null);
    await oublierSession(client);
    naviguer("/");
    annoncer("Vous êtes déconnecté. Les clés de cet onglet sont effacées.");
  };
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button aria-label={`Compte de ${nom}`} className="grid size-10 place-items-center rounded-full hover:bg-encre/8 focus-visible:outline-2 focus-visible:outline-bleu">
          <Avatar nom={nom} taille={petit ? 30 : 32} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="z-[70] w-[356px] max-w-[calc(100vw-16px)] rounded-[28px] bg-[#e9eef6] p-2 shadow-flottant animate-apparition">
          <p className="py-2 text-center text-sm text-encre-2">{moi.identifiant}</p>
          <div className="flex flex-col items-center gap-2 rounded-3xl bg-surface px-4 py-5">
            <Avatar nom={nom} taille={76} />
            <p className="font-sans text-[22px] text-encre">Bonjour {nom.replace(/\s*\(.*\)$/, "")} !</p>
            <p className="text-sm text-encre-3">{LIBELLES_ROLE[moi.role]}{moi.service ? ` · ${moi.service === "mairie" ? "Mairie" : "Université"}` : ""}</p>
            <Popover.Close asChild>
              <Bouton variante="contour" className="mt-2" onClick={() => naviguer("/compte")}>Gérer mon compte Kaman</Bouton>
            </Popover.Close>
          </div>
          <Popover.Close asChild>
            <button onClick={quitter} className="mt-2 flex h-14 w-full items-center gap-3 rounded-3xl bg-surface px-6 text-sm text-encre hover:bg-surface-2">
              <Icone nom="logout" /> Se déconnecter
            </button>
          </Popover.Close>
          <p className="px-4 py-3 text-center text-xs text-encre-3">Données fictives · Hackathon Privacy et Sécurité 2026</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// --- Navigation ---

function useCompteurs(moi: Moi) {
  const r = moi.role;
  const actif = !moi.structure_suspendue;  // structure suspendue : le serveur refuse ces listes au personnel
  const dossiers = useDossiers((r === "usager" || r === "agent") && actif);
  const demandes = useDemandes(r !== "ssi" && r !== "admin" && actif);
  const signalements = useSignalements(r === "superviseur" && actif);
  const apercu = useApercuSsi(r === "ssi");
  const requetes = useRequetes(r === "superviseur");
  const tutelle = useTutelle(r === "usager");
  const regles = useConfig().data?.regles;
  return useMemo(() => {
    const premier = moi.service && regles ? regles[moi.service]?.statuts[0] : "en attente";
    return {
      dossiers: dossiers.data?.length ?? 0,
      demandes: demandes.data?.filter((d) => d.valideur === "usager" && d.etat === "en attente").length ?? 0,
      a_valider: demandes.data?.filter((d) => d.valideur === "superviseur" && d.etat === "en attente").length ?? 0,
      en_attente: dossiers.data?.filter((d) => d.affecte && d.statut === premier && !d.expire).length ?? 0,
      signalements: signalements.data?.filter((s) => !s.reponse).length ?? 0,
      alertes: apercu.data?.refus_7_jours ?? 0,
      requetes: requetes.data?.filter((q) => q.etat === "ouverte").length ?? 0,
      famille: tutelle.data?.enfants.reduce((n, e) => n + (e.tutelle === "en attente" ? 1 : 0) + e.dossiers.filter((d) => d.accord_parental === "en attente").length, 0) ?? 0,
    };
  }, [dossiers.data, demandes.data, signalements.data, apercu.data, requetes.data, tutelle.data, moi.service, regles]);
}

function Navigation({ moi, replie, mobile }: { moi: Moi; replie: boolean; mobile?: boolean }) {
  const config = useConfig().data;
  const compteurs = useCompteurs(moi);
  const entrees = NAVIGATION[moi.role].filter((e) => e === "-" || !e.demo || config?.demo)
    .filter((e) => !moi.structure_suspendue || (e !== "-" && CHEMINS_SUSPENSION.includes(e.chemin)));
  return (
    <>
      <div className={clsx("pt-2 pb-4", replie ? "px-2" : "pl-2")}>
        <ActionPrincipale moi={moi} replie={replie} />
      </div>
      <ul className="flex flex-col">
        {entrees.map((e, i) => e === "-" ? <li key={i} className={clsx("my-3 border-t border-ligne", replie ? "mx-4" : "mr-4 ml-6")} /> : (
          <li key={e.chemin}><LienNav entree={e} replie={replie} mobile={mobile} compteur={e.compteur ? compteurs[e.compteur] : 0} /></li>
        ))}
      </ul>
      {!replie && <CarteService moi={moi} />}
    </>
  );
}

function LienNav({ entree, replie, compteur, mobile }: { entree: EntreeNav; replie: boolean; compteur: number; mobile?: boolean }) {
  const lien = (
    <NavLink
      to={entree.chemin}
      end={entree.chemin === "/"}
      className={({ isActive }) => clsx(
        "group flex h-8 items-center text-sm transition-colors",
        replie ? "mx-auto size-8 justify-center rounded-full" : clsx("gap-[18px] rounded-r-full pr-4 pl-[26px]", mobile ? "mr-3 h-12" : "mr-4"),
        isActive ? "bg-bleu-clair font-bold text-bleu-encre" : "text-encre hover:bg-encre/6",
      )}
    >
      {({ isActive }) => (
        <>
          <span className="relative grid place-items-center">
            <Icone nom={entree.icone} plein={isActive} />
            {replie && compteur > 0 && <span className="absolute -top-1.5 -right-2 min-w-4 rounded-full bg-rouge px-1 text-center text-[10px] leading-4 font-bold text-white">{compteur}</span>}
          </span>
          {!replie && <span className="flex-1 truncate">{entree.libelle}</span>}
          {!replie && compteur > 0 && <span className={clsx("text-xs tabular-nums", isActive ? "font-bold" : "font-bold text-encre")}>{compteur}</span>}
        </>
      )}
    </NavLink>
  );
  return replie ? <Bulle texte={entree.libelle} cote="right">{lien}</Bulle> : lien;
}

function useActionPrincipale(moi: Moi) {
  const { ouvrirRedaction } = useCoquille();
  const naviguer = useNavigate();
  const dossiers = useDossiers(moi.role === "agent" && !moi.structure_suspendue);
  const regles = useConfig().data?.regles;
  return () => {
    if (moi.role === "usager") return ouvrirRedaction();
    if (moi.role === "agent") {
      const premier = regles && moi.service ? regles[moi.service].statuts[0] : "en attente";
      const suivant = dossiers.data?.filter((d) => d.affecte && d.statut === premier && !d.expire).sort((a, b) => a.cree_le - b.cree_le)[0];
      return naviguer(suivant ? `/dossiers/${suivant.id}` : "/");
    }
    if (moi.role === "superviseur") return naviguer("/validations");
    if (moi.role === "admin") return naviguer("/?nouvelle=1");
    return naviguer("/?verifier=1");
  };
}

function ActionPrincipale({ moi, replie }: { moi: Moi; replie: boolean }) {
  if (moi.structure_suspendue) return null;
  return <BoutonActionPrincipale moi={moi} replie={replie} />;
}

function BoutonActionPrincipale({ moi, replie }: { moi: Moi; replie: boolean }) {
  const action = ACTION_PRINCIPALE[moi.role];
  const faire = useActionPrincipale(moi);
  const bouton = (
    <button
      onClick={faire}
      className={clsx(
        "flex h-14 items-center gap-3 rounded-2xl bg-bleu-pale font-sans text-sm font-medium text-bleu-encre transition-shadow hover:shadow-flottant focus-visible:outline-2 focus-visible:outline-bleu",
        replie ? "w-14 justify-center" : "pr-6 pl-4",
      )}
    >
      <Icone nom={action.icone} taille={24} />
      {!replie && action.libelle}
    </button>
  );
  return replie ? <Bulle texte={action.libelle} cote="right">{bouton}</Bulle> : bouton;
}

function CarteService({ moi }: { moi: Moi }) {
  const config = useConfig().data;
  if (!config) return null;
  const regle = moi.service ? config.regles[moi.service] : null;
  return (
    <div className="mt-auto pt-6 pr-4 pl-6 text-xs leading-5 text-encre-3">
      {regle ? (
        <p><span className="font-medium text-encre-2">{regle.libelle}</span><br />Règle v{regle.version} · {regle.base_juridique.libelle}</p>
      ) : (
        <p>Vos données sont chiffrées dans ce navigateur. Le serveur ne lit que ce que les règles autorisent.</p>
      )}
      <p className="mt-2">Kaman {config.version}{config.demo ? " · démonstration" : ""}</p>
    </div>
  );
}

// --- Outils à droite, bandeau, action flottante ---

function RailOutils({ moi }: { moi: Moi }) {
  const { panneau, setPanneau } = useCoquille();
  const basculer = (p: "assistant" | "protection") => setPanneau(panneau === p ? null : p);
  return (
    <div className="hidden w-14 shrink-0 flex-col items-center gap-3 pt-2 lg:flex">
      {moi.role !== "ssi" && (
        <BoutonIcone icone="auto_awesome" libelle="Assistant Kaman" actif={panneau === "assistant"} onClick={() => basculer("assistant")} />
      )}
      <BoutonIcone icone="encrypted" libelle="Protection en cours" actif={panneau === "protection"} onClick={() => basculer("protection")} />
      <span className="my-1 h-px w-5 bg-ligne" />
      <NavLink to="/journal" tabIndex={-1}><BoutonIcone icone="receipt_long" libelle="Journal" /></NavLink>
    </div>
  );
}

function BandeauSuspension({ moi }: { moi: Moi }) {
  const s = moi.structure_suspendue;
  if (!s) return null;
  return (
    <div role="alert" className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-3 rounded-2xl bg-rouge-pale px-4 py-3 text-sm text-rouge-encre">
      <Icone nom="pause_circle" taille={22} />
      <p className="min-w-0 flex-1">
        <span className="font-medium">Structure suspendue par l'administration Kaman</span> depuis le {dateLongue(s.depuis)} : {s.motif}.
        Plus aucun dossier ne peut être ouvert ni traité. {moi.role === "superviseur" ? "Vous devez encore répondre aux demandes de droits des usagers." : ""}
      </p>
    </div>
  );
}

function BandeauTemporaire({ moi }: { moi: Moi }) {
  const reste = useMinuteur(moi.temporaire_jusqu_au);
  const naviguer = useNavigate();
  if (!moi.temporaire_jusqu_au || reste === null) return null;
  return (
    <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-3 rounded-2xl bg-orange-pale px-4 py-3 text-sm text-orange-encre md:mr-0">
      <Icone nom="timer" taille={22} />
      <p className="min-w-0 flex-1">
        <span className="font-medium">Mot de passe temporaire.</span> Changez-le avant <span className="font-mono tabular-nums">{minuteur(reste)}</span> :
        passé ce délai, votre compte sera suspendu automatiquement.
      </p>
      <Bouton petit onClick={() => naviguer("/compte")}>Changer maintenant</Bouton>
    </div>
  );
}

function ActionFlottante({ moi }: { moi: Moi }) {
  if (moi.structure_suspendue) return null;
  return <BoutonFlottant moi={moi} />;
}

function BoutonFlottant({ moi }: { moi: Moi }) {
  const action = ACTION_PRINCIPALE[moi.role];
  const faire = useActionPrincipale(moi);
  const { redaction } = useCoquille();
  if (redaction.ouverte) return null;
  return (
    <button
      onClick={faire}
      className="fixed right-4 bottom-4 z-30 flex h-14 items-center gap-3 rounded-2xl bg-bleu-pale pr-5 pl-4 font-sans text-sm font-medium text-bleu-encre shadow-flottant md:hidden"
    >
      <Icone nom={action.icone} taille={24} />
      {action.libelle}
    </button>
  );
}


