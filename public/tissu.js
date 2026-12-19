// Le chiffré, montré comme une étoffe ndop : chaque octet choisit un motif. Un octet change, le tissu change.
const C = { indigo: "#1c2a78", nuit: "#131c55", bleu: "#3345a8", blanc: "#f4f5fb", or: "#f2b233", rouge: "#d8412f", absent: "#c9cde2" };
const calme = matchMedia("(prefers-reduced-motion: reduce)");

// Motifs dessinés dans un carré de côté 1, centré en 0.
const poly = (x, ...p) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); x.fill(); };
const rond = (x, a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
const trait = (x, l, ...p) => { x.lineWidth = l; x.beginPath(); for (let i = 0; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
const losange = (x, r, a = 0, b = 0) => poly(x, a, b - r, a + r, b, a, b + r, a - r, b);
const MOTIFS = [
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

function carreau(x, octet, cx, cy, cote, echelle, etat) {
  const ton = octet >> 4;
  let fond = ton < 8 ? C.indigo : ton < 12 ? C.nuit : ton < 14 ? C.bleu : C.blanc;
  let encre = ton === 15 ? C.indigo : ton === 14 ? C.nuit : ton === 11 ? C.or : C.blanc;
  if (etat === "refuse") { fond = C.rouge; encre = C.blanc; }
  if (etat === "rompu") { fond = C.absent; encre = "#fff"; }
  x.fillStyle = fond;
  x.fillRect(cx, cy, cote + .5, cote + .5);
  x.save();
  x.translate(cx + cote / 2, cy + cote / 2);
  if (etat === "rompu") x.rotate((octet % 7 - 3) * .09);
  x.scale(cote * echelle, cote * echelle);
  x.fillStyle = x.strokeStyle = encre;
  MOTIFS[octet & 15](x);
  x.restore();
}

// Crée une étoffe. `octets` : données dessinées ; `etats` : état de chaque carreau (journal).
export function tissu(octets, { cote = 32, classe = "", titre = "", etats = null } = {}) {
  const toile = document.createElement("canvas");
  toile.className = "tissu " + classe;
  if (titre) { toile.setAttribute("role", "img"); toile.setAttribute("aria-label", titre); } else toile.setAttribute("aria-hidden", "true");
  let donnees = octets, debut = 0, image = 0;

  function peindre(t) {
    const l = toile.clientWidth, h = toile.clientHeight;
    if (!l || !h) return;
    const d = Math.min(devicePixelRatio || 1, 2), x = toile.getContext("2d");
    if (toile.width !== Math.round(l * d) || toile.height !== Math.round(h * d)) { toile.width = Math.round(l * d); toile.height = Math.round(h * d); }
    x.setTransform(d, 0, 0, d, 0, 0);
    x.clearRect(0, 0, l, h);
    if (!donnees.length) return;
    const lignes = Math.max(1, Math.round(h / cote)), c = h / lignes, colonnes = Math.ceil(l / c);
    let fini = true;
    for (let i = 0; i < (etats ? Math.min(etats.length, lignes * colonnes) : lignes * colonnes); i++) {
      const col = i % colonnes, lig = (i / colonnes) | 0;
      const p = calme.matches ? 1 : Math.min(1, Math.max(0, (t - debut - (col + lig * 2) * 14) / 260));
      if (p < 1) fini = false;
      if (p > 0) carreau(x, donnees[i % donnees.length], col * c, lig * c, c, 1 - (1 - p) ** 3, etats?.[i]);
    }
    if (!fini) image = requestAnimationFrame(peindre);
  }
  const relancer = () => { cancelAnimationFrame(image); debut = performance.now(); image = requestAnimationFrame(peindre); };
  new ResizeObserver(() => { cancelAnimationFrame(image); image = requestAnimationFrame(peindre); }).observe(toile);
  debut = performance.now();
  toile.retisser = (o) => { donnees = o; relancer(); };
  return toile;
}

export const deB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

// Octets stables tirés d'un texte, pour les étoffes qui ne représentent pas un vrai chiffré.
export function graine(texte, n = 48) {
  let a = 2166136261;
  for (const c of texte) a = Math.imul(a ^ c.codePointAt(0), 16777619);
  return Uint8Array.from({ length: n }, () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return a >>> 11 & 255; });
}
