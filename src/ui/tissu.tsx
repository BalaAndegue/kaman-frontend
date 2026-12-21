// Le chiffré, montré comme une étoffe ndop : chaque octet choisit un motif. Un octet change, le tissu change.
import { useEffect, useRef } from "react";

const C = { indigo: "#1c2a78", nuit: "#131c55", bleu: "#3345a8", blanc: "#f4f5fb", or: "#f2b233", rouge: "#d8412f", absent: "#c9cde2" };
type Ctx = CanvasRenderingContext2D;

const poly = (x: Ctx, ...p: number[]) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); x.fill(); };
const rond = (x: Ctx, a: number, b: number, r: number) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
const trait = (x: Ctx, l: number, ...p: number[]) => { x.lineWidth = l; x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
const losange = (x: Ctx, r: number, a = 0, b = 0) => poly(x, a, b - r, a + r, b, a, b + r, a - r, b);

// Seize motifs dessinés dans un carré de côté 1, centré en 0.
const MOTIFS: ((x: Ctx) => void)[] = [
  (x) => losange(x, .4),
  (x) => { trait(x, .09, 0, -.4, .4, 0, 0, .4, -.4, 0, 0, -.4); losange(x, .16); },
  (x) => { poly(x, -.4, -.4, .4, -.4, 0, 0); poly(x, -.4, .4, .4, .4, 0, 0); },
  (x) => { poly(x, -.4, -.4, 0, 0, -.4, .4); poly(x, .4, -.4, 0, 0, .4, .4); },
  (x) => { x.fillRect(-.11, -.4, .22, .8); x.fillRect(-.4, -.11, .8, .22); },
  (x) => { trait(x, .14, -.36, -.36, .36, .36); trait(x, .14, .36, -.36, -.36, .36); },
  (x) => { for (const a of [-.27, 0, .27]) for (const b of [-.27, 0, .27]) rond(x, a, b, .08); },
  (x) => { x.lineWidth = .09; x.beginPath(); x.arc(0, 0, .33, 0, 7); x.stroke(); rond(x, 0, 0, .13); },
  (x) => { for (const b of [-.22, .02, .26]) trait(x, .08, -.42, b + .1, -.21, b - .12, 0, b + .1, .21, b - .12, .42, b + .1); },
  (x) => { x.lineWidth = .08; x.strokeRect(-.36, -.36, .72, .72); x.fillRect(-.17, -.17, .34, .34); },
  (x) => { poly(x, -.42, -.42, .42, -.42, -.42, .42); },
  (x) => { for (const a of [-.36, -.12, .12]) x.fillRect(a, -.4, .13, .8); },
  (x) => { poly(x, 0, -.44, .11, -.11, .44, 0, .11, .11, 0, .44, -.11, .11, -.44, 0, -.11, -.11); },
  (x) => { for (const b of [-.3, -.04, .22]) trait(x, .1, -.36, b + .16, 0, b - .1, .36, b + .16); },
  (x) => { for (const a of [-.2, .2]) for (const b of [-.2, .2]) losange(x, .17, a, b); },
  (x) => { poly(x, .42, .42, -.42, .42, .42, -.42); rond(x, -.2, -.2, .1); },
];

export type EtatCarreau = "refuse" | "rompu" | null | undefined;

function carreau(x: Ctx, octet: number, cx: number, cy: number, cote: number, echelle: number, etat: EtatCarreau) {
  const ton = octet >> 4;
  let fond = ton < 8 ? C.indigo : ton < 12 ? C.nuit : ton < 14 ? C.bleu : C.blanc;
  let encre = ton === 15 ? C.indigo : ton === 14 ? C.nuit : ton === 11 ? C.or : C.blanc;
  if (etat === "refuse") { fond = C.rouge; encre = C.blanc; }
  if (etat === "rompu") { fond = C.absent; encre = "#fff"; }
  x.fillStyle = fond;
  x.fillRect(cx, cy, cote + .5, cote + .5);
  x.save();
  x.translate(cx + cote / 2, cy + cote / 2);
  if (etat === "rompu") x.rotate(((octet % 7) - 3) * .09);
  x.scale(cote * echelle, cote * echelle);
  x.fillStyle = x.strokeStyle = encre;
  MOTIFS[octet & 15](x);
  x.restore();
}

interface Props {
  octets: Uint8Array;
  cote?: number;
  etats?: EtatCarreau[] | null;
  titre?: string;
  className?: string;
  anime?: boolean;
}

/** Étoffe dessinée à partir d'octets (un vrai chiffré, le plus souvent). */
export function Tissu({ octets, cote = 32, etats = null, titre, className = "", anime = true }: Props) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = toile.current;
    if (!el) return;
    const calme = matchMedia("(prefers-reduced-motion: reduce)").matches || !anime;
    let image = 0;
    const debut = performance.now();
    const peindre = (t: number) => {
      const l = el.clientWidth, h = el.clientHeight;
      if (!l || !h) return;
      const d = Math.min(devicePixelRatio || 1, 2), x = el.getContext("2d");
      if (!x) return;
      if (el.width !== Math.round(l * d) || el.height !== Math.round(h * d)) { el.width = Math.round(l * d); el.height = Math.round(h * d); }
      x.setTransform(d, 0, 0, d, 0, 0);
      x.clearRect(0, 0, l, h);
      if (!octets.length) return;
      const lignes = Math.max(1, Math.round(h / cote)), c = h / lignes, colonnes = Math.ceil(l / c);
      const total = etats ? Math.min(etats.length, lignes * colonnes) : lignes * colonnes;
      let fini = true;
      for (let i = 0; i < total; i++) {
        const col = i % colonnes, lig = (i / colonnes) | 0;
        const p = calme ? 1 : Math.min(1, Math.max(0, (t - debut - (col + lig * 2) * 14) / 260));
        if (p < 1) fini = false;
        if (p > 0) carreau(x, octets[i % octets.length], col * c, lig * c, c, 1 - (1 - p) ** 3, etats?.[i]);
      }
      if (!fini) image = requestAnimationFrame(peindre);
    };
    image = requestAnimationFrame(peindre);
    const observateur = new ResizeObserver(() => { cancelAnimationFrame(image); image = requestAnimationFrame(peindre); });
    observateur.observe(el);
    return () => { cancelAnimationFrame(image); observateur.disconnect(); };
  }, [octets, cote, etats, anime]);
  return (
    <canvas
      ref={toile}
      className={`block w-full ${className}`}
      {...(titre ? { role: "img", "aria-label": titre } : { "aria-hidden": true })}
    />
  );
}

/** Octets stables tirés d'un texte, pour les étoffes qui ne représentent pas un vrai chiffré. */
export function graine(texte: string, n = 48): Uint8Array {
  let a = 2166136261;
  for (const c of texte) a = Math.imul(a ^ (c.codePointAt(0) ?? 0), 16777619);
  return Uint8Array.from({ length: n }, () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return (a >>> 11) & 255; });
}

export function octetsDe(b64: string | string[]): Uint8Array {
  const liste = Array.isArray(b64) ? b64 : [b64];
  const morceaux = liste.map((m) => { try { return Uint8Array.from(atob(m), (c) => c.charCodeAt(0)); } catch { return new Uint8Array(); } });
  const tout = new Uint8Array(morceaux.reduce((n, m) => n + m.length, 0));
  let i = 0;
  for (const m of morceaux) { tout.set(m, i); i += m.length; }
  return tout;
}
