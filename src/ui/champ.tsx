// Champs de saisie à étiquette flottante (Material 3, variante « contour »).
import clsx from "clsx";
import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Icone } from "./base";

interface Commun { libelle: string; aide?: ReactNode; erreur?: string | null; icone?: string }

const cadre = (erreur?: string | null) => clsx(
  "peer w-full rounded-lg border bg-transparent px-4 text-[15px] text-encre outline-none transition-[border-color,box-shadow]",
  "placeholder-transparent focus:border-2 focus:px-[15px]",
  erreur ? "border-rouge focus:border-rouge" : "border-ligne-forte hover:border-encre focus:border-bleu",
);

function Etiquette({ id, libelle, erreur, decale }: { id: string; libelle: string; erreur?: string | null; decale?: boolean }) {
  return (
    <label
      htmlFor={id}
      className={clsx(
        "pointer-events-none absolute top-0 -translate-y-1/2 bg-surface px-1 text-xs transition-all",
        decale ? "left-10" : "left-3",
        "peer-placeholder-shown:top-1/2 peer-placeholder-shown:text-[15px] peer-placeholder-shown:text-encre-3",
        "peer-focus:top-0 peer-focus:text-xs",
        erreur ? "text-rouge peer-focus:text-rouge" : "text-encre-3 peer-focus:text-bleu",
      )}
    >
      {libelle}
    </label>
  );
}

function Pied({ aide, erreur }: { aide?: ReactNode; erreur?: string | null }) {
  if (!aide && !erreur) return null;
  return <p className={clsx("mt-1 px-4 text-xs", erreur ? "text-rouge" : "text-encre-3")}>{erreur || aide}</p>;
}

export const TexteChamp = forwardRef<HTMLInputElement, Commun & InputHTMLAttributes<HTMLInputElement>>(function TexteChamp(
  { libelle, aide, erreur, icone, className, type, ...reste }, ref) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const motDePasse = type === "password";
  return (
    <div className={className}>
      <div className="relative">
        {icone && <Icone nom={icone} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-encre-3" />}
        <input
          ref={ref}
          id={id}
          type={motDePasse && visible ? "text" : type}
          placeholder=" "
          aria-invalid={!!erreur}
          className={clsx(cadre(erreur), "h-14", icone && "pl-11 focus:pl-[43px]", motDePasse && "pr-12")}
          {...reste}
        />
        <Etiquette id={id} libelle={libelle} erreur={erreur} decale={!!icone} />
        {motDePasse && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-encre-3 hover:bg-encre/8"
          >
            <Icone nom={visible ? "visibility_off" : "visibility"} />
          </button>
        )}
      </div>
      <Pied aide={aide} erreur={erreur} />
    </div>
  );
});

export const ZoneTexte = forwardRef<HTMLTextAreaElement, Commun & TextareaHTMLAttributes<HTMLTextAreaElement>>(function ZoneTexte(
  { libelle, aide, erreur, className, ...reste }, ref) {
  const id = useId();
  return (
    <div className={className}>
      <div className="relative">
        <textarea ref={ref} id={id} placeholder=" " rows={3} className={clsx(cadre(erreur), "resize-y py-4 leading-6")} {...reste} />
        <label
          htmlFor={id}
          className={clsx(
            "pointer-events-none absolute top-0 left-3 -translate-y-1/2 bg-surface px-1 text-xs transition-all",
            "peer-placeholder-shown:top-7 peer-placeholder-shown:text-[15px] peer-placeholder-shown:text-encre-3 peer-focus:top-0 peer-focus:text-xs",
            erreur ? "text-rouge" : "text-encre-3 peer-focus:text-bleu",
          )}
        >
          {libelle}
        </label>
      </div>
      <Pied aide={aide} erreur={erreur} />
    </div>
  );
});

export const ChoixChamp = forwardRef<HTMLSelectElement, Commun & SelectHTMLAttributes<HTMLSelectElement> & { options: (string | [string, string])[] }>(
  function ChoixChamp({ libelle, aide, erreur, options, className, ...reste }, ref) {
    const id = useId();
    return (
      <div className={className}>
        <div className="relative">
          <select
            ref={ref}
            id={id}
            className={clsx(cadre(erreur), "h-14 appearance-none pr-10")}
            {...reste}
          >
            {options.map((o) => {
              const [valeur, texte] = Array.isArray(o) ? o : [o, o];
              return <option key={valeur} value={valeur}>{texte}</option>;
            })}
          </select>
          <label htmlFor={id} className="pointer-events-none absolute top-0 left-3 -translate-y-1/2 bg-surface px-1 text-xs text-encre-3">
            {libelle}
          </label>
          <Icone nom="arrow_drop_down" taille={24} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-encre-3" />
        </div>
        <Pied aide={aide} erreur={erreur} />
      </div>
    );
  });

export function Case({ coche, onChange, children, aide }: { coche: boolean; onChange: (v: boolean) => void; children: ReactNode; aide?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg py-1">
      <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
        <input type="checkbox" checked={coche} onChange={(e) => onChange(e.target.checked)} className="peer size-[18px] cursor-pointer appearance-none rounded-[3px] border-2 border-encre-2 checked:border-bleu checked:bg-bleu focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bleu" />
        <Icone nom="check" taille={16} className="pointer-events-none absolute font-bold text-white opacity-0 peer-checked:opacity-100" />
      </span>
      <span className="text-sm text-encre">
        {children}
        {aide && <span className="mt-0.5 block text-xs text-encre-3">{aide}</span>}
      </span>
    </label>
  );
}

/** Groupe de boutons à choix unique (segmented button Material 3). */
export function Segments<T extends string | number>({ valeur, options, onChange, libelle }: {
  valeur: T; options: { valeur: T; texte: string }[]; onChange: (v: T) => void; libelle: string;
}) {
  return (
    <div role="radiogroup" aria-label={libelle} className="inline-flex h-10 overflow-hidden rounded-full border border-ligne-forte">
      {options.map((o, i) => {
        const actif = o.valeur === valeur;
        return (
          <button
            key={String(o.valeur)}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onChange(o.valeur)}
            className={clsx(
              "flex items-center gap-1.5 px-4 text-sm font-medium transition-colors",
              i > 0 && "border-l border-ligne-forte",
              actif ? "bg-bleu-clair text-bleu-encre" : "text-encre-2 hover:bg-encre/5",
            )}
          >
            {actif && <Icone nom="check" taille={18} />}
            {o.texte}
          </button>
        );
      })}
    </div>
  );
}
