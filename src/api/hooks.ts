// Données de l'API, mises en cache et rafraîchies (TanStack Query).
import { useMutation, useQuery, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { chiffrer, dechiffrer, maClePublique, type ValeurChiffree } from "../crypto/champs";
import { useAnnonce } from "../ui/surfaces";
import { ErreurApi, envoyer, obtenir } from "./client";
import type {
  FicheStructure, Formulaire, Membre, Requete, Sante, Structure, Tutelle,
  ApercuSsi, CompteSsi, Config, Contenu, Provenance, Demande, Dossier, Journal, Moi, Partage, ReponseIa, Signalement, SousTraitance,
} from "./types";

export const CLES = {
  config: ["config"],
  moi: ["moi"],
  dossiers: ["dossiers"],
  journal: ["journal"],
  demandes: ["demandes"],
  partages: ["partages"],
  signalements: ["signalements"],
  comptes: ["ssi", "comptes"],
  apercuSsi: ["ssi", "apercu"],
  soustraitance: ["sous-traitance"],
  contenu: (id: string, finalite = "") => ["contenu", id, finalite],
  requetes: ["requetes"],
  tutelle: ["tutelle"],
  formulaire: ["formulaire"],
  equipe: ["equipe"],
  structures: ["structures"],
  fiche: (service: string) => ["structures", service],
  sante: ["sante"],
} as const;

const minute = 60_000;

export const useConfig = () =>
  useQuery({ queryKey: CLES.config, queryFn: () => obtenir<Config>("/config"), staleTime: Infinity });

/** Personne connectée. Une session absente ou expirée est une erreur 401 pour le reste de l'interface. */
async function session(): Promise<Moi> {
  const r = await obtenir<{ moi: Moi | null; raison?: string }>("/session");
  if (!r.moi) throw new ErreurApi(401, r.raison ?? "Connexion requise");
  return r.moi;
}

export const useMoi = () =>
  useQuery({
    queryKey: CLES.moi,
    queryFn: session,
    staleTime: 5 * minute,
    retry: (n, e) => !(e instanceof ErreurApi && e.statut < 500) && n < 2,
  });

export const useDossiers = (actif = true) =>
  useQuery({ queryKey: CLES.dossiers, queryFn: () => obtenir<Dossier[]>("/dossiers"), enabled: actif, refetchInterval: minute });

export const useJournal = (actif = true) =>
  useQuery({ queryKey: CLES.journal, queryFn: () => obtenir<Journal>("/journal"), enabled: actif, refetchInterval: minute });

export const useDemandes = (actif = true) =>
  useQuery({ queryKey: CLES.demandes, queryFn: () => obtenir<Demande[]>("/exceptions"), enabled: actif, refetchInterval: 20_000 });

export const usePartages = (actif = true) =>
  useQuery({ queryKey: CLES.partages, queryFn: () => obtenir<{ donnes: Partage[]; recus: Partage[] }>("/partages"), enabled: actif });

export const useSignalements = (actif = true) =>
  useQuery({ queryKey: CLES.signalements, queryFn: () => obtenir<Signalement[]>("/signalements"), enabled: actif, refetchInterval: minute });

export const useComptes = (actif = true) =>
  useQuery({ queryKey: CLES.comptes, queryFn: () => obtenir<CompteSsi[]>("/ssi/comptes"), enabled: actif });

export const useApercuSsi = (actif = true) =>
  useQuery({ queryKey: CLES.apercuSsi, queryFn: () => obtenir<ApercuSsi>("/ssi/apercu"), enabled: actif, refetchInterval: minute });

export const useSousTraitance = (actif = true) =>
  useQuery({ queryKey: CLES.soustraitance, queryFn: () => obtenir<SousTraitance>("/sous-traitance"), enabled: actif });

export const useRequetes = (actif = true) =>
  useQuery({ queryKey: CLES.requetes, queryFn: () => obtenir<Requete[]>("/requetes"), enabled: actif, refetchInterval: minute });

export const useTutelle = (actif = true) =>
  useQuery({ queryKey: CLES.tutelle, queryFn: () => obtenir<Tutelle>("/tutelle"), enabled: actif, refetchInterval: minute });

export const useFormulaire = (actif = true) =>
  useQuery({ queryKey: CLES.formulaire, queryFn: () => obtenir<Formulaire>("/formulaire"), enabled: actif });

export const useEquipe = (actif = true) =>
  useQuery({ queryKey: CLES.equipe, queryFn: () => obtenir<Membre[]>("/equipe"), enabled: actif });

export const useFicheStructure = (service: string) =>
  useQuery({ queryKey: CLES.fiche(service), queryFn: () => obtenir<FicheStructure>(`/admin/structures/${service}`) });

export const useSante = () =>
  useQuery({ queryKey: CLES.sante, queryFn: () => obtenir<Sante>("/admin/sante"), refetchInterval: 30_000 });

export const useStructures = (actif = true) =>
  useQuery({ queryKey: CLES.structures, queryFn: () => obtenir<Structure[]>("/admin/structures"), enabled: actif });

/** Lecture d'un dossier : le coffre re-scelle les clés pour cet onglet, qui déchiffre lui-même. */
export async function lireDossier(id: string, finalite = ""): Promise<Contenu> {
  const r = await envoyer<{ champs: Record<string, ValeurChiffree & Partial<Provenance>>; secondes: number | null }>(
    `/dossiers/${id}/lecture`, { finalite, cle_publique: await maClePublique() });
  const valeurs: Record<string, string> = {};
  await Promise.all(Object.entries(r.champs).map(async ([champ, v]) => { valeurs[champ] = await dechiffrer(id, champ, v); }));
  const provenances = Object.fromEntries(Object.entries(r.champs).map(([k, v]) => [k, { origine: v.origine ?? "usager", modifie_le: v.modifie_le ?? null }]));
  return { valeurs, secondes: r.secondes, chiffres: Object.values(r.champs).map((v) => v.chiffre), provenances };
}

/** Contenu déchiffré, gardé en mémoire de l'onglet seulement (jamais dans le stockage du navigateur). */
export const useContenu = (id: string | undefined, finalite = "", actif = true) =>
  useQuery({
    queryKey: CLES.contenu(id ?? "", finalite),
    queryFn: () => lireDossier(id!, finalite),
    enabled: !!id && actif,
    staleTime: Infinity,
    gcTime: 30 * minute,
    retry: false,
  });

export async function chiffrerChamps(cleCoffre: string, dossier: string, valeurs: Record<string, string>) {
  const r: Record<string, ValeurChiffree> = {};
  for (const [champ, v] of Object.entries(valeurs)) r[champ] = await chiffrer(cleCoffre, dossier, champ, v);
  return r;
}

/** Action vers l'API : annonce le succès ou l'erreur, puis rafraîchit les données concernées. */
export function useAction<A, R = unknown>(
  faire: (arg: A) => Promise<R>,
  { invalider = [], succes }: { invalider?: QueryKey[]; succes?: string | ((r: R, a: A) => string | null) } = {},
) {
  const client = useQueryClient();
  const { annoncer } = useAnnonce();
  return useMutation<R, Error, A>({
    mutationFn: faire,
    onSuccess: async (r, a) => {
      await Promise.all(invalider.map((cle) => client.invalidateQueries({ queryKey: cle })));
      const texte = typeof succes === "function" ? succes(r, a) : succes;
      if (texte) annoncer(texte);
    },
    onError: (e) => {
      if (e instanceof ErreurApi && e.statut === 401) client.invalidateQueries({ queryKey: CLES.moi });
      annoncer(e.message, { ton: "erreur" });
    },
  });
}

/** Après une déconnexion : on oublie tout ce que l'onglet a déchiffré, puis on revérifie la session. */
export async function oublierSession(client: QueryClient) {
  await client.cancelQueries();
  // D'abord la session : sans personne connectée, la coquille et ses pages se démontent.
  await client.resetQueries({ queryKey: CLES.moi });
  // Puis tout ce que l'onglet avait chargé ou déchiffré.
  client.removeQueries({ predicate: (q) => q.queryKey[0] !== "config" && q.queryKey[0] !== "moi" });
}

export const demanderIa = (chemin: string, corps?: unknown) => envoyer<ReponseIa>(`/ia/${chemin}`, corps);
