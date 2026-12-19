// Canal Kaman : protège les échanges quand le réseau est en HTTP.
// 1. certificat du serveur vérifié avec la racine de la CA  2. ECDH signé  3. AES-256-GCM
const VERSION = "kaman-canal-v1";
const octets = new TextEncoder(), lettres = new TextDecoder();
const versB64 = (t) => { let s = ""; for (const o of new Uint8Array(t)) s += String.fromCharCode(o); return btoa(s); };
const deB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const s = crypto.subtle;

// --- Lecture minimale d'un certificat X.509 (DER) ---

function lire(o, i = 0) {
  let n = o[i + 1], debut = i + 2;
  if (n & 0x80) {
    const taille = n & 0x7f;
    if (taille < 1 || taille > 3) throw new Error("certificat illisible");
    n = 0;
    for (let k = 0; k < taille; k++) n = n * 256 + o[debut++];
  }
  if (n === undefined || debut + n > o.length) throw new Error("certificat illisible");
  return { type: o[i], valeur: o.subarray(debut, debut + n), tout: o.subarray(i, debut + n), fin: debut + n };
}
function enfants(noeud) {
  const r = [];
  for (let i = 0; i < noeud.valeur.length;) { const e = lire(noeud.valeur, i); r.push(e); i = e.fin; }
  return r;
}
const hex = (o) => Array.from(o, (x) => x.toString(16).padStart(2, "0")).join("");
const RSA_SHA256 = "2a864886f70d01010b", NOM_COMMUN = "550403", CONTRAINTES = "551d13";

function date({ type, valeur }) {
  const t = lettres.decode(valeur), long = type === 0x18;
  const a = long ? t.slice(0, 4) : (Number(t.slice(0, 2)) < 50 ? "20" : "19") + t.slice(0, 2), r = t.slice(long ? 4 : 2);
  return Date.parse(`${a}-${r.slice(0, 2)}-${r.slice(2, 4)}T${r.slice(4, 6)}:${r.slice(6, 8)}:${r.slice(8, 10)}Z`);
}

function certificat(der) {
  const racine = lire(der);
  if (racine.fin !== der.length) throw new Error("certificat illisible");
  const [tbs, algo, signature] = enfants(racine), c = enfants(tbs);
  if (c[0].type !== 0xa0 || hex(enfants(algo)[0].valeur) !== RSA_SHA256) throw new Error("certificat non pris en charge");
  const [, , , emetteur, validite, sujet, cle] = c, [debut, fin] = enfants(validite).map(date);
  const noms = enfants(sujet).flatMap(enfants).map(enfants).filter(([oid]) => hex(oid.valeur) === NOM_COMMUN);
  if (noms.length !== 1) throw new Error("certificat sans nom unique");
  const extensions = c.find((x) => x.type === 0xa3);
  const contraintes = extensions && enfants(enfants(extensions)[0]).map(enfants).find(([oid]) => hex(oid.valeur) === CONTRAINTES);
  return {
    tbs: tbs.tout, signature: signature.valeur.subarray(1), emetteur: hex(emetteur.tout), sujet: hex(sujet.tout),
    debut, fin, nom: lettres.decode(noms[0][1].valeur), cle: cle.tout,
    ca: contraintes ? enfants(lire(contraintes.at(-1).valeur)).some((x) => x.type === 1 && x.valeur[0]) : null,
  };
}

async function verifier(cert, racine, nom) {
  const cle = await s.importKey("spki", racine.cle, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  if (cert.emetteur !== racine.sujet || !await s.verify("RSASSA-PKCS1-v1_5", cle, cert.signature, cert.tbs))
    throw new Error("il n'est pas signé par notre autorité de certification");
  if (!(cert.debut <= Date.now() && Date.now() <= cert.fin)) throw new Error("il a expiré");
  if (cert.ca !== false || cert.nom !== nom) throw new Error(`il appartient à « ${cert.nom} »`);
}

// --- Ouverture et échanges ---

const iv = (n) => { const b = new Uint8Array(12); new DataView(b.buffer).setBigUint64(4, BigInt(n)); return b; };

async function poster(chemin, corps) {
  const r = await fetch(chemin, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(json.erreur || "Serveur injoignable"), { canal: r.status === 400 });
  return json;
}

export class Canal {
  constructor({ racine, nom }) {
    this.racine = certificat(deB64(racine.replace(/-----[^-]+-----|\s/g, "")));
    this.nom = nom;
    this.trames = []; // derniers échanges, pour montrer ce que voit un espion
  }

  async ouvrir() {
    const ecdh = { name: "ECDH", namedCurve: "P-256" };
    const paire = await s.generateKey(ecdh, false, ["deriveBits"]);
    const bonjour = JSON.stringify({ v: VERSION, serveur: this.nom, date: Math.floor(Date.now() / 1000),
      alea: versB64(crypto.getRandomValues(new Uint8Array(16))), ephemere: versB64(await s.exportKey("spki", paire.publicKey)) });
    const { reponse, signature } = await poster("/canal", { bonjour });
    const r = JSON.parse(reponse), cert = certificat(deB64(r.cert));
    try { await verifier(cert, this.racine, this.nom); } catch (e) { throw new Error(`Certificat du serveur refusé : ${e.message}`); }
    const empreinte = new Uint8Array(await s.digest("SHA-256", octets.encode(`${bonjour}\0${reponse}`)));
    const signe = new Uint8Array([...octets.encode(`${VERSION} serveur\0`), ...empreinte]);
    const cle = await s.importKey("spki", cert.cle, { name: "RSA-PSS", hash: "SHA-256" }, false, ["verify"]);
    if (!await s.verify({ name: "RSA-PSS", saltLength: 32 }, cle, deB64(signature), signe))
      throw new Error("Signature du serveur refusée");
    const distante = await s.importKey("spki", deB64(r.ephemere), ecdh, false, []);
    const secret = await s.importKey("raw", await s.deriveBits({ name: "ECDH", public: distante }, paire.privateKey, 256), "HKDF", false, ["deriveBits"]);
    const brut = await s.deriveBits({ name: "HKDF", hash: "SHA-256", salt: empreinte, info: octets.encode(VERSION) }, secret, 512);
    const aes = (d, usage) => s.importKey("raw", brut.slice(d, d + 32), "AES-GCM", false, [usage]);
    return { id: r.canal, n: 0, montant: await aes(0, "encrypt"), descendant: await aes(32, "decrypt"), expire: cert.fin };
  }

  async appeler(methode, chemin, corps) {
    this.session ??= this.ouvrir();
    let c;
    try { c = await this.session; } catch (e) { this.session = null; throw e; }
    const n = ++c.n, aad = (sens) => octets.encode(`${c.id}|${n}|${sens}`);
    const clair = JSON.stringify({ methode, chemin, corps });
    const trame = { n, d: versB64(await s.encrypt({ name: "AES-GCM", iv: iv(n), additionalData: aad("montant") }, c.montant, octets.encode(clair))) };
    let r;
    try { r = await poster(`/canal/${c.id}`, trame); } catch (e) {
      if (e.canal) { this.session = null; return { statut: 401, corps: { erreur: "Canal expiré : reconnectez-vous" } }; }
      throw e;
    }
    const reponse = JSON.parse(lettres.decode(await s.decrypt(
      { name: "AES-GCM", iv: iv(n), additionalData: aad("descendant") }, c.descendant, deB64(r.d))));
    this.trames = [{ chemin, envoye: JSON.stringify(trame), recu: JSON.stringify(r) }, ...this.trames].slice(0, 5);
    return reponse;
  }

  async oublier() { this.session = null; }
}
