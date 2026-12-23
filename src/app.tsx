import * as Infobulle from "@radix-ui/react-tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Suspense, lazy, type ComponentType, type ReactElement } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router";
import { ErreurApi } from "./api/client";
import { useConfig, useMoi } from "./api/hooks";
import type { Role } from "./api/types";
import { Connexion } from "./pages/connexion";
import { Coquille } from "./shell/coquille";
import { FournisseurCoquille } from "./shell/contextes";
import { Bouton, Vide } from "./ui/base";
import { Garde } from "./ui/garde";
import { Logo } from "./ui/logo";
import { FournisseurAnnonces } from "./ui/surfaces";

const client = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      retry: (n, e) => !(e instanceof ErreurApi && e.statut >= 400 && e.statut < 500) && n < 2,
    },
  },
});

// Chaque espace se charge à la demande : l'usager ne télécharge pas le code du superviseur.
const charger = <M,>(module: () => Promise<M>, nom: keyof M) =>
  lazy(async () => ({ default: (await module())[nom] as ComponentType }));
const usager = () => import("./pages/usager");
const agent = () => import("./pages/agent");
const superviseur = () => import("./pages/superviseur");
const general = () => import("./pages/general");
const ssi = () => import("./pages/ssi");
const AccueilUsager = charger(usager, "AccueilUsager"), MesDossiers = charger(usager, "MesDossiers");
const DemandesUsager = charger(usager, "DemandesUsager"), Partages = charger(usager, "Partages");
const SignalementsUsager = charger(usager, "SignalementsUsager");
const DossierUsager = charger(() => import("./pages/dossier"), "DossierUsager");
const BoiteAgent = charger(agent, "BoiteAgent"), DossierAgent = charger(agent, "DossierAgent"), DemandesAgent = charger(agent, "DemandesAgent");
const VueEnsemble = charger(superviseur, "VueEnsemble"), Validations = charger(superviseur, "Validations");
const SignalementsSuperviseur = charger(superviseur, "SignalementsSuperviseur"), DossiersService = charger(superviseur, "DossiersService");
const SousTraitance = charger(superviseur, "SousTraitance");
const Journal = charger(general, "Journal"), Transparence = charger(general, "Transparence"), Compte = charger(general, "Compte");
const PageAssistant = charger(general, "PageAssistant"), Introuvable = charger(general, "Introuvable");
const Securite = charger(ssi, "Securite"), Comptes = charger(ssi, "Comptes");
const structure = () => import("./pages/structure");
const famille = () => import("./pages/famille");
const EditeurFormulaire = charger(structure, "EditeurFormulaire"), Equipe = charger(structure, "Equipe");
const DroitsStructure = charger(structure, "DroitsStructure"), Structures = charger(structure, "Structures");
const administration = () => import("./pages/administration");
const FicheStructure = charger(administration, "FicheStructure"), SantePlateforme = charger(administration, "SantePlateforme");
const Famille = charger(famille, "Famille"), MesDroits = charger(famille, "MesDroits"), Confidentialite = charger(famille, "Confidentialite");

function AttentePage() {
  return (
    <div className="space-y-3 p-4" aria-busy>
      <div className="h-8 w-72 animate-pulse rounded-lg bg-encre/8" />
      <div className="h-48 animate-pulse rounded-2xl bg-encre/6" />
    </div>
  );
}

const COMMUNES: Record<string, ReactElement> = {
  "/journal": <Journal />,
  "/transparence": <Transparence />,
  "/compte": <Compte />,
  "/assistant": <PageAssistant />,
  "/confidentialite": <Confidentialite />,
};

const ROUTES: Record<Role, Record<string, ReactElement>> = {
  usager: {
    "/": <AccueilUsager />, "/dossiers": <MesDossiers />, "/dossiers/:id": <DossierUsager />, "/demandes": <DemandesUsager />,
    "/partages": <Partages />, "/signalements": <SignalementsUsager />, "/droits": <MesDroits />, "/famille": <Famille />,
  },
  agent: { "/": <BoiteAgent />, "/dossiers/:id": <DossierAgent />, "/demandes": <DemandesAgent /> },
  superviseur: {
    "/": <VueEnsemble />, "/validations": <Validations />, "/signalements": <SignalementsSuperviseur />, "/dossiers": <DossiersService />,
    "/dossiers/:id": <DossierAgent />, "/sous-traitance": <SousTraitance />,
    "/formulaire": <EditeurFormulaire />, "/equipe": <Equipe />, "/droits": <DroitsStructure />,
  },
  ssi: { "/": <Securite />, "/comptes": <Comptes /> },
  admin: { "/": <Structures />, "/structures/:service": <FicheStructure />, "/sante": <SantePlateforme /> },
};

function StructureSuspendue() {
  return <Vide icone="pause_circle" titre="Votre structure est suspendue" texte="Aucun dossier ne peut être ouvert ni traité tant que l'administration Kaman ne l'a pas réactivée." />;
}

function EcranChargement() {
  return (
    <div className="grid h-dvh place-items-center bg-surface">
      <div className="flex flex-col items-center gap-8">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4 }}><Logo taille={72} /></motion.div>
        <div className="h-1 w-48 overflow-hidden rounded-full bg-bleu-fond">
          <motion.div className="h-full w-1/3 rounded-full bg-bleu" animate={{ x: ["-100%", "300%"] }} transition={{ repeat: Infinity, duration: 1.1, ease: "easeInOut" }} />
        </div>
      </div>
    </div>
  );
}

function ErreurServeur({ message }: { message: string }) {
  return (
    <div className="grid h-dvh place-items-center bg-fond p-6 text-center">
      <div className="max-w-md">
        <Logo taille={56} />
        <h1 className="mt-6 font-sans text-2xl text-encre">Le serveur ne répond pas</h1>
        <p className="mt-2 text-sm text-encre-3">{message}</p>
        <Bouton className="mt-6" icone="refresh" onClick={() => location.reload()}>Réessayer</Bouton>
      </div>
    </div>
  );
}

function Application() {
  const config = useConfig();
  const moi = useMoi();
  if (config.isPending || moi.isPending) return <EcranChargement />;
  if (config.isError) return <ErreurServeur message={config.error.message} />;
  if (moi.isError) {
    if (moi.error instanceof ErreurApi && moi.error.statut >= 500) return <ErreurServeur message={moi.error.message} />;
    return <Connexion />;
  }
  const routes = moi.data.structure_suspendue
    ? { "/confidentialite": <Confidentialite />, ...(moi.data.role === "superviseur" ? { "/": <DroitsStructure />, "/droits": <DroitsStructure /> } : { "/": <StructureSuspendue /> }) }
    : { ...COMMUNES, ...ROUTES[moi.data.role] };
  return (
    <FournisseurCoquille>
      <Coquille>
        <GardeDePage>
          <Suspense fallback={<AttentePage />}>
          <Routes>
            {Object.entries(routes).map(([chemin, element]) => <Route key={chemin} path={chemin} element={element} />)}
            <Route path="*" element={<Introuvable />} />
          </Routes>
          </Suspense>
        </GardeDePage>
      </Coquille>
    </FournisseurCoquille>
  );
}

function GardeDePage({ children }: { children: React.ReactNode }) {
  const lieu = useLocation();
  return <Garde cle={lieu.pathname}>{children}</Garde>;
}

export function Racine() {
  return (
    <QueryClientProvider client={client}>
      <Infobulle.Provider>
        <FournisseurAnnonces>
          <BrowserRouter>
            <Application />
          </BrowserRouter>
        </FournisseurAnnonces>
      </Infobulle.Provider>
    </QueryClientProvider>
  );
}
