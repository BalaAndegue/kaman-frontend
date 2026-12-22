// Connexion et création de compte, au format des pages de connexion Google.
import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent, type ReactNode } from "react";
import { envoyer } from "../api/client";
import { CLES, useConfig } from "../api/hooks";
import type { CompteDemo } from "../api/types";
import { LIBELLES_ROLE } from "../shell/navigation";
import { Avatar, Bouton, Icone } from "../ui/base";
import { Case, TexteChamp } from "../ui/champ";
import { Logo } from "../ui/logo";
import { Dialogue } from "../ui/surfaces";
import { TexteConfidentialite } from "./famille";
import { Tissu, graine } from "../ui/tissu";

const RECITS: Record<string, string> = {
  amina: "Deux dossiers. Une tentative bloquée, une demande d'accès qui attend sa réponse.",
  joseph: "Amina lui a ouvert le motif de son dossier pour 7 jours.",
  paul: "Agent de la mairie : il ne voit que le minimum, et seulement ses dossiers.",
  claire: "Agente de la mairie : une demande d'accès attend la validation de Sophie.",
  sophie: "Superviseure de la mairie : validations, signalements, statistiques.",
  daniel: "Agent de l'université : il attend l'accord d'Amina pour voir son nom.",
  esther: "Superviseure de l'université.",
  ines: "Administratrice sécurité : comptes, alertes, intégrité. Jamais le contenu.",
  lina: "15 ans, fille d'Amina : son dossier au lycée attend l'accord de sa mère.",
  marc: "Agent du lycée : il n'ouvre rien tant que le parent n'a pas donné son accord.",
  rose: "Superviseure du lycée : elle publie et fait évoluer le formulaire du lycée.",
  kaman: "Administration Kaman : affilie les structures, ne voit aucune donnée.",
};

function Cadre({ titre, sous, children, gauche, onConfidentialite }: { titre: string; sous: ReactNode; children: ReactNode; gauche?: ReactNode; onConfidentialite: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#f0f4f9]">
      <main className="flex flex-1 items-center justify-center p-0 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
          className="grid w-full max-w-[1040px] gap-x-10 gap-y-6 bg-surface p-6 sm:rounded-[28px] sm:p-9 md:grid-cols-2"
        >
          <div>
            <Logo taille={48} />
            <h1 className="mt-6 font-sans text-[36px] leading-[44px] text-encre">{titre}</h1>
            <p className="mt-4 text-base text-encre">{sous}</p>
            {gauche}
          </div>
          <div className="min-w-0">{children}</div>
        </motion.div>
      </main>
      <footer className="flex flex-wrap justify-between gap-2 px-6 py-4 text-xs text-encre-2 sm:mx-auto sm:w-full sm:max-w-[1040px] sm:px-0">
        <span>Français (France)</span>
        <span className="flex gap-6"><button type="button" onClick={onConfidentialite} className="hover:underline">Confidentialité et cookies</button><span>Hackathon Privacy et Sécurité 2026</span><span>Données fictives</span><span>Équipe Kaman</span></span>
      </footer>
    </div>
  );
}

export function Connexion() {
  const config = useConfig().data;
  const client = useQueryClient();
  const [mode, setMode] = useState<"connexion" | "inscription">("connexion");
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [mineur, setMineur] = useState(false);
  const [tuteur, setTuteur] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [confidentialite, setConfidentialite] = useState(false);
  const [encours, setEncours] = useState<string | null>(null);

  const entrer = async (id: string, mdp: string) => {
    setErreur(null);
    setEncours(id || "formulaire");
    try {
      await envoyer("/connexion", { identifiant: id, mot_de_passe: mdp });
      await client.invalidateQueries({ queryKey: CLES.moi });
    } catch (e) {
      setErreur((e as Error).message);
      setEncours(null);
    }
  };

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === "inscription") {
      if (motDePasse !== confirmation) return setErreur("Les deux mots de passe ne correspondent pas");
      setEncours("formulaire");
      try {
        await envoyer("/inscription", { identifiant: identifiant.trim().toLowerCase(), mot_de_passe: motDePasse, mineur, tuteur: mineur ? tuteur.trim().toLowerCase() : null });
      } catch (err) {
        setEncours(null);
        return setErreur((err as Error).message);
      }
    }
    await entrer(identifiant.trim().toLowerCase(), motDePasse);
  };

  const comptes = config?.comptes_demo ?? [];
  return (<>
    <Cadre onConfidentialite={() => setConfidentialite(true)}
      titre={mode === "connexion" ? "Connexion" : "Créer un compte"}
      sous={mode === "connexion" ? <>Utilisez votre compte Kaman.<br />Vos données restent les vôtres.</> : "Un identifiant, un mot de passe. Rien d'autre : nous ne demandons que le nécessaire."}
      gauche={
        <div className="mt-8 hidden md:block">
          <Tissu octets={graine("mes données restent les miennes", 96)} cote={26} className="h-[104px] rounded-2xl" titre="Étoffe ndop : le chiffré tel que le voit le serveur" />
          <p className="mt-3 text-sm leading-6 text-encre-3">
            Chaque valeur est chiffrée dans votre navigateur avant de partir. Le service reçoit ce dont il a besoin ;
            vous voyez qui l'a consulté.
          </p>
        </div>
      }
    >
      <form onSubmit={soumettre} className="space-y-5 md:pt-24">
        <TexteChamp libelle="Identifiant" value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} autoComplete="username" autoCapitalize="none" required />
        <TexteChamp libelle="Mot de passe" type="password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
          autoComplete={mode === "connexion" ? "current-password" : "new-password"} required minLength={mode === "inscription" ? 12 : undefined}
          aide={mode === "inscription" ? "12 caractères au moins. Une phrase est plus facile à retenir." : undefined} />
        {mode === "inscription" && (
          <>
            <TexteChamp libelle="Confirmer le mot de passe" type="password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" required />
            <Case coche={mineur} onChange={setMineur} aide="La loi n° 2024/017 (art. 9) exige l'accord d'un parent ou du représentant légal.">J'ai moins de 18 ans</Case>
            {mineur && <TexteChamp libelle="Identifiant Kaman de mon parent" value={tuteur} onChange={(e) => setTuteur(e.target.value)} icone="family_restroom" autoCapitalize="none" required
              aide="Il recevra une demande de rattachement et devra l'accepter." />}
          </>
        )}
        <AnimatePresence>
          {erreur && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
              role="alert" className="flex items-center gap-2 text-sm text-rouge">
              <Icone nom="error" taille={18} /> {erreur}
            </motion.p>
          )}
        </AnimatePresence>
        <div className="flex items-center justify-between gap-3 pt-4">
          <Bouton type="button" variante="texte" onClick={() => { setMode(mode === "connexion" ? "inscription" : "connexion"); setErreur(null); }}>
            {mode === "connexion" ? "Créer un compte" : "J'ai déjà un compte"}
          </Bouton>
          <Bouton type="submit" chargement={encours === "formulaire"}>{mode === "connexion" ? "Suivant" : "Créer et entrer"}</Bouton>
        </div>
      </form>

      {mode === "connexion" && comptes.length > 0 && (
        <div className="mt-10">
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-encre-2">
            <Icone nom="theater_comedy" taille={18} /> Choisir un compte de démonstration
          </p>
          <ul className="overflow-hidden rounded-2xl border border-ligne">
            {comptes.map((c) => (
              <li key={c.identifiant} className="border-b border-ligne last:border-0">
                <CompteDemoBouton compte={c} encours={encours === c.identifiant} onClick={() => entrer(c.identifiant, config!.mot_de_passe_demo!)} />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-encre-3">Mot de passe commun : <span className="font-mono">{config?.mot_de_passe_demo}</span>. Toutes les données sont fictives.</p>
        </div>
      )}
    </Cadre>
    <Dialogue ouvert={confidentialite} onFermer={() => setConfidentialite(false)} titre="Confidentialité et cookies" icone="cookie" large
      actions={<Bouton onClick={() => setConfidentialite(false)}>J'ai compris</Bouton>}>
      <TexteConfidentialite />
    </Dialogue>
  </>);
}

function CompteDemoBouton({ compte, onClick, encours }: { compte: CompteDemo; onClick: () => void; encours: boolean }) {
  const nom = compte.nom?.replace(/\s*\(.*\)$/, "") ?? compte.identifiant[0].toUpperCase() + compte.identifiant.slice(1);
  const role = compte.role === "usager" ? "Usager" : `${LIBELLES_ROLE[compte.role]}${compte.service ? ` · ${({ mairie: "Mairie", universite: "Université", lycee: "Lycée" } as Record<string, string>)[compte.service] ?? compte.service}` : ""}`;
  return (
    <button onClick={onClick} disabled={encours} className={clsx("flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-encre/5", encours && "opacity-60")}>
      <Avatar nom={nom} taille={34} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-encre">{nom} <span className="font-normal text-encre-3">· {role}</span></span>
        <span className="block truncate text-xs text-encre-3">{RECITS[compte.identifiant]}</span>
      </span>
      <Icone nom={encours ? "progress_activity" : "chevron_right"} className={clsx("text-encre-3", encours && "animate-spin")} />
    </button>
  );
}
