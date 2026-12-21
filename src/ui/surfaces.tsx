// Dialogues, menus et barre de notification (snackbar), au comportement accessible (Radix).
import * as Dialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Bouton, BoutonIcone, Icone } from "./base";

// --- Dialogue ---

export function Dialogue({ ouvert, onFermer, titre, icone, children, actions, large }: {
  ouvert: boolean; onFermer: () => void; titre: ReactNode; icone?: string; children: ReactNode; actions?: ReactNode; large?: boolean;
}) {
  return (
    <Dialog.Root open={ouvert} onOpenChange={(o) => !o && onFermer()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/32 animate-fondu" />
        <Dialog.Content
          className={clsx(
            "fixed top-1/2 left-1/2 z-[61] max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto",
            "rounded-[28px] bg-surface p-6 shadow-flottant animate-apparition focus:outline-none",
            large ? "max-w-2xl" : "max-w-md",
          )}
        >
          {icone && <div className="mb-3 flex justify-center text-bleu"><Icone nom={icone} taille={26} /></div>}
          <Dialog.Title className={clsx("font-sans text-2xl text-encre", icone && "text-center")}>{titre}</Dialog.Title>
          <Dialog.Description asChild><div className="mt-3 text-sm leading-6 text-encre-2">{children}</div></Dialog.Description>
          {actions && <div className="mt-6 flex flex-wrap justify-end gap-2">{actions}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Confirmation d'une action sensible. */
export function Confirmation({ ouvert, onFermer, onConfirmer, titre, texte, bouton, danger, icone, chargement }: {
  ouvert: boolean; onFermer: () => void; onConfirmer: () => void; titre: string; texte: ReactNode; bouton: string;
  danger?: boolean; icone?: string; chargement?: boolean;
}) {
  return (
    <Dialogue ouvert={ouvert} onFermer={onFermer} titre={titre} icone={icone} actions={<>
      <Bouton variante="texte" onClick={onFermer}>Annuler</Bouton>
      <Bouton variante={danger ? "danger" : "plein"} onClick={onConfirmer} chargement={chargement}>{bouton}</Bouton>
    </>}>
      {texte}
    </Dialogue>
  );
}

// --- Menu déroulant ---

export interface ElementMenu { icone?: string; texte: string; onSelect: () => void; danger?: boolean; desactive?: boolean }

export function MenuActions({ declencheur, elements, alignement = "end" }: { declencheur: ReactNode; elements: (ElementMenu | "-")[]; alignement?: "start" | "end" }) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>{declencheur}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align={alignement} sideOffset={4} className="z-[70] min-w-56 rounded-lg bg-surface py-2 shadow-flottant animate-apparition">
          {elements.map((e, i) => e === "-" ? <Menu.Separator key={i} className="my-2 h-px bg-ligne" /> : (
            <Menu.Item
              key={e.texte}
              disabled={e.desactive}
              onSelect={e.onSelect}
              className={clsx(
                "flex h-10 cursor-pointer items-center gap-3 px-4 text-sm outline-none data-[disabled]:cursor-default data-[disabled]:opacity-40 data-[highlighted]:bg-encre/8",
                e.danger ? "text-rouge" : "text-encre",
              )}
            >
              {e.icone && <Icone nom={e.icone} className={e.danger ? "text-rouge" : "text-encre-2"} />}
              {e.texte}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export { Menu };

// --- Barre de notification ---

interface Annonce { id: number; texte: ReactNode; action?: { texte: string; faire: () => void }; ton?: "erreur" }
interface ContexteAnnonce { annoncer: (texte: ReactNode, options?: { action?: Annonce["action"]; ton?: "erreur" }) => void }

const Contexte = createContext<ContexteAnnonce>({ annoncer: () => {} });
export const useAnnonce = () => useContext(Contexte);

export function FournisseurAnnonces({ children }: { children: ReactNode }) {
  const [annonce, setAnnonce] = useState<Annonce | null>(null);
  const minuterie = useRef<number | undefined>(undefined);
  const annoncer = useCallback<ContexteAnnonce["annoncer"]>((texte, options) => {
    window.clearTimeout(minuterie.current);
    setAnnonce({ id: Date.now(), texte, ...options });
    minuterie.current = window.setTimeout(() => setAnnonce(null), options?.ton === "erreur" ? 7000 : 5000);
  }, []);
  return (
    <Contexte.Provider value={{ annoncer }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex justify-center p-4 sm:justify-start sm:p-6">
        <AnimatePresence>
          {annonce && (
            <motion.div
              key={annonce.id}
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ type: "spring", stiffness: 500, damping: 34 }}
              role={annonce.ton === "erreur" ? "alert" : "status"}
              className={clsx(
                "pointer-events-auto flex min-h-12 max-w-[min(560px,calc(100vw-32px))] items-center gap-2 rounded-lg py-2 pr-2 pl-4 text-sm shadow-flottant",
                annonce.ton === "erreur" ? "bg-rouge-encre text-white" : "bg-[#303030] text-[#f2f2f2]",
              )}
            >
              {annonce.ton === "erreur" && <Icone nom="error" taille={20} className="text-[#ffb4ab]" />}
              <span className="flex-1 py-1">{annonce.texte}</span>
              {annonce.action && (
                <button onClick={() => { annonce.action?.faire(); setAnnonce(null); }} className="h-9 rounded-full px-3 font-medium text-[#a8c7fa] hover:bg-white/10">
                  {annonce.action.texte}
                </button>
              )}
              <BoutonIcone icone="close" libelle="Fermer" taille={36} onClick={() => setAnnonce(null)} className="text-[#c4c7c5] hover:bg-white/10" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Contexte.Provider>
  );
}
