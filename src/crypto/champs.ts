// Chiffrement dans le navigateur. Le serveur ne reçoit jamais une valeur en clair.
//  - chaque champ a sa propre clé AES-256-GCM, liée au dossier et au champ (données authentifiées) ;
//  - cette clé part scellée (RSA-OAEP) pour le coffre ;
//  - à la lecture, le coffre la re-scelle pour une paire de clés propre à cet onglet, jamais exportable.

const RSA = { name: "RSA-OAEP", hash: "SHA-256" } as const;
const octets = new TextEncoder();

export function versB64(tampon: ArrayBuffer | Uint8Array): string {
  let s = "";
  for (const o of new Uint8Array(tampon)) s += String.fromCharCode(o);
  return btoa(s);
}

export function deB64(b64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

// Le chiffré est lié à son dossier et à son champ : impossible de l'échanger avec un autre.
const contexte = (dossier: string, champ: string) => octets.encode(`${dossier}|${champ}`);

export interface ValeurChiffree {
  iv: string;
  chiffre: string;
  cle: string;
}

export async function chiffrer(cleCoffre: string, dossier: string, champ: string, valeur: string): Promise<ValeurChiffree> {
  const coffre = await crypto.subtle.importKey("spki", deB64(cleCoffre), RSA, false, ["encrypt"]);
  const cle = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chiffre = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: contexte(dossier, champ) }, cle, octets.encode(valeur));
  const brute = await crypto.subtle.exportKey("raw", cle);
  return { iv: versB64(iv), chiffre: versB64(chiffre), cle: versB64(await crypto.subtle.encrypt(RSA, coffre, brute)) };
}

// Paire de clés propre à cet onglet. La clé privée n'est pas exportable : elle meurt avec l'onglet.
let paire: Promise<CryptoKeyPair> | null = null;
function maPaire() {
  paire ??= crypto.subtle.generateKey(
    { ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, false, ["encrypt", "decrypt"]);
  return paire;
}

export async function maClePublique(): Promise<string> {
  return versB64(await crypto.subtle.exportKey("spki", (await maPaire()).publicKey));
}

export async function dechiffrer(dossier: string, champ: string, { iv, chiffre, cle }: ValeurChiffree): Promise<string> {
  const brute = await crypto.subtle.decrypt(RSA, (await maPaire()).privateKey, deB64(cle));
  const aes = await crypto.subtle.importKey("raw", brute, "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: deB64(iv), additionalData: contexte(dossier, champ) }, aes, deB64(chiffre)));
}

// Aperçu en direct pendant la saisie : un vrai AES-256-GCM, avec une clé qui ne quitte pas l'onglet.
let cleApercu: Promise<CryptoKey> | null = null;
export async function apercu(valeur: string): Promise<Uint8Array> {
  cleApercu ??= crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]) as Promise<CryptoKey>;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cleApercu, octets.encode(valeur)));
}

// Empreinte courte d'une clé publique, pour l'afficher et la comparer de vive voix.
export async function empreinte(cleB64: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", deB64(cleB64)));
  return Array.from(h.slice(0, 8), (o) => o.toString(16).padStart(2, "0")).join(":").toUpperCase();
}
