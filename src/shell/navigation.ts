import type { Role } from "../api/types";

export interface EntreeNav {
  chemin: string;
  icone: string;
  libelle: string;
  compteur?: "dossiers" | "demandes" | "a_valider" | "signalements" | "alertes" | "en_attente" | "requetes" | "famille";
  demo?: boolean;
}

export const NAVIGATION: Record<Role, (EntreeNav | "-")[]> = {
  usager: [
    { chemin: "/", icone: "home", libelle: "Accueil" },
    { chemin: "/dossiers", icone: "folder", libelle: "Mes dossiers" },
    { chemin: "/demandes", icone: "key", libelle: "Demandes d'accès", compteur: "demandes" },
    { chemin: "/journal", icone: "visibility", libelle: "Qui a vu mes données ?" },
    { chemin: "/partages", icone: "group", libelle: "Partages" },
    { chemin: "/signalements", icone: "flag", libelle: "Signalements" },
    { chemin: "/droits", icone: "gavel", libelle: "Mes droits" },
    { chemin: "/famille", icone: "family_restroom", libelle: "Famille", compteur: "famille" },
    "-",
    { chemin: "/transparence", icone: "policy", libelle: "Ce que voit un attaquant", demo: true },
    { chemin: "/compte", icone: "manage_accounts", libelle: "Mon compte" },
    { chemin: "/confidentialite", icone: "cookie", libelle: "Confidentialité" },
  ],
  agent: [
    { chemin: "/", icone: "inbox", libelle: "Dossiers à traiter", compteur: "en_attente" },
    { chemin: "/demandes", icone: "key", libelle: "Mes demandes d'accès" },
    { chemin: "/journal", icone: "history", libelle: "Mon activité" },
    { chemin: "/assistant", icone: "auto_awesome", libelle: "Assistant" },
    "-",
    { chemin: "/transparence", icone: "policy", libelle: "Ce que voit un attaquant", demo: true },
    { chemin: "/compte", icone: "manage_accounts", libelle: "Mon compte" },
  ],
  superviseur: [
    { chemin: "/", icone: "dashboard", libelle: "Vue d'ensemble" },
    { chemin: "/validations", icone: "rule", libelle: "À valider", compteur: "a_valider" },
    { chemin: "/signalements", icone: "flag", libelle: "Signalements", compteur: "signalements" },
    { chemin: "/dossiers", icone: "folder_shared", libelle: "Dossiers du service" },
    { chemin: "/droits", icone: "gavel", libelle: "Demandes de droits", compteur: "requetes" },
    { chemin: "/formulaire", icone: "dynamic_form", libelle: "Formulaire" },
    { chemin: "/equipe", icone: "badge", libelle: "Équipe" },
    { chemin: "/sous-traitance", icone: "hub", libelle: "Sous-traitance" },
    { chemin: "/journal", icone: "receipt_long", libelle: "Journal du service" },
    { chemin: "/assistant", icone: "auto_awesome", libelle: "Assistant" },
    "-",
    { chemin: "/transparence", icone: "policy", libelle: "Ce que voit un attaquant", demo: true },
    { chemin: "/compte", icone: "manage_accounts", libelle: "Mon compte" },
  ],
  ssi: [
    { chemin: "/", icone: "shield", libelle: "Sécurité", compteur: "alertes" },
    { chemin: "/comptes", icone: "group", libelle: "Comptes" },
    { chemin: "/journal", icone: "receipt_long", libelle: "Journal global" },
    "-",
    { chemin: "/transparence", icone: "policy", libelle: "Ce que voit un attaquant", demo: true },
    { chemin: "/compte", icone: "manage_accounts", libelle: "Mon compte" },
  ],
  admin: [
    { chemin: "/", icone: "domain", libelle: "Structures affiliées" },
    { chemin: "/sante", icone: "monitor_heart", libelle: "Santé de la plateforme" },
    { chemin: "/journal", icone: "receipt_long", libelle: "Journal" },
    "-",
    { chemin: "/confidentialite", icone: "cookie", libelle: "Confidentialité" },
    { chemin: "/compte", icone: "manage_accounts", libelle: "Mon compte" },
  ],
};

/** Ce qui reste ouvert au personnel d'une structure suspendue : répondre aux droits des usagers. */
export const CHEMINS_SUSPENSION = ["/droits", "/confidentialite"];

export const LIBELLES_ROLE: Record<string, string> = {
  usager: "Usager", agent: "Agent", superviseur: "Superviseur", ssi: "Administrateur sécurité", admin: "Administration Kaman",
  agent_ia: "Agent IA", systeme: "Système",
};

export const ACTION_PRINCIPALE: Record<Role, { icone: string; libelle: string }> = {
  usager: { icone: "edit", libelle: "Nouvelle demande" },
  agent: { icone: "play_arrow", libelle: "Traiter le suivant" },
  superviseur: { icone: "rule", libelle: "Valider les accès" },
  ssi: { icone: "verified_user", libelle: "Vérifier l'intégrité" },
  admin: { icone: "add_business", libelle: "Affilier une structure" },
};
