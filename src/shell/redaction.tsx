// Fenêtre « Nouvelle demande », comme une fenêtre de rédaction : en bas à droite, réductible, plein écran.
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { envoyer } from "../api/client";
import { CLES, chiffrerChamps, useAction, useConfig, useMoi } from "../api/hooks";
import type { Regle } from "../api/types";
import { apercu } from "../crypto/champs";
import { Bouton, BoutonIcone, Encadre, Icone, Puce } from "../ui/base";
import { Case, TexteChamp } from "../ui/champ";
import { ChampSaisie, TitreSection, erreurChamp, sections } from "../ui/formulaire";
import { Tissu, graine } from "../ui/tissu";
import { useCoquille } from "./contextes";

/** Pour chaque champ : qui le voit, et à quelle condition. */
export function visibilite(regle: Regle, champ: string): { texte: string; ton: "vert" | "orange" | "bleu" } {
  const f = Object.values(regle.finalites).filter((x) => x.champs.includes(champ));
  const courant = f.find((x) => !x.exceptionnel);
  if (courant) return { texte: `Vu par l'agent chargé du dossier : ${courant.libelle.toLowerCase()}`, ton: "bleu" };
  const exc = f.find((x) => x.exceptionnel);
  if (exc?.validation === "usager") return { texte: "Fermé : ouvert seulement si vous l'acceptez, pour quelques minutes", ton: "vert" };
  if (exc) return { texte: "Fermé : ouvert seulement après validation par une seconde personne", ton: "vert" };
  return { texte: "Vu par vous seul", ton: "vert" };
}

export function iconeStructure(service: string): string {
  return { mairie: "account_balance", universite: "school", lycee: "backpack", clinique: "local_hospital" }[service] ?? "domain";
}

export function nomCourt(r: Regle): string {
  return r.libelle.split(/\s*[(:]/)[0].trim();
}

export function FenetreRedaction() {
  const { redaction, fermerRedaction } = useCoquille();
  const config = useConfig().data;
  const [reduite, setReduite] = useState(false);
  const [plein, setPlein] = useState(false);
  const [service, setService] = useState("mairie");
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [consentement, setConsentement] = useState(false);
  const [libre, setLibre] = useState<{ nom: string; valeur: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [octets, setOctets] = useState<Uint8Array>(() => graine("kaman"));
  const naviguer = useNavigate();

  useEffect(() => {
    if (redaction.ouverte) {
      setReduite(false);
      if (redaction.service) setService(redaction.service);
    }
  }, [redaction]);

  const regle = config?.regles[service];
  const champs = useMemo(() => (regle ? Object.entries(regle.champs) : []), [regle]);
  const texte = Object.values(valeurs).join("|");
  useEffect(() => {
    let actif = true;
    if (texte) apercu(texte).then((o) => actif && setOctets(o));
    else setOctets(graine(service));
    return () => { actif = false; };
  }, [texte, service]);

  const vider = () => { setValeurs({}); setConsentement(false); setLibre(null); setErreur(null); };
  const deposer = useAction(
    async () => {
      if (!config || !regle) throw new Error("Configuration indisponible");
      const id = crypto.randomUUID();
      const aEnvoyer = Object.fromEntries(Object.entries(valeurs).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
      if (libre?.nom.trim()) aEnvoyer[libre.nom.trim().toLowerCase()] = libre.valeur || "—";
      const r = await envoyer<{ id: string }>("/dossiers", {
        id, service, regle_version: regle.version, consentement,
        champs: await chiffrerChamps(config.cle_coffre, id, aEnvoyer),
      });
      return r.id;
    },
    { invalider: [CLES.dossiers, CLES.journal], succes: "Demande envoyée, chiffrée avant de quitter votre navigateur." },
  );

  const moi = useMoi().data;
  const bloqueMineur = !!moi?.mineur && moi.tutelle !== "acceptée";
  const suspension = config?.suspendues?.[service];
  const complet = champs.every(([k, c]) => !erreurChamp(c, valeurs[k] ?? "")) && !bloqueMineur && !suspension
    && (regle?.base_juridique.type !== "consentement" || consentement);
  const soumettre = async () => {
    setErreur(null);
    try {
      const id = await deposer.mutateAsync(undefined);
      vider();
      fermerRedaction();
      naviguer(`/dossiers/${id}`);
    } catch (e) {
      setErreur((e as Error).message);
    }
  };

  if (!config) return null;
  return (
    <AnimatePresence>
      {redaction.ouverte && (
        <motion.section
          role="dialog"
          aria-label="Nouvelle demande"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={{ type: "spring", stiffness: 420, damping: 36 }}
          className={clsx(
            "fixed z-50 flex flex-col overflow-hidden bg-surface shadow-[0_8px_10px_1px_rgb(0_0_0/0.14),0_3px_14px_2px_rgb(0_0_0/0.12),0_5px_5px_-3px_rgb(0_0_0/0.2)]",
            "inset-0 md:inset-auto md:rounded-t-2xl",
            plein ? "md:top-[5vh] md:right-[10vw] md:bottom-0 md:left-[10vw]" : reduite ? "md:right-20 md:bottom-0 md:w-[300px]" : "md:right-20 md:bottom-0 md:h-[min(660px,calc(100dvh-80px))] md:w-[560px]",
          )}
        >
          <header className="flex h-12 shrink-0 cursor-pointer items-center bg-[#f2f6fc] pr-1 pl-4" onClick={() => reduite && setReduite(false)}>
            <p className="flex-1 truncate font-sans text-sm font-medium text-encre">Nouvelle demande</p>
            <BoutonIcone icone={reduite ? "open_in_full" : "minimize"} libelle={reduite ? "Agrandir" : "Réduire"} taille={32}
              onClick={(e) => { e.stopPropagation(); setReduite((r) => !r); setPlein(false); }} className="max-md:hidden" />
            <BoutonIcone icone={plein ? "close_fullscreen" : "open_in_full"} libelle={plein ? "Quitter le plein écran" : "Plein écran"} taille={32}
              onClick={(e) => { e.stopPropagation(); setPlein((p) => !p); setReduite(false); }} className="max-md:hidden" />
            <BoutonIcone icone="close" libelle="Fermer" taille={32} onClick={(e) => { e.stopPropagation(); fermerRedaction(); }} />
          </header>

          {!reduite && regle && (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="flex items-center gap-2 border-b border-ligne px-4 py-2">
                  <span className="text-sm text-encre-3">À</span>
                  <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-0.5">
                    {Object.values(config.regles).map((r) => (
                      <button key={r.service} onClick={() => { setService(r.service); vider(); }} title={r.libelle}
                        className={clsx("flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                          r.service === service ? "border-transparent bg-bleu-clair text-bleu-encre" : "border-ligne text-encre-2 hover:bg-encre/5")}>
                        <Icone nom={iconeStructure(r.service)} taille={18} />
                        {nomCourt(r)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="border-b border-ligne px-4 py-2.5 text-sm text-encre">{regle.libelle}</div>

                <div className="space-y-5 px-4 pt-5 pb-4">
                  {suspension && <Encadre ton="rouge" icone="pause_circle" titre="Cette structure est suspendue par l'administration Kaman">
                    {suspension}. Elle ne reçoit plus de dossiers ; vos dossiers existants et vos droits restent accessibles.
                  </Encadre>}
                  <Notice regle={regle} />
                  {moi?.mineur && (bloqueMineur
                    ? <Encadre ton="orange" icone="family_restroom" titre="Un parent doit d'abord accepter votre rattachement">
                        Vous avez moins de 18 ans : votre consentement n'est valable qu'appuyé par celui d'un parent (loi n° 2024/017, art. 9 (3)).
                      </Encadre>
                    : <Encadre ton="bleu" icone="family_restroom" titre="Votre parent donnera son accord">
                        Aucun agent n'ouvrira ce dossier avant l'accord de {moi.tuteur} (art. 9 (3)).
                      </Encadre>)}
                  {sections(regle).map(([section, liste]) => (
                    <div key={section} className="space-y-4">
                      <TitreSection texte={section} />
                      {liste.map(([k, c]) => {
                        const v = visibilite(regle, k);
                        return (
                          <ChampSaisie key={k} champ={c} valeur={valeurs[k] ?? ""} montrerErreur
                            onChange={(x) => setValeurs((s) => ({ ...s, [k]: x }))}
                            aide={<span className="flex flex-col gap-0.5">{c.aide && <span>{c.aide}</span>}
                              <span className="flex items-center gap-1"><Icone nom="visibility" taille={14} />{v.texte}</span></span>} />
                        );
                      })}
                    </div>
                  ))}
                  {config.demo && (libre ? (
                    <div className="rounded-xl border border-dashed border-ligne-forte p-3">
                      <p className="mb-3 text-xs text-encre-3">Essai : un champ que la règle ne prévoit pas. Le serveur doit le refuser.</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <TexteChamp libelle="Nom du champ" placeholder="religion" value={libre.nom} onChange={(e) => setLibre({ ...libre, nom: e.target.value })} />
                        <TexteChamp libelle="Valeur" value={libre.valeur} onChange={(e) => setLibre({ ...libre, valeur: e.target.value })} />
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => setLibre({ nom: "religion", valeur: "" })} className="flex items-center gap-1.5 text-sm text-bleu hover:underline">
                      <Icone nom="add" taille={18} /> Ajouter un champ non prévu (essai)
                    </button>
                  ))}
                  {regle.base_juridique.type === "consentement" && (
                    <Case coche={consentement} onChange={setConsentement} aide="Vous pourrez le retirer à tout moment : les agents perdront alors l'accès.">
                      J'accepte que l'établissement traite ces données pour cette démarche.
                    </Case>
                  )}
                  {erreur && <Encadre ton="rouge" icone="block" titre="Refusé par le serveur">{erreur}</Encadre>}
                </div>
              </div>

              <div className="shrink-0 border-t border-ligne">
                <div className="flex items-center gap-3 px-4 pt-3">
                  <Tissu octets={octets} cote={14} className="h-[28px] flex-1 rounded-md" titre="Aperçu du chiffré envoyé" anime={false} />
                  <Puce ton="indigo" icone="lock">AES-256-GCM</Puce>
                </div>
                <p className="px-4 pt-1 text-xs text-encre-3">Ce que reçoit le serveur : du chiffré. La clé de chaque champ ne s'ouvre que dans le coffre.</p>
                <div className="flex items-center gap-2 px-4 py-3">
                  <Bouton icone="send" onClick={soumettre} chargement={deposer.isPending} disabled={!complet}>Chiffrer et envoyer</Bouton>
                  <span className="flex-1" />
                  <BoutonIcone icone="delete" libelle="Effacer le brouillon" onClick={vider} />
                </div>
              </div>
            </>
          )}
        </motion.section>
      )}
    </AnimatePresence>
  );
}

function Notice({ regle }: { regle: Regle }) {
  const [ouverte, setOuverte] = useState(false);
  return (
    <div className="rounded-xl bg-bleu-fond text-sm text-bleu-encre">
      <button onClick={() => setOuverte((o) => !o)} className="flex w-full items-center gap-2 px-4 py-3 text-left">
        <Icone nom="info" taille={20} />
        <span className="flex-1 font-medium">Ce que nous demandons, et pourquoi</span>
        <Icone nom={ouverte ? "expand_less" : "expand_more"} />
      </button>
      {ouverte && (
        <div className="space-y-2 px-4 pb-4 text-[13px] leading-5">
          <p><b>Responsable :</b> {regle.responsable}. <b>Base :</b> {regle.base_juridique.libelle} ({regle.base_juridique.reference}).</p>
          <p><b>Conservation :</b> {regle.conservation_jours} jours, puis destruction des données et des clés.</p>
          <ul className="list-disc space-y-1 pl-5">
            {Object.values(regle.finalites).map((f) => (
              <li key={f.libelle}>{f.libelle} : {f.champs.map((c) => regle.champs[c]?.libelle.toLowerCase()).join(", ")}
                {f.exceptionnel && (f.validation === "usager" ? " (avec votre accord)" : " (validé par une seconde personne)")}</li>
            ))}
          </ul>
          <p><b>Statistiques :</b> {regle.sous_traitance.destinataire} reçoit des effectifs de {regle.sous_traitance.seuil} personnes au moins, jamais une ligne vous concernant.</p>
        </div>
      )}
    </div>
  );
}
