// Listes au format messagerie : lignes, onglets de filtre, barre d'outils et pagination.
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import clsx from "clsx";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { BoutonIcone, Icone } from "./base";

export interface PropsLigne {
  lien?: string;
  onClick?: () => void;
  avatar?: ReactNode;
  expediteur: ReactNode;
  sujet: ReactNode;
  extrait?: ReactNode;
  date: ReactNode;
  nonLu?: boolean;
  puces?: ReactNode;
  icone?: ReactNode;
  actions?: ReactNode;
  alerte?: boolean;
}

export function Ligne({ lien, onClick, avatar, expediteur, sujet, extrait, date, nonLu, puces, icone, actions, alerte }: PropsLigne) {
  const contenu = (
    <>
      {/* Grand écran : une ligne */}
      <div className="hidden h-10 items-center gap-3 pr-4 pl-3 md:flex">
        <span className="grid w-6 shrink-0 place-items-center text-encre-3">{icone}</span>
        <span className={clsx("w-44 shrink-0 truncate lg:w-52", nonLu ? "font-bold text-encre" : "text-encre-2")}>{expediteur}</span>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {puces && <span className="flex shrink-0 items-center gap-1">{puces}</span>}
          <span className="truncate">
            <span className={clsx(nonLu ? "font-bold text-encre" : "text-encre")}>{sujet}</span>
            {extrait && <span className="text-encre-3"> – {extrait}</span>}
          </span>
        </span>
        <span className={clsx("w-[72px] shrink-0 text-right text-xs tabular-nums", nonLu ? "font-bold text-encre" : "text-encre-3", actions && "group-hover:hidden")}>
          {date}
        </span>
        {actions && <span className="hidden shrink-0 items-center gap-0.5 group-hover:flex" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>{actions}</span>}
      </div>
      {/* Mobile : avatar et trois lignes */}
      <div className="flex gap-3 px-4 py-3 md:hidden">
        <span className="shrink-0 pt-0.5">{avatar}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={clsx("min-w-0 flex-1 truncate text-[15px]", nonLu ? "font-bold text-encre" : "text-encre-2")}>{expediteur}</span>
            <span className={clsx("shrink-0 text-xs", nonLu ? "font-bold text-encre" : "text-encre-3")}>{date}</span>
          </span>
          <span className={clsx("block truncate text-sm", nonLu ? "font-bold text-encre" : "text-encre")}>{sujet}</span>
          {extrait && <span className="block truncate text-sm text-encre-3">{extrait}</span>}
          {puces && <span className="mt-1.5 flex flex-wrap gap-1">{puces}</span>}
        </span>
      </div>
    </>
  );
  const classe = clsx(
    "group relative block border-b border-ligne text-sm transition-shadow outline-none hover:z-[1] hover:shadow-ligne focus-visible:z-[1] focus-visible:shadow-ligne",
    nonLu ? "bg-surface" : "md:bg-lu",
    alerte && "before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-rouge",
  );
  if (lien) return <Link to={lien} className={classe}>{contenu}</Link>;
  return <div role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => e.key === "Enter" && onClick?.()} className={clsx(classe, "cursor-pointer")}>{contenu}</div>;
}

/** Onglets de filtre, à la manière des catégories d'une boîte de réception. */
export function Onglets<T extends string>({ valeur, onChange, onglets }: {
  valeur: T; onChange: (v: T) => void; onglets: { valeur: T; libelle: string; icone: string; compte?: number; ton?: string }[];
}) {
  return (
    <div role="tablist" className="flex overflow-x-auto border-b border-ligne">
      {onglets.map((o) => {
        const actif = o.valeur === valeur;
        return (
          <button
            key={o.valeur}
            role="tab"
            aria-selected={actif}
            onClick={() => onChange(o.valeur)}
            className={clsx(
              "relative flex h-14 min-w-0 shrink-0 items-center gap-3 px-4 text-sm transition-colors md:w-[230px] md:shrink",
              actif ? "text-bleu" : "text-encre-2 hover:bg-encre/5",
            )}
          >
            <Icone nom={o.icone} plein={actif} />
            <span className={clsx("truncate", actif && "font-medium")}>{o.libelle}</span>
            {o.compte ? <span className={clsx("rounded-full px-2 text-xs leading-5 font-medium text-white", o.ton ?? "bg-bleu")}>{o.compte}</span> : null}
            {actif && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-bleu" />}
          </button>
        );
      })}
    </div>
  );
}

export function BarreOutils({ rafraichir, total, page, setPage, parPage = 50, children }: {
  rafraichir?: QueryKey[]; total?: number; page?: number; setPage?: (p: number) => void; parPage?: number; children?: ReactNode;
}) {
  const client = useQueryClient();
  const [tourne, setTourne] = useState(false);
  const relancer = async () => {
    setTourne(true);
    await Promise.all((rafraichir ?? []).map((cle) => client.invalidateQueries({ queryKey: cle })));
    setTimeout(() => setTourne(false), 400);
  };
  const debut = total ? (page ?? 0) * parPage + 1 : 0;
  const fin = Math.min(total ?? 0, ((page ?? 0) + 1) * parPage);
  return (
    <div className="flex h-12 items-center gap-1 px-2 md:px-4">
      {rafraichir && <BoutonIcone icone="refresh" libelle="Actualiser" onClick={relancer} className={clsx(tourne && "[&_.icone]:animate-spin")} />}
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
      {total !== undefined && setPage && (
        <div className="flex items-center gap-1 text-xs text-encre-3">
          <span className="mr-1 tabular-nums">{total ? `${debut}–${fin} sur ${total}` : "0"}</span>
          <BoutonIcone icone="chevron_left" libelle="Plus récents" disabled={!page} onClick={() => setPage((page ?? 0) - 1)} taille={36} />
          <BoutonIcone icone="chevron_right" libelle="Plus anciens" disabled={fin >= total} onClick={() => setPage((page ?? 0) + 1)} taille={36} />
        </div>
      )}
    </div>
  );
}

/** Carte blanche qui contient une liste, comme le panneau principal d'une messagerie. */
export function Panneau({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx("min-h-full overflow-hidden bg-surface md:rounded-2xl", className)}>{children}</div>;
}

export function paginer<T>(lignes: T[], page: number, parPage = 50): T[] {
  return lignes.slice(page * parPage, (page + 1) * parPage);
}
