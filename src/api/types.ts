export type Role = "usager" | "agent" | "superviseur" | "ssi" | "admin";

export type TypeChamp = "texte" | "texte_long" | "nombre" | "date" | "email" | "telephone" | "choix" | "oui_non";

export interface Champ {
  libelle: string;
  type: TypeChamp;
  requis: boolean;
  choix?: string[];
  aide?: string;
  section?: string;
  exemple?: string;
  /** Membrane du champ : « elevee » pour un identifiant ou une donnée sensible (jamais vers le sous-traitant). */
  sensibilite?: "normale" | "elevee";
}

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
  description?: string;
  categorie?: string;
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
  types_requete: Record<string, string>;
  delai_requete_jours: number;
  suspendues: Record<string, string>;
}

export interface Moi {
  identifiant: string;
  role: Role;
  service: string | null;
  nom: string | null;
  temporaire_jusqu_au: number | null;
  doit_changer: boolean;
  compte_demo: boolean;
  mineur: boolean;
  tutelle: string | null;
  tuteur: string | null;
  enfants: string[];
  structure_suspendue: { motif: string; depuis: number } | null;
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
  accord_parental: "en attente" | "accordé" | "refusé" | null;
  titulaire: string | null;
}

export interface Requete {
  id: number;
  service: string;
  pseudonyme: string;
  type: string;
  precision: string;
  etat: "ouverte" | "traitée" | "refusée";
  cree_le: number;
  echeance: number;
  reponse: string | null;
  repondu_le: number | null;
}

export interface Tutelle {
  mineur: boolean;
  parent: string | null;
  etat: string | null;
  enfants: { id: number; identifiant: string; tutelle: string; cree_le: number;
    dossiers: { id: string; service: string; statut: string; cree_le: number; accord_parental: string | null }[] }[];
}

export interface Formulaire {
  actuel: Regle;
  historique: { version: string; publie_le: number; publie_par: string }[];
  dossiers_par_version: { version: string; n: number }[];
}

export interface Membre { id: number; identifiant: string; nom: string | null; role: Role; etat: string; derniere_connexion: number | null; en_attente: number; dossiers: number }

export interface Structure {
  service: string; libelle: string; responsable: string; categorie: string; description: string; version: string; versions: number;
  champs: number; base_juridique: string; dossiers: number; agents: number; superviseurs: string | null;
  suspension: Suspension | null;
}

export interface Suspension { motif: string; depuis: number; par: string }

export interface FicheStructure {
  service: string; libelle: string; responsable: string; categorie: string; description: string; version: string; base_juridique: string;
  finalites: { id: string; libelle: string; champs: number; exceptionnel: boolean }[];
  champs: number; sensibles: number; conservation_jours: number | null; sous_traitance: string[];
  versions: { version: string; publie_le: number; publie_par: string }[];
  equipe: { identifiant: string; nom: string | null; role: Role; etat: string; derniere_connexion: number | null }[];
  statuts: { statut: string; n: number }[];
  requetes: { ouvertes: number; en_retard: number; traitees: number };
  signalements: { ouverts: number; total: number };
  activite: { actes_7_jours: number; refus_7_jours: number; dernier: number | null };
  lots: { envoye_le: number; protection: string }[];
  suspension: Suspension | null;
}

export interface Sante {
  integrite: { integre: boolean; entrees: number; rupture: number | null };
  journal: number; actes_24_h: number; refus_24_h: number;
  comptes: { role: Role; etat: string; n: number }[];
  dossiers: number; structures: number; suspendues: number;
  requetes: { ouvertes: number; en_retard: number };
  signalements: { ouverts: number };
  accords_parentaux_en_attente: number;
  lots: { service: string; envoye_le: number; protection: string }[];
  soustraitant: string | null; ia: boolean; hebergement: string; version: string;
}

export interface CompteCree { identifiant: string; mot_de_passe: string; jusqu_au: number }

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

export interface Provenance { origine: string; modifie_le: number | null }
export interface Contenu { valeurs: Record<string, string>; secondes: number | null; chiffres: string[]; provenances: Record<string, Provenance> }
