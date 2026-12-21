// Dates et durées en français, à la manière d'une messagerie : courtes dans les listes, précises au survol.

const jour = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const jourAnnee = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
const heure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const complet = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeStyle: "short" });
const long = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

const enDate = (s: number) => new Date(s * 1000);

/** 18:14 aujourd'hui, « 17 déc. » cette année, « 17/12/2025 » avant. */
export function dateListe(s: number): string {
  const d = enDate(s), n = new Date();
  if (d.toDateString() === n.toDateString()) return heure.format(d);
  if (d.getFullYear() === n.getFullYear()) return jour.format(d);
  return jourAnnee.format(d);
}

export const dateComplete = (s: number) => complet.format(enDate(s));
export const dateLongue = (s: number) => long.format(enDate(s));
export const heureSeule = (s: number) => heure.format(enDate(s));

/** « il y a 3 min », « il y a 2 j », « dans 5 min ». */
export function relatif(s: number): string {
  const ecart = s - Date.now() / 1000;
  const abs = Math.abs(ecart);
  const rtf = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto", style: "short" });
  if (abs < 60) return ecart < 0 ? "à l'instant" : "dans un instant";
  if (abs < 3600) return rtf.format(Math.round(ecart / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(ecart / 3600), "hour");
  if (abs < 30 * 86400) return rtf.format(Math.round(ecart / 86400), "day");
  return rtf.format(Math.round(ecart / (30 * 86400)), "month");
}

/** 04:59 ou 1 h 02 min, pour un compte à rebours. */
export function minuteur(secondes: number): string {
  const s = Math.max(0, Math.floor(secondes));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h) return `${h} h ${String(m).padStart(2, "0")} min`;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export const pluriel = (n: number, un: string, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;

export function initiales(texte: string): string {
  const mots = texte.replace(/\(.*\)/, "").trim().split(/\s+/).filter(Boolean);
  return (mots[0]?.[0] ?? "?").toUpperCase() + (mots[1]?.[0] ?? "").toUpperCase();
}

/** Nom affiché d'un acteur du journal : « Paul (agent) » devient Paul, avec son rôle à part. */
export function nomActeur(acteur: string): { nom: string; precision: string | null } {
  const m = acteur.match(/^(.*?)\s*\((.*)\)$/);
  return m ? { nom: m[1], precision: m[2] } : { nom: acteur, precision: null };
}

export const majuscule = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

const PALETTE = ["#1a73e8", "#d93025", "#188038", "#e37400", "#9334e6", "#007b83", "#c5221f", "#3949ab", "#00897b", "#6d4c41"];
/** Couleur d'avatar stable pour un nom. */
export function couleur(nom: string): string {
  let h = 0;
  for (const c of nom) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
