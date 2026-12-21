export type Role = "usager" | "agent" | "superviseur" | "ssi";

export interface Champ { libelle: string; choix?: string[] }

export interface Finalite {
  libelle: string;
  champs: string[];
  exceptionnel: boolean;
  validation: "superviseur" | "usager" | null;
}

export interface Regle {
  service: string;
  version: string;
  libelle: string;
  responsable: string;
  base_juridique: { type: string; libelle: string; reference: string };
  conservation_jours: number;
  champs: Record<string, Champ>;
  finalites: Record<string, Finalite>;
  statuts: string[];
  sous_traitance: { destinataire: string; finalite: string; champs: string[]; seuil: number };
  partage_max_jours: number;
}

export interface CompteDemo { identifiant: string; role: Role; service: string | null; nom: string | null }

export interface Config {
  version: string;
  demo: boolean;
  hebergement: "local" | "vercel";
  cle_coffre: string;
  regles: Record<string, Regle>;
  duree_exception: number;
  durees_consentement: number[];
  motifs_signalement: string[];
  reponses_signalement: string[];
  mot_de_passe_demo: string | null;
  comptes_demo: CompteDemo[];
  ia: boolean;
  soustraitant: string | null;
}

export interface Moi {
  identifiant: string;
  role: Role;
  service: string | null;
  nom: string | null;
  temporaire_jusqu_au: number | null;
  doit_changer: boolean;
  compte_demo: boolean;
}

export interface DemandeResumee { finalite: string; etat: EtatDemande; expire_le: number | null; valideur: string }

export interface Dossier {
  id: string;
  service: string;
  pseudonyme: string;
  statut: string;
  cree_le: number;
  expire_le: number;
  consentement: boolean;
  affecte: boolean;
  expire: boolean;
  lectures: number;
  tentatives: number;
  activite: number | null;
  demandes: DemandeResumee[];
}

export type EtatDemande = "en attente" | "acceptée" | "rejetée" | "révoquée" | "expirée";

export interface Demande {
  id: number;
  dossier_id: string;
  service: string;
  agent_id: number;
  agent: string;
  pseudonyme: string;
  finalite: string;
  finalite_libelle: string;
  champs: string[];
  justification: string;
  etat: EtatDemande;
  en_cours: boolean;
  demande_le: number;
  expire_le: number | null;
  decide_le: number | null;
  valideur: "superviseur" | "usager";
}

export interface LigneJournal {
  id: number;
  date: number;
  acteur: string;
  role: string;
  action: string;
  dossier_id: string | null;
  service: string | null;
  pseudonyme: string | null;
  champs: string;
  finalite: string;
  decision: "autorisé" | "refusé";
  motif: string;
  regle_version: string;
  vous: boolean;
}

export interface Integrite { integre: boolean; entrees: number; rupture: number | null }

export interface Journal { integrite: Integrite; total: number; entrees: LigneJournal[] }

export interface Partage {
  id: number;
  dossier_id: string;
  service: string;
  statut: string;
  proprietaire: string;
  beneficiaire: string;
  expire_le: number;
  modifier: boolean;
  champs: string[];
}

export interface Signalement {
  id: number;
  journal_id: number;
  dossier_id: string;
  service: string;
  motif: string;
  reponse: string | null;
  cree_le: number;
  repondu_le: number | null;
  acteur: string;
  date: number;
  action: string;
  decision: string;
  pseudonyme: string;
}

export interface Tableau { effectifs: Record<string, number>; categories_retirees: boolean }
export interface Lot { service: string; finalite: string; seuil: number; arrondi: number; tableaux: Record<string, Tableau> }

export interface SousTraitance {
  lot: Lot;
  protection: string | null;
  envois: { envoye_le: number; protection: string; empreinte: string }[];
}

export interface CompteSsi {
  id: number;
  identifiant: string;
  role: Role;
  service: string | null;
  nom: string | null;
  etat: "actif" | "suspendu";
  temporaire_jusqu_au: number | null;
  cree_le: number;
  derniere_connexion: number | null;
}

export interface ApercuSsi {
  integrite: Integrite;
  comptes: { role: Role; etat: string; n: number }[];
  signalements: { ouverts: number; total: number };
  temporaires: number;
  refus_7_jours: number;
  alertes: LigneJournal[];
}

export interface ReponseIa { texte: string; redacteur: string; masques?: string[]; signaux?: string[]; [cle: string]: unknown }

export interface Contenu { valeurs: Record<string, string>; secondes: number | null; chiffres: string[] }
