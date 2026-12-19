// Chiffrement dans le navigateur. Le serveur ne reçoit jamais de valeur en clair.
const RSA = { name: "RSA-OAEP", hash: "SHA-256" };
const texte = new TextEncoder();
const versB64 = (tampon) => btoa(String.fromCharCode(...new Uint8Array(tampon)));
const deB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

// Le chiffré est lié à son dossier et à son champ : impossible de l'échanger avec un autre.
const contexte = (dossier, champ) => texte.encode(`${dossier}|${champ}`);

export async function chiffrer(cleCoffre, dossier, champ, valeur) {
  const coffre = await crypto.subtle.importKey("spki", deB64(cleCoffre), RSA, false, ["encrypt"]);
  const cle = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chiffre = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: contexte(dossier, champ) }, cle, texte.encode(valeur));
  const brute = await crypto.subtle.exportKey("raw", cle);
  return { iv: versB64(iv), chiffre: versB64(chiffre), cle: versB64(await crypto.subtle.encrypt(RSA, coffre, brute)) };
}

// Paire de clés propre à cet onglet. La clé privée n'est pas exportable.
let paire;
function maPaire() {
  paire ??= crypto.subtle.generateKey(
    { ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, false, ["encrypt", "decrypt"]);
  return paire;
}

export async function maClePublique() {
  return versB64(await crypto.subtle.exportKey("spki", (await maPaire()).publicKey));
}

export async function dechiffrer(dossier, champ, { iv, chiffre, cle }) {
  const brute = await crypto.subtle.decrypt(RSA, (await maPaire()).privateKey, deB64(cle));
  const aes = await crypto.subtle.importKey("raw", brute, "AES-GCM", false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: deB64(iv), additionalData: contexte(dossier, champ) }, aes, deB64(chiffre)));
}

// Aperçu en direct pendant la saisie : un vrai AES-256-GCM, avec une clé qui ne quitte pas l'onglet.
let cleApercu;
export async function apercu(valeur) {
  cleApercu ??= crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cleApercu, texte.encode(valeur)));
}
