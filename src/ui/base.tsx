// Briques visuelles : icônes Material Symbols, boutons, puces, avatars, cartes, états vides.
import * as Infobulle from "@radix-ui/react-tooltip";
import clsx from "clsx";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { couleur, initiales } from "../lib/format";

export function Icone({ nom, plein = false, taille = 20, className }: { nom: string; plein?: boolean; taille?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={clsx("icone", plein && "icone-pleine", className)}
      style={{ fontSize: taille, width: taille, height: taille }}
    >
      {nom}
    </span>
  );
}

type Variante = "plein" | "tonal" | "contour" | "texte" | "danger" | "redaction";

const VARIANTES: Record<Variante, string> = {
  plein: "bg-bleu text-white hover:bg-bleu-fonce hover:shadow-carte disabled:bg-encre/10 disabled:text-encre/40",
  tonal: "bg-bleu-pale text-bleu-encre hover:shadow-carte disabled:opacity-50",
  contour: "border border-ligne-forte text-bleu hover:bg-bleu/5 disabled:opacity-50",
  texte: "text-bleu hover:bg-bleu/8 disabled:opacity-40",
  danger: "bg-rouge text-white hover:bg-rouge-fonce hover:shadow-carte disabled:opacity-50",
  redaction: "bg-bleu-pale text-bleu-encre shadow-none hover:shadow-flottant",
};

interface BoutonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  icone?: string;
  petit?: boolean;
  chargement?: boolean;
}

export const Bouton = forwardRef<HTMLButtonElement, BoutonProps>(function Bouton(
  { variante = "plein", icone, petit, chargement, className, children, disabled, ...reste }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || chargement}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-[0.01em] transition-[background,box-shadow,color] duration-150 select-none whitespace-nowrap",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bleu disabled:cursor-not-allowed",
        petit ? "h-8 px-4 text-[13px]" : "h-10 px-6 text-sm",
        icone && (petit ? "pl-3" : "pl-4"),
        VARIANTES[variante],
        className,
      )}
      {...reste}
    >
      {chargement ? <Rouet taille={petit ? 16 : 18} /> : icone && <Icone nom={icone} taille={petit ? 18 : 20} />}
      {children}
    </button>
  );
});

interface BoutonIconeProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icone: string;
  libelle: string;
  plein?: boolean;
  taille?: number;
  actif?: boolean;
}

/** Bouton rond avec infobulle, comme dans la barre d'outils d'une messagerie. */
export const BoutonIcone = forwardRef<HTMLButtonElement, BoutonIconeProps>(function BoutonIcone(
  { icone, libelle, plein, taille = 40, actif, className, ...reste }, ref) {
  return (
    <Bulle texte={libelle}>
      <button
        ref={ref}
        aria-label={libelle}
        className={clsx(
          "inline-grid shrink-0 place-items-center rounded-full text-encre-2 transition-colors hover:bg-encre/8 active:bg-encre/12",
          "focus-visible:outline-2 focus-visible:outline-bleu disabled:opacity-40 disabled:hover:bg-transparent",
          actif && "bg-bleu-clair text-bleu-encre hover:bg-bleu-clair",
          className,
        )}
        style={{ width: taille, height: taille }}
        {...reste}
      >
        <Icone nom={icone} plein={plein} taille={Math.round(taille * 0.55)} />
      </button>
    </Bulle>
  );
});

export function Bulle({ texte, children, cote = "bottom" }: { texte: ReactNode; children: ReactNode; cote?: "top" | "bottom" | "left" | "right" }) {
  return (
    <Infobulle.Root delayDuration={400}>
      <Infobulle.Trigger asChild>{children}</Infobulle.Trigger>
      <Infobulle.Portal>
        <Infobulle.Content
          side={cote}
          sideOffset={6}
          className="z-[80] max-w-xs rounded-md bg-encre-2/95 px-2 py-1 text-xs text-white shadow-lg animate-apparition"
        >
          {texte}
        </Infobulle.Content>
      </Infobulle.Portal>
    </Infobulle.Root>
  );
}

type Ton = "neutre" | "bleu" | "vert" | "rouge" | "orange" | "violet" | "indigo";
const TONS: Record<Ton, string> = {
  neutre: "bg-encre/6 text-encre-2",
  bleu: "bg-bleu-clair text-bleu-encre",
  vert: "bg-vert-pale text-vert",
  rouge: "bg-rouge-pale text-rouge",
  orange: "bg-orange-pale text-orange",
  violet: "bg-violet-pale text-violet",
  indigo: "bg-indigo text-white",
};

export function Puce({ ton = "neutre", icone, children, className }: { ton?: Ton; icone?: string; children: ReactNode; className?: string }) {
  return (
    <span className={clsx("inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap", TONS[ton], className)}>
      {icone && <Icone nom={icone} taille={14} />}
      {children}
    </span>
  );
}

export function Avatar({ nom, taille = 32, icone, fond }: { nom: string; taille?: number; icone?: string; fond?: string }) {
  return (
    <span
      aria-hidden
      className="inline-grid shrink-0 place-items-center rounded-full font-medium text-white select-none"
      style={{ width: taille, height: taille, background: fond ?? couleur(nom), fontSize: taille * 0.42 }}
    >
      {icone ? <Icone nom={icone} taille={taille * 0.58} plein /> : initiales(nom)}
    </span>
  );
}

export function Rouet({ taille = 20, className }: { taille?: number; className?: string }) {
  return (
    <svg className={clsx("animate-spin", className)} width={taille} height={taille} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
      <path d="M21.5 12A9.5 9.5 0 0 0 12 2.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Carte({ className, children, ...reste }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("rounded-2xl bg-surface", className)} {...reste}>{children}</div>;
}

export function Vide({ icone, titre, texte, action }: { icone: string; titre: string; texte?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 grid size-20 place-items-center rounded-full bg-bleu-fond text-bleu">
        <Icone nom={icone} taille={40} />
      </div>
      <p className="font-sans text-lg text-encre">{titre}</p>
      {texte && <p className="mt-1 max-w-md text-sm text-encre-3">{texte}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Squelette({ className }: { className?: string }) {
  return <div className={clsx("animate-pulse rounded-md bg-encre/8", className)} />;
}

export function LignesSquelette({ n = 6 }: { n?: number }) {
  return (
    <div className="divide-y divide-ligne" aria-busy>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex h-12 items-center gap-4 px-4">
          <Squelette className="size-5 rounded" />
          <Squelette className="h-3 w-40" />
          <Squelette className="h-3 flex-1" />
          <Squelette className="h-3 w-12" />
        </div>
      ))}
    </div>
  );
}

export function Encadre({ ton = "bleu", icone, titre, children, action }: {
  ton?: "bleu" | "rouge" | "vert" | "orange"; icone: string; titre?: ReactNode; children?: ReactNode; action?: ReactNode;
}) {
  const t = { bleu: "bg-bleu-fond text-bleu-encre", rouge: "bg-rouge-pale text-rouge-encre", vert: "bg-vert-pale text-vert-encre", orange: "bg-orange-pale text-orange-encre" }[ton];
  return (
    <div className={clsx("flex items-start gap-3 rounded-xl px-4 py-3", t)}>
      <Icone nom={icone} taille={22} className="mt-0.5" />
      <div className="min-w-0 flex-1 text-sm">
        {titre && <p className="font-medium">{titre}</p>}
        {children && <div className={clsx(titre && "mt-0.5", "opacity-90")}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

/** Titre de page, avec un sous-titre et des actions à droite. */
export function EnTete({ titre, sous, actions }: { titre: ReactNode; sous?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 px-1 pb-4">
      <div className="min-w-0">
        <h1 className="font-sans text-[22px] leading-7 text-encre">{titre}</h1>
        {sous && <p className="mt-1 text-sm text-encre-3">{sous}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Indicateur({ icone, valeur, libelle, ton = "bleu", detail }: {
  icone: string; valeur: ReactNode; libelle: string; ton?: "bleu" | "vert" | "rouge" | "orange" | "violet"; detail?: ReactNode;
}) {
  const t = { bleu: "bg-bleu-fond text-bleu", vert: "bg-vert-pale text-vert", rouge: "bg-rouge-pale text-rouge", orange: "bg-orange-pale text-orange", violet: "bg-violet-pale text-violet" }[ton];
  return (
    <Carte className="flex items-center gap-4 p-4">
      <span className={clsx("grid size-11 shrink-0 place-items-center rounded-full", t)}><Icone nom={icone} taille={22} /></span>
      <div className="min-w-0">
        <p className="font-sans text-2xl leading-7 text-encre tabular-nums">{valeur}</p>
        <p className="truncate text-sm text-encre-3">{libelle}</p>
        {detail && <p className="mt-0.5 text-xs text-encre-3">{detail}</p>}
      </div>
    </Carte>
  );
}
